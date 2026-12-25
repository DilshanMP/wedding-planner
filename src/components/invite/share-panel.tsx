"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, ExternalLink, MessageCircle } from "lucide-react";
import { inviteLink, shareMessage, type InviteContent, type InviteDesign } from "@/lib/domain/invite-studio";
import { coupleNames, localise } from "@/lib/domain/invite-i18n";
import { useToast } from "@/components/shell/toast";
import { gateLinkPicture } from "./card-picture";

/** Link, QR code, WhatsApp and copy for one published invitation. */
export function SharePanel({ slug, content, design }: { slug: string; content: InviteContent; design: InviteDesign }) {
  const toast = useToast();
  const [qr, setQr] = useState<{ slug: string; url: string } | null>(null);
  // Only rendered in the browser (studio pages wait for the wedding to load).
  const link = inviteLink(typeof window === "undefined" ? "" : window.location.origin, slug);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(link, { margin: 1, width: 640, errorCorrectionLevel: "M", color: { dark: "#3B2A26", light: "#FFFFFF" } }).then(
      (url) => alive && setQr({ slug, url }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [link, slug]);

  const lang = design.language ?? "en";
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => {
    if (design.opening !== "gate") return;
    let alive = true;
    let url: string | null = null;
    gateLinkPicture(content, design, lang).then(
      (blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setPicture(url);
      },
      () => {},
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [content, design, lang]);
  const code = qr?.slug === slug ? qr.url : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Link copied.");
    } catch {
      toast("Couldn't copy — select the link and copy it.", "danger");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {design.opening === "gate" && picture && (
        <figure className="m-0 flex flex-col gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser */}
          <img src={picture} alt="The closed garden doors tied with a ribbon, with your names and “tap to open”" className="aspect-[1200/630] w-full max-w-[420px] rounded-[var(--radius-md)] border border-line" />
          <figcaption className="text-[13px] text-ink-muted">WhatsApp shows this picture with your link. When a guest taps it, these doors open into the invitation. After changing names or the date, publish again to update it.</figcaption>
        </figure>
      )}
      <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface-sunken px-3 py-2">
        <input readOnly value={link} aria-label="Invitation link" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={copy}><Copy className="wos-icon" aria-hidden="true" />Copy</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="wos-btn wos-btn--primary wos-btn--sm" href={`https://wa.me/?text=${encodeURIComponent(shareMessage(coupleNames(localise(content, "", lang).content, lang), link, lang))}`} target="_blank" rel="noreferrer"><MessageCircle className="wos-icon" aria-hidden="true" />WhatsApp</a>
        <a className="wos-btn wos-btn--secondary wos-btn--sm" href={link} target="_blank" rel="noreferrer"><ExternalLink className="wos-icon" aria-hidden="true" />Open</a>
        {code && <a className="wos-btn wos-btn--secondary wos-btn--sm" href={code} download={`invitation-qr-${slug}.png`}><Download className="wos-icon" aria-hidden="true" />QR code</a>}
      </div>
      {code && (
        // eslint-disable-next-line @next/next/no-img-element -- generated data URL
        <img src={code} alt={`QR code for ${link}`} className="size-40 self-start rounded-[var(--radius-md)] border border-line bg-white p-2" />
      )}
    </div>
  );
}
