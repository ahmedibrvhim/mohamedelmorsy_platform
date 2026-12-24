import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './firebase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = still checking, null = guest, object = signed in
  const [account, setAccount] = useState(undefined);

  useEffect(() => onAuthStateChanged(auth, setAccount), []);

  const value = {
    loading: account === undefined,
    signedIn: Boolean(account),
    name: account ? account.displayName || account.email : 'زائر',
    email: account?.email || '',
    photo: account?.photoURL || null,
    login: () => signInWithPopup(auth, googleProvider),
    logout: () => signOut(auth),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
