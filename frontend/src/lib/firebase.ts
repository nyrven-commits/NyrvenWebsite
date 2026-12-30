import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';

function readEnv(value: string | undefined): string {
  return (value ?? '').trim();
}

const apiKey = readEnv(import.meta.env.VITE_FIREBASE_API_KEY);
const projectId = readEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID);

const missingRequiredEnvVars: string[] = [];
if (!apiKey) missingRequiredEnvVars.push('VITE_FIREBASE_API_KEY');
if (!projectId) missingRequiredEnvVars.push('VITE_FIREBASE_PROJECT_ID');

if (missingRequiredEnvVars.length > 0) {
  throw new Error(
    `Firebase configuration is incomplete: missing required public environment variable(s): ${missingRequiredEnvVars.join(', ')}. ` +
      'Set them in frontend/.env.local for local development or in Vercel Project Settings → Environment Variables for production. ' +
      'Only public VITE_* Firebase web configuration values belong in these variables.'
  );
}

const firebaseConfig = {
  apiKey,
  authDomain: readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: readEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) || undefined,
  messagingSenderId: readEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
  appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID) || undefined,
  databaseURL: readEnv(import.meta.env.VITE_FIREBASE_DATABASE_URL) || undefined,
};

const firestoreDatabaseId =
  readEnv(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) || '(default)';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase connection warning: client is offline.');
    }
  }
}

testConnection();
