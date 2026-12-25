import { FONTS, type GuestLanguage, type InviteContent, type InviteDesign } from "@/lib/domain/invite-studio";
import { clock, coupleNames, localise, longDate, words } from "@/lib/domain/invite-i18n";
import { SI_DISPLAY, SI_TEXT } from "@/lib/domain/sinhala-text";
import { mix } from "@/lib/theme-colors";
import { gateTints } from "./gate-art";

/**
 * The garden-gate invitation as one picture to send on WhatsApp: the carved
 * frame in the wedding colours with the names, message, date and venue.
 */
const W = 1080;
const H = 1446; // the frame art is 896 × 1200
const CX = W / 2;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't load the card art."));
    img.src = src;
  });
}

/** Splits text into lines that fit `width`, at most `max` lines (the last one ends with "…"). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  if (lines.length <= max) return lines;
  const cut = lines.slice(0, max);
  cut[max - 1] = `${cut[max - 1].replace(/[\s,.;:]+$/, "")}…`;
  return cut;
}

export async function gateCardPicture(content: InviteContent, design: InviteDesign, lang: GuestLanguage): Promise<Blob> {
  const w = words(lang);
  const { content: c } = localise(content, "", lang);
  const si = lang === "si";
  const [first, second] = coupleNames(c, lang);
  const latinScript = FONTS[design.fonts.names].family;
  const script = si ? SI_DISPLAY : latinScript;
  const head = si ? SI_TEXT : FONTS[design.fonts.headings].family;
  const body = si ? SI_TEXT : FONTS[design.fonts.body].family;
  const ink = mix(design.colors.ink, "#000000", 0.25);
  const accent = design.colors.accent;

  const kicker = si ? w.gettingMarried : w.gettingMarried.toUpperCase();
  const date = si ? longDate(c.date, lang) : longDate(c.date, lang).toUpperCase();
  const time = c.onwards && c.ceremonyTime ? `${c.ceremonyTitle} · ${w.onwards(clock(c.ceremonyTime, lang))}` : c.time ? clock(c.time, lang) : "";
  const sample = `${kicker} ${c.brideName} ${c.groomName} ${c.inviteMessage} ${date} ${time} ${c.venueName} ${c.address}`;

  const [art] = await Promise.all([
    loadImage("/everafter/gate/frame-gold.webp"),
    // Fetch just the font files this text needs (Sinhala fonts load by character range).
    ...[`64px ${script}`, `84px ${latinScript}`, `700 28px ${head}`, `italic 28px ${body}`, `28px ${body}`].map((f) => document.fonts.load(f, sample).catch(() => [])),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't draw the picture.");

  // Paper in the wedding colours, then the champagne-gold carving on top (as on the invitation).
  const paper = ctx.createRadialGradient(CX, H * 0.5, 120, CX, H * 0.5, H * 0.62);
  paper.addColorStop(0, design.colors.card);
  paper.addColorStop(0.6, design.colors.background);
  paper.addColorStop(1, mix(design.colors.background, design.colors.floralA, 0.4));
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(art, 0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const spacing = (px: number) => {
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
  };
  const fit = (text: string, font: (size: number) => string, start: number, maxWidth: number) => {
    let size = start;
    ctx.font = font(size);
    while (size > 24 && ctx.measureText(text).width > maxWidth) ctx.font = font((size -= 2));
  };

  // Kicker
  ctx.fillStyle = ink;
  spacing(si ? 0 : 5);
  fit(kicker, (s) => `700 ${s}px ${head}`, si ? 36 : 27, 540);
  ctx.fillText(kicker, CX, 470);
  spacing(0);

  // Names
  fit(first, (s) => `${s}px ${script}`, 128, 580);
  ctx.fillText(first, CX, 625);
  ctx.fillStyle = accent;
  ctx.font = `84px ${latinScript}`;
  ctx.fillText("&", CX, 712);
  ctx.fillStyle = ink;
  fit(second, (s) => `${s}px ${script}`, 128, 580);
  ctx.fillText(second, CX, 818);

  // Divider
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(CX - 120, 872);
  ctx.lineTo(CX - 20, 872);
  ctx.moveTo(CX + 20, 872);
  ctx.lineTo(CX + 120, 872);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(CX, 860);
  ctx.lineTo(CX + 12, 872);
  ctx.lineTo(CX, 884);
  ctx.lineTo(CX - 12, 872);
  ctx.closePath();
  ctx.fill();

  // Message
  ctx.fillStyle = ink;
  ctx.font = si ? `30px ${body}` : `italic 33px ${body}`;
  const lines = wrap(ctx, c.inviteMessage.trim(), 560, 3);
  lines.forEach((l, i) => ctx.fillText(l, CX, 940 + i * 44));

  // Date, time, venue
  let y = 940 + Math.max(1, lines.length) * 44 + 34;
  spacing(si ? 0 : 3);
  fit(date, (s) => `700 ${s}px ${head}`, si ? 36 : 31, 580);
  ctx.fillText(date, CX, y);
  spacing(0);
  if (time) {
    y += 48;
    fit(time, (s) => `600 ${s}px ${head}`, si ? 32 : 30, 580);
    ctx.fillText(time, CX, y);
  }
  if (c.venueName) {
    y += 58;
    fit(c.venueName, (s) => `700 ${s}px ${head}`, 50, 580);
    ctx.fillText(c.venueName, CX, y);
  }
  if (c.address && y < 1190) {
    y += 44;
    ctx.globalAlpha = 0.85;
    ctx.font = `28px ${body}`;
    ctx.fillText(wrap(ctx, c.address, 540, 1)[0] ?? "", CX, y);
    ctx.globalAlpha = 1;
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/jpeg", 0.9));
}

/** The size chats show at full width. */
const LINK_W = 1200;
const LINK_H = 630;

/** Satin art in the ribbon colour, as `.mx-satin` does it in CSS. */
function satin(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = img.naturalWidth;
  el.height = img.naturalHeight;
  const x = el.getContext("2d")!;
  x.fillStyle = color;
  x.fillRect(0, 0, el.width, el.height);
  x.globalCompositeOperation = "hard-light";
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "destination-in";
  x.drawImage(img, 0, 0);
  return el;
}

/**
 * What a chat shows for the link: the closed garden doors tied with the ribbon,
 * and a card with the names that says to tap. Tapping it opens the invitation at
 * these same doors. Chats may crop it to a square, so the card stays in the middle.
 */
export async function gateLinkPicture(content: InviteContent, design: InviteDesign, lang: GuestLanguage): Promise<Blob> {
  const w = words(lang);
  const { content: c } = localise(content, "", lang);
  const si = lang === "si";
  const [first, second] = coupleNames(c, lang);
  const latinScript = FONTS[design.fonts.names].family;
  const script = si ? SI_DISPLAY : latinScript;
  const head = si ? SI_TEXT : FONTS[design.fonts.headings].family;
  const colors = design.colors;
  const ink = mix(colors.ink, "#000000", 0.25);
  const kicker = si ? w.invitationFor : "Wedding invitation";
  const date = longDate(c.date, lang);
  const tap = si ? w.tapToOpen : design.openingText;

  const [doors, bow, band] = await Promise.all([
    loadImage("/everafter/gate/doors.webp"),
    loadImage("/everafter/gate/ribbon-bow.webp"),
    loadImage("/everafter/gate/ribbon-band.webp"),
    ...[`700 84px ${script}`, `84px ${script}`, `70px ${latinScript}`, `600 28px ${head}`, `700 28px ${head}`].map((f) => document.fonts.load(f, `${kicker}${first}${second}${date}${tap}&`).catch(() => [])),
  ]) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];

  const canvas = document.createElement("canvas");
  canvas.width = LINK_W;
  canvas.height = LINK_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't draw the picture.");
  const X = LINK_W / 2;

  const cut = (doors.naturalWidth * LINK_H) / LINK_W;
  ctx.drawImage(doors, 0, doors.naturalHeight * 0.24, doors.naturalWidth, cut, 0, 0, LINK_W, LINK_H);
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = mix(colors.floralA, "#ffffff", 0.35);
  ctx.fillRect(0, 0, LINK_W, LINK_H);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;

  const ribbon = gateTints(colors).ribbon;
  const shadow = (blur: number, y: number, alpha: number) => {
    ctx.shadowColor = `rgba(40, 24, 20, ${alpha})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = y;
  };
  shadow(18, 8, 0.28);
  ctx.drawImage(satin(band, ribbon), 0, 92, LINK_W, 76);
  ctx.drawImage(satin(bow, ribbon), X - 170, 6, 340, 434);

  // The card, hanging under the bow
  const card = { x: X - 305, y: 226, w: 610, h: 376 };
  shadow(36, 14, 0.3);
  ctx.fillStyle = colors.card;
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.w, card.h, 14);
  ctx.fill();
  shadow(0, 0, 0);
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(card.x + 13, card.y + 13, card.w - 26, card.h - 26, 8);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const fit = (text: string, font: (size: number) => string, start: number, maxWidth: number) => {
    let size = start;
    ctx.font = font(size);
    while (size > 20 && ctx.measureText(text).width > maxWidth) ctx.font = font((size -= 2));
    return size;
  };

  ctx.fillStyle = ink;
  fit(kicker, (s) => `600 ${s}px ${head}`, 28, 500);
  ctx.fillText(kicker, X, 292);

  // Both names on one line, with the script ampersand between them
  const nameFont = (s: number) => `${si ? 700 : 400} ${s}px ${script}`;
  const size = fit(`${first}  &  ${second}`, nameFont, si ? 78 : 92, 530);
  const gap = size * 0.3;
  const wide = [ctx.measureText(first).width, 0, ctx.measureText(second).width];
  const ampFont = `${Math.round(size * 1.05)}px ${latinScript}`;
  ctx.font = ampFont;
  wide[1] = ctx.measureText("&").width;
  let x = X - (wide[0] + wide[1] + wide[2] + gap * 2) / 2;
  ctx.textAlign = "left";
  ([[first, nameFont(size), ink], ["&", ampFont, colors.accent], [second, nameFont(size), ink]] as const).forEach(([text, font, color], i) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, 388);
    x += wide[i] + gap;
  });
  ctx.textAlign = "center";

  ctx.fillStyle = ink;
  fit(date, (s) => `600 ${s}px ${head}`, 30, 500);
  ctx.fillText(date, X, 452);

  // The button
  fit(tap, (s) => `700 ${s}px ${head}`, 30, 440);
  const pill = ctx.measureText(tap).width + 72;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(X - pill / 2, 492, pill, 66, 33);
  ctx.fill();
  ctx.fillStyle = colors.card;
  ctx.fillText(tap, X, 535);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/jpeg", 0.84));
}
