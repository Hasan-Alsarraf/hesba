import { registerSW } from 'virtual:pwa-register';
import { setUpdateReady, UPDATE_CHECK_MS } from './updateState';

/**
 * Registers the service worker and looks for a new version when the app comes back to the screen
 * and every hour while it stays open: an installed app on iPhone can live in the background for
 * days and would otherwise only check when fully restarted. A found version downloads quietly and
 * waits; the banner asks before switching, so nothing being typed is lost.
 */
export function startUpdateChecks(): void {
  if (!('serviceWorker' in navigator)) return;
  const update = registerSW({
    onNeedRefresh() {
      setUpdateReady(() => update(true));
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        if (navigator.onLine && !reg.installing) void reg.update().catch(() => { /* offline or the site is down: try later */ });
      };
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    },
  });
}
