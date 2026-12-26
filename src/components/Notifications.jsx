import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth.jsx';
import { notificationsFor } from '../notifications.js';

const KEY = 'seen-notifications';
const readSeen = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
};

export default function Notifications() {
  const { loading, signedIn } = useAuth();
  const { pathname, key } = useLocation();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const box = useRef(null);
  const bell = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  const items = loading ? [] : notificationsFor({ signedIn });
  const unread = items.filter((n) => !seen.includes(n.id)).length;

  // opening the list counts as reading it
  useEffect(() => {
    if (!open || !unread) return;
    const next = [...new Set([...seen, ...items.map((n) => n.id)])];
    setSeen(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: lasts until reload */ }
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
        aria-label={unread ? `الإشعارات، ${unread} جديد` : 'الإشعارات'}
        aria-expanded={open}
        aria-controls="notif-panel"
      >
        <Icon name="bell" />
        {unread > 0 && <span className="notif-badge" aria-hidden="true">{unread.toLocaleString('ar-EG')}</span>}
      </button>

      {open && (
        <div id="notif-panel" className="notif-panel">
          <h2>الإشعارات</h2>
          {items.length === 0 ? (
            <p className="notif-empty">لا توجد إشعارات</p>
          ) : (
            <ul>
              {items.map(({ id, icon, title, text, action }) => (
                <li key={id}>
                  <span className="notif-icon" aria-hidden="true">{icon}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                    {action && action.to !== pathname && (
                      <Link to={action.to} className="login-btn" onClick={close}>{action.label}</Link>
                    )}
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
