import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';
import JourneyButton from './JourneyButton.jsx';
import SubscriptionCounter from './SubscriptionCounter.jsx';
import Notifications from './Notifications.jsx';
import FullscreenButton from './FullscreenButton.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { useAuth } from '../auth.jsx';

// the first two names; "عبد الرحمن" and "أبو بكر" count as one name each
const shortName = (full) => full.match(/(?:(?:عبد|أبو|ابو) )?\S+/g)?.slice(0, 2).join(' ') || full;

const Navbar = forwardRef(function Navbar({ open, onMenu }, menuRef) {
  const { loading, signedIn, name, profile, isAdmin, openProfile, logout } = useAuth();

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
        منصة المُرسي
      </Link>

      {/* actions on the far side: the journey first, then the small buttons, then the account */}
      <div className="nav-end">
        <SubscriptionCounter />
        <JourneyButton inNavbar />
        <Notifications />
        <ThemeToggle />
        <FullscreenButton className="icon-btn nav-full" />
      </div>

      {/* wide screens only: on phones the account lives in the sidebar */}
      {!loading && (
        <div className="account">
          {signedIn && (
            <button type="button" className={isAdmin ? 'user-chip is-admin' : 'user-chip'} onClick={openProfile} title="تعديل الملف الشخصي">
              <Avatar />
              <span className="user-info">
                <strong>{shortName(name)}</strong>
                <small>{isAdmin ? 'المعلم - مدير المنصة' : profile?.subject ? `${profile.level} - ${profile.subject}` : 'أكمل بياناتك'}</small>
              </span>
            </button>
          )}
          {signedIn ? (
            <button type="button" className="icon-btn" onClick={logout} aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <Icon name="logout" />
            </button>
          ) : (
            <Link to="/login" className="login-btn login-target">تسجيل الدخول</Link>
          )}
        </div>
      )}
    </header>
  );
});

export default Navbar;
