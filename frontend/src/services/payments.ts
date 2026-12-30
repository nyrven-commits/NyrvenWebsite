import { auth } from '@/lib/firebase';

export type PaymentOrderStatus = 'pending' | 'paid' | 'expired' | 'failed';
export type PaymentProviderMode = 'buatqris' | 'preview';

export interface QrisOrderDto {
  orderId: string;
  transactionId: string;
  invoiceId: string;
  packageId: string;
  packageName: string;
  credits: number;
  bonusCredits: number;
  baseAmountIdr: number;
  feeAmountIdr: number;
  totalAmountIdr: number;
  xpEarned: number;
  qrUrl: string | null;
  qrisImage: string | null;
  qrisString: string | null;
  paymentUrl: string | null;
  status: PaymentOrderStatus;
  providerMode: PaymentProviderMode;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
}

export class PaymentApiError extends Error {
  code: string;
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, code: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = 'PaymentApiError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function getBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new PaymentApiError('Please sign in to continue with payment.', 'UNAUTHORIZED', 401);
  }
  return user.getIdToken();
}

export async function createQrisOrder(input: {
  packageId: string;
  credits?: number;
}): Promise<QrisOrderDto> {
  const token = await getBearerToken();
  let res: Response;
  try {
    res = await fetch('/api/payments/create-qris', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });
  } catch {
    throw new PaymentApiError(
      'Unable to reach payment gateway right now. Check your network and try again.',
      'NETWORK_ERROR',
      0
    );
  }

  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    order?: QrisOrderDto;
    retryAfterSeconds?: number;
    error?: { code?: string; message?: string };
  };

  if (!res.ok || !body.ok || !body.order) {
    throw new PaymentApiError(
      body.error?.message || 'Unable to generate QRIS invoice.',
      body.error?.code || 'PAYMENT_CREATE_FAILED',
      res.status,
      body.retryAfterSeconds
    );
  }

  return body.order;
}

export async function checkQrisStatus(
  txId: string,
  options?: { passive?: boolean }
): Promise<{ order: QrisOrderDto; retryAfterSeconds: number }> {
  const token = await getBearerToken();
  const suffix = options?.passive ? '?passive=1' : '';
  let res: Response;
  try {
    res = await fetch(`/api/payments/status/${encodeURIComponent(txId)}${suffix}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new PaymentApiError(
      'Network interruption while verifying payment status. Please try again.',
      'NETWORK_ERROR',
      0
    );
  }

  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    order?: QrisOrderDto;
    retryAfterSeconds?: number;
    error?: { code?: string; message?: string };
  };

  if (!res.ok || !body.ok || !body.order) {
    throw new PaymentApiError(
      body.error?.message || 'Could not verify payment status.',
      body.error?.code || 'PAYMENT_CHECK_FAILED',
      res.status,
      body.retryAfterSeconds
    );
  }

  return {
    order: body.order,
    retryAfterSeconds: typeof body.retryAfterSeconds === 'number' ? body.retryAfterSeconds : 0,
  };
}

export async function cancelQrisOrder(txId: string): Promise<QrisOrderDto> {
  const token = await getBearerToken();
  let res: Response;
  try {
    res = await fetch(`/api/payments/cancel/${encodeURIComponent(txId)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new PaymentApiError(
      'Unable to reach server while cancelling order.',
      'NETWORK_ERROR',
      0
    );
  }

  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    order?: QrisOrderDto;
    error?: { code?: string; message?: string };
  };

  if (!res.ok || !body.ok || !body.order) {
    throw new PaymentApiError(
      body.error?.message || 'Unable to cancel order.',
      body.error?.code || 'CANCEL_FAILED',
      res.status
    );
  }

  return body.order;
}
