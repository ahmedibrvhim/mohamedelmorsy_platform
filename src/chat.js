// Student <-> teacher chat. Each student has ONE document, chats/{uid}, holding the last messages:
// opening a conversation is 1 read however long it is, and sending a message is 1 write.
import { collection, deleteDoc, doc, getDoc, getCount, query, serverTimestamp, setDoc, where } from 'firebase/firestore/lite';
import { db } from './firebase.js';

export const KEEP = 60;              // messages kept in one conversation (rules use the same number)
export const MAX_TEXT = 500;         // letters in one message (rules use the same number)
export const DAILY = 5;              // student messages per day (rules use the same number)
export const MAX_IMAGE = 200_000;    // letters of one saved picture (rules use the same number)
export const INBOX = 20;             // conversations the teacher loads
export const KEEP_DAYS = 3;          // a conversation with no new message for this long is deleted
export const KEEP_UNREAD_DAYS = 10;  // longer if the teacher has not opened the student's message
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

// The day changes at midnight UTC (2 or 3 AM in Egypt), the same way the rules count it.
const dayOf = (date) => date.toISOString().slice(0, 10);
export const sentToday = (chat) =>
  chat?.sentAt && dayOf(chat.sentAt.toDate()) === dayOf(new Date()) ? chat.count || 0 : 0;

// pictures live in chats/{uid}/images/{id}, outside the conversation document; each is read once
const images = new Map();
export const keepImage = (id, data) => images.set(id, data);
export async function loadPicture(uid, id) {
  if (!images.has(id)) {
    const data = (await getDoc(doc(db, 'chats', uid, 'images', id))).data()?.data;
    if (!data) throw new Error('picture missing');
    images.set(id, data);
  }
  return images.get(id);
}

export const remember = (uid, value) => fresh.set(uid, { at: Date.now(), value });

// A blocked student has a document blocks/{uid}. It stays when the conversation is deleted.
export const isBlocked = async (uid) => (await getDoc(doc(db, 'blocks', uid))).exists();
export const setBlocked = (uid, on) =>
  on ? setDoc(doc(db, 'blocks', uid), { at: serverTimestamp() }) : deleteDoc(doc(db, 'blocks', uid));
