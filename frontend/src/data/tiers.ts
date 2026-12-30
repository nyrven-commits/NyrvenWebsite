export interface RankTierDefinition {
  level: number;
  name: string;
  minXp: number;
  dailyCap: number;
  icon: string;
  textCls: string;
  borderCls: string;
  bgCls: string;
  barCls: string;
}

export const PUBLIC_TIERS: RankTierDefinition[] = [
  {
    level: 1,
    name: 'Starter',
    minXp: 0,
    dailyCap: 1000,
    icon: 'bolt',
    textCls: 'text-light-text-secondary dark:text-dark-text-secondary',
    borderCls: 'border-light-border-strong dark:border-dark-border-strong',
    bgCls: 'bg-light-surface-raised dark:bg-dark-surface-raised',
    barCls: 'bg-light-text-muted dark:bg-dark-text-muted',
  },
  {
    level: 2,
    name: 'Explorer',
    minXp: 100,
    dailyCap: 1100,
    icon: 'explore',
    textCls: 'text-accent-cyan',
    borderCls: 'border-accent-cyan/40',
    bgCls: 'bg-accent-cyan/10',
    barCls: 'bg-accent-cyan',
  },
  {
    level: 3,
    name: 'Builder',
    minXp: 300,
    dailyCap: 1250,
    icon: 'construction',
    textCls: 'text-spectral-blue',
    borderCls: 'border-spectral-blue/40',
    bgCls: 'bg-spectral-blue/10',
    barCls: 'bg-spectral-blue',
  },
  {
    level: 4,
    name: 'Maker',
    minXp: 700,
    dailyCap: 1500,
    icon: 'handyman',
    textCls: 'text-accent-cyan',
    borderCls: 'border-accent-cyan/60',
    bgCls: 'bg-accent-cyan/15',
    barCls: 'bg-accent-cyan',
  },
  {
    level: 5,
    name: 'Developer',
    minXp: 1500,
    dailyCap: 1800,
    icon: 'code',
    textCls: 'text-success',
    borderCls: 'border-success/50',
    bgCls: 'bg-success/10',
    barCls: 'bg-success',
  },
  {
    level: 6,
    name: 'Engineer',
    minXp: 3000,
    dailyCap: 2200,
    icon: 'memory',
    textCls: 'text-accent-purple',
    borderCls: 'border-accent-purple/50',
    bgCls: 'bg-accent-purple/10',
    barCls: 'bg-accent-purple',
  },
  {
    level: 7,
    name: 'Architect',
    minXp: 5500,
    dailyCap: 2700,
    icon: 'architecture',
    textCls: 'text-spectral-purple',
    borderCls: 'border-spectral-purple/50',
    bgCls: 'bg-spectral-purple/10',
    barCls: 'bg-spectral-purple',
  },
  {
    level: 8,
    name: 'Innovator',
    minXp: 9000,
    dailyCap: 3300,
    icon: 'auto_awesome',
    textCls: 'text-accent-magenta',
    borderCls: 'border-accent-magenta/50',
    bgCls: 'bg-accent-magenta/10',
    barCls: 'bg-accent-magenta',
  },
  {
    level: 9,
    name: 'Pioneer',
    minXp: 15000,
    dailyCap: 4000,
    icon: 'workspace_premium',
    textCls: 'text-warning',
    borderCls: 'border-warning/60',
    bgCls: 'bg-warning/15',
    barCls: 'bg-warning',
  },
];

export const GUEST_STARTER_CREDITS = 500;
export const DISPLAY_NAME_COOLDOWN_DAYS = 14;
export const DISPLAY_NAME_COOLDOWN_MS = DISPLAY_NAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export function getTierByLevel(level: number): RankTierDefinition {
  const clamped = Math.max(1, Math.min(9, Math.floor(level || 1)));
  return PUBLIC_TIERS[clamped - 1] ?? PUBLIC_TIERS[0];
}

export function getNextTierByLevel(level: number): RankTierDefinition | null {
  const clamped = Math.max(1, Math.min(9, Math.floor(level || 1)));
  return PUBLIC_TIERS[clamped] ?? null;
}

export function getTierForXp(xp: number): RankTierDefinition {
  let matched = PUBLIC_TIERS[0];
  for (const tier of PUBLIC_TIERS) {
    if (xp >= tier.minXp) {
      matched = tier;
    }
  }
  return matched;
}

export function formatWibDateTime(dateInput: Date | number): string {
  const date = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${pick('day')} ${pick('month')} ${pick('year')}, ${pick('hour')}:${pick('minute')} WIB`;
}

export function formatWibFullDateTime(dateInput: Date | number): string {
  const date = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${pick('month')} ${pick('day')}, ${pick('year')} at ${pick('hour')}:${pick('minute')} WIB`;
}

export function getSecondsUntilNextWibReset(nowMs = Date.now()): number {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(nowMs + wibOffsetMs);
  const targetWib = new Date(wibNow);
  targetWib.setUTCHours(7, 0, 0, 0);
  if (wibNow.getTime() >= targetWib.getTime()) {
    targetWib.setUTCDate(targetWib.getUTCDate() + 1);
  }
  return Math.max(1, Math.floor((targetWib.getTime() - wibNow.getTime()) / 1000));
}

export function formatCountdownHms(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function formatCountdownHm(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}
