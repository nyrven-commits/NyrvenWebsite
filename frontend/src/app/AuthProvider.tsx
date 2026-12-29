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
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { AuthUser } from '@/types/auth';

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

export interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userProfile: AuthUser | null;
  authLoading: boolean;
  verifyCooldownSeconds: number;
  recoveryCooldownSeconds: number;
  otpExpiresAt: number | null;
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
  if (!trimmed || trimmed.length > 512) return undefined;
  return trimmed;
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
        const data = userSnap.data() as AuthUser;
        if (data.status === 'banned' || data.status === 'suspended') {
          await firebaseSignOut(auth);
          throw new Error(
            `Account is ${data.status}${data.statusReason ? `: ${data.statusReason}` : '. Access restricted.'}`
          );
        }

        const updates: Record<string, unknown> = {
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (fbUser.emailVerified && !data.emailVerified) {
          updates.emailVerified = true;
        }
        await updateDoc(userDocRef, updates).catch(() => {});

        return {
          ...data,
          emailVerified: Boolean(data.emailVerified || fbUser.emailVerified),
        };
      }

      const email = fbUser.email || '';
      const displayName = normalizeDisplayName(overrideDisplayName ?? fbUser.displayName, email);
      const photoURL = sanitizePhotoUrl(fbUser.photoURL);

      const newProfile: AuthUser = {
        uid: fbUser.uid,
        email,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        emailVerified: fbUser.emailVerified,
        authProvider: provider,
        role: 'user',
        tier: 1,
        status: 'active',
        dailyCredits: 1000,
        dailyCap: 1000,
        purchasedCredits: 0,
      };

      await setDoc(userDocRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });

      return newProfile;
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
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
      } catch (err) {
        console.warn('Auth profile sync warning:', err);
        setUserProfile(null);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, [ensureRuleCompliantProfile]);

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
      } catch (err) {
        throw mapFirebaseAuthError(err, 'Unable to sign in. Please try again.');
      }
    },
    [ensureRuleCompliantProfile]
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
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Google sign-in failed. Please try again.');
    }
  }, [ensureRuleCompliantProfile]);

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
            // Keep privacy-safe response unless Firebase rejects email format/policy outright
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
