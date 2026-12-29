import type { SeatingPlan, SeatTable } from "./planner";
import type { Guest, ID } from "./types";

/**
 * Seating person by person.
 *
 * A guest entry can be a whole party ("Paaviya group", 17 people). A table's
 * `guestIds` holds either the guest's id (the whole party sits there) or one
 * reference per person, "<guest id>#<number from 0>", once a party is split
 * between tables. People's names live in the plan, keyed by guest id.
 */

export const personRef = (guestId: ID, index: number) => `${guestId}#${index}`;

export function parseRef(ref: string): { guestId: ID; index: number | null } {
  const at = ref.lastIndexOf("#");
  if (at < 0) return { guestId: ref, index: null };
  return { guestId: ref.slice(0, at), index: Number(ref.slice(at + 1)) };
}

type Party = Pick<Guest, "id" | "name" | "adults" | "children">;
const sizeOf = (g: Party) => g.adults + g.children;

/** Seats taken by one entry of a table: a whole party, or a single person. */
export function refSize(ref: string, guest: Party | undefined): number {
  if (!guest) return 0;
  const { index } = parseRef(ref);
  if (index === null) return sizeOf(guest);
  // Someone dropped from a party that got smaller no longer takes a seat.
  return index < sizeOf(guest) ? 1 : 0;
}

export const freeSeats = (table: SeatTable, byId: Map<ID, Guest>): number =>
  table.seats - table.guestIds.reduce((n, r) => n + refSize(r, byId.get(parseRef(r).guestId)), 0);

/** The names typed for a party, one per person; "" where there is none yet. */
export function typedNames(plan: SeatingPlan, guest: Party): string[] {
  const names = plan.people?.[guest.id] ?? [];
  return Array.from({ length: sizeOf(guest) }, (_, i) => names[i] ?? "");
}

/** What to call someone: their name, else "Paaviya group 3". */
export function personLabel(plan: SeatingPlan, guest: Party, index: number): string {
  const name = plan.people?.[guest.id]?.[index]?.trim();
  return name || (sizeOf(guest) === 1 ? guest.name : `${guest.name} ${index + 1}`);
}

/** The table id of each person in a party (null = still waiting). */
export function seatsOf(plan: SeatingPlan, guest: Party): (ID | null)[] {
  const seats: (ID | null)[] = Array(sizeOf(guest)).fill(null);
  for (const t of plan.tables) {
    for (const ref of t.guestIds) {
      const { guestId, index } = parseRef(ref);
      if (guestId !== guest.id) continue;
      if (index === null) seats.forEach((s, i) => { seats[i] = s ?? t.id; });
      else if (index < seats.length) seats[index] ??= t.id;
    }
  }
  return seats;
}

/** "Table 2", or "Table 2, Table 5" for a party split between tables; else what was typed on the guest. */
export function tablesLabel(plan: SeatingPlan, guest: Party & Pick<Guest, "table">): string {
  const seats = new Set(seatsOf(plan, guest));
  return plan.tables.filter((t) => seats.has(t.id)).map((t) => t.label).join(", ") || guest.table.trim();
}

/** Who in the party has no table yet. */
export const waitingOf = (plan: SeatingPlan, guest: Party): number[] => seatsOf(plan, guest).flatMap((s, i) => (s === null ? [i] : []));

/** Write a party's seats back: one entry when they all sit together, else one per person. */
function writeSeats(plan: SeatingPlan, guestId: ID, seats: (ID | null)[]): SeatingPlan {
  const together = seats.length > 0 && seats[0] !== null && seats.every((s) => s === seats[0]);
  return {
    ...plan,
    tables: plan.tables.map((t) => {
      const mine = together ? (seats[0] === t.id ? [guestId] : []) : seats.flatMap((s, i) => (s === t.id ? [personRef(guestId, i)] : []));
      const at = t.guestIds.findIndex((r) => parseRef(r).guestId === guestId);
      if (at < 0 && mine.length === 0) return t;
      const others = t.guestIds.filter((r) => parseRef(r).guestId !== guestId);
      const place = at < 0 ? others.length : at;
      return { ...t, guestIds: [...others.slice(0, place), ...mine, ...others.slice(place)] };
    }),
  };
}

/** Move some of a party to a table, or off their tables (null). */
export function seatPeople(plan: SeatingPlan, guest: Party, people: number[], tableId: ID | null): SeatingPlan {
  const seats = seatsOf(plan, guest);
  for (const i of people) if (i < seats.length) seats[i] = tableId;
  return writeSeats(plan, guest.id, seats);
}

export function setPersonName(plan: SeatingPlan, guest: Party, index: number, name: string): SeatingPlan {
  const names = typedNames(plan, guest);
  names[index] = name.slice(0, 80);
  return { ...plan, people: { ...plan.people, [guest.id]: names } };
}

/** One name per line or comma, without list numbers and bullets. */
export function parseNames(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((s) => s.replace(/^\s*(?:\d+\s*[.):-]+|[-•*])\s*/, "").trim().slice(0, 80))
    .filter(Boolean);
}

/** Make room for more adults, who still need a table. Children keep their place at the end of the party. */
export function addPeople(plan: SeatingPlan, guest: Party, added: string[]): SeatingPlan {
  const names = typedNames(plan, guest);
  const seats = seatsOf(plan, guest);
  names.splice(guest.adults, 0, ...added);
  seats.splice(guest.adults, 0, ...added.map(() => null));
  return { ...writeSeats(plan, guest.id, seats), people: { ...plan.people, [guest.id]: names } };
}

/** Fill the people without a name, in order. Names left over join as `extra` more adults. */
export function fillNames(plan: SeatingPlan, guest: Party, names: string[]): { plan: SeatingPlan; extra: number } {
  const all = typedNames(plan, guest);
  const left = [...names];
  for (let i = 0; i < all.length && left.length; i++) if (!all[i].trim()) all[i] = left.shift()!;
  const filled = { ...plan, people: { ...plan.people, [guest.id]: all } };
  return { plan: left.length ? addPeople(filled, guest, left) : filled, extra: left.length };
}

/** Take one person out of a party; the people after them keep their names and seats. */
export function dropPerson(plan: SeatingPlan, guest: Party, index: number): SeatingPlan {
  const names = typedNames(plan, guest).filter((_, i) => i !== index);
  const seats = seatsOf(plan, guest).filter((_, i) => i !== index);
  return { ...writeSeats(plan, guest.id, seats), people: { ...plan.people, [guest.id]: names } };
}

/** The party's head count once person `index` has left; children are counted last. */
export function withoutPerson(guest: Guest, index: number): Guest {
  const child = index >= guest.adults;
  const next = { ...guest, adults: guest.adults - (child ? 0 : 1), children: guest.children - (child ? 1 : 0) };
  return { ...next, vegCount: Math.min(guest.vegCount, sizeOf(next)) };
}

export interface TableParty {
  guestId: ID;
  /** Undefined when the guest was deleted. */
  guest: Guest | undefined;
  /** Which people of the party sit here. */
  people: number[];
  /** The whole party sits here. */
  whole: boolean;
}

/** Who sits at a table, party by party. */
export function partiesAt(table: SeatTable, byId: Map<ID, Guest>): TableParty[] {
  const out = new Map<ID, TableParty>();
  for (const ref of table.guestIds) {
    const { guestId, index } = parseRef(ref);
    const guest = byId.get(guestId);
    const p = out.get(guestId) ?? { guestId, guest, people: [], whole: false };
    const size = guest ? sizeOf(guest) : 0;
    if (index === null) p.people = Array.from({ length: size }, (_, i) => i);
    else if (index < size && !p.people.includes(index)) p.people.push(index);
    p.whole = p.people.length === size;
    out.set(guestId, p);
  }
  return [...out.values()].filter((p) => !p.guest || p.people.length > 0);
}

/** Table ids for a side: the bride's guests fill the hall from the left, the groom's from the right. */
export const tablesForSide = (plan: SeatingPlan, side: Guest["side"]): ID[] =>
  [...plan.tables].sort((a, b) => (side === "groom" ? b.x - a.x : a.x - b.x) || a.y - b.y).map((t) => t.id);

/**
 * Seat the waiting people of each party, in the order given. A party that fits
 * at one table stays together; a bigger one fills the preferred tables in turn.
 */
export function autoSeat(plan: SeatingPlan, parties: Guest[], byId: Map<ID, Guest>): SeatingPlan {
  let next = plan;
  for (const g of parties) {
    let waiting = waitingOf(next, g);
    if (!waiting.length) continue;
    const free = (id: ID) => freeSeats(next.tables.find((x) => x.id === id)!, byId);
    const order = tablesForSide(next, g.side);
    const one = order.find((id) => free(id) >= waiting.length);
    if (one) {
      next = seatPeople(next, g, waiting, one);
      continue;
    }
    // Families small enough for one table wait for the couple to decide.
    if (sizeOf(g) <= Math.max(0, ...next.tables.map((t) => t.seats))) continue;
    // Emptiest tables first, so the group is split as little as possible.
    for (const id of [...order].sort((a, b) => free(b) - free(a))) {
      const n = Math.max(0, free(id));
      if (n > 0) next = seatPeople(next, g, waiting.slice(0, n), id);
      waiting = waiting.slice(n);
      if (!waiting.length) break;
    }
  }
  return next;
}
