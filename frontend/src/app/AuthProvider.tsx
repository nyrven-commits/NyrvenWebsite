import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '@/lib/firebase';
import { DISPLAY_NAME_COOLDOWN_MS, getTierForXp } from '@/data/tiers';
import { OWNER_ADMIN_EMAIL } from '@/services/admin';
import type { QrisOrderDto } from '@/services/payments';
import { mergeAuthoritativeWallet } from '@/utils/walletSync';
import type {
  AuthUser,
  CreditLedgerEntry,
  PurchaseRecord,
  ToolActivityRecord,
  UserAnnouncement,
} from '@/types/auth';

const COOLDOWN_SECONDS = 1200; // Strict 20-minute cooldown (1200s)
const VERIFY_COOLDOWN_KEY = 'nyrven_verify_cooldown_expiry';
const RECOVERY_COOLDOWN_KEY = 'nyrven_recovery_cooldown_expiry';

export interface AuthSendResult {
  delivery?: string;
  maskedEmail?: string;
  expiresAt?: string | null;
  retryAfterSeconds?: number;
  message?: string;
}

export interface UpdateUserProfileInput {
  displayName?: string;
  bio?: string;
  photoURL?: string; // '' clears avatar; data URL / HTTPS URL <= 65536 chars sets it
}

export interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: AuthUser | null;
  authLoading: boolean;
  verifyCooldownSeconds: number;
  recoveryCooldownSeconds: number;
  otpExpiresAt: number | null;
  ledger: CreditLedgerEntry[];
  activities: ToolActivityRecord[];
  purchases: PurchaseRecord[];
  announcements: UserAnnouncement[];
  accountDataLoading: boolean;
  accountDataError: string | null;
  reloadAccountData: () => Promise<void>;
  markAnnouncementRead: (announcementId: string) => Promise<void>;
  updateUserProfile: (input: UpdateUserProfileInput) => Promise<AuthUser>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  createPendingPurchase: (order: QrisOrderDto) => Promise<PurchaseRecord>;
  updatePendingPurchaseStatus: (purchaseId: string, status: 'expired' | 'failed') => Promise<void>;
  settleVerifiedPurchase: (order: QrisOrderDto) => Promise<{
    alreadySettled: boolean;
    creditsAdded: number;
    xpEarned: number;
    newPurchasedCredits: number;
    newXp: number;
    newTier: number;
  }>;
  signIn: (email: string, pass: string, rememberMe?: boolean) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<AuthSendResult>;
  signInWithGoogle: () => Promise<void>;
  syncOtpStatus: () => Promise<void>;
  sendVerificationCode: () => Promise<AuthSendResult>;
  verifyOtpCode: (otp: string) => Promise<boolean>;
  checkFirebaseLinkVerified: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<AuthSendResult>;
  confirmReset: (code: string, newPass: string) => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  const visible = local.slice(0, 2);
  const maskedLen = Math.min(4, Math.max(2, local.length - 2));
  return `${visible}${'*'.repeat(maskedLen)}@${domain}`;
}

export function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeDisplayName(rawName: string | null | undefined, email: string): string {
  const trimmed = (rawName || '').trim().slice(0, 80);
  if (trimmed.length >= 2) return trimmed;
  const local = (email.split('@')[0] || '').trim().slice(0, 80);
  if (local.length >= 2) return local;
  return 'Studio Member';
}

function sanitizePhotoUrl(rawUrl: string | null | undefined): string | undefined {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 65536) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function toMillis(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'seconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    const sec = (value as { seconds: number; nanoseconds?: number }).seconds;
    const ns = (value as { seconds: number; nanoseconds?: number }).nanoseconds ?? 0;
    return sec * 1000 + Math.floor(ns / 1_000_000);
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function mapFirebaseAuthError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code || '';
    switch (code) {
      case 'auth/operation-not-allowed':
        return new Error(
          'Email/password authentication is not enabled in Firebase Authentication yet. Please enable it in Firebase Console or sign in with Google.'
        );
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new Error('Invalid email or password. Please check your credentials and try again.');
      case 'auth/email-already-in-use':
        return new Error('An account with this email address already exists. Try signing in instead.');
      case 'auth/weak-password':
        return new Error('Password is too weak. Please choose at least 8 characters.');
      case 'auth/invalid-email':
        return new Error('Please enter a valid email address.');
      case 'auth/too-many-requests':
        return new Error('Too many requests. Please wait a while before trying again.');
      case 'auth/requires-recent-login':
        return new Error('For security, please sign out and sign in again before changing your password.');
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return new Error('Google sign-in popup was closed before completing authentication.');
      case 'auth/expired-action-code':
        return new Error('This recovery token has expired. Please request a new reset link.');
      case 'auth/invalid-action-code':
        return new Error('This recovery token is invalid or has already been used.');
      case 'auth/user-disabled':
        return new Error('This account has been disabled.');
      default:
        return error;
    }
  }
  return new Error(fallbackMessage);
}

function readCooldownFromStorage(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const targetMs = Number(raw);
    if (!Number.isFinite(targetMs)) {
      localStorage.removeItem(key);
      return 0;
    }
    const remaining = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
    if (remaining <= 0) {
      localStorage.removeItem(key);
      return 0;
    }
    return remaining;
  } catch {
    return 0;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [verifyCooldownSeconds, setVerifyCooldownSeconds] = useState<number>(() =>
    readCooldownFromStorage(VERIFY_COOLDOWN_KEY)
  );
  const [recoveryCooldownSeconds, setRecoveryCooldownSeconds] = useState<number>(() =>
    readCooldownFromStorage(RECOVERY_COOLDOWN_KEY)
  );
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);

  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [activities, setActivities] = useState<ToolActivityRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [announcements, setAnnouncements] = useState<UserAnnouncement[]>([]);
  const [accountDataLoading, setAccountDataLoading] = useState(false);
  const [accountDataError, setAccountDataError] = useState<string | null>(null);

  const verifyTimerRef = useRef<number | null>(null);
  const recoveryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (verifyCooldownSeconds <= 0) return undefined;
    verifyTimerRef.current = window.setInterval(() => {
      setVerifyCooldownSeconds((prev) => {
        if (prev <= 1) {
          try {
            localStorage.removeItem(VERIFY_COOLDOWN_KEY);
          } catch {
            // ignore storage errors
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (verifyTimerRef.current !== null) clearInterval(verifyTimerRef.current);
    };
  }, [verifyCooldownSeconds]);

  useEffect(() => {
    if (recoveryCooldownSeconds <= 0) return undefined;
    recoveryTimerRef.current = window.setInterval(() => {
      setRecoveryCooldownSeconds((prev) => {
        if (prev <= 1) {
          try {
            localStorage.removeItem(RECOVERY_COOLDOWN_KEY);
          } catch {
            // ignore storage errors
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (recoveryTimerRef.current !== null) clearInterval(recoveryTimerRef.current);
    };
  }, [recoveryCooldownSeconds]);

  const setCooldownSeconds = useCallback((key: string, setter: (s: number) => void, seconds: number) => {
    const safeSeconds = Math.max(0, Math.ceil(seconds));
    if (safeSeconds <= 0) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
      setter(0);
      return;
    }
    try {
      localStorage.setItem(key, String(Date.now() + safeSeconds * 1000));
    } catch {
      // ignore
    }
    setter(safeSeconds);
  }, []);

  const ensureRuleCompliantProfile = useCallback(
    async (
      fbUser: FirebaseUser,
      provider: 'password' | 'google',
      overrideDisplayName?: string
    ): Promise<AuthUser> => {
      const userDocRef = doc(db, 'users', fbUser.uid);
      const userSnap = await getDoc(userDocRef);

      if (userSnap.exists()) {
        const raw = userSnap.data() as Record<string, unknown>;
        const data = raw as unknown as AuthUser;
        if (data.status === 'banned' || data.status === 'suspended') {
          await firebaseSignOut(auth);
          throw new Error(
            `Account is ${data.status}${data.statusReason ? `: ${data.statusReason}` : '. Access restricted.'}`
          );
        }

        const isVerifiedOwnerEmail =
          fbUser.email?.toLowerCase() === OWNER_ADMIN_EMAIL && fbUser.emailVerified;

        const updates: Record<string, unknown> = {
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (fbUser.emailVerified && !data.emailVerified) {
          updates.emailVerified = true;
        }
        if (isVerifiedOwnerEmail && data.role !== 'admin') {
          updates.role = 'admin';
          updates.tier = 10;
          updates.dailyCap = 1000;
        }
        await updateDoc(userDocRef, updates).catch(() => {});

        return {
          ...data,
          role: isVerifiedOwnerEmail ? 'admin' : data.role,
          tier: isVerifiedOwnerEmail ? 10 : data.tier,
          dailyCap: isVerifiedOwnerEmail ? 1000 : data.dailyCap,
          bio: typeof raw.bio === 'string' ? raw.bio : '',
          xp: typeof raw.xp === 'number' ? raw.xp : 0,
          photoURL: sanitizePhotoUrl(typeof raw.photoURL === 'string' ? raw.photoURL : undefined),
          emailVerified: Boolean(data.emailVerified || fbUser.emailVerified),
          createdAtMs: toMillis(raw.createdAt),
          updatedAtMs: toMillis(raw.updatedAt),
          displayNameChangedAtMs: toMillis(raw.displayNameChangedAt),
        };
      }

      const email = fbUser.email || '';
      const displayName = normalizeDisplayName(overrideDisplayName ?? fbUser.displayName, email);
      const photoURL = sanitizePhotoUrl(fbUser.photoURL);
      const nowMs = Date.now();

      const isVerifiedOwnerOnCreate =
        email.toLowerCase() === OWNER_ADMIN_EMAIL && fbUser.emailVerified;

      const newProfile: AuthUser = {
        uid: fbUser.uid,
        email,
        displayName,
        bio: '',
        ...(photoURL ? { photoURL } : {}),
        emailVerified: fbUser.emailVerified,
        authProvider: provider,
        role: isVerifiedOwnerOnCreate ? 'admin' : 'user',
        tier: isVerifiedOwnerOnCreate ? 10 : 1,
        xp: 0,
        status: 'active',
        dailyCredits: 1000,
        dailyCap: 1000,
        purchasedCredits: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      const firestorePayload: Record<string, unknown> = {
        uid: newProfile.uid,
        email: newProfile.email,
        displayName: newProfile.displayName,
        emailVerified: newProfile.emailVerified,
        authProvider: newProfile.authProvider,
        role: newProfile.role,
        tier: newProfile.tier,
        xp: 0,
        status: newProfile.status,
        dailyCredits: newProfile.dailyCredits,
        dailyCap: newProfile.dailyCap,
        purchasedCredits: newProfile.purchasedCredits,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      if (photoURL) firestorePayload.photoURL = photoURL;

      await setDoc(userDocRef, firestorePayload);

      return newProfile;
    },
    []
  );

  const loadAccountSubcollections = useCallback(async (uid: string) => {
    setAccountDataLoading(true);
    setAccountDataError(null);

    const fetchSubcollection = async <T extends { createdAtMs: number }>(
      subName: string,
      mapDoc: (id: string, data: Record<string, unknown>) => T
    ): Promise<T[]> => {
      const path = `users/${uid}/${subName}`;
      try {
        const q = query(collection(db, 'users', uid, subName), where('uid', '==', uid), limit(50));
        const snap = await getDocs(q);
        const rows = snap.docs.map((d) => mapDoc(d.id, d.data() as Record<string, unknown>));
        rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
        return rows;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          setAccountDataError(
            wrapped instanceof Error ? wrapped.message : `Unable to load ${subName}`
          );
        }
        return [];
      }
    };

    try {
      const [nextLedger, nextActivities, nextPurchases, nextAnnouncements] = await Promise.all([
        fetchSubcollection<CreditLedgerEntry>('credit_ledger', (id, d) => ({
          id: typeof d.id === 'string' ? d.id : id,
          uid: typeof d.uid === 'string' ? d.uid : uid,
          type: (d.type as CreditLedgerEntry['type']) || 'spend',
          walletSource: (d.walletSource as CreditLedgerEntry['walletSource']) || 'daily',
          title: typeof d.title === 'string' ? d.title : 'Credit Transaction',
          subtitle: typeof d.subtitle === 'string' ? d.subtitle : undefined,
          toolId: typeof d.toolId === 'string' ? d.toolId : undefined,
          amountDelta: typeof d.amountDelta === 'number' ? d.amountDelta : 0,
          dailyDelta: typeof d.dailyDelta === 'number' ? d.dailyDelta : undefined,
          purchasedDelta: typeof d.purchasedDelta === 'number' ? d.purchasedDelta : undefined,
          balanceAfterDaily: typeof d.balanceAfterDaily === 'number' ? d.balanceAfterDaily : undefined,
          balanceAfterPurchased:
            typeof d.balanceAfterPurchased === 'number' ? d.balanceAfterPurchased : undefined,
          referenceId: typeof d.referenceId === 'string' ? d.referenceId : undefined,
          note: typeof d.note === 'string' ? d.note : undefined,
          createdAtMs: toMillis(d.createdAt) ?? Date.now(),
        })),
        fetchSubcollection<ToolActivityRecord>('tool_activity', (id, d) => ({
          id: typeof d.id === 'string' ? d.id : id,
          uid: typeof d.uid === 'string' ? d.uid : uid,
          toolId: typeof d.toolId === 'string' ? d.toolId : id,
          toolName: typeof d.toolName === 'string' ? d.toolName : 'Studio Tool',
          category: typeof d.category === 'string' ? d.category : 'Utility',
          status: (d.status as ToolActivityRecord['status']) || 'completed',
          creditsUsed: typeof d.creditsUsed === 'number' ? d.creditsUsed : 0,
          walletSource: (d.walletSource as ToolActivityRecord['walletSource']) || 'daily',
          xpEarned: typeof d.xpEarned === 'number' ? d.xpEarned : 0,
          summary: typeof d.summary === 'string' ? d.summary : undefined,
          createdAtMs: toMillis(d.createdAt) ?? Date.now(),
        })),
        fetchSubcollection<PurchaseRecord>('purchases', (id, d) => ({
          id: typeof d.id === 'string' ? d.id : id,
          uid: typeof d.uid === 'string' ? d.uid : uid,
          packageName: typeof d.packageName === 'string' ? d.packageName : 'Credit Pack',
          creditsAdded: typeof d.creditsAdded === 'number' ? d.creditsAdded : 0,
          amountIdr: typeof d.amountIdr === 'number' ? d.amountIdr : 0,
          paymentMethod: (d.paymentMethod as PurchaseRecord['paymentMethod']) || 'qris',
          status: (d.status as PurchaseRecord['status']) || 'paid',
          referenceCode: typeof d.referenceCode === 'string' ? d.referenceCode : undefined,
          transactionId: typeof d.transactionId === 'string' ? d.transactionId : undefined,
          invoiceId: typeof d.invoiceId === 'string' ? d.invoiceId : undefined,
          feeAmountIdr: typeof d.feeAmountIdr === 'number' ? d.feeAmountIdr : undefined,
          totalAmountIdr: typeof d.totalAmountIdr === 'number' ? d.totalAmountIdr : undefined,
          xpEarned: typeof d.xpEarned === 'number' ? d.xpEarned : undefined,
          expiresAtMs: toMillis(d.expiresAt),
          createdAtMs: toMillis(d.createdAt) ?? Date.now(),
          paidAtMs: toMillis(d.paidAt),
        })),
        fetchSubcollection<UserAnnouncement>('announcements', (id, d) => ({
          id: typeof d.id === 'string' ? d.id : id,
          uid: typeof d.uid === 'string' ? d.uid : uid,
          priority: (d.priority as UserAnnouncement['priority']) || 'info',
          title: typeof d.title === 'string' ? d.title : 'Notice',
          message: typeof d.message === 'string' ? d.message : '',
          badgeLabel: typeof d.badgeLabel === 'string' ? d.badgeLabel : undefined,
          ctaLabel: typeof d.ctaLabel === 'string' ? d.ctaLabel : undefined,
          ctaHref: typeof d.ctaHref === 'string' ? d.ctaHref : undefined,
          read: Boolean(d.read),
          createdAtMs: toMillis(d.createdAt) ?? Date.now(),
        })),
      ]);

      setLedger(nextLedger);
      setActivities(nextActivities);
      setPurchases(nextPurchases);
      setAnnouncements(nextAnnouncements);
    } finally {
      setAccountDataLoading(false);
    }
  }, []);

  const reloadAccountData = useCallback(async () => {
    const uid = auth.currentUser?.uid || userProfile?.uid;
    if (!uid) return;

    // Credits are written by the Worker, so always re-read the authoritative wallet
    // fields before refreshing the ledger/activity lists.
    const snapshot = await getDoc(doc(db, 'users', uid));
    if (snapshot.exists()) {
      const raw = snapshot.data() as Record<string, unknown>;
      setUserProfile((prev) => (prev ? mergeAuthoritativeWallet(prev, raw) : prev));
    }

    await loadAccountSubcollections(uid);
  }, [loadAccountSubcollections, userProfile?.uid]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setLedger([]);
        setActivities([]);
        setPurchases([]);
        setAnnouncements([]);
        setAccountDataError(null);
        setAuthLoading(false);
        return;
      }

      try {
        const isGoogle = fbUser.providerData.some((p) => p?.providerId === 'google.com');
        const profile = await ensureRuleCompliantProfile(
          fbUser,
          isGoogle ? 'google' : 'password'
        );
        setUserProfile(profile);
        await loadAccountSubcollections(fbUser.uid);
      } catch (err) {
        console.warn('Auth profile sync warning:', err);
        setUserProfile(null);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, [ensureRuleCompliantProfile, loadAccountSubcollections]);

  const markAnnouncementRead = useCallback(async (announcementId: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setAnnouncements((prev) =>
      prev.map((item) => (item.id === announcementId ? { ...item, read: true } : item))
    );
    const ref = doc(db, 'users', currentUser.uid, 'announcements', announcementId);
    try {
      await updateDoc(ref, {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}/announcements/${announcementId}`);
    }
  }, []);

  const updateUserProfile = useCallback(
    async (input: UpdateUserProfileInput): Promise<AuthUser> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !userProfile) {
        throw new Error('You must be signed in to update your profile.');
      }

      const updates: Record<string, unknown> = {};
      const nextProfile: AuthUser = { ...userProfile };
      let hasChanges = false;

      if (input.displayName !== undefined) {
        const cleanName = input.displayName.trim();
        if (cleanName.length < 2 || cleanName.length > 80) {
          throw new Error('Display name must be between 2 and 80 characters.');
        }
        if (cleanName !== userProfile.displayName) {
          const changedAtMs = userProfile.displayNameChangedAtMs;
          if (changedAtMs && Date.now() < changedAtMs + DISPLAY_NAME_COOLDOWN_MS) {
            const unlockDate = new Date(changedAtMs + DISPLAY_NAME_COOLDOWN_MS).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            throw new Error(`Display name can only be changed once every 14 days (next unlock: ${unlockDate}).`);
          }
          updates.displayName = cleanName;
          updates.displayNameChangedAt = serverTimestamp();
          nextProfile.displayName = cleanName;
          nextProfile.displayNameChangedAtMs = Date.now();
          hasChanges = true;
        }
      }

      if (input.bio !== undefined) {
        const cleanBio = input.bio.trim().slice(0, 500);
        if (cleanBio !== (userProfile.bio || '')) {
          updates.bio = cleanBio;
          nextProfile.bio = cleanBio;
          hasChanges = true;
        }
      }

      if (input.photoURL !== undefined) {
        const cleanPhoto = input.photoURL.trim();
        if (cleanPhoto.length > 65536) {
          throw new Error('Processed profile photo is too large. Please crop or reduce quality.');
        }
        if (cleanPhoto !== (userProfile.photoURL || '')) {
          updates.photoURL = cleanPhoto;
          nextProfile.photoURL = cleanPhoto || undefined;
          hasChanges = true;
        }
      }

      if (!hasChanges) {
        return userProfile;
      }

      updates.updatedAt = serverTimestamp();
      nextProfile.updatedAtMs = Date.now();

      try {
        await updateDoc(doc(db, 'users', currentUser.uid), updates);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code === 'permission-denied') {
          throw new Error(
            'Unable to save profile changes. Remember display name changes are enforced on a 14-day cooldown.'
          );
        }
        throw new Error(
          err instanceof Error ? err.message : 'Unable to save profile changes right now.'
        );
      }

      const authProfileUpdates: { displayName?: string; photoURL?: string } = {};
      if (updates.displayName) {
        authProfileUpdates.displayName = String(updates.displayName);
      }
      if (typeof updates.photoURL === 'string' && updates.photoURL.length <= 1500) {
        authProfileUpdates.photoURL = updates.photoURL;
      }
      if (Object.keys(authProfileUpdates).length > 0) {
        await updateProfile(currentUser, authProfileUpdates).catch(() => {});
      }

      setUserProfile(nextProfile);
      return nextProfile;
    },
    [userProfile]
  );

  const changeUserPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('You must be signed in to change your password.');
      }

      const hasPasswordProvider = currentUser.providerData.some((p) => p?.providerId === 'password');
      if (!hasPasswordProvider) {
        throw new Error('Password changes are managed by Google for this account.');
      }

      if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
        throw new Error(
          'New password must be at least 8 characters and include an uppercase letter and a number.'
        );
      }

      try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, credential);
        await updatePassword(currentUser, newPassword);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Current password is incorrect. Please check and try again.');
        }
        throw mapFirebaseAuthError(err, 'Unable to update your password right now.');
      }
    },
    []
  );

  const createPendingPurchase = useCallback(async (order: QrisOrderDto): Promise<PurchaseRecord> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('You must be signed in to save a QRIS payment order.');
    }

    const uid = currentUser.uid;
    const purchaseRef = doc(db, 'users', uid, 'purchases', order.orderId);
    const expiresMs = Date.parse(order.expiresAt);
    const createdMs = Date.parse(order.createdAt);

    const firestoreDoc: Record<string, unknown> = {
      id: order.orderId,
      uid,
      packageName: order.packageName,
      creditsAdded: order.credits,
      amountIdr: order.baseAmountIdr,
      paymentMethod: 'qris',
      status: 'pending',
      referenceCode: order.invoiceId,
      transactionId: order.transactionId,
      invoiceId: order.invoiceId,
      feeAmountIdr: order.feeAmountIdr,
      totalAmountIdr: order.totalAmountIdr,
      xpEarned: order.xpEarned,
      createdAt: serverTimestamp(),
      ...(Number.isFinite(expiresMs) ? { expiresAt: Timestamp.fromMillis(expiresMs) } : {}),
    };

    try {
      await setDoc(purchaseRef, firestoreDoc);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/purchases/${order.orderId}`);
    }

    const localRecord: PurchaseRecord = {
      id: order.orderId,
      uid,
      packageName: order.packageName,
      creditsAdded: order.credits,
      amountIdr: order.baseAmountIdr,
      paymentMethod: 'qris',
      status: 'pending',
      referenceCode: order.invoiceId,
      transactionId: order.transactionId,
      invoiceId: order.invoiceId,
      feeAmountIdr: order.feeAmountIdr,
      totalAmountIdr: order.totalAmountIdr,
      xpEarned: order.xpEarned,
      expiresAtMs: Number.isFinite(expiresMs) ? expiresMs : undefined,
      createdAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
    };

    setPurchases((prev) => [localRecord, ...prev.filter((p) => p.id !== localRecord.id)]);
    return localRecord;
  }, []);

  const updatePendingPurchaseStatus = useCallback(
    async (purchaseId: string, status: 'expired' | 'failed'): Promise<void> => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const uid = currentUser.uid;
      const purchaseRef = doc(db, 'users', uid, 'purchases', purchaseId);

      try {
        await updateDoc(purchaseRef, { status });
      } catch (err) {
        // Ignore if already settled/removed; surface unexpected permission failures cleanly
        const code = (err as { code?: string })?.code;
        if (code === 'permission-denied') {
          return;
        }
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/purchases/${purchaseId}`);
      }

      setPurchases((prev) =>
        prev.map((item) =>
          item.id === purchaseId && item.status === 'pending' ? { ...item, status } : item
        )
      );
    },
    []
  );

  const settleVerifiedPurchase = useCallback(
    async (order: QrisOrderDto) => {
      const currentUser = auth.currentUser;
      if (!currentUser || !userProfile) {
        throw new Error('You must be signed in to credit your wallet.');
      }

      const uid = currentUser.uid;
      const userRef = doc(db, 'users', uid);
      const purchaseRef = doc(db, 'users', uid, 'purchases', order.orderId);
      const ledgerRef = doc(db, 'users', uid, 'credit_ledger', order.orderId);
      const announcementId = `ann_${order.orderId}`;
      const announcementRef = doc(db, 'users', uid, 'announcements', announcementId);

      const [userSnap, purchaseSnap] = await Promise.all([
        getDoc(userRef),
        getDoc(purchaseRef),
      ]);

      const currentProfileData = userSnap.exists()
        ? (userSnap.data() as Record<string, unknown>)
        : {};
      const existingPurchased =
        typeof currentProfileData.purchasedCredits === 'number'
          ? currentProfileData.purchasedCredits
          : userProfile.purchasedCredits;
      const existingXp =
        typeof currentProfileData.xp === 'number'
          ? currentProfileData.xp
          : (userProfile.xp ?? 0);
      const existingTier =
        typeof currentProfileData.tier === 'number'
          ? currentProfileData.tier
          : userProfile.tier;
      const existingDailyCap =
        typeof currentProfileData.dailyCap === 'number'
          ? currentProfileData.dailyCap
          : userProfile.dailyCap;
      const existingDailyCredits =
        typeof currentProfileData.dailyCredits === 'number'
          ? currentProfileData.dailyCredits
          : userProfile.dailyCredits;

      if (purchaseSnap.exists() && purchaseSnap.data()?.status === 'paid') {
        return {
          alreadySettled: true,
          creditsAdded: order.credits,
          xpEarned: order.xpEarned,
          newPurchasedCredits: existingPurchased,
          newXp: existingXp,
          newTier: existingTier,
        };
      }

      if (!purchaseSnap.exists()) {
        await createPendingPurchase(order);
      }

      const creditsToAdd = purchaseSnap.exists() && typeof purchaseSnap.data()?.creditsAdded === 'number'
        ? (purchaseSnap.data()?.creditsAdded as number)
        : order.credits;
      const amountIdr = purchaseSnap.exists() && typeof purchaseSnap.data()?.amountIdr === 'number'
        ? (purchaseSnap.data()?.amountIdr as number)
        : order.baseAmountIdr;

      const xpEarned = Math.max(0, Math.floor(amountIdr / 1000));
      const newPurchasedCredits = existingPurchased + creditsToAdd;
      const newXp = existingXp + xpEarned;

      const computedTier = getTierForXp(newXp);
      const newTier =
        existingTier >= 10 ? 10 : Math.min(9, Math.max(existingTier, computedTier.level));
      const newDailyCap =
        existingTier >= 10
          ? existingDailyCap
          : Math.min(4000, Math.max(existingDailyCap, computedTier.dailyCap));

      const batch = writeBatch(db);
      batch.update(purchaseRef, {
        status: 'paid',
        paidAt: serverTimestamp(),
        referenceCode: order.invoiceId,
      });
      batch.update(userRef, {
        purchasedCredits: newPurchasedCredits,
        xp: newXp,
        tier: newTier,
        dailyCap: newDailyCap,
        lastPurchaseId: order.orderId,
        updatedAt: serverTimestamp(),
      });
      batch.set(ledgerRef, {
        id: order.orderId,
        uid,
        type: 'purchase',
        walletSource: 'purchased',
        title: `${order.packageName} Top-Up`,
        subtitle: `QRIS · ${order.invoiceId}`,
        amountDelta: creditsToAdd,
        purchasedDelta: creditsToAdd,
        balanceAfterDaily: existingDailyCredits,
        balanceAfterPurchased: newPurchasedCredits,
        referenceId: order.invoiceId,
        note: 'Permanent credits added (never expires).',
        createdAt: serverTimestamp(),
      });
      batch.set(announcementRef, {
        id: announcementId,
        uid,
        priority: 'gold',
        title: `${creditsToAdd.toLocaleString()} Permanent Credits Credited`,
        message: `${order.packageName} (${order.invoiceId}) settled via QRIS. Earned +${xpEarned} XP toward your studio rank.`,
        badgeLabel: 'PURCHASE CONFIRMED',
        ctaLabel: 'Open Wallet',
        ctaHref: '/wallet',
        read: false,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/purchases/${order.orderId}`);
      }

      const nowMs = Date.now();
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              purchasedCredits: newPurchasedCredits,
              xp: newXp,
              tier: newTier,
              dailyCap: newDailyCap,
              lastPurchaseId: order.orderId,
              updatedAtMs: nowMs,
            }
          : null
      );
      setPurchases((prev) => {
        const exists = prev.some((p) => p.id === order.orderId);
        if (!exists) {
          return [
            {
              id: order.orderId,
              uid,
              packageName: order.packageName,
              creditsAdded: creditsToAdd,
              amountIdr,
              paymentMethod: 'qris',
              status: 'paid',
              referenceCode: order.invoiceId,
              transactionId: order.transactionId,
              invoiceId: order.invoiceId,
              feeAmountIdr: order.feeAmountIdr,
              totalAmountIdr: order.totalAmountIdr,
              xpEarned,
              createdAtMs: nowMs,
              paidAtMs: nowMs,
            },
            ...prev,
          ];
        }
        return prev.map((item) =>
          item.id === order.orderId
            ? { ...item, status: 'paid', paidAtMs: nowMs, referenceCode: order.invoiceId }
            : item
        );
      });
      setLedger((prev) => [
        {
          id: order.orderId,
          uid,
          type: 'purchase',
          walletSource: 'purchased',
          title: `${order.packageName} Top-Up`,
          subtitle: `QRIS · ${order.invoiceId}`,
          amountDelta: creditsToAdd,
          purchasedDelta: creditsToAdd,
          balanceAfterDaily: existingDailyCredits,
          balanceAfterPurchased: newPurchasedCredits,
          referenceId: order.invoiceId,
          note: 'Permanent credits added (never expires).',
          createdAtMs: nowMs,
        },
        ...prev.filter((l) => l.id !== order.orderId),
      ]);
      setAnnouncements((prev) => [
        {
          id: announcementId,
          uid,
          priority: 'gold',
          title: `${creditsToAdd.toLocaleString()} Permanent Credits Credited`,
          message: `${order.packageName} (${order.invoiceId}) settled via QRIS. Earned +${xpEarned} XP toward your studio rank.`,
          badgeLabel: 'PURCHASE CONFIRMED',
          ctaLabel: 'Open Wallet',
          ctaHref: '/wallet',
          read: false,
          createdAtMs: nowMs,
        },
        ...prev.filter((a) => a.id !== announcementId),
      ]);

      return {
        alreadySettled: false,
        creditsAdded: creditsToAdd,
        xpEarned,
        newPurchasedCredits,
        newXp,
        newTier,
      };
    },
    [createPendingPurchase, userProfile]
  );

  const syncOtpStatus = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/auth/otp/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        retryAfterSeconds?: number;
        hasActiveChallenge?: boolean;
        expiresAt?: string | null;
      };
      if (typeof data.retryAfterSeconds === 'number') {
        setCooldownSeconds(VERIFY_COOLDOWN_KEY, setVerifyCooldownSeconds, data.retryAfterSeconds);
      }
      if (data.hasActiveChallenge && data.expiresAt) {
        const parsed = Date.parse(data.expiresAt);
        setOtpExpiresAt(Number.isFinite(parsed) ? parsed : null);
      } else {
        setOtpExpiresAt(null);
      }
    } catch {
      // Keep client storage timer when offline
    }
  }, [setCooldownSeconds]);

  const sendVerificationCode = useCallback(async (): Promise<AuthSendResult> => {
    if (verifyCooldownSeconds > 0) {
      const mins = Math.ceil(verifyCooldownSeconds / 60);
      throw new Error(`Please wait ${mins} minute${mins === 1 ? '' : 's'} before requesting a new code.`);
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No authenticated user session found. Please sign in first.');
    }

    const token = await currentUser.getIdToken();
    const res = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      delivery?: string;
      maskedEmail?: string;
      expiresAt?: string;
      retryAfterSeconds?: number;
      error?: { code?: string; message?: string };
    };

    if (res.status === 429) {
      const retry = typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : COOLDOWN_SECONDS;
      setCooldownSeconds(VERIFY_COOLDOWN_KEY, setVerifyCooldownSeconds, retry);
      throw new Error(data.error?.message || 'Cooldown is active. Please wait before requesting a new code.');
    }

    if (!res.ok) {
      throw new Error(data.error?.message || 'Unable to send verification code.');
    }

    const retry = typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : COOLDOWN_SECONDS;
    setCooldownSeconds(VERIFY_COOLDOWN_KEY, setVerifyCooldownSeconds, retry);

    if (data.expiresAt) {
      const parsed = Date.parse(data.expiresAt);
      setOtpExpiresAt(Number.isFinite(parsed) ? parsed : Date.now() + 300_000);
    } else {
      setOtpExpiresAt(Date.now() + 300_000);
    }

    if (data.delivery === 'firebase_link_fallback' && !currentUser.emailVerified) {
      await sendEmailVerification(currentUser).catch(() => {});
    }

    return {
      delivery: data.delivery,
      maskedEmail: data.maskedEmail || (currentUser.email ? maskEmailAddress(currentUser.email) : undefined),
      expiresAt: data.expiresAt || null,
      retryAfterSeconds: retry,
    };
  }, [setCooldownSeconds, verifyCooldownSeconds]);

  const signIn = useCallback(
    async (email: string, pass: string, rememberMe = true) => {
      try {
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        const profile = await ensureRuleCompliantProfile(cred.user, 'password');
        setUserProfile(profile);
        await loadAccountSubcollections(cred.user.uid);
      } catch (err) {
        throw mapFirebaseAuthError(err, 'Unable to sign in. Please try again.');
      }
    },
    [ensureRuleCompliantProfile, loadAccountSubcollections]
  );

  const register = useCallback(
    async (name: string, email: string, pass: string): Promise<AuthSendResult> => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        const cleanName = normalizeDisplayName(name, email);
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        const profile = await ensureRuleCompliantProfile(cred.user, 'password', cleanName);
        setUserProfile(profile);

        try {
          return await sendVerificationCode();
        } catch {
          await sendEmailVerification(cred.user).catch(() => {});
          setCooldownSeconds(VERIFY_COOLDOWN_KEY, setVerifyCooldownSeconds, COOLDOWN_SECONDS);
          setOtpExpiresAt(Date.now() + 300_000);
          return { delivery: 'firebase_link_fallback' };
        }
      } catch (err) {
        throw mapFirebaseAuthError(err, 'Unable to create your account. Please try again.');
      }
    },
    [ensureRuleCompliantProfile, sendVerificationCode, setCooldownSeconds]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await setPersistence(auth, browserLocalPersistence);
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const profile = await ensureRuleCompliantProfile(cred.user, 'google');
      setUserProfile(profile);
      await loadAccountSubcollections(cred.user.uid);
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Google sign-in failed. Please try again.');
    }
  }, [ensureRuleCompliantProfile, loadAccountSubcollections]);

  const verifyOtpCode = useCallback(async (otp: string): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No authenticated user session found. Please sign in first.');
    }

    const token = await currentUser.getIdToken();
    const res = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ otp }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      verified?: boolean;
      error?: { code?: string; message?: string };
    };

    if (!res.ok || !data.verified) {
      throw new Error(data.error?.message || 'Verification code is invalid or expired.');
    }

    await currentUser.reload().catch(() => {});
    if (currentUser.emailVerified) {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        emailVerified: true,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    setUserProfile((prev) => (prev ? { ...prev, emailVerified: true } : null));
    setOtpExpiresAt(null);
    return true;
  }, []);

  const checkFirebaseLinkVerified = useCallback(async (): Promise<boolean> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No authenticated user session found. Please sign in first.');
    }

    await currentUser.reload();
    if (currentUser.emailVerified) {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        emailVerified: true,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      setUserProfile((prev) => (prev ? { ...prev, emailVerified: true } : null));
      return true;
    }

    return false;
  }, []);

  const sendPasswordReset = useCallback(
    async (email: string): Promise<AuthSendResult> => {
      if (recoveryCooldownSeconds > 0) {
        const mins = Math.ceil(recoveryCooldownSeconds / 60);
        throw new Error(
          `Please wait ${mins} minute${mins === 1 ? '' : 's'} before requesting another recovery email.`
        );
      }

      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch('/api/auth/recovery/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        delivery?: string;
        message?: string;
        expiresAt?: string;
        retryAfterSeconds?: number;
        error?: { code?: string; message?: string };
      };

      if (res.status === 429) {
        const retry =
          typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : COOLDOWN_SECONDS;
        setCooldownSeconds(RECOVERY_COOLDOWN_KEY, setRecoveryCooldownSeconds, retry);
        throw new Error(
          data.error?.message || 'Cooldown is active. Please wait before requesting another recovery email.'
        );
      }

      if (!res.ok) {
        throw new Error(data.error?.message || 'Unable to send recovery email.');
      }

      const retry =
        typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : COOLDOWN_SECONDS;
      setCooldownSeconds(RECOVERY_COOLDOWN_KEY, setRecoveryCooldownSeconds, retry);

      if (data.delivery === 'firebase_link_fallback') {
        try {
          await sendPasswordResetEmail(auth, normalizedEmail);
        } catch (err) {
          const code = (err as { code?: string })?.code;
          if (code !== 'auth/user-not-found') {
            if (code === 'auth/invalid-email') {
              throw mapFirebaseAuthError(err, 'Please enter a valid email address.');
            }
          }
        }
      }

      return {
        delivery: data.delivery,
        message:
          data.message ||
          'If an account matches that email address, recovery instructions have been sent.',
        expiresAt: data.expiresAt || null,
        retryAfterSeconds: retry,
      };
    },
    [recoveryCooldownSeconds, setCooldownSeconds]
  );

  const confirmReset = useCallback(async (code: string, newPass: string) => {
    try {
      await confirmPasswordReset(auth, code, newPass);
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Failed to reset password. The token may be invalid or expired.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await firebaseSignOut(auth);
    setUserProfile(null);
    setLedger([]);
    setActivities([]);
    setPurchases([]);
    setAnnouncements([]);
    setAccountDataError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        authLoading,
        verifyCooldownSeconds,
        recoveryCooldownSeconds,
        otpExpiresAt,
        ledger,
        activities,
        purchases,
        announcements,
        accountDataLoading,
        accountDataError,
        reloadAccountData,
        markAnnouncementRead,
        updateUserProfile,
        changeUserPassword,
        createPendingPurchase,
        updatePendingPurchaseStatus,
        settleVerifiedPurchase,
        signIn,
        register,
        signInWithGoogle,
        syncOtpStatus,
        sendVerificationCode,
        verifyOtpCode,
        checkFirebaseLinkVerified,
        sendPasswordReset,
        confirmReset,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
