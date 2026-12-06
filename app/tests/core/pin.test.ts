import { describe, expect, it } from 'vitest';
import { hashPin, isValidPin, normalizePin, verifyPin } from '../../src/core/pin';

describe('pin', () => {
  it('verifies the right PIN and rejects a wrong one', async () => {
    const stored = await hashPin('1234');
    expect(await verifyPin('1234', stored)).toBe(true);
    expect(await verifyPin('1235', stored)).toBe(false);
    expect(await verifyPin('', stored)).toBe(false);
  });

  it('never stores the PIN itself', async () => {
    const { hash, salt } = await hashPin('482913');
    expect(hash).not.toContain('482913');
    expect(salt).not.toContain('482913');
    expect(hash).not.toBe('482913');
    // 256-bit output and 16-byte salt, base64.
    expect(atob(hash)).toHaveLength(32);
    expect(atob(salt)).toHaveLength(16);
  });

  it('uses a fresh random salt each time, and a given salt is reproducible', async () => {
    const a = await hashPin('1234');
    const b = await hashPin('1234');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    const salt = new Uint8Array(16).fill(7);
    const c = await hashPin('1234', salt);
    const d = await hashPin('1234', salt);
    expect(c).toEqual(d);
  });

  it('accepts Arabic-Indic digits as the same PIN', async () => {
    const stored = await hashPin('1234');
    expect(await verifyPin('١٢٣٤', stored)).toBe(true);
    expect(normalizePin(' ١٢٣٤٥٦ ')).toBe('123456');
  });

  it('rejects PINs that are not 4 to 6 digits', async () => {
    for (const bad of ['', '1', '123', '1234567', '12a4', '12 34', '12.4']) {
      expect(isValidPin(bad)).toBe(false);
      await expect(hashPin(bad)).rejects.toThrow();
    }
    for (const ok of ['1234', '12345', '123456', '٠٠٠٠']) expect(isValidPin(ok)).toBe(true);
    const stored = await hashPin('1234');
    expect(await verifyPin('123', stored)).toBe(false);
  });

  it('returns false for malformed stored data instead of throwing', async () => {
    expect(await verifyPin('1234', { hash: '%%%', salt: '%%%' })).toBe(false);
  });
});
