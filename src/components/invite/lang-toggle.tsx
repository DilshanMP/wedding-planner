"use client";

import type { GuestLanguage } from "@/lib/domain/invite-studio";

/** English / සිංහල switch for guests, shown by the "tap to open" button. */
export function LangToggle({ lang, onChange, className, label = "Language / භාෂාව" }: { lang: GuestLanguage; onChange: (l: GuestLanguage) => void; className?: string; label?: string }) {
  return (
    <div className={`inv-lang ${className ?? ""}`} role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={lang === "en"} onClick={() => onChange("en")} lang="en">English</button>
      <button type="button" role="radio" aria-checked={lang === "si"} onClick={() => onChange("si")} lang="si">සිංහල</button>
    </div>
  );
}

