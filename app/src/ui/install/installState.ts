import { createStore, type Subscribable } from '../../data/sync';

/**
 * Where the user is, for the install instructions:
 * - ios: iPhone/iPad (Safari or another iOS browser): no install prompt, only "Add to Home Screen".
 * - android / desktop: Chromium browsers fire `beforeinstallprompt`; others get manual steps.
 */
export type Platform = 'ios' | 'android' | 'desktop';

export interface PlatformInfo {
  platform: Platform;
  /** iOS only: Safari itself (the Share button is at the bottom), not Chrome/Firefox for iOS. */
  iosSafari: boolean;
}

interface NavigatorLike { userAgent: string; maxTouchPoints?: number }

export function detectPlatform(nav: NavigatorLike = navigator): PlatformInfo {
  const ua = nav.userAgent;
  // iPadOS 13+ reports itself as a Mac; the touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  if (ios) return { platform: 'ios', iosSafari: !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) };
  return { platform: /Android/.test(ua) ? 'android' : 'desktop', iosSafari: false };
}

/** Which set of manual install steps fits this browser. */
export type InstallVariant = 'ios' | 'iosOther' | 'android' | 'desktop';

export function installVariant(): InstallVariant {
  const p = detectPlatform();
  if (p.platform === 'ios') return p.iosSafari ? 'ios' : 'iosOther';
  return p.platform;
}

/** True when running as the installed app (home-screen icon / desktop window), not in a browser tab. */
export function isStandalone(win: Window = window): boolean {
  return win.matchMedia?.('(display-mode: standalone)').matches === true
    || (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallState {
  /** The browser can show its own install dialog right now (Chrome/Edge/Samsung on Android and desktop). */
  canPrompt: boolean;
  /** Running installed, or installed during this visit. */
  installed: boolean;
}

let deferred: BeforeInstallPromptEvent | null = null;
const state = createStore<InstallState>({ canPrompt: false, installed: false });
export const install$: Subscribable<InstallState> = state;

/**
 * Call once at start-up, before React renders: the browser fires `beforeinstallprompt` early, and
 * keeping the event is the only way to open its install dialog later from our own button.
 */
export function listenForInstall(win: Window = window): void {
  state.set({ canPrompt: false, installed: isStandalone(win) });
  win.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    state.set({ ...state.get(), canPrompt: true });
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    state.set({ canPrompt: false, installed: true });
  });
}

/** Opens the browser's install dialog. Resolves 'unavailable' when there is none (show manual steps). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  deferred = null; // an event can be prompted only once
  state.set({ ...state.get(), canPrompt: false });
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') state.set({ canPrompt: false, installed: true });
  return outcome;
}

/** The public address of the app (what we share and encode in the QR code). */
export const appUrl = (): string => new URL(import.meta.env.BASE_URL || '/', location.origin).href;

const DISMISS_KEY = 'hesba.installHintDismissed';
export function installHintDismissed(): boolean {
  try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
}
export function dismissInstallHint(): void {
  try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
}
