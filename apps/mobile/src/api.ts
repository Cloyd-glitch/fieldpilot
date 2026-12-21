import type { BookingStatus, Role, UploadSignatureInput } from '@fieldpilot/shared';

export interface MobileSession {
  token: string;
  user: { id: string; email: string };
  business: { id: string; name: string; timezone: string };
  role: Role;
}

export interface RemoteBooking {
  id: string;
  businessId: string;
  customerId: string;
  technicianId: string | null;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  version: number;
  customerName?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
}

export interface RemoteAttachment {
  id: string;
  kind: 'photo' | 'signature';
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
}

export class NetworkError extends Error {
  constructor(message = 'Network unavailable') {
    super(message);
    this.name = 'NetworkError';
  }
}

export class UnauthorizedError extends Error {
  constructor(message = 'Session expired') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Booking not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class VersionConflictError extends Error {
  constructor(
    message: string,
    public readonly current: RemoteBooking,
  ) {
    super(message);
    this.name = 'VersionConflictError';
  }
}

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export function getApiBaseUrl(): string {
  const configured =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_API_URL : undefined;
  return (configured && configured.trim()) || 'http://10.0.2.2:3001';
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body && !(init.body instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new NetworkError();
  }

  const text = await res.text().catch(() => '');
  let body: Record<string, unknown> | null = null;
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = null;
    }
  }

  const message =
    typeof body?.message === 'string'
      ? body.message
      : Array.isArray(body?.message)
        ? body.message.join(', ')
        : `HTTP ${res.status}`;

  if (res.status === 401) throw new UnauthorizedError(message);
  if (res.status === 404) throw new NotFoundError(message);
  if (res.status === 409 && body?.current) {
    throw new VersionConflictError(message, body.current as RemoteBooking);
  }
  if (!res.ok) {
    throw new ApiRequestError(res.status, message);
  }

  return (body ?? {}) as T;
}

export const mobileApi = {
  shareLocation: (token: string, id: string, location: { latitude: number; longitude: number }) =>
    requestJson<{ ok: boolean }>(`/bookings/${id}/location`, {
      method: 'POST', body: JSON.stringify(location),
    }, token),
  clearLocation: (token: string, id: string) =>
    requestJson<{ ok: boolean }>(`/bookings/${id}/location`, { method: 'DELETE' }, token),
  login: (email: string, password: string, businessId?: string) =>
    requestJson<MobileSession>('/auth/login', {
      method: 'POST',
      headers: { 'X-FieldPilot-Client': 'mobile' },
      body: JSON.stringify({ email, password, businessId }),
    }),

  me: (token: string) =>
    requestJson<Omit<MobileSession, 'token'>>('/auth/me', { method: 'GET' }, token),

  logout: (token: string) =>
    requestJson<{ ok: boolean }>('/auth/logout', { method: 'POST' }, token),

  listBookings: (token: string) =>
    requestJson<RemoteBooking[]>('/bookings', { method: 'GET' }, token),

  getBooking: (token: string, id: string) =>
    requestJson<RemoteBooking & { attachments: RemoteAttachment[] }>(
      `/bookings/${id}`,
      { method: 'GET' },
      token,
    ),

  replayStatus: (
    token: string,
    bookingId: string,
    mutationId: string,
    baseVersion: number,
    status: 'en_route' | 'in_progress' | 'done',
  ) =>
    requestJson<RemoteBooking & { idempotentReplay?: boolean }>(
      `/bookings/${bookingId}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status, mutationId, baseVersion }),
      },
      token,
    ),

  uploadPhoto: async (
    token: string,
    bookingId: string,
    mutationId: string,
    localUri: string,
    mimeType: string,
  ) => {
    const form = new FormData();
    form.append('mutationId', mutationId);
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    form.append('file', {
      uri: localUri,
      name: `job-photo.${ext}`,
      type: mimeType,
    } as unknown as Blob);

    return requestJson<{ id: string; url: string; idempotentReplay?: boolean }>(
      `/bookings/${bookingId}/photos`,
      { method: 'POST', body: form },
      token,
    );
  },

  uploadSignature: (
    token: string,
    bookingId: string,
    payload: UploadSignatureInput,
  ) =>
    requestJson<{ id: string; url: string; idempotentReplay?: boolean }>(
      `/bookings/${bookingId}/signatures`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),
};
