// Keeps the phone screen on while the site is open and in front.
// Uses the Screen Wake Lock API (Chrome on Android, Safari 16.4+ on iPhone).

let lock = null;
let asking = false;

async function keepAwake() {
  if (!('wakeLock' in navigator) || document.hidden || asking || (lock && !lock.released)) return;
  asking = true;
  try {
    lock = await navigator.wakeLock.request('screen');
    // if the phone takes the lock away while the page is still in front, ask again
    lock.addEventListener('release', () => setTimeout(keepAwake, 1000));
  } catch {
    // refused (for example in battery saver): the next touch tries again
  } finally {
    asking = false;
  }
}

keepAwake();
// the lock is lost when the user leaves the page, so take it again on return
document.addEventListener('visibilitychange', keepAwake);
window.addEventListener('pageshow', keepAwake);
// some phones only allow it after the user touches the page
document.addEventListener('click', keepAwake, true);
document.addEventListener('touchend', keepAwake, { capture: true, passive: true });
