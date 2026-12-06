import type {
  AdminMinorAccountItem,
  AdminReportItem,
  PlatformCertificatesSummary,
  ProductionHealthStatus,
  SupportTicketItem,
  SupportTicketStatus,
  UserPublic,
  WithdrawalRequestItem,
} from '../types';

const TOKEN_STORAGE_KEY = 'viroklipz_admin_token';
const API_URL_STORAGE_KEY = 'viroklipz_admin_api_url';

const DEFAULT_API_BASE = (
  import.meta.env.VITE_VIROKLIPZ_API_URL ||
  'https://ais-pre-ph5rm5suvs4k4wdjlinanx-284207941564.us-west2.run.app'
).replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // ignore storage access issues
  }
  return DEFAULT_API_BASE;
}

export function setApiBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '');
  try {
    if (normalized) {
      localStorage.setItem(API_URL_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(API_URL_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return normalized || DEFAULT_API_BASE;
}

export function getAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'ViroKlipz');
  const token = getAdminToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Error de servidor (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export function buildAdminWsUrl(): string {
  const base = getApiBaseUrl();
  const url = new URL(base);
  const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${url.host}/ws`;
}

export const adminApi = {
  login: async (email: string, password: string) => {
    const res = await request<{ user: UserPublic; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) setAdminToken(res.token);
    return res;
  },

  me: () => request<{ user: UserPublic | null }>('/api/auth/me'),

  getAdminStatus: () =>
    request<{
      isAdmin: boolean;
      hasPasscodeConfigured: boolean;
      bootstrapAvailable: boolean;
    }>('/api/admin/status'),

  bootstrapAdmin: (passcode: string) =>
    request<{ ok: boolean; user: UserPublic }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  unlockAdmin: (passcode: string) =>
    request<{ ok: boolean; user: UserPublic }>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getOverview: () =>
    request<{
      reports: AdminReportItem[];
      minors: AdminMinorAccountItem[];
      withdrawals: WithdrawalRequestItem[];
      supportTickets: SupportTicketItem[];
      productionHealth: ProductionHealthStatus;
    }>('/api/admin/overview'),

  getCertificates: () =>
    request<PlatformCertificatesSummary>('/api/security/certificates'),

  resolveReport: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/reports/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
    }),

  endStream: (streamId: string) =>
    request<{ ok: boolean }>(`/api/admin/streams/${encodeURIComponent(streamId)}/end`, {
      method: 'POST',
    }),

  suspendUser: (userId: string, suspended: boolean) =>
    request<{ ok: boolean; isSuspended: boolean }>(
      `/api/admin/users/${encodeURIComponent(userId)}/suspend`,
      {
        method: 'POST',
        body: JSON.stringify({ suspended }),
      }
    ),

  verifyMinor: (userId: string, verified: boolean) =>
    request<{ ok: boolean; guardianVerified: boolean }>(
      `/api/admin/minors/${encodeURIComponent(userId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ verified }),
      }
    ),

  resolveWithdrawal: (id: string, action: 'paid' | 'reject', note?: string) =>
    request<{ ok: boolean; withdrawal: WithdrawalRequestItem }>(
      `/api/admin/withdrawals/${encodeURIComponent(id)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({ action, note }),
      }
    ),

  replySupport: (id: string, message: string, close = false) =>
    request<{ ok: boolean; ticket: SupportTicketItem }>(
      `/api/admin/support/${encodeURIComponent(id)}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ message, close }),
      }
    ),

  updateSupportStatus: (id: string, status: SupportTicketStatus) =>
    request<{ ok: boolean; ticket: SupportTicketItem }>(
      `/api/admin/support/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),
};
