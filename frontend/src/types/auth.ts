export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  xp?: number;
  emailVerified: boolean;
  authProvider?: 'password' | 'google';
  role: 'user' | 'moderator' | 'admin';
  tier: number;
  status: 'active' | 'suspended' | 'banned';
  dailyCredits: number;
  dailyCap: number;
  purchasedCredits: number;
  statusReason?: string;
  suspendedUntil?: string;
  lastPurchaseId?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
  displayNameChangedAtMs?: number;
}

export type CreditLedgerType = 'spend' | 'purchase' | 'refill' | 'refund' | 'adjustment';
export type CreditWalletSource = 'daily' | 'purchased' | 'mixed' | 'system';

export interface CreditLedgerEntry {
  id: string;
  uid: string;
  type: CreditLedgerType;
  walletSource: CreditWalletSource;
  title: string;
  subtitle?: string;
  toolId?: string;
  amountDelta: number;
  dailyDelta?: number;
  purchasedDelta?: number;
  balanceAfterDaily?: number;
  balanceAfterPurchased?: number;
  referenceId?: string;
  note?: string;
  createdAtMs: number;
}

export interface ToolActivityRecord {
  id: string;
  uid: string;
  toolId: string;
  toolName: string;
  category: string;
  status: 'completed' | 'failed' | 'refunded';
  creditsUsed: number;
  walletSource: 'daily' | 'purchased' | 'mixed' | 'unlimited';
  xpEarned: number;
  summary?: string;
  createdAtMs: number;
}

export interface PurchaseRecord {
  id: string;
  uid: string;
  packageName: string;
  creditsAdded: number;
  amountIdr: number;
  paymentMethod: 'qris' | 'sociabuzz' | 'paypal' | 'admin_grant';
  status: 'paid' | 'pending' | 'expired' | 'failed';
  referenceCode?: string;
  transactionId?: string;
  invoiceId?: string;
  feeAmountIdr?: number;
  totalAmountIdr?: number;
  xpEarned?: number;
  expiresAtMs?: number;
  createdAtMs: number;
  paidAtMs?: number;
  reconciledAtMs?: number;
  reconciledBy?: string;
  providerStatus?: string;
}

export interface UserAnnouncement {
  id: string;
  uid: string;
  priority: 'gold' | 'info' | 'account';
  title: string;
  message: string;
  badgeLabel?: string;
  ctaLabel?: string;
  ctaHref?: string;
  read: boolean;
  createdAtMs: number;
}

export type AdminActionType =
  | 'CREDIT_GRANT'
  | 'CREDIT_DEDUCT'
  | 'DAILY_RESET'
  | 'XP_ADJUST'
  | 'STATUS_SUSPEND'
  | 'STATUS_RESTORE'
  | 'STATUS_BAN'
  | 'STATUS_UNBAN'
  | 'ROLE_UPDATE'
  | 'MOD_NOTE'
  | 'ADMIN_BOOTSTRAP'
  | 'PAYMENT_RECONCILE'
  | 'WEBHOOK_RETRY'
  | 'PRICING_PUBLISH'
  | 'RESET_CYCLE_RUN'
  | 'TOOL_CONFIG_UPDATE'
  | 'TOOL_RUN_REFUND'
  | 'ANNOUNCEMENT_PUBLISH'
  | 'CMS_PROJECT_SAVE'
  | 'CMS_MINI_SAVE'
  | 'CMS_CHANGELOG_SAVE'
  | 'TIER_CONFIG_UPDATE'
  | 'SYSTEM_SETTINGS_UPDATE';

export interface ModerationNote {
  id: string;
  uid: string;
  authorUid: string;
  authorName: string;
  authorRole: 'admin' | 'moderator';
  category: 'General' | 'Billing' | 'Abuse' | 'Verification';
  visibility: 'internal';
  text: string;
  createdAtMs: number;
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'moderator';
  action: AdminActionType;
  targetUid: string;
  targetLabel: string;
  summary: string;
  reason?: string;
  referenceId?: string;
  createdAtMs: number;
}

export interface AdminGateGrant {
  uid: string;
  role: 'admin' | 'moderator';
  verifiedAtMs: number;
  expiresAtMs: number;
}

export interface CreditPackageConfig {
  id: string;
  name: string;
  credits: number;
  bonusCredits: number;
  priceIdr: number;
  tagline: string;
  unitLabel: string;
  enabled: boolean;
  featured?: boolean;
  badge?: string;
}

export interface CustomPricingConfig {
  enabled: boolean;
  minCredits: number;
  maxCredits: number;
  step: number;
  rateIdrPerCredit: number;
}

export interface PricingConfigDocument {
  version: number;
  packages: CreditPackageConfig[];
  custom: CustomPricingConfig;
  xpPer1000Idr: number;
  updatedBy?: string;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export interface PricingVersionRecord {
  id: string;
  version: number;
  actorUid: string;
  actorName: string;
  summary: string;
  reason: string;
  config: PricingConfigDocument;
  createdAtMs: number;
}

export interface WebhookEventRecord {
  id: string;
  eventType: string;
  provider: 'buatqris';
  transactionId?: string;
  invoiceId?: string;
  signatureStatus: 'valid' | 'invalid' | 'missing' | 'skipped_sandbox';
  processingStatus:
    | 'processed'
    | 'ignored_duplicate'
    | 'ignored_sandbox'
    | 'failed'
    | 'pending_retry'
    | 'retried_ok';
  httpCode: number;
  attempts: number;
  idempotencyKey?: string;
  signatureFingerprint?: string;
  sanitizedPayloadJson: string;
  errorMessage?: string;
  receivedAtMs: number;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface WebhookMonitoringSettings {
  alertOnSignatureFailure: boolean;
  autoIgnoreSandbox: boolean;
  consecutiveFailThreshold: number;
  retentionDays: number;
}

export interface DailyResetCycleRecord {
  id: string;
  cycleDateWib: string;
  cohortId: string;
  cohortWindow: string;
  status: 'completed' | 'partial' | 'failed' | 'scheduled';
  eligibleAccounts: number;
  accountsRefilled: number;
  alreadyAtCap: number;
  guestsExcluded: number;
  failedAccounts: number;
  totalCreditsRestored: number;
  durationMs: number;
  executedByUid: string;
  executedByName: string;
  notes?: string;
  createdAtMs: number;
}

export interface DailyResetWindowConfig {
  resetHourWib: number;
  resetMinuteWib: number;
  cohortSpreadMinutes: number;
  cohortCount: number;
  autoExcludeGuests: boolean;
  autoExcludeUnlimited: boolean;
  maxBatchSize: number;
}

export type ToolAvailabilityStatus = 'AVAILABLE' | 'COMING_SOON' | 'MAINTENANCE';
export type ToolProcessingMode = 'Browser' | 'Server' | 'External';

export interface ToolCatalogEntry {
  slug: string;
  name: string;
  category: 'image' | 'document' | 'media' | 'developer';
  icon: string;
  description: string;
  processingNote: string;
  availability: ToolAvailabilityStatus;
  processingMode: ToolProcessingMode;
  workspaceType: string;
  creditCost: number;
  xpReward: number;
}

export interface ToolCatalogConfigDocument {
  version: number;
  tools: ToolCatalogEntry[];
  updatedBy?: string;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export type AnnouncementSeverity = 'info' | 'success' | 'warning' | 'critical';
export type AnnouncementAudience =
  | 'public_and_registered'
  | 'all_registered'
  | 'tier_range'
  | 'specific_user';
export type CmsPublishState = 'Draft' | 'Published' | 'Archived';

export interface StudioAnnouncementRecord {
  id: string;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  priority: 'gold' | 'info' | 'account';
  audience: AnnouncementAudience;
  tierMin?: number;
  tierMax?: number;
  targetUid?: string;
  badgeLabel?: string;
  ctaLabel?: string;
  ctaHref?: string;
  publishState: CmsPublishState;
  deliveryCount: number;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
  updatedAtMs: number;
  publishedAtMs?: number;
}

export interface DocsCmsCustomNote {
  id: string;
  sectionId: string;
  label: string;
  content: string;
}

export interface DocsCmsConfigDocument {
  version: number;
  introBannerNote: string;
  processingNotice: string;
  supportNote: string;
  customNotes: DocsCmsCustomNote[];
  updatedBy?: string;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export interface TierConfigItem {
  level: number;
  name: string;
  minXp: number;
  dailyCap: number;
  accentHex: string;
  accentLabel: string;
  badgeStyle: 'Minimal Outline' | 'Tinted Pill' | 'Editorial Mono';
}

export interface XpEarningRule {
  id: string;
  label: string;
  description: string;
  xpAmount: number;
  unit: string;
  enabled: boolean;
}

export interface TiersConfigDocument {
  version: number;
  tiers: TierConfigItem[];
  xpRules: XpEarningRule[];
  updatedBy?: string;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export interface SystemSettingsData {
  studioName: string;
  studioTagline: string;
  supportEmail: string;
  timezone: string;
  displayTimezone: string;
  guestStarterCredits: number;
  displayNameCooldownDays: number;
  otpCooldownMinutes: number;
  otpExpiryMinutes: number;
  maxOtpAttempts: number;
  dailyResetHourWib: number;
  dailyResetMinuteWib: number;
  registrationEnabled: boolean;
  requireVerifiedEmailForTools: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  refundWindowHours: number;
  auditRetentionDays: number;
  sandboxOrdersExcluded: boolean;
  enforceStrictAscendingTiers: boolean;
}

export interface SystemSettingsDocument {
  version: number;
  settings: SystemSettingsData;
  updatedBy?: string;
  updatedByUid?: string;
  updatedAtMs?: number;
}

export interface SystemIntegrationStatus {
  buatQrisConfigured: boolean;
  webhookSecretConfigured: boolean;
  emailWebhookConfigured: boolean;
  imageKitConfigured?: boolean;
  providerMode: 'buatqris' | 'preview';
  otpCooldownMinutes: number;
  serverTimeIso: string;
  nodeVersion: string;
}

