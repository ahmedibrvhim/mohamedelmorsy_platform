import { doc, getDoc } from 'firebase/firestore/lite';
import { db } from './firebase.js';

// The teacher's message to everyone. There is one at a time, and it lasts one day.
export const LASTS_MS = 24 * 60 * 60 * 1000;
export const announcementRef = () => doc(db, 'site', 'announcement');

// { id, text, until }, or null when there is none or its day is over
export async function liveAnnouncement() {
  const data = (await getDoc(announcementRef())).data();
  const sent = data?.sentAt?.toMillis();
  if (!sent || Date.now() - sent >= LASTS_MS) return null;
  return { id: `announce-${sent}`, text: data.text, until: sent + LASTS_MS };
}
