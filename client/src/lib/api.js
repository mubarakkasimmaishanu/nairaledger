const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken() {
  return localStorage.getItem('nairaledger_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('nairaledger_token', token);
  } else {
    localStorage.removeItem('nairaledger_token');
  }
}

export function createIdempotencyKey(prefix = 'idem') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatCurrency(amount, currency = 'NGN') {
  const num = Number(amount || 0);
  if (currency === 'NGN') {
    return `₦${num.toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
  }).format(num);
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function apiRequest(endpoint, { method = 'GET', body, idempotencyKey } = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['X-Idempotency-Key'] = idempotencyKey;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const errMessage =
      payload?.error?.message || `Request failed with status ${response.status}`;
    const err = new Error(errMessage);
    err.status = response.status;
    err.code = payload?.error?.code;
    err.details = payload?.error?.details;
    throw err;
  }

  return payload;
}
