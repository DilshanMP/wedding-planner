import type { Metadata } from "next";
import { headers } from "next/headers";
import { coupleNames, localise } from "@/lib/domain/invite-i18n";
import { SLUG_RE, normalizeProject, type PublishedSnapshot } from "@/lib/domain/invite-studio";

/**
 * What WhatsApp, Viber, Messenger… show for an invitation link: the closed
 * garden doors with the couple's names (drawn when they published), instead of
 * a bare address. Server only.
 */

const PREVIEW_BOTS = /whatsapp|facebookexternalhit|facebot|viber|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|line-poker|pinterest/i;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const GENERAL_PICTURE = "/everafter/gate/link.jpg";

export type LinkKind = "i" | "invite";

/** Reads one invitation the way its guest does (signed out, by its own link). */
async function lookup(kind: LinkKind, key: string): Promise<PublishedSnapshot | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !(kind === "i" ? SLUG_RE : UUID_RE).test(key)) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${kind === "i" ? "published_invitation" : "invitation_lookup"}`, {
      method: "POST",
      headers: { apikey: anon, "Content-Type": "application/json" },
      body: JSON.stringify(kind === "i" ? { p_slug: key } : { token: key }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as PublishedSnapshot | { design?: PublishedSnapshot | null } | null;
    return (kind === "i" ? (data as PublishedSnapshot | null) : (data as { design?: PublishedSnapshot | null } | null)?.design) ?? null;
  } catch {
    return null; // the general picture is shown instead
  }
}

export async function linkMetadata(kind: LinkKind, key: string): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : "";
  // Looking an invitation up counts as opening it, so only do it for chat previews.
  const snap = PREVIEW_BOTS.test(h.get("user-agent") ?? "") ? await lookup(kind, key) : null;

  let title = "You're invited 💌";
  let description = "Tap to open our wedding invitation.";
  let image = GENERAL_PICTURE;
  if (snap) {
    const p = normalizeProject({ id: snap.projectId, content: snap.content, design: snap.design }, snap.publishedAt);
    const lang = p.design.language ?? "en";
    const names = coupleNames(localise(p.content, "", lang).content, lang).join(" & ");
    title = `${names} 💌`;
    if (lang === "si") description = "අපගේ විවාහ ආරාධනාව විවෘත කරන්න ස්පර්ශ කරන්න.";
    // A new address after each publish, so chats don't keep an old picture.
    if (snap.linkPicture) image = `/${kind}/${encodeURIComponent(key)}/picture?v=${Date.parse(snap.publishedAt) || 0}`;
  }
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", images: [{ url: `${origin}${image}`, width: 1200, height: 630, type: "image/jpeg", alt: title }] },
    twitter: { card: "summary_large_image" },
  };
}

/** The picture itself, for /i/<slug>/picture and /invite/<token>/picture. */
export async function linkPictureResponse(kind: LinkKind, key: string, request: Request): Promise<Response> {
  const base64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec((await lookup(kind, key))?.linkPicture ?? "")?.[1];
  if (!base64) return Response.redirect(new URL(GENERAL_PICTURE, request.url), 302);
  return new Response(new Uint8Array(Buffer.from(base64, "base64")), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=86400" },
  });
}
