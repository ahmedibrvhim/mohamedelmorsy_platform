import { doc, increment, setDoc } from 'firebase/firestore/lite';
import { db } from './firebase.js';

export const visitsRef = doc(db, 'stats', 'visits');

// Runs once each time the site is opened or reloaded.
export const visitSaved = setDoc(visitsRef, { count: increment(1) }, { merge: true }).catch(console.error);
