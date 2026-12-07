import { describe, expect, it } from 'vitest';
import { canPickContact, isAppleTouchDevice, pickContact } from '../../src/ui/members/contacts';

const nav = (result: unknown) => ({ contacts: { select: async () => { if (result instanceof Error) throw result; return result as never; } } });

describe('contact picker', () => {
  it('is available only when navigator.contacts.select exists', () => {
    expect(canPickContact({})).toBe(false);
    expect(canPickContact(nav([]))).toBe(true);
  });
  it('returns the chosen name and first non-empty number', async () => {
    expect(await pickContact(nav([{ name: ['محمد الصراف'], tel: [' ', '+965 6660 4341'] }])))
      .toEqual({ name: 'محمد الصراف', phone: '+965 6660 4341' });
  });
  it('returns null when unsupported, cancelled, failing or without a number', async () => {
    expect(await pickContact({})).toBeNull();
    expect(await pickContact(nav([]))).toBeNull();
    expect(await pickContact(nav(new Error('cancelled')))).toBeNull();
    expect(await pickContact(nav([{ name: ['A'], tel: [] }]))).toBeNull();
  });
  it('detects iPhone / iPad', () => {
    expect(isAppleTouchDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true); // iPadOS
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isAppleTouchDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)).toBe(false);
  });
});
