// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectPlatform, isStandalone } from '../../src/ui/install/installState';
import { qrPath } from '../../src/ui/install/qr';

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';

describe('detectPlatform', () => {
  it('iPhone Safari vs other iPhone browsers', () => {
    expect(detectPlatform({ userAgent: IPHONE_SAFARI })).toEqual({ platform: 'ios', iosSafari: true });
    expect(detectPlatform({ userAgent: IPHONE_CHROME })).toEqual({ platform: 'ios', iosSafari: false });
  });
  it('an iPad that reports itself as a Mac is still iOS (touch screen)', () => {
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 5 }).platform).toBe('ios');
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 0 }).platform).toBe('desktop');
  });
  it('Android and desktop', () => {
    expect(detectPlatform({ userAgent: ANDROID }).platform).toBe('android');
    expect(detectPlatform({ userAgent: WINDOWS }).platform).toBe('desktop');
  });
});

describe('install prompt', () => {
  beforeEach(() => { vi.resetModules(); });

  it('keeps the browser event, opens it from our button once, and marks the app installed when accepted', async () => {
    const m = await import('../../src/ui/install/installState');
    m.listenForInstall(window);
    expect(await m.promptInstall()).toBe('unavailable');

    const prompt = vi.fn(async () => {});
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(m.install$.get().canPrompt).toBe(true);

    expect(await m.promptInstall()).toBe('accepted');
    expect(prompt).toHaveBeenCalledOnce();
    expect(m.install$.get()).toEqual({ canPrompt: false, installed: true });
    expect(await m.promptInstall()).toBe('unavailable'); // the event cannot be reused
  });

  it('standalone display mode counts as installed', () => {
    const win = { matchMedia: () => ({ matches: true }), navigator: {} } as unknown as Window;
    expect(isStandalone(win)).toBe(true);
  });
});

describe('QR code', () => {
  it('draws a square code with a quiet zone and dark modules', () => {
    const { size, d } = qrPath('https://hasan-alsarraf.github.io/hesba/');
    expect(size).toBeGreaterThanOrEqual(21 + 8);
    expect(d).toMatch(/^M4 4h1v1h-1z/); // the top-left finder pattern starts right after the quiet zone
  });
});
