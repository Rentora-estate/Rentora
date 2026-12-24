import axios from 'axios';
import { serializeSearchRequest } from './property-search';
import { createUserRequestCache } from './user-request-cache';

import type {
  Admin,
  Agency,
  AiChatRequest,
  AiChatResponse,
  AuthResponse,
  ChatMessage,
  ChatRoom,
  MarketPulseFilters,
  MarketPulseResponse,
  CompareResponse,
  Property,
  PropertyMapBounds,
  PropertyPriceHistoryEntry,
  ReportReason,
  SearchParams,
  SubscriptionPlan,
  SubscriptionPlanName,
  CurrentSubscription,
  SupportStatus,
  SupportTicket,
  SupportTicketType,
  User,
} from '@/types/models';

import { getStoredLocale, t } from '@/lib/i18n';

import {
  authFailureBelongsToSession,
  emitAuthFailure,
  getAuthFailureKind,
  getUserToken,
} from '@/lib/auth-session';

type MessageResponse = {
  message: string;
};

export type AdminAgency = Agency & {
  verificationRejectionReason?: string | null;
  owner?: Pick<User, 'id' | 'name' | 'gmail' | 'phone'> | null;
};

type ApiErrorResponse = {
  message?: string | string[];
};

export type AdminPropertyDeleteReason =
  | 'VIOLATION_OF_RULES'
  | 'FRAUD'
  | 'FALSE_INFORMATION'
  | 'DUPLICATE'
  | 'INAPPROPRIATE_CONTENT'
  | 'ILLEGAL_LISTING'
  | 'USER_REQUEST'
  | 'OTHER';

type ChatRoomApiResponse = {
  id: number;
  propertyId?: number | null;
  ownerId?: number | null;
  clientId?: number | null;
  property?: Property | null;
  owner?: User | null;
  client?: User | null;
  lastMessage?: ChatMessage | null;
  createdAt?: string;
};

export interface PaginatedProperties {
  data: Property[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

function normalizeChatRoom(room: ChatRoomApiResponse): ChatRoom {
  const propertyId = room.propertyId ?? room.property?.id;
  const ownerId = room.ownerId ?? room.owner?.id;
  const clientId = room.clientId ?? room.client?.id;

  if (
    typeof propertyId !== 'number' ||
    !Number.isFinite(propertyId) ||
    typeof ownerId !== 'number' ||
    !Number.isFinite(ownerId) ||
    typeof clientId !== 'number' ||
    !Number.isFinite(clientId)
  ) {
    throw new Error('Invalid chat room response from API');
  }

  return {
    id: room.id,
    propertyId,
    ownerId,
    clientId,
    property: room.property ?? undefined,
    owner: room.owner ?? undefined,
    client: room.client ?? undefined,
    lastMessage: room.lastMessage ?? undefined,
    createdAt: room.createdAt,
  };
}

// Keep HTTP requests same-origin. Next.js proxies /api to the Nest server in
// next.config.ts, so a LAN visitor never tries to call its own localhost.
export const API_URL = '/api';

export function getSocketServerUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL;

  if (typeof window === 'undefined') {
    return configured || 'http://localhost:2000';
  }

  if (!configured) {
    return `${window.location.protocol}//${window.location.hostname}:2000`;
  }

  try {
    const socketUrl = new URL(configured);
    const currentHost = window.location.hostname;

    const configuredIsLocal =
      /^(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/.test(socketUrl.hostname);

    if (configuredIsLocal && socketUrl.hostname !== currentHost) {
      socketUrl.hostname = currentHost;
    }

    return socketUrl.origin;
  } catch {
    return window.location.origin;
  }
}

export const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = getUserToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    config.headers.set('Accept-Language', getStoredLocale());
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (typeof window !== 'undefined') {
      const requestUrl = axios.isAxiosError(error)
        ? String(error.config?.url ?? '')
        : '';

      const isPublicAuthRequest = requestUrl.startsWith('/auth/');
      const failure = isPublicAuthRequest ? null : getAuthFailureKind(error);
      const requestHeaders = axios.isAxiosError(error)
        ? error.config?.headers
        : undefined;
      const requestAuthorization = requestHeaders?.get
        ? requestHeaders.get('Authorization')
        : requestHeaders?.Authorization;
      const currentToken = getUserToken();

      // A late 401 from a request made before login (or with an older token)
      // must never invalidate the newly established session.
      if (
        failure &&
        authFailureBelongsToSession(requestAuthorization, currentToken)
      ) {
        emitAuthFailure(failure);
      }
    }

    const rejectionError =
      error instanceof Error ? error : new Error('Unknown API error');

    return Promise.reject(rejectionError);
  },
);

/*
 * ============================================================
 * Admin API
 * ============================================================
 *
 * Admin API has its own server and accepts only tokens
 * with payload.type === "ADMIN".
 *
 * The default path is proxied by next.config.ts
 * to avoid browser CORS assumptions.
 */

export const adminApiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_ADMIN_API_URL || '/admin-api',
});

adminApiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('rentora_admin_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }

  return config;
});

export function apiMessage(error: unknown): string {
  if (!axios.isAxiosError<ApiErrorResponse>(error)) {
    return 'Something went wrong. Please try again.';
  }

  const message = error.response?.data?.message;

  if (!message && error.request) {
    return t('errors.network');
  }

  if (Array.isArray(message)) {
    return message[0] || 'Something went wrong. Please try again.';
  }

  if (message) {
    return message;
  }

  if (error.request) {
    return 'We couldn’t reach Rentora. Check that the API is running.';
  }

  return 'Something went wrong. Please try again.';
}

/*
 * ============================================================
 * Auth
 * ============================================================
 */

export const authApi = {
  login: (data: { gmail: string; password: string }) =>
    api
      .post<AuthResponse>('/auth/login', data)
      .then((response) => response.data),

  register: (data: {
    name: string;
    phone: string;
    age: number;
    gmail: string;
    password: string;
  }) =>
    api
      .post<AuthResponse>('/auth/register', data)
      .then((response) => response.data),

  sendCode: () =>
    api
      .post<MessageResponse>('/auth/sendCode')
      .then((response) => response.data),

  verify: (data: { code: string }) =>
    api
      .post<MessageResponse>('/auth/Verify', data)
      .then((response) => response.data),

  forgot: (gmail: string) =>
    api
      .post<MessageResponse>('/auth/forget', { gmail })
      .then((response) => response.data),

  newPassword: (data: { gmail: string; code: string; newPassword: string }) =>
    api
      .post<MessageResponse>('/auth/NewPassword', data)
      .then((response) => response.data),

  logout: () =>
    api.post<MessageResponse>('/auth/logout').then((response) => response.data),


  googleExchange: () =>
    api
      .post<
        | {
          status: "authenticated";
          accessToken: string;
        }
        | {
          status: "registration_required";
          registrationToken: string;
        }
        | {
          status: "link_required";
        }
      >("/auth/google/exchange")
      .then((response) => response.data),

  completeGoogleRegistration: (data: {
    registrationToken: string;
    phone: string;
    age: number;
  }) =>
    api
      .post<AuthResponse>("/auth/google/complete", data)
      .then((response) => response.data),


};
/*
 * ============================================================
 * Subscriptions
 * ============================================================
 */

export const subscriptionApi = {
  plans: () =>
    api
      .get<SubscriptionPlan[]>('/subscription/plans')
      .then((response) => response.data),

  me: () =>
    api
      .get<CurrentSubscription>('/subscription/me')
      .then((response) => response.data),

  // TODO: Replace with the real checkout endpoint once payments are connected.
  testPurchase: (plan: Exclude<SubscriptionPlanName, 'FREE'>) =>
    api
      .post<unknown>('/subscription/test-purchase', { plan })
      .then((response) => response.data),
};

/*
 * ============================================================
 * Properties
 * ============================================================
 */

// Concurrent React consumers share public property reads. This is intentionally
// an in-flight cache only: navigation still receives fresh server data, while a
// development remount cannot increment property views twice.
const propertyReadRequests = new Map<string, Promise<unknown>>();

export const isCanceledRequest = (reason: unknown) => axios.isCancel(reason);

export const marketApi = {
  pulse: (filters: MarketPulseFilters, signal?: AbortSignal) =>
    api
      .get<MarketPulseResponse>('/market/pulse', {
        params: filters,
        signal,
      })
      .then((response) => response.data),
};

export const propertiesApi = {
  getPaginated: (
    page: number = 1,
    limit: number = 20,
    signal?: AbortSignal,
  ): Promise<PaginatedProperties> =>
    api
      .get<PaginatedProperties>('/properties/catalog', {
        params: { page, limit },
        signal,
      })
      .then((response) => response.data),
  
  all: () =>
    api.get<Property[]>('/properties').then((response) => response.data),

  featured: (signal?: AbortSignal) =>
    api
      .get<Property[]>('/properties/featured', { signal })
      .then((response) => response.data),

  map: (bounds: PropertyMapBounds, filters: SearchParams = {}, signal?: AbortSignal) =>
    api
      .get<Property[]>(`/properties/map?${serializeSearchRequest({ ...bounds, ...filters })}`, { signal })
      .then((response) => response.data),

  myMap: (bounds: PropertyMapBounds, filters: SearchParams = {}, signal?: AbortSignal) =>
    api
      .get<Property[]>(`/properties/my/map?${serializeSearchRequest({ ...bounds, ...filters })}`, { signal })
      .then((response) => response.data),

  one: (id: string | number) => {
    const propertyId = Number(id);

    if (!Number.isFinite(propertyId) || propertyId <= 0) {
      return Promise.reject(new Error('Invalid property id'));
    }

    const key = `property:${propertyId}`;
    const pending = propertyReadRequests.get(key);
    if (pending) return pending as Promise<Property>;

    const request = api
      .post<Property>(`/properties/find/${propertyId}`)
      .then((response) => response.data)
      .finally(() => propertyReadRequests.delete(key));

    propertyReadRequests.set(key, request);
    return request;
  },

  priceHistory: (id: string | number) => {
    const key = `price-history:${id}`;
    const pending = propertyReadRequests.get(key);
    if (pending) return pending as Promise<PropertyPriceHistoryEntry[]>;

    const request = api
      .get<PropertyPriceHistoryEntry[]>(`/properties/${id}/price-history`)
      .then((response) => response.data)
      .finally(() => propertyReadRequests.delete(key));

    propertyReadRequests.set(key, request);
    return request;
  },

  search: (params: SearchParams, signal?: AbortSignal) => {
    const query = serializeSearchRequest(params);
    return api
      .get<Property[]>(`/search?${query}`, { signal })
      .then((response) => response.data);
  },

  mine: () =>
    api.get<Property[]>('/properties/my').then((response) => response.data),

  create: (data: FormData) =>
    api
      .post<Property>('/properties/create', data)
      .then((response) => response.data),

  update: (id: number, data: Partial<Property>) =>
    api
      .patch<Property>(`/properties/${id}`, data)
      .then((response) => response.data),

  archive: (id: number) =>
    api
      .post<MessageResponse>(`/properties/archive/${id}`)
      .then((response) => response.data),

  restore: (id: number) =>
    api
      .post<MessageResponse>(`/properties/restore/${id}`)
      .then((response) => response.data),

  compare: (firstId: number, secondId: number) =>
    api
      .post<CompareResponse>(`/properties/comapre/${firstId}/${secondId}`)
      .then((response) => response.data),

  report: (
    propertyId: number,
    data: {
      report: ReportReason;
      description: string;
    },
  ) =>
    api
      .post<MessageResponse>(`/properties/report/${propertyId}`, data)
      .then((response) => response.data),

  // Activate a boost for one of the current user's properties.
  activateBoops: (id: number) =>
    api
      .post<{
        message: string;
        boopsRemaining: number;
        propertyId: number;
        expiresAt: string;
      }>(`/properties/boops/${id}`)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Agency
 * ============================================================
 */

export const agencyApi = {
  create: (data: FormData) =>
    api
      .post<MessageResponse>('/agency/create', data)
      .then((response) => response.data),

  mine: () =>
    api.get<Agency | null>('/agency/my').then((response) => response.data),

  one: (id: string | number) =>
    api.get<Agency>(`/agency/one/${id}`).then((response) => response.data),

  all: () => api.get<Agency[]>('/agency/all').then((response) => response.data),

  change: (data: FormData) =>
    api
      .patch<MessageResponse>('/agency/change', data)
      .then((response) => response.data),

  delete: (id: number) =>
    api
      .delete<MessageResponse>(`/agency/${id}`)
      .then((response) => response.data),
  properties: (id: string | number) =>
    api
      .get<Property[] | { items?: Property[] }>(`/agency/${id}/properties`)
      .then((res) =>
        Array.isArray(res.data) ? res.data : (res.data?.items ?? []),
      ),
};

// Share the current user's agency lookup across persistent chrome and page
// consumers. `null` is a successful, cacheable result; errors are not cached.
const myAgencyCache = createUserRequestCache<Agency | null>(
  () => agencyApi.mine(),
  (error) => {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    return status === 404 ? null : undefined;
  },
);

export const getMyAgency = myAgencyCache.get;
export const invalidateMyAgency = myAgencyCache.invalidate;

/*
 * ============================================================
 * User
 * ============================================================
 */

export const userApi = {
  me: () => api.get<User>('/user/me').then((response) => response.data),

  update: (data: FormData) =>
    api.post<User>('/user/change', data).then((response) => response.data),

  favorites: (signal?: AbortSignal) =>
    api
      .get<
        Array<{
          property: Property;
        }>
      >('/user/fav', { signal })
      .then((response) => response.data),

  toggleFavorite: (id: number) =>
    api
      .post<{
        status: 'added' | 'removed';
      }>(`/user/fav/${id}`)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Rentora AI
 * ============================================================
 */

export const aiApi = {
  chat: (data: AiChatRequest) =>
    api
      .post<AiChatResponse>('/ai/chat', data)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Chat
 * ============================================================
 */

export const chatApi = {
  rooms: () =>
    api
      .get<ChatRoomApiResponse[]>('/chat/rooms')
      .then((response) => response.data.map(normalizeChatRoom)),

  createRoom: (propertyId: number) =>
    api
      .post<ChatRoomApiResponse>('/chat/room', { propertyId })
      .then((response) => {
        const room = normalizeChatRoom(response.data);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('rentora:chat-room-created', { detail: room }));
        }
        return room;
      }),

  messages: (roomId: number) =>
    api
      .get<ChatMessage[]>(`/chat/${roomId}/messages`)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Support
 * ============================================================
 */

export const supportApi = {
  create: (data: {
    ticket: SupportTicketType;
    subject: string;
    message: string;
  }) =>
    api
      .post<MessageResponse>('/support/create', data)
      .then((response) => response.data),

  mine: () =>
    api.get<SupportTicket[]>('/support').then((response) => response.data),

  one: (id: number) =>
    api.get<SupportTicket>(`/support/${id}`).then((response) => response.data),

  cancel: (id: number) =>
    api
      .post<MessageResponse>(`/support/${id}`)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Admin Auth
 * ============================================================
 */

export const adminAuthApi = {
  login: (data: { gmail: string; password: string }) =>
    adminApiClient
      .post<{
        accessToken: string;
      }>('/admin-auth/login', data)
      .then((response) => response.data),


  startGoogleLogin: () => {
    if (typeof window === 'undefined') return;

    window.location.assign(
      'http://localhost:2000/auth/google'
    );
  },

};

/*
 * ============================================================
 * Admin Users
 * ============================================================
 */

export const adminUsersApi = {
  all: () =>
    adminApiClient
      .get<User[]>('/admins/users')
      .then((response) => response.data),

  one: (id: number) =>
    adminApiClient
      .post<User>(`/admins/find/${id}`)
      .then((response) => response.data),

  search: (data: { name?: string; gmail?: string; phone?: string }) =>
    adminApiClient
      .post<User[]>('/admins/search', data)
      .then((response) => response.data),

  block: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins/block/${id}`)
      .then((response) => response.data),

  unblock: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins/unBlock/${id}`)
      .then((response) => response.data),

  me: () =>
    adminApiClient.get<Admin>('/admins/me').then((response) => response.data),

  admins: () =>
    adminApiClient
      .get<Admin[]>('/admins/all-admins')
      .then((response) => response.data),

  oneAdmin: (id: number) =>
    adminApiClient
      .post<Admin>(`/admins/admin/${id}`)
      .then((response) => response.data),

  deleteAdmin: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins/delete-admin/${id}`)
      .then((response) => response.data),
};

/*
 * ============================================================
 * Admin Properties
 * ============================================================
 */

export const adminPropertiesApi = {
  active: () =>
    adminApiClient
      .get<Property[]>('/admins-properties/active')
      .then((response) => response.data),

  // Compatibility alias for existing callers.
  all: () =>
    adminApiClient
      .get<Property[]>('/admins-properties/active')
      .then((response) => response.data),

  pending: () =>
    adminApiClient
      .get<Property[]>('/admins-properties/pending')
      .then((response) => response.data),

  rejected: () =>
    adminApiClient
      .get<Property[]>('/admins-properties/rejected')
      .then((response) => response.data),

  expired: () =>
    adminApiClient
      .get<Property[]>('/admins-properties/expired')
      .then((response) => response.data),

  one: (id: number) =>
    adminApiClient
      .post<Property>(`/admins-properties/${id}`)
      .then((response) => response.data),

  accept: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins-properties/accept/${id}`)
      .then((response) => response.data),

  reject: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins-properties/reject/${id}`)
      .then((response) => response.data),

  archive: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins-properties/archive/${id}`)
      .then((response) => response.data),

  restore: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins-properties/resotre/${id}`)
      .then((response) => response.data),
  delete: async (
    id: number,
    dto: {
      reason: AdminPropertyDeleteReason;
    },
  ) => {
    const response = await adminApiClient.delete<MessageResponse>(
      `/admins-properties/delete/${id}`,
      {
        data: dto,
      },
    );

    return response.data;
  },
};
/*
 * ============================================================
 * Admin Support
 * ============================================================
 */

export const adminSupportApi = {
  all: () =>
    adminApiClient
      .get<SupportTicket[]>('/support-admin')
      .then((response) => response.data),

  byStatus: (status: SupportStatus) =>
    adminApiClient
      .get<SupportTicket[]>('/support-admin/status', {
        params: { status },
      })
      .then((response) => response.data),

  one: (id: number) =>
    adminApiClient
      .post<SupportTicket>(`/support-admin/${id}`)
      .then((response) => response.data),

  accept: (id: number) =>
    adminApiClient
      .post<{
        message: string;
        support: SupportTicket;
      }>(`/support-admin/accept/${id}`)
      .then((response) => response.data),

  close: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/support-admin/close/${id}`)
      .then((response) => response.data),

  respond: (id: number, message: string) =>
    adminApiClient
      .post<MessageResponse>(`/support-admin/response/${id}`, {
        message,
      })
      .then((response) => response.data),
};

/*
 * ============================================================
 * Admin Agencies
 * ============================================================
 */

export const adminAgenciesApi = {
  pending: () =>
    adminApiClient
      .get<AdminAgency[]>('/admins-agency/pending')
      .then((response) => response.data),

  verified: () =>
    adminApiClient
      .get<AdminAgency[]>('/admins-agency/confirms')
      .then((response) => response.data),

  rejected: () =>
    adminApiClient
      .get<AdminAgency[]>('/admins-agency/rejects')
      .then((response) => response.data),

  approve: (id: number) =>
    adminApiClient
      .post<MessageResponse>(`/admins-agency/confirm/${id}`)
      .then((response) => response.data),

  reject: (id: number, reason: string) =>
    adminApiClient
      .post<MessageResponse>(`/admins-agency/reject/${id}`, { reason })
      .then((response) => response.data),

  remove: (id: number, deleteReason: string) =>
    adminApiClient
      .delete<MessageResponse>(`/admins-agency/${id}`, {
        data: { deleteReason },
      })
      .then((response) => response.data),
};
