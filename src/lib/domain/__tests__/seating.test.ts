import { describe, expect, it } from "vitest";
import { guestListText, guestReport, guestReportText } from "../guest-report";
import { emptySeating, type SeatingPlan } from "../planner";
import { createSampleWedding } from "../sample-data";
import { addPeople, autoSeat, dropPerson, fillNames, freeSeats, parseNames, partiesAt, personLabel, seatPeople, seatsOf, tablesLabel, typedNames, waitingOf, withoutPerson } from "../seating";
import type { Guest } from "../types";
import { exportWorkbook, planImport } from "../workbook";

const guest = (id: string, adults: number, patch: Partial<Guest> = {}): Guest => ({
  id, name: id, phone: "", email: "", side: "groom", category: "", relation: "friend", vip: false, partyType: "group", adults, children: 0,
  invitation: "not_sent", rsvp: "pending", meal: "unknown", vegCount: 0, table: "", needsTransport: false, needsAccommodation: false, notes: "",
  rsvpToken: `t-${id}`, createdAt: "", updatedAt: "", ...patch,
});
const plan = (...guestIds: string[][]): SeatingPlan => ({
  ...emptySeating(),
  tables: guestIds.map((ids, i) => ({ id: `t${i + 1}`, label: `Table ${i + 1}`, x: i, y: 0, seats: 10, shape: "round" as const, guestIds: ids })),
});
const map = (...gs: Guest[]) => new Map(gs.map((g) => [g.id, g]));
const party = guest("Paaviya group", 17);

describe("seating person by person", () => {
  it("reads older plans, where a whole party sits at one table", () => {
    const g = guest("a", 4);
    const p = plan(["a"], []);
    expect(seatsOf(p, g)).toEqual(["t1", "t1", "t1", "t1"]);
    expect(waitingOf(p, g)).toEqual([]);
    expect(freeSeats(p.tables[0], map(g))).toBe(6);
  });

  it("splits a party when one person moves, and joins it again", () => {
    const g = guest("a", 3);
    const b = guest("b", 1);
    let p = seatPeople(plan(["a", "b"], []), g, [1], "t2");
    expect(p.tables.map((t) => t.guestIds)).toEqual([["a#0", "a#2", "b"], ["a#1"]]);
    expect(freeSeats(p.tables[0], map(g, b))).toBe(7);
    expect(partiesAt(p.tables[0], map(g, b)).map((x) => [x.guestId, x.people, x.whole])).toEqual([["a", [0, 2], false], ["b", [0], true]]);
    expect(tablesLabel(p, g)).toBe("Table 1, Table 2");
    p = seatPeople(p, g, [1], "t1");
    expect(p.tables.map((t) => t.guestIds)).toEqual([["a", "b"], []]);
  });

  it("spreads 17 people over tables without overfilling any", () => {
    const other = guest("b", 6);
    const by = map(party, other);
    const p = autoSeat(plan(["b"], [], []), [party], by);
    expect(waitingOf(p, party)).toEqual([]);
    expect(p.tables.every((t) => freeSeats(t, by) >= 0)).toBe(true);
    expect(p.tables.map((t) => 10 - freeSeats(t, by)).reduce((a, b) => a + b)).toBe(23);
  });

  it("doesn't split a family that could sit together", () => {
    const g = guest("a", 4);
    const p = plan(["b"], ["c"]);
    const by = map(g, guest("b", 8), guest("c", 8));
    expect(waitingOf(autoSeat(p, [g], by), g)).toHaveLength(4);
  });

  it("keeps names and tables with their people when someone leaves or joins", () => {
    const g = guest("a", 2, { children: 1 });
    let p = fillNames(plan([], []), g, ["Kasun", "Nimali", "Baby"]).plan;
    p = seatPeople(seatPeople(p, g, [1], "t2"), g, [2], "t1");
    const dropped = dropPerson(p, g, 0);
    const smaller = withoutPerson(g, 0);
    expect([smaller.adults, smaller.children]).toEqual([1, 1]);
    expect(typedNames(dropped, smaller)).toEqual(["Nimali", "Baby"]);
    expect(seatsOf(dropped, smaller)).toEqual(["t2", "t1"]);
    expect(withoutPerson(g, 2).children).toBe(0);
    // A new adult goes before the children.
    const bigger = { ...g, adults: 3 };
    const joined = addPeople(p, g, ["Saman"]);
    expect(typedNames(joined, bigger)).toEqual(["Kasun", "Nimali", "Saman", "Baby"]);
    expect(seatsOf(joined, bigger)).toEqual([null, "t2", null, "t1"]);
  });

  it("reads a pasted list and grows the party when there are more names", () => {
    expect(parseNames("1. Kasun\n2) Nimali\n- Saman\n\n• පසිදු, Amal")).toEqual(["Kasun", "Nimali", "Saman", "පසිදු", "Amal"]);
    const g = guest("a", 2);
    const r = fillNames(plan([]), g, ["Kasun", "Nimali", "Saman"]);
    expect(r.extra).toBe(1);
    expect(typedNames(r.plan, { ...g, adults: 3 })).toEqual(["Kasun", "Nimali", "Saman"]);
    expect(personLabel(plan([]), g, 1)).toBe("a 2");
  });

  it("frees the seats of people dropped from a smaller party", () => {
    const p = plan(["a#0", "a#4"], ["a#1"]);
    expect(freeSeats(p.tables[0], map(guest("a", 3)))).toBe(9);
    expect(seatsOf(p, guest("a", 3))).toEqual(["t1", "t2", null]);
  });
});

describe("person by person in reports and Excel", () => {
  const wedding = () => {
    const data = createSampleWedding("2026-10-17", "2026-10-17T00:00:00Z");
    data.guests = [party];
    let p = fillNames(plan([], []), party, ["Kasun", "Nimali"]).plan;
    p = seatPeople(p, party, Array.from({ length: 10 }, (_, i) => i), "t1");
    data.planner.seating = seatPeople(p, party, [10, 11], "t2");
    return data;
  };

  it("lists each person at their own table", () => {
    const data = wedding();
    const r = guestReport(data);
    expect(r.tables.map((t) => [t.label, t.people])).toEqual([["Table 1", 10], ["Table 2", 2]]);
    expect(r.tables[0].rows[0].names.slice(0, 3)).toEqual(["Kasun", "Nimali", "Paaviya group 3"]);
    expect(r.unseated[0].people).toBe(5);
    expect(r.find.find((f) => f.name === "Kasun")).toMatchObject({ table: "Table 1", party: "Paaviya group" });
    expect(guestReportText(r, data.wedding)).toContain("• Paaviya group (10 of 17)\n    - Kasun");
    const shared = guestListText(r, data.wedding);
    expect(shared).toContain("1. Paaviya group (17)\n    - Kasun");
    expect(shared).not.toMatch(/table/i);
  });

  it("survives an Excel round trip, and moves one person", () => {
    const data = wedding();
    const sheets = exportWorkbook(data, "2026-10-17");
    const same = planImport(data, sheets, "2026-10-17T00:00:00Z", () => "x");
    expect(same.seating).toBeNull();
    expect(same.issues).toEqual([]);
    const seating = sheets.find((s) => s.name === "Seating")!;
    seating.rows.find((r) => r[1] === "Kasun")![0] = "Table 2";
    const moved = planImport(data, sheets, "2026-10-17T00:00:00Z", () => "x");
    expect(seatsOf(moved.seating!, party)[0]).toBe("t2");
    expect(seatsOf(moved.seating!, party)[1]).toBe("t1");
  });
});
