import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import Sidebar from './Sidebar.jsx';
import Welcome from './Welcome.jsx';
import ProfileDialog from './ProfileDialog.jsx';
import LoginNotice from './LoginNotice.jsx';
import { useAuth } from '../auth.jsx';

// Navbar + sidebar shared by every page after the intro.
export default function Layout() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const wasOpen = useRef(false);
  const { profileOpen, welcome, signedIn } = useAuth();
  const { pathname, state, key } = useLocation();
  const [notice, setNotice] = useState(false);
  const hideNotice = useCallback(() => setNotice(false), []);
  const close = useCallback(() => setOpen(false), []);
  // true once the gate has finished checking the account
  const [checked, setChecked] = useState(false);
  const onChecked = useCallback(() => setChecked(true), []);

  // "sign in first": shows for a few seconds, and again on every new press
  useEffect(() => {
    if (!state?.needLogin || signedIn) return setNotice(false);
    setNotice(true);
    const timer = setTimeout(hideNotice, 5000);
    return () => clearTimeout(timer);
  }, [key, state, signedIn, hideNotice]);

  // A new page, and the page seen after the profile form or the gate, starts from the top.
  // The phone keyboard can leave the page behind them scrolled down.
  const covered = profileOpen || (welcome && signedIn);
  useEffect(() => {
    if (covered) return;
    // the site scrolls inside #root; the window itself can still be pushed by the keyboard
    const toTop = () => {
      document.getElementById('root').scrollTo(0, 0);
      window.scrollTo(0, 0);
    };
    toTop();
    // once more after the keyboard has finished closing
    const timer = setTimeout(toTop, 400);
    return () => clearTimeout(timer);
  }, [covered, pathname]);

  useEffect(() => {
    if (!welcome) setChecked(false);
  }, [welcome]);

  // Close when the page changes (also covers the browser's back button).
  useEffect(close, [pathname, close]);

  // Give focus back to the menu button after closing.
  useEffect(() => {
    if (wasOpen.current && !open) menuRef.current.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  return (
    <div className={notice ? 'app needs-login' : 'app'}>
      <Navbar ref={menuRef} open={open} onMenu={() => setOpen(true)} />
      {notice && <LoginNotice />}
      <Sidebar open={open} onClose={close} />
      <main className="page">
        <Outlet />
      </main>
      {/* during sign-in the gate closes first, then a new student gets the profile form */}
      {profileOpen && (!welcome || checked) && <ProfileDialog />}
      {welcome && signedIn && <Welcome onChecked={onChecked} />}
    </div>
  );
}
