// The live part of the chat. It uses the full Firestore library, so it is loaded only when the chat is opened.
import {
  arrayUnion, collection, doc, getFirestore, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db as liteDb } from './firebase.js';
import { INBOX, KEEP, keepImage, sentToday } from './chat.js';

const db = getFirestore(liteDb.app);
const ref = (id) => doc(db, 'chats', id);
const options = { includeMetadataChanges: true }; // for "sending…"; costs no reads
const read = (snap) => ({ id: snap.id, ...snap.data({ serverTimestamps: 'estimate' }), pending: snap.metadata.hasPendingWrites });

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
// picture = a small JPEG as text; it is saved in its own document, together with the message
export function send(id, messages, message, extra, picture) {
  const data = { ...extra, updatedAt: serverTimestamp() };
  const imageRef = (img) => doc(db, 'chats', id, 'images', img);
  let entry = message;
  if (picture) {
    const img = doc(collection(db, 'chats', id, 'images')).id;
    keepImage(img, picture);
    entry = { ...message, img };
  }
  // usual case: add to the list without reading it
  if (messages.length < KEEP) {
    const batch = writeBatch(db);
    batch.set(ref(id), { ...data, messages: arrayUnion(entry) }, { merge: true });
    if (picture) batch.set(imageRef(entry.img), { data: picture });
    return batch.commit();
  }
  // full conversation: drop the oldest message and its picture
  return runTransaction(db, async (tx) => {
    const old = (await tx.get(ref(id))).data()?.messages || [];
    old.slice(0, -(KEEP - 1)).forEach((m) => m.img && tx.delete(imageRef(m.img)));
    tx.set(ref(id), { ...data, messages: [...old.slice(-(KEEP - 1)), entry] }, { merge: true });
    if (picture) tx.set(imageRef(entry.img), { data: picture });
  });
}

export const studentFields = (profile, chat) => ({
  count: sentToday(chat) + 1,
  name: profile.name, level: profile.level, teacherUnread: true, studentUnread: false, sentAt: serverTimestamp(),
});
export const teacherFields = () => ({ studentUnread: true, teacherUnread: false });

export const markRead = (id, field) => updateDoc(ref(id), { [field]: false });
