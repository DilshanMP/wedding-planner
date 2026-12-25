import type { Metadata } from "next";
import { headers } from "next/headers";
import { ADDRESS_KINDS, ADDRESS_TEXT, linkPicture, type AddressKind } from "@/lib/domain/invite-studio";

/**
 * What WhatsApp, Viber, Messenger… show for an invitation link: the closed
 * garden doors with "an invitation" and who it is for (`?to=`). It never says
 * whose or what: guests find that out when the doors open. Server only.
 */
export async function linkMetadata(path: string, searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<Metadata> {
  const { to } = await searchParams;
  const kind = ADDRESS_KINDS.includes(to as AddressKind) ? (to as AddressKind) : null;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : "";
  // WhatsApp asks for the page's own address (og:url) before it shows a picture.
  const url = `${origin}${path}${kind ? `?to=${kind}` : ""}`;
  const title = "ආරාධනාවයි 💌";
  const description = kind ? `${ADDRESS_TEXT[kind].si} · ${ADDRESS_TEXT[kind].en}` : "විවෘත කිරීමට ස්පර්ශ කරන්න · Tap to open";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", url, images: [{ url: `${origin}${linkPicture(kind)}`, width: 1200, height: 630, type: "image/jpeg", alt: title }] },
    twitter: { card: "summary_large_image" },
  };
}
