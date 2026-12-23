import {
  type BookingDraft,
  type ServiceType,
  t,
  type BookingStatus,
  type CreateBooking,
  type CreateFinanceDocument,
  type CreateCustomer,
  type LoginInput,
  type Role,
  type SignupInput,
  type UpdateBooking,
} from '@fieldpilot/shared';

export interface SessionInfo {
  user: { id: string; email: string };
  business: { id: string; name: string; timezone: string };
  role: Role;
}

export interface CustomerRecord {
  id: string;
  businessId: string;
  name: string;
  phone: string | null;
  address: string | null;
}

export interface StaffMember {
  userId: string;
  email: string;
  role: Role;
}

export interface BookingRecord {
  id: string;
  businessId: string;
  customerId: string;
  technicianId: string | null;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  version: number;
  serviceType?: ServiceType | null;
  units?: number | null;
  serviceAddress?: string | null;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly isConnectionError = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  if (!raw) {
    return res.status >= 500 ? t('common.apiDownError') : `HTTP ${res.status}`;
  }
  try {
    const parsed = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) {
      return parsed.message.join(', ');
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message;
    }
  } catch {
    // Non-JSON response (e.g. proxy error page when API is stopped)
  }
  return res.status >= 500 ? t('common.apiDownError') : raw.slice(0, 200);
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, t('common.apiDownError'), true);
  }

  if (!res.ok) {
    const message = await parseErrorMessage(res);
    throw new ApiError(res.status, message, res.status >= 500);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const authApi = {
  me: () => apiFetch<SessionInfo>('/auth/me'),
  login: (body: LoginInput) =>
    apiFetch<SessionInfo>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  signup: (body: SignupInput) =>
    apiFetch<SessionInfo>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  logout: () =>
    apiFetch<{ ok: boolean }>('/auth/logout', {
      method: 'POST',
    }),
};

export const customersApi = {
  list: () => apiFetch<CustomerRecord[]>('/customers'),
  create: (body: CreateCustomer) =>
    apiFetch<CustomerRecord>('/customers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const staffApi = {
  list: () => apiFetch<StaffMember[]>('/staff'),
};

export const brandingApi = {
  get: () => apiFetch<{ logoUrl: string | null; color: string | null }>('/business/branding'),
  save: (body: { logoUrl: string | null; color: string | null }) =>
    apiFetch<{ ok: boolean }>('/business/branding', { method: 'PATCH', body: JSON.stringify(body) }),
};

export const aiApi = {
  extract: (message: string) => apiFetch<BookingDraft>('/ai/extract', {
    method: 'POST', body: JSON.stringify({ message }),
  }),
};

export const pricesApi = {
  list: () => apiFetch<{ serviceType: ServiceType; priceCentavos: number }[]>('/service-prices'),
  save: (prices: { serviceType: ServiceType; priceCentavos: number }[]) =>
    apiFetch<{ ok: boolean }>('/service-prices', { method: 'PUT', body: JSON.stringify({ prices }) }),
};

export interface FinanceRecord {
  id: string;
  customerId: string;
  kind: 'quote' | 'invoice';
  status: 'draft' | 'sent' | 'paid' | 'void';
  lines: string;
  discountBps: number;
  totalCentavos: number;
  dueDate: string | null;
  paymentIntentId: string | null;
}

export const financeApi = {
  list: () => apiFetch<FinanceRecord[]>('/finance'),
  create: (body: CreateFinanceDocument) => apiFetch<FinanceRecord>('/finance', { method: 'POST', body: JSON.stringify(body) }),
  transition: (id: string, status: 'sent' | 'void' | 'paid') =>
    apiFetch<FinanceRecord>('/finance/' + id, { method: 'PATCH', body: JSON.stringify({ status }) }),
  testPayment: (id: string) => apiFetch<{ paymentIntentId: string }>('/finance/' + id + '/test-payment', { method: 'POST' }),
};

export const notificationsApi = {
  settings: () => apiFetch<{ telegramChatId: string | null }>('/notification-settings'),
  save: (telegramChatId: string) => apiFetch<{ ok: boolean }>('/notification-settings', {
    method: 'PUT', body: JSON.stringify({ telegramChatId }),
  }),
  jobs: () => apiFetch<{ key: string; kind: 'reminder' | 'overdue'; dueAt: string; state: string }[]>('/notification-settings/jobs'),
};

export const developerApi = {
  keys: () => apiFetch<{ id: string; name: string; revokedAt: string | null }[]>('/api-keys'),
  create: (name: string) => apiFetch<{ id: string; key: string }>('/api-keys', { method: 'POST', body: JSON.stringify({ name }) }),
  revoke: (id: string) => apiFetch<{ ok: boolean }>('/api-keys/' + id + '/revoke', { method: 'POST' }),
  webhook: (url: string) => apiFetch<{ secret: string }>('/api-keys/webhook', { method: 'PUT', body: JSON.stringify({ url }) }),
};

export const bookingsApi = {
  issueTracking: (id: string) => apiFetch<{ token: string }>(`/bookings/${id}/tracking`, { method: 'POST' }),
  list: () => apiFetch<BookingRecord[]>('/bookings'),
  create: (body: CreateBooking) =>
    apiFetch<BookingRecord>('/bookings', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: UpdateBooking) =>
    apiFetch<BookingRecord>(`/bookings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateStatus: (id: string, status: BookingStatus) =>
    apiFetch<BookingRecord>(`/bookings/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
};
