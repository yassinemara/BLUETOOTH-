import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User as FirebaseUser,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  idToken: string | null;
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<FirebaseUser | null>;
  signOutUser: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  // Keep Firebase ID token strictly in React memory (never localStorage/sessionStorage)
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const userRef = useRef<FirebaseUser | null>(null);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      userRef.current = user;
      setFirebaseUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          tokenRef.current = token;
          setIdToken(token);
          setAuthError(null);
        } catch (err: any) {
          console.error('Failed to retrieve ID token:', err);
          tokenRef.current = null;
          setIdToken(null);
        }
      } else {
        tokenRef.current = null;
        setIdToken(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const token = await credential.user.getIdToken();
      userRef.current = credential.user;
      tokenRef.current = token;
      setFirebaseUser(credential.user);
      setIdToken(token);
      return credential.user;
    } catch (err: any) {
      const msg =
        err?.code === 'auth/popup-closed-by-user'
          ? 'تم إغلاق نافذة تسجيل الدخول قبل الإتمام.'
          : 'تعذر تسجيل الدخول عبر Google حالياً. حاول مجدداً.';
      setAuthError(msg);
      return null;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    userRef.current = null;
    tokenRef.current = null;
    setFirebaseUser(null);
    setIdToken(null);
  }, []);

  const getFreshToken = useCallback(async () => {
    const currentUser = auth.currentUser || userRef.current;
    if (!currentUser) return null;
    try {
      const token = await currentUser.getIdToken();
      tokenRef.current = token;
      setIdToken(token);
      return token;
    } catch {
      return tokenRef.current;
    }
  }, []);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      const token = (await getFreshToken()) || tokenRef.current;
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [getFreshToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      idToken,
      authLoading,
      authError,
      signInWithGoogle,
      signOutUser,
      getFreshToken,
      authFetch,
    }),
    [
      firebaseUser,
      idToken,
      authLoading,
      authError,
      signInWithGoogle,
      signOutUser,
      getFreshToken,
      authFetch,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
