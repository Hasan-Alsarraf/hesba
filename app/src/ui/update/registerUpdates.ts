import { registerSW } from 'virtual:pwa-register';
import { setUpdateReady, UPDATE_CHECK_MS } from './updateState';

/** Checks closer together than this are skipped (iOS can fire focus, pageshow and visibilitychange together). */
const MIN_GAP_MS = 15_000;

/**
 * Registers the service worker and asks the site for a new version right at start, whenever the
 * app comes back to the screen (iPhone keeps an installed app frozen in the background and resumes
 * it without reloading), when the connection returns, and hourly while it stays open. A found
 * version downloads quietly; once it is ready the banner appears (also at the next start if the
 * app was closed first), and the switch happens only when the user taps "Update now".
 */
export function startUpdateChecks(): void {
  if (!('serviceWorker' in navigator)) return;
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      setUpdateReady(() => update(true));
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      let last = 0;
      const check = () => {
        if (!navigator.onLine || reg.installing || Date.now() - last < MIN_GAP_MS) return;
        last = Date.now();
        void reg.update().catch(() => { /* offline or the site is down: try later */ });
      };
      check();
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('pageshow', check);
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
    },
  });
}
