import { linkPicture, type AddressKind, type GuestLanguage } from "@/lib/domain/invite-studio";

/**
 * Sends the invitation picture itself through the phone's share sheet, for
 * chats that show a bare link. iPhones drop words shared together with a
 * picture, so the words (with the link) are copied, ready to paste as the caption.
 */
const files = new Map<string, Promise<File>>();

function pictureFile(to: AddressKind | "none", lang: GuestLanguage): Promise<File> {
  const src = linkPicture(to, lang);
  let file = files.get(src);
  if (!file) {
    file = fetch(src).then(async (r) => {
      if (!r.ok) throw new Error("Couldn't load the picture. Check your connection and try again.");
      return new File([await r.blob()], "invitation.jpg", { type: "image/jpeg" });
    });
    file.catch(() => files.delete(src));
    files.set(src, file);
  }
  return file;
}

/** Fetch ahead: the share sheet only opens right after a tap. */
export function preparePicture(to: AddressKind | "none", lang: GuestLanguage) {
  void pictureFile(to, lang).catch(() => undefined);
}

/** Resolves to how it went out, or null when the person closed the share sheet. */
export async function sendPicture(to: AddressKind | "none", lang: GuestLanguage, message: string): Promise<{ how: "shared" | "saved"; copied: boolean } | null> {
  const copying = navigator.clipboard?.writeText(message).then(() => true, () => false) ?? Promise.resolve(false);
  const file = await pictureFile(to, lang);
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return { how: "shared", copied: await copying };
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return null;
      throw e;
    }
  }
  const a = document.createElement("a");
  a.href = linkPicture(to, lang);
  a.download = "invitation.jpg";
  a.click();
  return { how: "saved", copied: await copying };
}
