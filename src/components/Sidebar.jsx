import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { links, adminLinks, journeyLinks } from '../links.js';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import FullscreenButton from './FullscreenButton.jsx';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';
import { colorOf } from '../subscription.js';

export default function Sidebar({ open, onClose }) {
  const closeRef = useRef(null);
  const { loading, signedIn, name, profile, isAdmin, openProfile, logout, subscription } = useAuth();
  // only a running subscription colors the student's card
  const color = !loading && signedIn && !isAdmin ? colorOf(subscription) : 'red';
  const card = isAdmin ? ' is-admin' : color === 'red' ? '' : ` sub-${color}`;

  // a student's card is shown on the home and journey pages only; the teacher and guests always have theirs
  const { pathname } = useLocation();
  const wanted = !signedIn || isAdmin || /^\/(home|journey)\/?$/.test(pathname);
  // decided while the sidebar is open and kept while it slides away, so nothing changes in front of the eyes
  const shown = useRef(wanted);
  if (open) shown.current = wanted;
  const showCard = shown.current;
  const onJourney = useRef(false);
  if (open) onJourney.current = /^\/journey\/?$/.test(pathname);

  useEffect(() => {
    if (!open) return;
    closeRef.current.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const scroller = document.getElementById('root');
    scroller.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      scroller.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <div className={open ? 'drawer is-open' : 'drawer'}>
      <div className="backdrop" onClick={onClose} aria-hidden="true" />
      <aside id="sidebar" className="sidebar" role="dialog" aria-modal="true" aria-label="القائمة الجانبية">
        <div className="sidebar-banner">
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق القائمة">
            <Icon name="close" />
          </button>
          <p>منصة المُرسي</p>
          <span /> {/* keeps the name centered */}
        </div>

        {showCard && (
          <div className={`user-card${card}`}>
            <Avatar />
            <p className="user-name">{loading ? '…' : name}</p>
            {isAdmin ? (
              <p className="admin-badge">مدير المنصة</p>
            ) : profile ? (
              <dl className="user-details">
                <div><dt>المرحلة</dt><dd>{profile.level}</dd></div>
                <div><dt>المادة</dt><dd>{profile.subject || 'لم تحدد'}</dd></div>
                <div><dt>الموبايل</dt><dd dir="ltr">{profile.phone}</dd></div>
              </dl>
            ) : (
              <p className="user-status">{signedIn ? 'أكمل بياناتك' : 'سجّل الدخول لإنشاء ملفك'}</p>
            )}
            {loading ? null : signedIn ? (
              <div className="user-actions">
                <button type="button" className="login-btn" onClick={() => { onClose(); openProfile(); }}>تعديل الملف</button>
                <button type="button" className="login-btn is-quiet" onClick={logout}>خروج</button>
              </div>
            ) : (
              <Link to="/login" className="login-btn" onClick={onClose}>تسجيل الدخول</Link>
            )}
          </div>
        )}

        <nav className="sidebar-links" aria-label="القائمة الجانبية">
          {[...(onJourney.current ? journeyLinks : []), ...links, ...(isAdmin ? adminLinks : [])].map(({ to, label, icon }, i) => (
            <NavLink key={to} to={to} onClick={onClose} style={{ '--i': i }}>
              <Icon name={icon} />
              {label}
            </NavLink>
          ))}
        </nav>

        <ThemeToggle className="sidebar-full sidebar-theme" withText />
        <FullscreenButton className="sidebar-full" withText />
      </aside>
    </div>
  );
}
