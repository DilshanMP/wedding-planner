import { addressFor, addressKind, linkQuery, shareMessage } from "./invite-studio";
import { formatLongDate } from "./dates";
import type { GuestLanguage } from "./invite-studio";
import type { Guest, Wedding } from "./types";

/**
 * WhatsApp invitations. Sri Lankan mobile numbers are written locally
 * (077 123 4567); wa.me needs the international form without "+" (94771234567).
 */
export function toWhatsAppNumber(phone: string): string | null {
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 10) digits = `94${digits.slice(1)}`;
  else if (digits.length === 9 && digits.startsWith("7")) digits = `94${digits}`;
  return /^\d{10,15}$/.test(digits) ? digits : null;
}

export function rsvpUrl(origin: string, guest: Guest): string {
  return `${origin}/rsvp/${guest.rsvpToken}`;
}

/** The animated invitation (which includes the RSVP). */
/** The guest's personal link; `to` tells the invitation how to greet them (You / You Both / You & Your Family). */
export function inviteUrl(origin: string, guest: Guest, lang?: GuestLanguage): string {
  return `${origin}/invite/${guest.rsvpToken}${linkQuery(addressKind(guest), lang)}`;
}

/** With a link the message keeps the surprise for the invitation itself; without one it carries the details. */
export function invitationMessage(wedding: Wedding, guest: Guest, link: string | null, lang: GuestLanguage = "en"): string {
  if (link) return `${lang === "si" ? "ආයුබෝවන්" : "Ayubowan"} ${guest.name} 🙏\n\n${shareMessage(link, addressKind(guest), lang)}`;
  const place = [wedding.venue, wedding.location].filter(Boolean).join(", ");
  const lines = [
    `Ayubowan ${guest.name} 🙏`,
    "",
    `${wedding.brideName} & ${wedding.groomName} warmly invite ${addressFor(guest).toLowerCase().replace("&", "and")} to celebrate our wedding on ${formatLongDate(wedding.weddingDate)}${place ? ` at ${place}` : ""}.`,
  ];
  return lines.join("\n");
}

export function whatsAppLink(guest: Guest, message: string): string | null {
  const number = toWhatsAppNumber(guest.phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null;
}

/** Without a number (a WhatsApp group, say), WhatsApp asks which chat to send to. */
export function whatsAppChatLink(guest: Guest, message: string): string {
  return whatsAppLink(guest, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
}
