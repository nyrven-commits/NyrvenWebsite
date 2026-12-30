export type ThemeMode = 'dark' | 'light';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs?: number;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
}

export interface ApiErrorPayload {
  ok?: false;
  error?: string | ApiErrorDetail;
  code?: string;
  message?: string;
  requestId?: string;
}

export interface ApiHealthResponse {
  ok: true;
  service: string;
  env: string;
  timestamp: string;
}
