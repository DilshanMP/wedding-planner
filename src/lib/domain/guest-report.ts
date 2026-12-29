import { formatLongDate } from "./dates";
import { SIDE_LABEL, partySize } from "./guests";
import { partiesAt, personLabel, seatsOf, tablesLabel, typedNames, waitingOf } from "./seating";
import type { Guest, ID, Side, WeddingData } from "./types";

/**
 * A shareable guest list: who sits at which table, plus an A–Z list guests
 * can scan at the entrance to find their table.
 */

/** A party, or the part of it that sits at one table. */
export interface ReportRow {
  guest: Guest;
  people: number;
  /** The people here, one by one; empty until someone in the party has a name. */
  names: string[];
}

export interface ReportTable {
  label: string;
  rows: ReportRow[];
  people: number;
  seats: number | null;
}

export interface GuestReport {
  tables: ReportTable[];
  unseated: ReportRow[];
  alpha: { guest: Guest; table: string }[];
  /** Everyone who can look for their own name at the entrance: each party, then its named people. */
  find: { key: string; name: string; party: string; people: number; table: string }[];
  /** The people of each party, for parties with names. */
  names: Map<ID, string[]>;
  invitations: number;
  people: number;
  attending: number;
  pending: number;
  declined: number;
}

/** Natural order: "Table 2" before "Table 10", head table first. */
const tableOrder = (a: string, b: string) => {
  const head = (s: string) => /head|couple|bride|groom|vip/i.test(s);
  if (head(a) !== head(b)) return head(a) ? -1 : 1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
};

export function guestReport(data: Pick<WeddingData, "guests" | "planner">, opts: { attendingOnly?: boolean; side?: Side } = {}): GuestReport {
  const all = opts.side ? data.guests.filter((g) => g.side === opts.side) : data.guests;
  const guests = all.filter((g) => (opts.attendingOnly ? g.rsvp === "yes" : g.rsvp !== "no")).sort((a, b) => a.name.localeCompare(b.name));
  const plan = data.planner.seating;
  const byId = new Map(guests.map((g) => [g.id, g]));
  const names = new Map<ID, string[]>();
  for (const g of guests) if (partySize(g) > 1 && typedNames(plan, g).some((n) => n.trim())) names.set(g.id, typedNames(plan, g).map((_, i) => personLabel(plan, g, i)));
  const row = (guest: Guest, people: number[]): ReportRow => ({ guest, people: people.length, names: names.has(guest.id) ? people.map((i) => names.get(guest.id)![i]) : [] });

  const byTable = new Map<string, ReportRow[]>();
  const put = (label: string, r: ReportRow) => byTable.set(label, [...(byTable.get(label) ?? []), r]);
  for (const t of plan.tables) for (const p of partiesAt(t, byId)) if (p.guest) put(t.label, row(p.guest, p.people));
  const unseated: ReportRow[] = [];
  for (const g of guests) {
    const waiting = waitingOf(plan, g);
    if (!waiting.length) continue;
    // Not in the table plan at all: the table typed on the guest counts.
    if (waiting.length === partySize(g) && g.table.trim()) put(g.table.trim(), row(g, waiting));
    else unseated.push(row(g, waiting));
  }
  for (const rows of byTable.values()) rows.sort((a, b) => a.guest.name.localeCompare(b.guest.name));

  const labels = new Map(plan.tables.map((t) => [t.id, t.label]));
  const find: GuestReport["find"] = guests.flatMap((g) => {
    const seats = seatsOf(plan, g);
    const typed = seats.every((s) => s === null) ? g.table.trim() : "";
    return [
      { key: g.id, name: g.name, party: "", people: partySize(g), table: tablesLabel(plan, g) },
      ...typedNames(plan, g).flatMap((n, i) => (partySize(g) > 1 && n.trim() ? [{ key: `${g.id}#${i}`, name: n.trim(), party: g.name, people: 1, table: labels.get(seats[i] ?? "") ?? typed }] : [])),
    ];
  }).sort((a, b) => a.name.localeCompare(b.name));
  const seatsFor = (label: string) => plan.tables.find((t) => t.label === label)?.seats ?? null;
  return {
    tables: [...byTable.entries()].sort((a, b) => tableOrder(a[0], b[0])).map(([label, rows]) => ({ label, rows, people: rows.reduce((n, r) => n + r.people, 0), seats: seatsFor(label) })),
    unseated,
    alpha: guests.map((g) => ({ guest: g, table: tablesLabel(plan, g) })),
    find,
    names,
    invitations: guests.length,
    people: guests.reduce((n, g) => n + partySize(g), 0),
    attending: all.filter((g) => g.rsvp === "yes").reduce((n, g) => n + partySize(g), 0),
    pending: all.filter((g) => g.rsvp === "pending" || g.rsvp === "maybe").reduce((n, g) => n + partySize(g), 0),
    declined: all.filter((g) => g.rsvp === "no").reduce((n, g) => n + partySize(g), 0),
  };
}

export const SIDE_HEADING: Record<Side, string> = { bride: "Bride's side", groom: "Groom's side", both: "Both sides" };

/** The A–Z list split into the bride's, the groom's and shared guests. */
export function guestsBySide(report: GuestReport): { side: Side; guests: Guest[]; people: number }[] {
  return (["bride", "groom", "both"] as const)
    .map((side) => report.alpha.map((a) => a.guest).filter((g) => g.side === side))
    .filter((guests) => guests.length)
    .map((guests) => ({ side: guests[0].side, guests, people: guests.reduce((n, g) => n + partySize(g), 0) }));
}

/** Plain text for WhatsApp: numbered names under each side, with nothing about tables. */
export function guestListText(report: GuestReport, wedding: { brideName: string; groomName: string; weddingDate: string; venue: string }): string {
  return [
    `💍 ${wedding.brideName} & ${wedding.groomName} — guest list`,
    `${formatLongDate(wedding.weddingDate)}${wedding.venue ? ` · ${wedding.venue}` : ""}`,
    `${report.invitations} invitations · ${report.people} people`,
    ...guestsBySide(report).flatMap((s) => [
      "",
      `${SIDE_HEADING[s.side].toUpperCase()} (${s.people})`,
      ...s.guests.flatMap((g, i) => [`${i + 1}. ${g.name}${partySize(g) > 1 ? ` (${partySize(g)})` : ""}`, ...(report.names.get(g.id) ?? []).map((n) => `    - ${n}`)]),
    ]),
  ].join("\n").trim();
}

/** "• Perera family (4)", or "(3 of 17)" when the rest sit elsewhere. */
const rowText = ({ guest, people }: ReportRow) => `• ${guest.name}${people < partySize(guest) ? ` (${people} of ${partySize(guest)})` : people > 1 ? ` (${people})` : ""}`;

/** Plain text for WhatsApp: table by table. */
export function guestReportText(report: GuestReport, wedding: { brideName: string; groomName: string; weddingDate: string; venue: string }): string {
  const lines = [`💍 ${wedding.brideName} & ${wedding.groomName} — guest list`, `${formatLongDate(wedding.weddingDate)}${wedding.venue ? ` · ${wedding.venue}` : ""}`, `${report.invitations} invitations · ${report.people} people`, ""];
  for (const t of report.tables) {
    lines.push(`🪑 ${t.label.toUpperCase()} (${t.people}${t.seats ? `/${t.seats}` : ""})`);
    for (const r of t.rows) lines.push(rowText(r), ...r.names.map((n) => `    - ${n}`));
    lines.push("");
  }
  if (report.unseated.length) {
    lines.push("NOT SEATED YET");
    for (const r of report.unseated) lines.push(`${rowText(r)} — ${SIDE_LABEL[r.guest.side]}`, ...r.names.map((n) => `    - ${n}`));
  }
  return lines.join("\n").trim();
}
