// Student <-> teacher chat. Each student has ONE document, chats/{uid}, holding the last messages:
// opening a conversation is 1 read however long it is, and sending a message is 1 write.
import { collection, doc, getDoc, getCount, query, where } from 'firebase/firestore/lite';
import { db } from './firebase.js';

export const KEEP = 60;              // messages kept in one conversation (rules use the same number)
export const MAX_TEXT = 500;         // letters in one message (rules use the same number)
export const INBOX = 20;             // conversations the teacher loads
export const CHECK_MS = 5 * 60_000;  // how often a closed chat looks for a reply
export const LINGER_MS = 2 * 60_000; // keep listening this long after closing, so reopening costs nothing

const fresh = new Map(); // uid -> { at, value }: moving between pages does not read again

// The number on the closed chat button. Costs 1 read, at most once a minute.
// Student: 1 if the teacher replied. Teacher: how many students are waiting.
export async function unreadCount(uid, isAdmin) {
  const known = fresh.get(uid);
  if (known && Date.now() - known.at < 60_000) return known.value;
  const value = isAdmin
    ? (await getCount(query(collection(db, 'chats'), where('teacherUnread', '==', true)))).data().count
    : (await getDoc(doc(db, 'chats', uid))).data()?.studentUnread ? 1 : 0;
  fresh.set(uid, { at: Date.now(), value });
  return value;
}

export const remember = (uid, value) => fresh.set(uid, { at: Date.now(), value });
