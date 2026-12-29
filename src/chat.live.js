// The live part of the chat. It uses the full Firestore library, so it is loaded only when the chat is opened.
import {
  arrayUnion, collection, doc, getFirestore, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { db as liteDb } from './firebase.js';
import { INBOX, KEEP } from './chat.js';

const db = getFirestore(liteDb.app);
const ref = (id) => doc(db, 'chats', id);
const options = { includeMetadataChanges: true }; // for "sending…"; costs no reads
const read = (snap) => ({ id: snap.id, ...snap.data(), pending: snap.metadata.hasPendingWrites });

// one student's conversation: null until there is a first message
export const watchChat = (id, next, fail) =>
  onSnapshot(ref(id), options, (snap) => {
    if (!snap.exists() && snap.metadata.fromCache) return; // not answered by the server yet
    next(snap.exists() ? read(snap) : null);
  }, fail);

// the teacher's list, newest first; each entry already holds its messages
export const watchInbox = (next, fail) =>
  onSnapshot(query(collection(db, 'chats'), orderBy('updatedAt', 'desc'), limit(INBOX)), options, (snap) => {
    if (snap.empty && snap.metadata.fromCache) return;
    next(snap.docs.map(read));
  }, fail);

// extra = the fields that go with the message (unread marks, and the student's name)
export function send(id, messages, message, extra) {
  const data = { ...extra, updatedAt: serverTimestamp() };
  // usual case: add to the list without reading it
  if (messages.length < KEEP) return setDoc(ref(id), { ...data, messages: arrayUnion(message) }, { merge: true });
  // full conversation: drop the oldest (1 read + 1 write)
  return runTransaction(db, async (tx) => {
    const old = (await tx.get(ref(id))).data()?.messages || [];
    tx.set(ref(id), { ...data, messages: [...old.slice(-(KEEP - 1)), message] }, { merge: true });
  });
}

export const studentFields = (profile) => ({
  name: profile.name, level: profile.level, teacherUnread: true, studentUnread: false, sentAt: serverTimestamp(),
});
export const teacherFields = () => ({ studentUnread: true, teacherUnread: false });

export const markRead = (id, field) => updateDoc(ref(id), { [field]: false });
