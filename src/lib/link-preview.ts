import type { Metadata } from "next";
import { headers } from "next/headers";
import { ADDRESS_KINDS, ADDRESS_TEXT, linkLanguage, linkPicture, linkQuery, type AddressKind } from "@/lib/domain/invite-studio";

const WORDS = {
  si: { title: "ආරාධනාවයි 💌", open: "විවෘත කිරීමට ස්පර්ශ කරන්න" },
  en: { title: "An Invitation 💌", open: "Tap to open" },
};

/**
 * What WhatsApp, Viber, Messenger… show for an invitation link: a gilded card
 * with "an invitation" and who it is for (`?to=`), in the language the sender
 * chose (`&lang=`). It never says whose or what: guests find that out when the
 * doors open. Server only.
 */
export async function linkMetadata(path: string, searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<Metadata> {
  const { to, lang: asked } = await searchParams;
  const kind = ADDRESS_KINDS.includes(to as AddressKind) ? (to as AddressKind) : null;
  const asks = linkLanguage(asked);
  const lang = asks ?? "si";
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : "";
  // WhatsApp asks for the page's own address (og:url) before it shows a picture.
  const url = `${origin}${path}${linkQuery(kind, asks)}`;
  const { title, open } = WORDS[lang];
  const description = kind ? ADDRESS_TEXT[kind][lang] : open;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", url, images: [{ url: `${origin}${linkPicture(kind, lang)}`, width: 1200, height: 630, type: "image/jpeg", alt: title }] },
    twitter: { card: "summary_large_image" },
  };
}
