export interface CreditPackage {
  id: 'starter' | 'basic' | 'plus' | 'pro';
  name: string;
  credits: number;
  bonusCredits: number;
  priceIdr: number;
  tagline: string;
  unitLabel: string;
  featured?: boolean;
  badge?: string;
}

export const CREDIT_PACKAGES: CreditPackage[] = [
  {
    id: 'starter',
    name: 'Starter Pack',
    credits: 500,
    bonusCredits: 0,
    priceIdr: 2500,
    tagline: 'Quick single-session reserve for occasional runs.',
    unitLabel: 'Rp5.00 / credit',
  },
  {
    id: 'basic',
    name: 'Basic Pack',
    credits: 1000,
    bonusCredits: 0,
    priceIdr: 5000,
    tagline: 'Steady everyday backup when daily allowance dips.',
    unitLabel: 'Rp5.00 / credit',
  },
  {
    id: 'plus',
    name: 'Plus Pack',
    credits: 5500,
    bonusCredits: 500,
    priceIdr: 25000,
    tagline: 'Includes +500 bonus permanent credits.',
    unitLabel: '~Rp4.55 / credit',
    featured: true,
    badge: 'POPULAR',
  },
  {
    id: 'pro',
    name: 'Pro Pack',
    credits: 10000,
    bonusCredits: 1000,
    priceIdr: 45000,
    tagline: '10% effective discount for heavy batch workflows.',
    unitLabel: 'Rp4.50 / credit',
    badge: 'BEST VALUE',
  },
];

export const CUSTOM_CREDIT_MIN = 500;
export const CUSTOM_CREDIT_MAX = 200000;
export const CUSTOM_CREDIT_STEP = 100;
export const CUSTOM_CREDIT_RATE_IDR = 5;

export function getCreditPackageById(id: string | null | undefined): CreditPackage | undefined {
  return CREDIT_PACKAGES.find((pkg) => pkg.id === id);
}

export function clampCustomCredits(value: number): number {
  if (!Number.isFinite(value)) return CUSTOM_CREDIT_MIN;
  const clamped = Math.min(CUSTOM_CREDIT_MAX, Math.max(CUSTOM_CREDIT_MIN, Math.round(value)));
  return clamped;
}

export function computeCustomPriceIdr(credits: number): number {
  return clampCustomCredits(credits) * CUSTOM_CREDIT_RATE_IDR;
}

export function computePurchaseXp(amountIdr: number): number {
  return Math.max(0, Math.floor(amountIdr / 1000));
}

export function formatIdr(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}
