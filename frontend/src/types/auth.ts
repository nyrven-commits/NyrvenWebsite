export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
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
}
