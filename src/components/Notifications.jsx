import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore/lite';
import { auth, db } from '../firebase.js';
import Icon from './Icon.jsx';
import Swipe from './Swipe.jsx';
import { useAuth } from '../auth.jsx';
import { notificationsFor } from '../notifications.js';
import { GAP_MS, SHOW_MS, START_MS, adhkar } from '../adhkar.js';
import { liveAnnouncement } from '../announcement.js';

// What was read belongs to the account: it is saved in reads/{uid}, so it follows the user to any device.
// This browser keeps a copy too, for guests and for when the database cannot be reached.
const localKey = (uid) => (uid ? `seen-notifications:${uid}` : 'seen-notifications');
const readLocal = (uid) => {
  try { return JSON.parse(localStorage.getItem(localKey(uid))) || []; } catch { return []; }
};
const writeLocal = (uid, ids) => {
  try { localStorage.setItem(localKey(uid), JSON.stringify(ids)); } catch { /* storage blocked: lasts until reload */ }
};

const popped = new Set(); // notifications already shown as a pop-up since the site loaded

export default function Notifications() {
  const { loading, signedIn, isAdmin, subscription, subscriptionError, refreshSubscription } = useAuth();
  const { key, pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const uid = signedIn ? auth.currentUser?.uid : null;
  const [record, setRecord] = useState(null); // { uid, ids } of one account
  const box = useRef(null);
  const bell = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const [requests, setRequests] = useState([]); // waiting payments, for the teacher
  const [returns, setReturns] = useState(0); // counts the times the user came back to the site

  useEffect(() => {
    const back = () => !document.hidden && setReturns((n) => n + 1);
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  // look for news on every page change, on returning to the site and on opening the list
  useEffect(() => {
    if (loading || !signedIn) return setRequests([]);
    if (!isAdmin) return void refreshSubscription();
    let current = true;
    getDocs(query(collection(db, 'subscriptions'), where('status', '==', 'pending')))
      .then((snap) => Promise.all(snap.docs.map(async (d) => {
        const student = await getDoc(doc(db, 'users', d.id));
        return { uid: d.id, name: student.data()?.name || 'طالب', ...d.data() };
      })))
      .then((list) => current && setRequests(list.sort((a, b) => b.requestedAt?.toMillis() - a.requestedAt?.toMillis())))
      .catch(console.error);
    return () => { current = false; };
  }, [loading, signedIn, isAdmin, key, returns, open]);

  // the teacher's message: read on every load, page change, return to the site and opening of the list
  const [announcement, setAnnouncement] = useState(null);

  useEffect(() => {
    liveAnnouncement().then(setAnnouncement).catch(console.error);
  }, [key, returns, open]);

  useEffect(() => {
    const sent = () => setReturns((n) => n + 1);
    window.addEventListener('announcement', sent);
    return () => window.removeEventListener('announcement', sent);
  }, []);

  // until this account's list arrives, show no number rather than a wrong one
  const seen = !loading && record && record.uid === uid ? record.ids : null;
  const news = announcement ? [{ id: announcement.id, icon: '📢', title: 'رسالة من الأستاذ محمد المُرسي', text: announcement.text }] : [];
  const all = loading || !signedIn ? [] : // visitors get no notifications at all
     [...news, ...notificationsFor({ signedIn, isAdmin, requests, subscription: subscriptionError ? null : subscription })];
  // swiped away: saved with the read ones, marked "x:", so it stays removed on every device
  const items = all.filter((n) => !(record?.uid === uid && record.ids.includes(`x:${n.id}`)));
  const unread = seen ? items.filter((n) => !seen.includes(n.id)).length : 0;

  useEffect(() => {
    if (loading) return;
    const local = readLocal(uid);
    if (!uid) return setRecord({ uid, ids: local });
    let current = true;
    getDoc(doc(db, 'reads', uid))
      .then((snap) => current && setRecord({ uid, ids: [...new Set([...local, ...(snap.data()?.ids || [])])] }))
      .catch((e) => {
        console.error(e);
        if (current) setRecord({ uid, ids: local });
      });
    return () => { current = false; };
  }, [loading, uid]);

  // opening the list counts as reading it
  useEffect(() => {
    if (!open || !unread) return;
    const fresh = items.map((n) => n.id).filter((id) => !seen.includes(id));
    save([...seen, ...fresh]);
  }, [open, unread]);

  function save(list) {
    const ids = [...new Set(list)].slice(-300); // the database accepts 500 at most
    setRecord({ uid, ids });
    writeLocal(uid, ids);
    if (uid) setDoc(doc(db, 'reads', uid), { ids }).catch(console.error);
  }

  const remove = (id) => seen && save([...seen, id, `x:${id}`]);

  // pop-ups start once the home page has loaded, and go on from there
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started || !/^\/home\/?$/.test(pathname)) return;
    let timer;
    const wait = () => { timer = setTimeout(() => setStarted(true), START_MS); };
    if (document.readyState === 'complete') wait();
    else window.addEventListener('load', wait, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('load', wait);
    };
  }, [pathname, started]);

  const [dhikr, setDhikr] = useState(null); // the last one, kept in the list; it never counts on the bell
  const [popup, setPopup] = useState(null); // { text, title, important }
  const turn = useRef(1); // place in the loop: 0 is the teacher's message, then the adhkar
  const held = useRef(false); // a finger is on the pop-up: keep it there
  const dismiss = useRef(null);

  // what the loop needs, always up to date
  const feed = useRef({});
  feed.current = {
    open,
    ready: started && !loading && signedIn && Boolean(seen),
    message: announcement?.until > Date.now() && items.some((n) => n.id === announcement.id) ? announcement : null,
    // waiting to pop up: the teacher's message (on every load), then anything unread
    pending: items.filter((n) => !popped.has(`${uid}:${n.id}`) && (n.id === announcement?.id || !seen?.includes(n.id))),
  };

  // One loop for all pop-ups: new notifications first, and when there are none, the adhkar.
  useEffect(() => {
    let showing = null; // { until, id }
    let noteAt = 0; // earliest time for the next notification
    let dhikrAt = 0; // set when the loop starts

    const hide = (now) => {
      // after a dhikr a new notification does not have to wait
      noteAt = showing.id ? now + GAP_MS : now;
      dhikrAt = now + GAP_MS;
      showing = null;
      held.current = false;
      setPopup(null);
    };
    dismiss.current = () => showing && hide(Date.now());

    const tick = () => {
      const now = Date.now();
      const { open, ready, message, pending } = feed.current;
      // the gate after sign-in, a window or the list would hide the pop-up
      const covered = document.hidden || open || document.querySelector('.portal, dialog[open]');

      if (covered) {
        // whatever was in the list has been seen there, so it does not pop up after closing it
        if (open) {
          pending.forEach((n) => popped.add(`${uid}:${n.id}`));
          noteAt = now + GAP_MS;
        } else if (showing?.id) {
          popped.delete(showing.id); // hidden by something else: show it again
        }
        dhikrAt &&= now + GAP_MS; // a full pause after closing, not a new one straight away
        showing = null;
        held.current = false;
        setPopup(null);
        return;
      }
      if (showing) {
        if (now >= showing.until && !held.current) hide(now);
        return;
      }
      // the side menu is for changing pages: what is showing runs its time, and nothing new starts
      if (!ready || document.querySelector('.drawer.is-open')) return;
      dhikrAt ||= now + GAP_MS;

      const note = pending[0];
      if (note) {
        if (now < noteAt) return;
        const id = `${uid}:${note.id}`;
        popped.add(id);
        showing = { until: now + SHOW_MS, id };
        const important = note.id === message?.id;
        setPopup({ id: note.id, title: important ? `📢 ${note.title}` : `${note.icon} ${note.title}`, text: note.text, important });
        return;
      }
      if (now < dhikrAt) return;
      let place = turn.current % (adhkar.length + 1);
      if (place === 0 && !message) place = 1;
      turn.current = place + 1;
      showing = { until: now + SHOW_MS };
      if (place === 0) {
        setPopup({ id: message.id, title: '📢 رسالة من الأستاذ محمد المُرسي', text: message.text, important: true });
      } else {
        const text = adhkar[place - 1];
        setDhikr(text);
        setPopup({ text });
      }
    };

    setPopup(null); // signing in or out clears what was on the screen
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [uid]);

  useEffect(close, [key, close]);

  // a press outside or Escape closes the list
  useEffect(() => {
    if (!open) return;
    const outside = (e) => !box.current.contains(e.target) && close();
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      close();
      bell.current.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  return (
    <div className="notif" ref={box}>
      <button
        ref={bell}
        type="button"
        className="icon-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `الإشعارات، ${unread} جديد` : 'الإشعارات'}
        aria-expanded={open}
        aria-controls="notif-panel"
      >
        <Icon name="bell" />
        {unread > 0 && <span className="notif-badge" aria-hidden="true">{unread.toLocaleString('ar-EG')}</span>}
      </button>

      {!open && popup && (popup.id ? (
        // a notification: it can be swiped away
        <Swipe
          key={popup.id}
          className={popup.important ? 'dhikr-popup is-important' : 'dhikr-popup'}
          role={popup.important ? 'alert' : 'status'}
          onHold={(on) => { held.current = on; }}
          onRemove={() => {
            remove(popup.id);
            dismiss.current();
          }}
        >
          <strong>{popup.title}</strong>
          {popup.text}
        </Swipe>
      ) : (
        <div className="dhikr-popup" role="status">{popup.text}</div>
      ))}

      {open && (
        <div id="notif-panel" className="notif-panel">
          <h2>الإشعارات</h2>
          {signedIn && dhikr && (
            <ul>
              <li>
                <span className="notif-icon" aria-hidden="true">📿</span>
                <div><strong>{dhikr}</strong></div>
              </li>
            </ul>
          )}
          {items.length === 0 ? (
            <p className="notif-empty">لا توجد إشعارات</p>
          ) : (
            <ul>
              {items.map(({ id, icon, title, text, to, action }) => (
                <Swipe as="li" key={id} onRemove={() => remove(id)}>
                  <span className="notif-icon" aria-hidden="true">{icon}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                    {to && <Link to={to} className="text-btn" onClick={close}>{action}</Link>}
                  </div>
                </Swipe>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
