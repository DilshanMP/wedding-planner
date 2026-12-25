"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, ExternalLink, ImageIcon, MessageCircle } from "lucide-react";
import { ADDRESS_KINDS, ADDRESS_TEXT, inviteLink, linkPicture, shareMessage, type InviteDesign } from "@/lib/domain/invite-studio";
import { publicOrigin } from "@/lib/public-origin";
import { LangToggle } from "./lang-toggle";
import { preparePicture, sendPicture } from "@/lib/send-picture";
import { useToast } from "@/components/shell/toast";

/** Link, QR code, WhatsApp and copy for one published invitation. */
export function SharePanel({ slug, design }: { slug: string; design: InviteDesign }) {
  const toast = useToast();
  // Who this link is for: it changes the greeting, the picture in the chat and the words sent.
  const [to, setTo] = useState(design.publicAddress);
  // The language of the picture, the message and the invitation the guest opens.
  const [lang, setLang] = useState(design.language ?? "en");
  const [qr, setQr] = useState<{ link: string; url: string } | null>(null);
  // Only rendered in the browser (studio pages wait for the wedding to load).
  const link = inviteLink(typeof window === "undefined" ? "" : publicOrigin(window.location.origin), slug, to, lang);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(link, { margin: 1, width: 640, errorCorrectionLevel: "M", color: { dark: "#3B2A26", light: "#FFFFFF" } }).then(
      (url) => alive && setQr({ link, url }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [link]);

  const message = shareMessage(link, to, lang);
  useEffect(() => preparePicture(to, lang), [to, lang]);
  const picture = async () => {
    try {
      const sent = await sendPicture(to, lang, message);
      if (sent) toast(sent.how === "saved" ? "Picture saved. Attach it in the chat and paste the message under it." : sent.copied ? "The message is copied too. Paste it as the caption." : "Copy the link above and paste it as the caption.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't share the picture.", "danger");
    }
  };

  const code = qr?.link === link ? qr.url : null;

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
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-ink-muted">Who are you sending it to?</span>
        <div role="radiogroup" aria-label="This link is for" className="flex flex-wrap gap-2">
          {ADDRESS_KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={to === k} className="wos-chip" onClick={() => setTo(k)}>{ADDRESS_TEXT[k].en}</button>
          ))}
          <button type="button" role="radio" aria-checked={to === "none"} className="wos-chip" onClick={() => setTo("none")}>Everyone</button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-ink-muted">Which language?</span>
        <LangToggle lang={lang} onChange={setLang} className="self-start" label="Language of the picture and message" />
      </div>
      <figure className="m-0 flex flex-col gap-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- the same static picture chats fetch */}
        <img src={linkPicture(to, lang)} alt={`Gilded card with “${lang === "si" ? "ආරාධනාවයි" : "An Invitation"}”${to === "none" ? "" : ` for ${ADDRESS_TEXT[to].en}`}`} width={1200} height={630} className="h-auto w-full max-w-[420px] rounded-[var(--radius-md)] border border-line" />
        <figcaption className="text-[13px] text-ink-muted">WhatsApp shows this picture with your link. Your names and the date stay hidden until the guest opens the link. In WhatsApp, wait a few seconds for the picture to appear above your message before you press send. If only the link shows, use “Send as picture” and paste the copied message as its caption.</figcaption>
      </figure>
      <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface-sunken px-3 py-2">
        <input readOnly value={link} aria-label="Invitation link" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={copy}><Copy className="wos-icon" aria-hidden="true" />Copy</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="wos-btn wos-btn--primary wos-btn--sm" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><MessageCircle className="wos-icon" aria-hidden="true" />WhatsApp</a>
        <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={() => void picture()}><ImageIcon className="wos-icon" aria-hidden="true" />Send as picture</button>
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
