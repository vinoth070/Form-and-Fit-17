import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseAppletConfig from '../../firebase-applet-config.json';

const viteEnv = import.meta.env as Record<string, string | undefined>;

const resolvedStorageBucket =
  viteEnv.VITE_FIREBASE_STORAGE_BUCKET?.trim() || firebaseAppletConfig.storageBucket || '';

const firebaseConfig = {
  apiKey: viteEnv.VITE_FIREBASE_API_KEY?.trim() || firebaseAppletConfig.apiKey,
  authDomain: viteEnv.VITE_FIREBASE_AUTH_DOMAIN?.trim() || firebaseAppletConfig.authDomain,
  projectId: viteEnv.VITE_FIREBASE_PROJECT_ID?.trim() || firebaseAppletConfig.projectId,
  appId: viteEnv.VITE_FIREBASE_APP_ID?.trim() || firebaseAppletConfig.appId,
  firestoreDatabaseId: firebaseAppletConfig.firestoreDatabaseId,
  storageBucket: resolvedStorageBucket,
  messagingSenderId: firebaseAppletConfig.messagingSenderId,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    setPersistence(auth, browserSessionPersistence).catch(() => {
      // Fall back to default in-memory persistence in strictly sandboxed iframes
    });
  });
}
function initOptionalStorage() {
  try {
    if (!resolvedStorageBucket) return null;
    return getStorage(
      app,
      resolvedStorageBucket.startsWith('gs://')
        ? resolvedStorageBucket
        : `gs://${resolvedStorageBucket}`
    );
  } catch (err) {
    console.warn('Firebase Storage initialization skipped:', err);
    return null;
  }
}
export const storage = initOptionalStorage();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_STORAGE_BUCKET = resolvedStorageBucket;
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId || '';
export const BOOTSTRAPPED_OWNER_EMAIL = 'formandfit17@gmail.com';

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
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}
