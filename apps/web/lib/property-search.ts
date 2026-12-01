import type {
  ArmeniaCity,
  Currency,
  PropertyFeature,
  PropertyListing,
  PropertySort,
  SearchParams,
} from '@/types/models';

export type SearchFormState = {
  city: string;
  category: string;
  listing: PropertyListing | '';
  currency: Currency | '';
  rooms: string;
  minPrice: string;
  maxPrice: string;
  bedrooms: string;
  floor: string;
  constructionYear: string;
  minArea: string;
  maxArea: string;
  features: PropertyFeature[];
  sort: PropertySort | '';
};
export const searchParamKeys = [
  'city',
  'category',
  'listing',
  'currency',
  'rooms',
  'minPrice',
  'maxPrice',
  'bedrooms',
  'floor',
  'constructionYear',
  'minArea',
  'maxArea',
  'features',
  'sort',
] as const;
export const blankSearchState: SearchFormState = {
  city: '',
  category: '',
  listing: '',
  currency: '',
  rooms: '',
  minPrice: '',
  maxPrice: '',
  bedrooms: '',
  floor: '',
  constructionYear: '',
  minArea: '',
  maxArea: '',
  features: [],
  sort: '',
};
export function searchStateFromParams(
  params: URLSearchParams,
): SearchFormState {
  const values = Object.fromEntries(
    searchParamKeys
      .filter((key) => key !== 'features')
      .map((key) => [key, params.get(key) || '']),
  );
  return {
    ...blankSearchState,
    city: values.city ?? '',
    category: values.category ?? '',
    listing: (values.listing ?? '') as PropertyListing | '',
    currency: (values.currency ?? '') as Currency | '',
    minPrice: values.minPrice ?? '',
    maxPrice: values.maxPrice ?? '',
    rooms: values.rooms ?? '',
    bedrooms: values.bedrooms ?? '',
    floor: values.floor ?? '',
    constructionYear: values.constructionYear ?? '',
    sort: (values.sort ?? '') as PropertySort | '',
    minArea: params.get('minArea') ?? params.get('area') ?? '',
    maxArea: params.get('maxArea') ?? '',
    features: params.getAll('features').flatMap((value) => value.split(',')).filter(Boolean) as PropertyFeature[],
  };
}
export function hasValidAreaRange(state: Pick<SearchFormState, 'minArea' | 'maxArea'>): boolean {
  return !state.minArea || !state.maxArea || Number(state.minArea) <= Number(state.maxArea);
}
export function searchRequestFromState(state: SearchFormState): SearchParams {
  const request: SearchParams = {};
  if (state.city) request.city = state.city as ArmeniaCity;
  if (state.category)
    request.category = state.category as SearchParams['category'];
  if (state.listing) request.listing = state.listing;
  if (state.currency) request.currency = state.currency;
  (
    [
      'rooms',
      'minPrice',
      'maxPrice',
      'bedrooms',
      'floor',
      'constructionYear',
    ] as const
  ).forEach((key) => {
    if (state[key]) request[key] = Number(state[key]);
  });
  if (state.minArea) request.minArea = Number(state.minArea);
  if (state.maxArea) request.maxArea = Number(state.maxArea);
  if (state.features.length) request.features = state.features;
  if (state.sort) request.sort = state.sort;
  return request;
}

export function serializeSearchRequest(params: object): string {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value == null || value === '') return;
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, String(item)));
    } else {
      query.set(key, String(value));
    }
  });
  return query.toString();
}
export function applySearchState(
  params: URLSearchParams,
  state: SearchFormState,
) {
  searchParamKeys.forEach((key) => {
    params.delete(key);
    if (key === 'features') {
      state.features.forEach((feature) => params.append(key, feature));
    } else if (state[key]) params.set(key, state[key] as string);
  });
  return params;
}
export function queryWithSearchParams(params: URLSearchParams) {
  const next = new URLSearchParams();
  searchParamKeys.forEach((key) => {
    if (key === 'features') {
      params.getAll(key).forEach((value) => next.append(key, value));
    } else {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
  });
  return next;
}
