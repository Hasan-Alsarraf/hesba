/**
 * Picking a phone number from the device's contacts.
 *
 * - Android Chrome (and iOS Safari with its "Contact Picker API" flag on) support the Contact Picker
 *   API: the app opens the contact list and receives the chosen name and number.
 * - iPhone Safari by default does not, but its keyboard shows "AutoFill Contact" above a phone field
 *   marked autocomplete="tel"; choosing a contact there fills the number (and the name field).
 */

interface ContactInfo { name?: string[]; tel?: string[] }
interface ContactsManager {
  select(props: ('name' | 'tel')[], options?: { multiple?: boolean }): Promise<ContactInfo[]>;
}

type Nav = { contacts?: Partial<ContactsManager> };

export function canPickContact(nav: Nav | undefined = globalThis.navigator as Nav | undefined): boolean {
  return typeof nav?.contacts?.select === 'function';
}

export function isAppleTouchDevice(ua = globalThis.navigator?.userAgent ?? '', touch = globalThis.navigator?.maxTouchPoints ?? 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
}

/** Opens the system contact list. Resolves null when unsupported, cancelled or the contact has no number. */
export async function pickContact(nav: Nav | undefined = globalThis.navigator as Nav | undefined): Promise<{ name: string; phone: string } | null> {
  if (!canPickContact(nav)) return null;
  try {
    const [c] = await nav!.contacts!.select!(['name', 'tel'], { multiple: false });
    const phone = c?.tel?.find((t) => t.trim())?.trim();
    if (!phone) return null;
    return { name: c.name?.find((n) => n.trim())?.trim() ?? '', phone };
  } catch {
    return null;
  }
}
