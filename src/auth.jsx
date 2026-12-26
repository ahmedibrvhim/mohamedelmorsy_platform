import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore/lite';
import { auth, db, googleProvider } from './firebase.js';
import { levels, subjects } from './levels.js';
import { ADMIN_EMAILS } from './admin.js';
import { governorates, isFullName, isPhone } from './profile.js';

const AuthContext = createContext(null);
const empty = { uid: null, data: null, error: '', phoneTaken: false };
const noSub = { uid: null, data: null, error: false };
const subRef = (uid) => doc(db, 'subscriptions', uid);

// phones/{number} says which account owns a mobile number, so two accounts can never hold the same one.
const phoneRef = (phone) => doc(db, 'phones', phone);
const ownerOf = async (phone) => (await getDoc(phoneRef(phone))).data()?.uid;

// Reserves the number of a profile saved before this check existed. True if another account has it.
async function claimPhone(uid, phone) {
  try {
    const owner = await ownerOf(phone);
    if (owner) return owner !== uid;
    await setDoc(phoneRef(phone), { uid });
  } catch (e) {
    console.error(e);
  }
  return false;
}

export function AuthProvider({ children }) {
  // undefined = still checking, null = guest, object = signed in
  const [account, setAccount] = useState(undefined);
  const [record, setRecord] = useState(empty); // the saved profile of one user
  const [editing, setEditing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [welcome, setWelcome] = useState(false); // set only by a fresh sign-in
  const [isNew, setIsNew] = useState(false);
  const [sub, setSub] = useState(noSub); // the subscription of one user
  const uid = account?.uid;

  // reads subscriptions/{uid} again; false if it could not be read
  async function refreshSubscription() {
    if (!uid) return false;
    try {
      const snap = await getDoc(subRef(uid));
      if (auth.currentUser?.uid === uid) setSub({ uid, data: snap.data() || null, error: false });
      return true;
    } catch (e) {
      console.error(e);
      // keep what is already known about this user
      if (auth.currentUser?.uid === uid) setSub((s) => (s.uid === uid ? s : { uid, data: null, error: true }));
      return false;
    }
  }

  async function requestSubscription(method, sender) {
    await setDoc(subRef(uid), { status: 'pending', method, sender, requestedAt: serverTimestamp() });
    setSub({ uid, data: { status: 'pending', method, sender }, error: false });
    await refreshSubscription(); // brings the request's time, which the notification needs
  }

  useEffect(() => onAuthStateChanged(auth, setAccount), []);

  useEffect(() => {
    setRecord(empty);
    setEditing(false);
    setDismissed(false);
    setSub(noSub);
    if (!uid) return;
    refreshSubscription();
    let current = true;
    getDoc(doc(db, 'users', uid))
      .then(async (snap) => {
        const data = snap.data() || null;
        const phoneTaken = data?.phone ? await claimPhone(uid, data.phone) : false;
        if (current) setRecord({ uid, data, error: '', phoneTaken });
      })
      .catch((e) => {
        console.error(e);
        if (current) setRecord({ ...empty, uid, error: 'تعذّر تحميل بياناتك. تأكد من الإنترنت.' });
      });
    return () => { current = false; };
  }, [uid]);

  const loading = account === undefined || Boolean(uid && (record.uid !== uid || sub.uid !== uid));
  const signedIn = Boolean(account);
  const profile = !loading && signedIn ? record.data : null;

  // older profiles that miss any of the current details are asked again
  const isAdmin = Boolean(account?.emailVerified && ADMIN_EMAILS.includes(account.email));
  const complete = !record.phoneTaken && (isAdmin
    ? Boolean(profile?.name)
    : Boolean(profile) && isFullName(profile.name) && isPhone(profile.phone) && profile.code === profile.phone
      && governorates.includes(profile.governorate) && Boolean(profile.city)
      && levels.includes(profile.level) && subjects.includes(profile.subject));
  // the window cannot be skipped until every detail is filled in (unless loading failed)
  const mustFill = signedIn && !loading && !complete && !record.error;

  // merge: an empty picture never erases a saved one
  async function saveProfile({ photo, ...fields }) {
    const firstTime = !record.data;
    const data = photo ? { ...fields, photo } : fields;
    const takenByOther = async () => {
      const owner = await ownerOf(data.phone);
      if (owner && owner !== uid) throw Object.assign(new Error('phone taken'), { code: 'phone-taken' });
      return owner === uid;
    };
    const mine = data.phone ? await takenByOther() : true;
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), data, { merge: true });
    if (!mine) batch.set(phoneRef(data.phone), { uid });
    // changing the number frees the old one
    const old = record.data?.phone;
    if (old && old !== data.phone && (await ownerOf(old)) === uid) batch.delete(phoneRef(old));
    try {
      await batch.commit();
    } catch (e) {
      if (data.phone) await takenByOther(); // someone took it a moment earlier
      throw e;
    }
    if (firstTime) setIsNew(true);
    setRecord((r) => ({ ...empty, uid, data: { ...r.data, ...data } }));
    setEditing(false);
  }

  // The name and picture come only from the profile, never from Google.
  const value = {
    loading,
    signedIn,
    profile,
    isAdmin,
    subscription: sub.uid === uid ? sub.data : null,
    subscriptionError: sub.error,
    refreshSubscription,
    requestSubscription,
    profileError: record.error,
    phoneTaken: record.phoneTaken,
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
