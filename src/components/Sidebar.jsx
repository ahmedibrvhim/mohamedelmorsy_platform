import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { links } from '../links.js';
import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

export default function Sidebar({ open, onClose }) {
  const closeRef = useRef(null);
  const { loading, signedIn, name, email, logout } = useAuth();

  useEffect(() => {
    if (!open) return;
    closeRef.current.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <div className={open ? 'drawer is-open' : 'drawer'}>
      <div className="backdrop" onClick={onClose} aria-hidden="true" />
      <aside id="sidebar" className="sidebar" role="dialog" aria-modal="true" aria-label="القائمة الجانبية">
        <div className="user-card">
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق القائمة">
            <Icon name="close" />
          </button>
          <Avatar />
          <p className="user-name">{loading ? '…' : name}</p>
          <p className="user-status">{signedIn ? email : `مسجل الدخول كـ ${name}`}</p>
          {loading ? null : signedIn ? (
            <button type="button" className="login-btn is-quiet" onClick={logout}>تسجيل الخروج</button>
          ) : (
            <Link to="/login" className="login-btn" onClick={onClose}>تسجيل الدخول</Link>
          )}
        </div>

        <nav className="sidebar-links" aria-label="القائمة الجانبية">
          {links.map(({ to, label, icon }, i) => (
            <NavLink key={to} to={to} onClick={onClose} style={{ '--i': i }}>
              <Icon name={icon} />
              {label}
            </NavLink>
          ))}
        </nav>

        <Link to="/" className="sidebar-exit" onClick={onClose}>
          <Icon name="back" />
          الصفحة الأولى
        </Link>
      </aside>
    </div>
  );
}
