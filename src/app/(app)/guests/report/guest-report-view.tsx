"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ClipboardCopy, FileSpreadsheet, Printer, Share2 } from "lucide-react";
import { usePage } from "@/lib/hooks/use-page";
import { type ReportRow, SIDE_HEADING, guestListText, guestReport, guestReportText, guestsBySide } from "@/lib/domain/guest-report";
import { SIDE_LABEL, partySize } from "@/lib/domain/guests";
import { formatLongDate } from "@/lib/domain/dates";
import { RSVP_LABEL } from "@/lib/domain/catalog";
import type { Side, WeddingData } from "@/lib/domain/types";
import { downloadXlsx } from "@/lib/xlsx";
import { cx } from "@/components/ui/primitives";
import { ChoiceChips, Toggle } from "@/components/ui/fields";
import { PageSkeleton } from "@/components/shell/wedding-gate";
import { useToast } from "@/components/shell/toast";

export function GuestReportView() {
  const page = usePage();
  if (!page) return <PageSkeleton />;
  return <Report data={page.data} />;
}

function Report({ data }: { data: WeddingData }) {
  const toast = useToast();
  const [view, setView] = useState<"names" | "tables" | "alpha">("names");
  const [attendingOnly, setAttendingOnly] = useState(false);
  const [side, setSide] = useState<Side | "all">("all");
  const { wedding } = data;
  const r = guestReport(data, { attendingOnly, side: side === "all" ? undefined : side });
  const hasShared = data.guests.some((g) => g.side === "both");
  // Copy, WhatsApp, Excel and print all follow the chosen layout.
  const text = view === "names" ? guestListText(r, wedding) : guestReportText(r, wedding);
  const fileBase = `guest-list-${wedding.brideName}-${wedding.groomName}${side === "all" ? "" : `-${side}-side`}`.toLowerCase().replace(/\s+/g, "-");

  const excel = () =>
    downloadXlsx(`${fileBase}.xlsx`, view === "names" ? [
      // One sheet per side.
      ...guestsBySide(r).map((s) => ({
        name: SIDE_HEADING[s.side].replace("'", ""),
        rows: [["No.", "Guest", "People", "Category", "RSVP"], ...s.guests.flatMap((g, i) => [[i + 1, g.name, partySize(g), g.category, RSVP_LABEL[g.rsvp]], ...(r.names.get(g.id) ?? []).map((n) => ["", `   ${n}`, "", "", ""])])],
        widths: [6, 32, 8, 18, 14],
      })),
    ] : [
      {
        name: "By table",
        rows: [["Table", "Guest", "Person", "People", "Side", "Category", "RSVP", "Phone"], ...r.tables.flatMap((t) => t.rows.flatMap((x) => tableRows(t.label, x))), ...r.unseated.flatMap((x) => tableRows("Not seated", x))],
        widths: [16, 32, 26, 8, 10, 18, 14, 16],
      },
      { name: "A-Z", rows: [["Guest", "Table", "People"], ...r.find.map((f) => [f.party ? `${f.name} (${f.party})` : f.name, f.table || "—", f.people])], widths: [32, 16, 8] },
    ]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Guest list copied.");
    } catch {
      toast("Couldn't copy in this browser.", "danger");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href="/guests" className="wos-btn wos-btn--ghost"><ArrowLeft className="wos-icon" aria-hidden="true" />Guests</Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="wos-btn wos-btn--secondary" onClick={() => void copy()}><ClipboardCopy className="wos-icon" aria-hidden="true" />Copy</button>
          <a className="wos-btn wos-btn--secondary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Share2 className="wos-icon" aria-hidden="true" />WhatsApp</a>
          <button type="button" className="wos-btn wos-btn--secondary" onClick={excel}><FileSpreadsheet className="wos-icon" aria-hidden="true" />Excel</button>
          <button type="button" className="wos-btn wos-btn--primary" onClick={() => window.print()}><Printer className="wos-icon" aria-hidden="true" />Print / PDF</button>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="wos-tabs" role="tablist" aria-label="Layout">
          <button type="button" role="tab" className="wos-tab" aria-selected={view === "names"} onClick={() => setView("names")}>Names only</button>
          <button type="button" role="tab" className="wos-tab" aria-selected={view === "tables"} onClick={() => setView("tables")}>By table</button>
          <button type="button" role="tab" className="wos-tab" aria-selected={view === "alpha"} onClick={() => setView("alpha")}>A–Z · find your table</button>
        </div>
        <Toggle label="Only guests who said yes" checked={attendingOnly} onChange={setAttendingOnly} />
      </div>

      <div className="no-print">
        <ChoiceChips label="Whose guests" value={side} onChange={setSide} options={[{ value: "all", label: "Everyone" }, { value: "bride", label: "Bride's side" }, { value: "groom", label: "Groom's side" }, ...(hasShared ? [{ value: "both" as const, label: "Both sides" }] : [])]} />
      </div>

      <article className="greport">
        <header className="greport-head">
          <span className="greport-over">Guest list{side === "all" ? "" : ` · ${SIDE_HEADING[side]}`}</span>
          <h1 className="greport-names">{wedding.brideName} <i>&amp;</i> {wedding.groomName}</h1>
          <p className="greport-sub">{formatLongDate(wedding.weddingDate)}{wedding.venue ? ` · ${wedding.venue}` : ""}</p>
          <div className="greport-stats">
            <div><b>{r.invitations}</b><span>invitations</span></div>
            <div><b>{r.people}</b><span>people</span></div>
            <div><b>{r.attending}</b><span>attending</span></div>
            <div><b>{r.pending}</b><span>waiting</span></div>
            {view !== "names" && <div><b>{r.tables.length}</b><span>tables</span></div>}
          </div>
        </header>

        {view === "names" ? (
          <div className="greport-sides">
            {guestsBySide(r).map((s) => (
              <section key={s.side} aria-label={SIDE_HEADING[s.side]}>
                <h2 className="greport-side"><i className={`greport-dot greport-dot--${s.side}`} aria-hidden="true" />{SIDE_HEADING[s.side]}<small>{s.guests.length} invitations · {s.people} people</small></h2>
                <ol className="greport-alpha greport-names-list">
                  {s.guests.map((g, i) => (
                    <li key={g.id}>
                      <span className="greport-no">{i + 1}</span>
                      <span className="min-w-0 flex-1 break-words">{g.name}<People names={r.names.get(g.id) ?? []} /></span>
                      {partySize(g) > 1 && <small>×{partySize(g)}</small>}
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : view === "tables" ? (
          <div className="greport-tables">
            {r.tables.map((t, i) => (
              <section key={t.label} className="greport-table" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
                <div className="greport-table-head">
                  <span className="greport-badge">{t.label.replace(/^table\s*/i, "") || t.label}</span>
                  <div className="min-w-0">
                    <h2>{t.label}</h2>
                    <span className={cx(t.seats !== null && t.people > t.seats && "text-danger")}>{t.seats ? `${t.people} of ${t.seats} seats` : `${t.people} ${t.people === 1 ? "person" : "people"}`}</span>
                  </div>
                </div>
                <ul>
                  {t.rows.map((x) => <Row key={x.guest.id} row={x} />)}
                </ul>
              </section>
            ))}
            {r.unseated.length > 0 && (
              <section className="greport-table greport-table--open">
                <div className="greport-table-head">
                  <span className="greport-badge">?</span>
                  <div>
                    <h2>Not seated yet</h2>
                    <span>{r.unseated.reduce((n, x) => n + x.people, 0)} people · <Link href="/tables" className="wos-link no-print">seat them</Link></span>
                  </div>
                </div>
                <ul>
                  {r.unseated.map((x) => <Row key={x.guest.id} row={x} />)}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <ol className="greport-alpha">
            {r.find.map((f, i) => {
              const letter = f.name[0]?.toUpperCase() ?? "";
              const first = i === 0 || r.find[i - 1].name[0]?.toUpperCase() !== letter;
              return (
                <li key={f.key} className={cx(first && "has-letter")} data-letter={letter}>
                  <span className="min-w-0 flex-1 truncate">{f.name}{f.people > 1 && <small> ×{f.people}</small>}{f.party && <small> · {f.party}</small>}</span>
                  <span className={cx("greport-pill", !f.table && "is-empty")}>{f.table || "—"}</span>
                </li>
              );
            })}
          </ol>
        )}
        <footer className="greport-foot">
          <span><i className="greport-dot greport-dot--bride" /> Bride side</span>
          <span><i className="greport-dot greport-dot--groom" /> Groom side</span>
          <span><i className="greport-dot greport-dot--both" /> Both</span>
        </footer>
      </article>
    </div>
  );
}

/** Excel: a row per person once a party has names, else one row for the party. */
function tableRows(table: string, { guest: g, people, names }: ReportRow) {
  const rest = [SIDE_LABEL[g.side], g.category, RSVP_LABEL[g.rsvp], g.phone];
  return names.length ? names.map((n) => [table, g.name, n, 1, ...rest]) : [[table, g.name, "", people, ...rest]];
}

function People({ names }: { names: string[] }) {
  if (!names.length) return null;
  return <span className="block text-[12px] leading-[18px] font-normal whitespace-normal text-ink-muted">{names.join(" · ")}</span>;
}

function Row({ row: { guest: g, people, names } }: { row: ReportRow }) {
  const all = partySize(g);
  return (
    <li>
      <i className={`greport-dot greport-dot--${g.side}`} title={`${SIDE_LABEL[g.side]} side`} aria-label={`${SIDE_LABEL[g.side]} side`} />
      <span className="min-w-0 flex-1 break-words">{g.name}<People names={names} /></span>
      {g.category && <small>{g.category}</small>}
      {people < all ? <b>{people} of {all}</b> : people > 1 && <b>×{people}</b>}
    </li>
  );
}
