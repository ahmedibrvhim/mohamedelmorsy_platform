import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';
import { useAuth } from '../auth.jsx';

const Navbar = forwardRef(function Navbar({ open, onMenu }, menuRef) {
  const { loading, signedIn, name, profile, openProfile, logout } = useAuth();

  return (
    <header className="navbar">
      <button
        ref={menuRef}
        type="button"
        className="icon-btn"
        onClick={onMenu}
        aria-label="فتح القائمة"
        aria-expanded={open}
        aria-controls="sidebar"
      >
        <Icon name="menu" />
      </button>

      <Link to="/home" className="brand">
        <span aria-hidden="true">🧭</span> منصة الحوت
      </Link>

      {/* wide screens only: on phones the account lives in the sidebar */}
      {!loading && (
        <div className="account">
          {signedIn && (
            <button type="button" className="user-chip" onClick={openProfile} title="تعديل الملف الشخصي">
              <Avatar />
              <span className="user-info">
                <strong>{name}</strong>
                <small>{profile?.subject ? `${profile.level} - ${profile.subject}` : 'أكمل بياناتك'}</small>
              </span>
            </button>
          )}
          {signedIn ? (
            <button type="button" className="icon-btn" onClick={logout} aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <Icon name="logout" />
            </button>
          ) : (
            <Link to="/login" className="login-btn">تسجيل الدخول</Link>
          )}
        </div>
      )}
    </header>
  );
});

export default Navbar;
