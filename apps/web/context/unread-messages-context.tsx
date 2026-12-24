"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { chatApi, getSocketServerUrl } from "@/lib/api";
import { getUserToken } from "@/lib/auth-session";
import { useAuth } from "@/context/auth-context";
import type { ChatMessage, ChatRoom } from "@/types/models";

type UnreadContextValue = {
  rooms: ChatRoom[];
  loading: boolean;
  error: string;
  socket: Socket | null;
  unreadByRoom: Record<number, number>;
  totalUnread: number;
  activeRoomId?: number;
  setActiveRoom: (roomId?: number) => void;
  markRead: (roomId: number) => void;
  refreshRooms: () => Promise<void>;
};

const UnreadMessagesContext = createContext<UnreadContextValue | null>(null);

function storageKey(userId: number) {
  return `rentora:unread-messages:v1:${userId}`;
}

function readStoredUnread(userId: number): Record<number, number> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(Object.entries(parsed).filter(([roomId, count]) =>
      Number.isInteger(Number(roomId)) && typeof count === "number" && count > 0,
    ).map(([roomId, count]) => [Number(roomId), count as number]));
  } catch {
    return {};
  }
}

export function UnreadMessagesProvider({ children }: { children: ReactNode }) {
  const { user, sessionVersion } = useAuth();
  const userId = user?.id;
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomsOwnerId, setRoomsOwnerId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [unreadByRoom, setUnreadByRoom] = useState<Record<number, number>>({});
  const [unreadOwnerId, setUnreadOwnerId] = useState<number | null>(null);
  const [activeRoomId, setActiveRoomIdState] = useState<number | undefined>(undefined);
  const activeRoomRef = useRef<number | undefined>(undefined);
  const roomsRef = useRef(rooms);
  const userIdRef = useRef(userId);
  const joinedRoomsRef = useRef(new Set<number>());
  const seenMessageIdsRef = useRef(new Set<number>());
  const refreshingRoomsRef = useRef(new Set<number>());

  const refreshRooms = useCallback(async () => {
    if (userId == null || !getUserToken()) {
      setRooms([]);
      setRoomsOwnerId(null);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await chatApi.rooms();
      if (userIdRef.current !== userId) return;
      setRooms(result);
      setRoomsOwnerId(userId);
    } catch (reason) {
      if (userIdRef.current === userId) setError(reason instanceof Error ? reason.message : "Unable to load conversations");
      throw reason;
    } finally {
      if (userIdRef.current === userId) setLoading(false);
    }
  }, [userId]);

  const setActiveRoom = useCallback((roomId?: number) => {
    activeRoomRef.current = roomId;
    setActiveRoomIdState(roomId);
  }, []);

  const markRead = useCallback((roomId: number) => {
    setUnreadByRoom((current) => {
      if (!current[roomId]) return current;
      const next = { ...current };
      delete next[roomId];
      try { if (userId != null) localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* no-op */ }
      return next;
    });
    setUnreadOwnerId(userId ?? null);
  }, [userId]);

  useEffect(() => {
    activeRoomRef.current = undefined;
    const stateTimer = window.setTimeout(() => {
      setActiveRoomIdState(undefined);
      setUnreadByRoom(userId == null ? {} : readStoredUnread(userId));
      setRoomsOwnerId(null);
      setUnreadOwnerId(userId ?? null);
      setLoading(userId != null && Boolean(getUserToken()));
      if (userId == null) {
        setRooms([]);
        setLoading(false);
        setError("");
        setSocket(null);
      }
    }, 0);
    if (userId == null) {
      return () => window.clearTimeout(stateTimer);
    }

    const token = getUserToken();
    if (!token) return () => window.clearTimeout(stateTimer);

    const incoming = (message: ChatMessage) => {
      if (userIdRef.current !== userId) return;
      if (seenMessageIdsRef.current.has(message.id)) return;
      seenMessageIdsRef.current.add(message.id);
      if (seenMessageIdsRef.current.size > 400) {
        const oldestMessageId = seenMessageIdsRef.current.values().next().value;
        if (oldestMessageId != null) seenMessageIdsRef.current.delete(oldestMessageId);
      }
      if (!roomsRef.current.some((room) => room.id === message.roomId) && !refreshingRoomsRef.current.has(message.roomId)) {
        refreshingRoomsRef.current.add(message.roomId);
        void refreshRooms().catch(() => undefined).finally(() => refreshingRoomsRef.current.delete(message.roomId));
      }
      setRooms((current) => current.map((room) => room.id === message.roomId
        ? { ...room, lastMessage: message }
        : room));
      if (message.senderId === userId) return;
      if (activeRoomRef.current === message.roomId) return;
      setUnreadByRoom((current) => {
        const next = { ...current, [message.roomId]: (current[message.roomId] ?? 0) + 1 };
        try { localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* no-op */ }
        return next;
      });
      setUnreadOwnerId(userId);
    };

    const createdSocket = io(getSocketServerUrl(), {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    const currentSocket = createdSocket;
    const socketTimer = window.setTimeout(() => setSocket(createdSocket), 0);
    const joinRooms = () => {
      joinedRoomsRef.current.clear();
      roomsRef.current.forEach((room) => {
        currentSocket?.emit("joinRoom", room.id);
        joinedRoomsRef.current.add(room.id);
      });
    };
    const onDisconnect = () => joinedRoomsRef.current.clear();
    currentSocket.on("connect", joinRooms);
    currentSocket.on("disconnect", onDisconnect);
    currentSocket.on("newMessage", incoming);
    const roomsTimer = window.setTimeout(() => { void refreshRooms().catch(() => undefined); }, 0);

    return () => {
      currentSocket?.off("connect", joinRooms);
      currentSocket?.off("disconnect", onDisconnect);
      currentSocket?.off("newMessage", incoming);
      currentSocket?.disconnect();
      setSocket((current) => current === currentSocket ? null : current);
      window.clearTimeout(stateTimer);
      window.clearTimeout(roomsTimer);
      if (socketTimer != null) window.clearTimeout(socketTimer);
    };
  // Session version deliberately reconnects once after an auth refresh/account transition.
  }, [userId, sessionVersion, refreshRooms]);

  const visibleRooms = useMemo(() => userId != null && roomsOwnerId === userId ? rooms : [], [rooms, roomsOwnerId, userId]);
  const visibleUnread = useMemo(() => userId != null && unreadOwnerId === userId ? unreadByRoom : {}, [unreadByRoom, unreadOwnerId, userId]);

  useEffect(() => { userIdRef.current = userId; }, [userId]);
  useEffect(() => { roomsRef.current = visibleRooms; }, [visibleRooms]);

  useEffect(() => {
    if (!socket?.connected) return;
    visibleRooms.forEach((room) => {
      if (joinedRoomsRef.current.has(room.id)) return;
      socket.emit("joinRoom", room.id);
      joinedRoomsRef.current.add(room.id);
    });
  }, [visibleRooms, socket]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (userId == null || event.key !== storageKey(userId)) return;
      setUnreadByRoom(readStoredUnread(userId));
      setUnreadOwnerId(userId);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId]);

  useEffect(() => {
    const onRoomCreated = (event: Event) => {
      const room = (event as CustomEvent<ChatRoom>).detail;
      if (!room || !Number.isInteger(room.id)) return;
      setRoomsOwnerId(userId ?? null);
      setRooms((current) => current.some((item) => item.id === room.id) ? current : [room, ...current]);
    };
    window.addEventListener("rentora:chat-room-created", onRoomCreated);
    return () => window.removeEventListener("rentora:chat-room-created", onRoomCreated);
  }, [userId]);

  const value = useMemo(() => ({
    rooms: visibleRooms,
    loading,
    error,
    socket,
    unreadByRoom: visibleUnread,
    totalUnread: Object.values(visibleUnread).reduce((total, count) => total + count, 0),
    activeRoomId,
    setActiveRoom,
    markRead,
    refreshRooms,
  }), [visibleRooms, loading, error, socket, visibleUnread, activeRoomId, setActiveRoom, markRead, refreshRooms]);

  return <UnreadMessagesContext.Provider value={value}>{children}</UnreadMessagesContext.Provider>;
}

export function useUnreadMessages() {
  const value = useContext(UnreadMessagesContext);
  if (!value) throw new Error("useUnreadMessages must be used inside UnreadMessagesProvider");
  return value;
}
