import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore/lite';
import { auth, db } from '../firebase.js';
import Icon from './Icon.jsx';
import { useAuth } from '../auth.jsx';
import { notificationsFor } from '../notifications.js';
import { GAP_MS, SHOW_MS, adhkar } from '../adhkar.js';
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

export default function Notifications() {
  const { loading, signedIn, isAdmin, subscription, subscriptionError, refreshSubscription } = useAuth();
  const { key } = useLocation();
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

  const [dhikr, setDhikr] = useState(null); // { text, unread }
  const [popup, setPopup] = useState(null); // { text, important }
  const turn = useRef(0); // place in the loop: 0 is the important message, then the adhkar
  const latest = useRef(null);
  latest.current = announcement;

  // One loop for all pop-ups, so two never show together. A new important message goes first.
  useEffect(() => {
    let timer;
    const step = () => {
      if (document.hidden) {
        timer = setTimeout(step, GAP_MS);
        return;
      }
      const message = latest.current?.until > Date.now() ? latest.current : null;
      let place = turn.current % (adhkar.length + 1);
      if (place === 0 && !message) place = 1;
      turn.current = place + 1;
      if (place === 0) {
        setPopup({ text: message.text, important: true });
      } else {
        const text = adhkar[place - 1];
        setDhikr({ text, unread: true });
        setPopup({ text });
      }
      timer = setTimeout(() => {
        setPopup(null);
        timer = setTimeout(step, GAP_MS);
      }, SHOW_MS);
    };

    setPopup(null);
    if (latest.current) {
      turn.current = 0;
      step();
    } else {
      timer = setTimeout(step, GAP_MS);
    }
    return () => clearTimeout(timer);
  }, [announcement?.id]);

  // seeing the list reads the dhikr too
  useEffect(() => {
    if (open && dhikr?.unread) setDhikr({ ...dhikr, unread: false });
  }, [open, dhikr]);

  // until this account's list arrives, show no number rather than a wrong one
  const seen = !loading && record && record.uid === uid ? record.ids : null;
  const news = announcement ? [{ id: announcement.id, icon: '📢', title: 'رسالة من الأستاذ محمد المُرسي', text: announcement.text }] : [];
  const items = loading ? [] : [...news, ...notificationsFor({ signedIn, isAdmin, requests, subscription: subscriptionError ? null : subscription })];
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

  const count = unread + (dhikr?.unread ? 1 : 0);

  // opening the list counts as reading it
  useEffect(() => {
    if (!open || !unread) return;
    const fresh = items.map((n) => n.id).filter((id) => !seen.includes(id));
    const ids = [...seen, ...fresh].slice(-300); // the database accepts 500 at most
    setRecord({ uid, ids });
    writeLocal(uid, ids);
    if (uid) setDoc(doc(db, 'reads', uid), { ids }).catch(console.error);
  }, [open, unread]);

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
        aria-label={count ? `الإشعارات، ${count} جديد` : 'الإشعارات'}
        aria-expanded={open}
        aria-controls="notif-panel"
      >
        <Icon name="bell" />
        {count > 0 && <span className="notif-badge" aria-hidden="true">{count.toLocaleString('ar-EG')}</span>}
      </button>

      {!open && popup && (
        <div className={popup.important ? 'dhikr-popup is-important' : 'dhikr-popup'} role={popup.important ? 'alert' : 'status'}>
          {popup.important && <strong>📢 رسالة من الأستاذ محمد المُرسي</strong>}
          {popup.text}
        </div>
      )}

      {open && (
        <div id="notif-panel" className="notif-panel">
          <h2>الإشعارات</h2>
          {dhikr && (
            <ul>
              <li>
                <span className="notif-icon" aria-hidden="true">📿</span>
                <div><strong>{dhikr.text}</strong></div>
              </li>
            </ul>
          )}
          {items.length === 0 ? (
            <p className="notif-empty">لا توجد إشعارات</p>
          ) : (
            <ul>
              {items.map(({ id, icon, title, text, to, action }) => (
                <li key={id}>
                  <span className="notif-icon" aria-hidden="true">{icon}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                    {to && <Link to={to} className="text-btn" onClick={close}>{action}</Link>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
