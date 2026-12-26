import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore/lite';
import { auth, db, googleProvider } from './firebase.js';
import { levels, subjects } from './levels.js';
import { ADMIN_EMAILS } from './admin.js';
import { governorates, isFullName, isPhone } from './profile.js';

const AuthContext = createContext(null);
const empty = { uid: null, data: null, error: '' };

export function AuthProvider({ children }) {
  // undefined = still checking, null = guest, object = signed in
  const [account, setAccount] = useState(undefined);
  const [record, setRecord] = useState(empty); // the saved profile of one user
  const [editing, setEditing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [welcome, setWelcome] = useState(false); // set only by a fresh sign-in
  const [isNew, setIsNew] = useState(false);
  const uid = account?.uid;

  useEffect(() => onAuthStateChanged(auth, setAccount), []);

  useEffect(() => {
    setRecord(empty);
    setEditing(false);
    setDismissed(false);
    if (!uid) return;
    let current = true;
    getDoc(doc(db, 'users', uid))
      .then((snap) => current && setRecord({ uid, data: snap.data() || null, error: '' }))
      .catch((e) => {
        console.error(e);
        if (current) setRecord({ uid, data: null, error: 'تعذّر تحميل بياناتك. تأكد من الإنترنت.' });
      });
    return () => { current = false; };
  }, [uid]);

  const loading = account === undefined || Boolean(uid && record.uid !== uid);
  const signedIn = Boolean(account);
  const profile = !loading && signedIn ? record.data : null;

  // older profiles that miss any of the current details are asked again
  const isAdmin = Boolean(account?.emailVerified && ADMIN_EMAILS.includes(account.email));
  const complete = isAdmin
    ? Boolean(profile?.name)
    : Boolean(profile?.photo) && isFullName(profile.name) && isPhone(profile.phone) && profile.code === profile.phone
      && governorates.includes(profile.governorate) && Boolean(profile.city)
      && levels.includes(profile.level) && subjects.includes(profile.subject);
  // the window cannot be skipped until every detail is filled in (unless loading failed)
  const mustFill = signedIn && !loading && !complete && !record.error;

  // merge: an empty picture never erases a saved one
  async function saveProfile({ photo, ...fields }) {
    const firstTime = !record.data;
    const data = photo ? { ...fields, photo } : fields;
    await setDoc(doc(db, 'users', uid), data, { merge: true });
    if (firstTime) setIsNew(true);
    setRecord((r) => ({ uid, data: { ...r.data, ...data }, error: '' }));
    setEditing(false);
  }

  // The name and picture come only from the profile, never from Google.
  const value = {
    loading,
    signedIn,
    profile,
    isAdmin,
    profileError: record.error,
    mustFill,
    name: profile?.name || (isAdmin ? 'المعلم' : signedIn ? 'طالب جديد' : 'زائر'),
    photo: profile?.photo || null,
    profileOpen: signedIn && !loading && (editing || (!complete && !dismissed)),
    openProfile: () => setEditing(true),
    closeProfile: () => { setEditing(false); setDismissed(true); },
    saveProfile,
    welcome,
    isNew,
    endWelcome: () => setWelcome(false),
    login: async () => {
      // set before the popup, so the portal appears the moment the account arrives
      setIsNew(false);
      setWelcome(true);
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (e) {
        setWelcome(false);
        throw e;
      }
    },
    logout: () => {
      setWelcome(false);
      return signOut(auth);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
