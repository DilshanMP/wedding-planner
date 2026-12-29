"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useState, type CSSProperties, type DragEvent } from "react";
import { Armchair, Box, ChevronDown, Copy, Eye, GripVertical, LayoutGrid, Plus, Printer, RotateCcw, RotateCw, Ruler, Shuffle, Trash2, Trees, Users, X } from "lucide-react";
import { usePage } from "@/lib/hooks/use-page";
import { usePlanner } from "@/lib/hooks/use-planner";
import { newId } from "@/lib/domain/ids";
import { guestMetrics } from "@/lib/domain/guests";
import { autoSeat, freeSeats, parseRef, partiesAt, personLabel, personRef, refSize, seatPeople, typedNames, waitingOf } from "@/lib/domain/seating";
import { defaultSeating, FIXTURE_LABEL, FIXTURE_SIZE, seatsUsed, type Fixture, type FixtureKind, type SeatingPlan, type SeatTable } from "@/lib/domain/planner";
import type { Guest, WeddingData } from "@/lib/domain/types";
import { Notice, PageHeader, SideChip, cx } from "@/components/ui/primitives";
import { NumberField, Toggle } from "@/components/ui/fields";
import { FloorPlan, type Selection } from "@/components/features/venue-designer";
import type { CameraPreset } from "@/components/features/venue-3d";
import { PartyDialog } from "@/components/features/party-dialog";
import { PageSkeleton } from "@/components/shell/wedding-gate";
import { useToast } from "@/components/shell/toast";

export function TablesView() {
  const page = usePage();
  if (!page) return <PageSkeleton />;
  return <Tables data={page.data} />;
}

const size = (g: Guest) => g.adults + g.children;

const Venue3D = dynamic(() => import("@/components/features/venue-3d"), {
  ssr: false,
  loading: () => <div className="venue-3d grid place-items-center text-ink-muted">Building your hall in 3D…</div>,
});

function Tables({ data }: { data: WeddingData }) {
  const [plan, setPlan] = usePlanner("seating");
  const [theme] = usePlanner("theme");
  const toast = useToast();
  const [view, setView] = useState<"plan" | "3d">("plan");
  const [selection, setSelection] = useState<Selection>(null);
  const [selectedGuest, setSelectedGuest] = useState<string | null>(null);
  const [snap, setSnap] = useState(true);
  const [showNames, setShowNames] = useState(false);
  const [evening, setEvening] = useState(true);
  const [preset, setPreset] = useState<CameraPreset>("entrance");
  const [presetKey, setPresetKey] = useState(0);
  const [spin, setSpin] = useState(false);
  const [filter, setFilter] = useState("");
  const [openParty, setOpenParty] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const guests = useMemo(() => data.guests.filter((g) => g.rsvp !== "no"), [data.guests]);
  const byId = useMemo(() => new Map(data.guests.map((g) => [g.id, g])), [data.guests]);
  const partySize = useCallback((ref: string) => refSize(ref, byId.get(parseRef(ref).guestId)), [byId]);
  // A whole party, or one person of a party split between tables.
  const guestName = (ref: string) => {
    const { guestId, index } = parseRef(ref);
    const g = byId.get(guestId);
    return !g ? "Removed guest" : index === null ? g.name : personLabel(plan, g, index);
  };
  const unseated: Waiting[] = guests.map((guest) => ({ guest, people: waitingOf(plan, guest) })).filter((w) => w.people.length);
  const waitingPeople = unseated.reduce((n, w) => n + w.people.length, 0);
  const shownUnseated = unseated.filter(({ guest: g }) => !filter || `${g.name} ${g.category} ${typedNames(plan, g).join(" ")}`.toLowerCase().includes(filter.toLowerCase()));
  const biggest = Math.max(0, ...plan.tables.map((t) => t.seats));
  const people = guests.reduce((n, g) => n + size(g), 0);
  const seated = plan.tables.reduce((n, t) => n + seatsUsed(t, partySize), 0);
  const seats = plan.tables.reduce((n, t) => n + t.seats, 0);
  const outdoor = plan.outdoorDepth ?? 0;

  if (plan.tables.length === 0 && plan.fixtures.length === 0) return <Setup data={data} onCreate={(p) => setPlan((prev) => ({ ...p, people: prev.people }))} />;

  const setTable = (id: string, patch: Partial<SeatTable>) => setPlan((p) => ({ ...p, tables: p.tables.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  const setFixture = (id: string, patch: Partial<Fixture>) => setPlan((p) => ({ ...p, fixtures: p.fixtures.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  /** Who a reference stands for: one person, or everyone in the party still waiting. */
  const picked = (ref: string) => {
    const { guestId, index } = parseRef(ref);
    const guest = byId.get(guestId);
    return guest ? { guest, people: index === null ? waitingOf(plan, guest) : [index] } : null;
  };
  // A group bigger than any table fills the tables one after another; a family that could sit together isn't split by accident.
  const fillsTables = (ref: string, guest: Guest) => parseRef(ref).index === null && size(guest) > biggest;
  const seat = (tableId: string, ref: string) => {
    const table = plan.tables.find((t) => t.id === tableId);
    const p = picked(ref);
    if (!table || !p || !p.people.length) return;
    const { guest } = p;
    const who = p.people.length === 1 ? personLabel(plan, guest, p.people[0]) : guest.name;
    const free = freeSeats(table, byId);
    const here = partiesAt(table, byId).find((x) => x.guestId === guest.id)?.people ?? [];
    let people = p.people.filter((i) => !here.includes(i));
    if (people.length > free) {
      if (free < 1 || !fillsTables(ref, guest)) {
        const small = p.people.length > 1 && free > 0 ? " Open the group to seat them one by one." : "";
        toast(`${table.label} has ${Math.max(0, free)} free seat${free === 1 ? "" : "s"}; ${who} need${p.people.length === 1 ? "s" : ""} ${people.length}.${small}`, "danger");
        return;
      }
      people = people.slice(0, free);
    }
    const left = parseRef(ref).index === null ? p.people.length - people.length : 0;
    setPlan((prev) => seatPeople(prev, guest, people, tableId));
    setSelectedGuest(left ? ref : null);
    toast(left ? `${people.length} of ${guest.name} → ${table.label}. ${left} still waiting: tap the next table.` : `${who}${people.length > 1 ? ` (${people.length})` : ""} → ${table.label}`);
  };
  const unseat = (guest: Guest, people: number[]) => setPlan((p) => seatPeople(p, guest, people, null));

  const seatEveryone = () => {
    // Families and VIPs first, biggest parties before small ones.
    const parties = (["bride", "groom", "both"] as const).flatMap((side) =>
      unseated.map((w) => w.guest).filter((g) => g.side === side).sort((a, b) => Number(b.vip) - Number(a.vip) || a.category.localeCompare(b.category) || size(b) - size(a)));
    const next = autoSeat(plan, parties, byId);
    setPlan(next);
    const left = guests.reduce((n, g) => n + waitingOf(next, g).length, 0);
    toast(left ? `Seated by side and category. ${left} ${left === 1 ? "person" : "people"} still need a table.` : "Guests seated by side and category. Move anyone you like.");
  };

  const addTable = (shape: SeatTable["shape"]) => {
    const spot = freeSpot(plan, plan.tables, shape);
    const t: SeatTable = { id: newId(), label: nextTableLabel(plan.tables), x: spot.x, y: spot.y, seats: shape === "long" ? 12 : shape === "square" ? 8 : 10, shape, guestIds: [], rotation: 0 };
    setPlan((p) => ({ ...p, tables: [...p.tables, t] }));
    setSelection({ kind: "table", id: t.id });
  };
  const addFixture = (kind: FixtureKind) => {
    const [w, h] = FIXTURE_SIZE[kind];
    const f: Fixture = { id: newId(), kind, label: FIXTURE_LABEL[kind], x: plan.width / 2, y: plan.depth / 2, w, h, rotation: 0 };
    setPlan((p) => ({ ...p, fixtures: [...p.fixtures, f] }));
    setSelection({ kind: "fixture", id: f.id });
    toast(`${f.label} added in the middle. Drag it into place.`);
  };

  const table = selection?.kind === "table" ? plan.tables.find((t) => t.id === selection.id) ?? null : null;
  const fixture = selection?.kind === "fixture" ? plan.fixtures.find((f) => f.id === selection.id) ?? null : null;
  const remove = () => {
    if (!selection) return;
    setPlan((p) => selection.kind === "table" ? { ...p, tables: p.tables.filter((t) => t.id !== selection.id) } : { ...p, fixtures: p.fixtures.filter((f) => f.id !== selection.id) });
    setSelection(null);
  };
  const duplicate = () => {
    if (table) {
      const copy = { ...table, id: newId(), label: nextTableLabel(plan.tables), x: Math.min(plan.width, table.x + 3), guestIds: [] };
      setPlan((p) => ({ ...p, tables: [...p.tables, copy] }));
      setSelection({ kind: "table", id: copy.id });
    } else if (fixture) {
      const copy = { ...fixture, id: newId(), x: Math.min(plan.width, fixture.x + fixture.w + 0.5) };
      setPlan((p) => ({ ...p, fixtures: [...p.fixtures, copy] }));
      setSelection({ kind: "fixture", id: copy.id });
    }
  };
  const moveOutside = (item: { id: string; y: number }, kind: "table" | "fixture") => {
    const out = item.y > plan.depth;
    const od = outdoor || 10;
    const y = out ? plan.depth - 3 : plan.depth + od / 2;
    setPlan((p) => ({
      ...p,
      outdoorDepth: od,
      outdoorLabel: p.outdoorLabel || "Lakeside lawn",
      tables: kind === "table" ? p.tables.map((t) => (t.id === item.id ? { ...t, y } : t)) : p.tables,
      fixtures: kind === "fixture" ? p.fixtures.map((f) => (f.id === item.id ? { ...f, y } : f)) : p.fixtures,
    }));
    toast(out ? "Moved inside the hall." : `Moved outside to the ${plan.outdoorLabel || "lakeside lawn"}.`);
  };
  const pickTable = (id: string) => (selectedGuest ? seat(id, selectedGuest) : setSelection(selection?.kind === "table" && selection.id === id ? null : { kind: "table", id }));
  const pick = selectedGuest ? picked(selectedGuest) : null;
  const hasRoom = pick && selectedGuest ? (t: SeatTable) => freeSeats(t, byId) >= (fillsTables(selectedGuest, pick.guest) ? 1 : pick.people.length) : null;
  const go = (p: CameraPreset) => {
    setPreset(p);
    setPresetKey((k) => k + 1);
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          overline="People"
          title="Tables & venue"
          lead={`${plan.hallName || "Your hall"} · ${plan.width} × ${plan.depth} m${outdoor ? ` + ${outdoor} m outdoors` : ""} · ${plan.tables.length} tables · ${seats} seats`}
          actions={
            <>
              <div className="wos-tabs" role="tablist" aria-label="View">
                <button type="button" role="tab" className="wos-tab" aria-selected={view === "plan"} onClick={() => setView("plan")}><LayoutGrid className="wos-icon" aria-hidden="true" />Floor plan</button>
                <button type="button" role="tab" className="wos-tab" aria-selected={view === "3d"} onClick={() => setView("3d")}><Box className="wos-icon" aria-hidden="true" />3D view</button>
              </div>
              <Link href="/guests/report" className="wos-btn wos-btn--secondary"><Users className="wos-icon" aria-hidden="true" />Guest report</Link>
              <button type="button" className="wos-btn wos-btn--secondary" onClick={() => window.print()}><Printer className="wos-icon" aria-hidden="true" />Print</button>
            </>
          }
        />
      </div>

      <section className="menu-summary no-print" aria-label="Seating summary">
        <Stat label="Seated" value={`${seated} / ${people}`} detail="people (not counting ‘No’ replies)" />
        <Stat label="Free seats" value={String(Math.max(0, seats - seated))} detail={seats < people ? `${people - seats} more seats needed` : "Enough seats"} warn={seats < people} />
        <Stat label="Waiting for a table" value={String(waitingPeople)} detail={`people in ${unseated.length} ${unseated.length === 1 ? "party" : "parties"}`} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="wos-btn wos-btn--primary wos-btn--sm" onClick={seatEveryone} disabled={unseated.length === 0}><Shuffle className="wos-icon" aria-hidden="true" />Seat Everyone</button>
          <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={() => addTable("round")}><Plus className="wos-icon" aria-hidden="true" />Round</button>
          <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={() => addTable("long")}><Plus className="wos-icon" aria-hidden="true" />Long</button>
          <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={() => addTable("square")}><Plus className="wos-icon" aria-hidden="true" />Square</button>
        </div>
      </section>

      {pick && (
        <Notice tone="info" icon={<Armchair className="wos-icon" />} title={`Tap a table to seat ${pick.people.length === 1 ? personLabel(plan, pick.guest, pick.people[0]) : `${pick.guest.name} (${pick.people.length})`}`} action={<button type="button" className="wos-btn wos-btn--ghost wos-btn--sm" onClick={() => setSelectedGuest(null)}>Cancel</button>}>
          {pick.people.length > 1 && fillsTables(selectedGuest!, pick.guest) ? "This group is bigger than one table. Tap one table after another and each one fills up." : "Tables with enough free seats are highlighted in green."}
        </Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <section aria-label="Hall" className="flex min-w-0 flex-col gap-3">
          {view === "plan" ? (
            <>
              <div className="flex flex-wrap items-center gap-4 no-print">
                <Toggle label="Snap to grid" checked={snap} onChange={setSnap} />
                <Toggle label="Show names" checked={showNames} onChange={setShowNames} />
              </div>
              <FloorPlan plan={plan} setPlan={setPlan} partySize={partySize} guestName={guestName} selection={selection} onSelect={setSelection}
                onTableTap={pickTable} hasRoom={hasRoom} onDropGuest={seat} colors={theme.colors} showNames={showNames} snap={snap} />
              <p className="m-0 text-[13px] text-ink-muted no-print">Tap anything to select it, then drag to move, use the round handle to turn and the square handle to resize. Drag a guest from the list onto a table. Keys: arrows move, R turns, Delete removes.</p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 no-print">
                {([["entrance", "From the entrance"], ["poruwa", "From the Poruwa"], ["guest", "A guest's seat"], ["above", "Bird's eye"]] as [CameraPreset, string][]).map(([p, label]) => (
                  <button key={p} type="button" className="wos-chip" aria-pressed={preset === p} onClick={() => go(p)}><Eye className="size-3.5" aria-hidden="true" />{label}</button>
                ))}
                <span className="flex-1" />
                <Toggle label="Evening lights" checked={evening} onChange={setEvening} />
                <Toggle label="Slowly turn" checked={spin} onChange={setSpin} />
              </div>
              <Venue3D plan={plan} colors={theme.colors} partySize={partySize} evening={evening} preset={preset} presetKey={presetKey} autoRotate={spin} onPickTable={pickTable} />
              <p className="m-0 text-[13px] text-ink-muted no-print">Drag to look around, scroll or pinch to zoom, right-drag (two fingers) to slide. Tap a table to see who sits there. Coloured figures are seated guests.</p>
            </>
          )}
        </section>

        <aside className="flex flex-col gap-4 no-print">
          {table && (
            <TablePanel table={table} plan={plan} byId={byId} partySize={partySize} unseated={unseated} onUnseat={unseat} onNames={setEditing} onSeat={(gid) => seat(table.id, gid)} onChange={(patch) => setTable(table.id, patch)} onClose={() => setSelection(null)}
              onDelete={remove} onDuplicate={duplicate} onOutside={() => moveOutside(table, "table")} outside={table.y > plan.depth} />
          )}
          {fixture && (
            <FixturePanel fixture={fixture} onChange={(patch) => setFixture(fixture.id, patch)} onClose={() => setSelection(null)} onDelete={remove} onDuplicate={duplicate}
              onOutside={() => moveOutside(fixture, "fixture")} outside={fixture.y > plan.depth} />
          )}
          <section className="wos-card flex flex-col gap-3" aria-labelledby="h-unseated">
            <h2 id="h-unseated" className="wos-card__title">Waiting for a table <span className="text-ink-muted">({waitingPeople})</span></h2>
            {unseated.length > 6 && <input type="search" className="wos-input" placeholder="Find a person, group or category" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a guest" />}
            {unseated.length === 0 ? (
              <p className="m-0 text-[14px] text-ink-muted">{guests.length ? "Everyone has a seat. 🎉" : "Add guests first, then seat them here."}</p>
            ) : (
              <ul className="m-0 flex max-h-[440px] list-none flex-col gap-1 overflow-y-auto p-0">
                {shownUnseated.map(({ guest: g, people }) => {
                  const open = openParty === g.id;
                  const drag = (ref: string) => ({
                    draggable: true,
                    onDragStart: (e: DragEvent) => { e.dataTransfer.setData("text/guest-id", ref); e.dataTransfer.effectAllowed = "move"; },
                    onClick: () => setSelectedGuest(selectedGuest === ref ? null : ref),
                    "aria-pressed": selectedGuest === ref,
                  });
                  return (
                    <li key={g.id}>
                      <div className={cx("flex items-center rounded-xl border", selectedGuest === g.id ? "border-wine-600 bg-wine-50" : "border-transparent hover:bg-surface-sunken")}>
                        <button type="button" {...drag(g.id)} className="flex min-w-0 flex-1 cursor-grab items-center gap-2 border-0 bg-transparent px-3 py-2 text-left text-ink">
                          <GripVertical className="size-4 flex-none text-ink-muted" aria-hidden="true" />
                          <SideChip side={g.side} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold">{g.name}</span>
                            {g.category && <span className="block truncate text-[12px] text-ink-muted">{g.category}</span>}
                          </span>
                          <span className="wos-num text-[13px] text-ink-muted">{people.length < size(g) ? `${people.length} of ${size(g)}` : people.length}</span>
                        </button>
                        {size(g) > 1 && (
                          <button type="button" className="border-0 bg-transparent p-2 text-ink-muted" aria-expanded={open} aria-label={`Show the people in ${g.name}`} onClick={() => setOpenParty(open ? null : g.id)}>
                            <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {open && (
                        <div className="mb-2 ml-5 flex flex-col gap-0.5 border-l border-line pl-3">
                          {people.map((i) => {
                            const ref = personRef(g.id, i);
                            return (
                              <button key={i} type="button" {...drag(ref)} className={cx("flex cursor-grab items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[14px] text-ink", selectedGuest === ref ? "border-wine-600 bg-wine-50" : "border-transparent bg-transparent hover:bg-surface-sunken")}>
                                <GripVertical className="size-3.5 flex-none text-ink-muted" aria-hidden="true" />
                                <span className="min-w-0 truncate">{personLabel(plan, g, i)}</span>
                              </button>
                            );
                          })}
                          <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm self-start" onClick={() => setEditing(g.id)}><Users className="wos-icon" aria-hidden="true" />Names &amp; tables</button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <TablesManager plan={plan} setPlan={setPlan} partySize={partySize} onSelect={(id) => setSelection({ kind: "table", id })} onCleared={() => setSelection(null)} />
          <HallPanel plan={plan} setPlan={setPlan} />
          <AddFixture onAdd={addFixture} />
          <button type="button" className="wos-btn wos-btn--ghost self-start text-danger" onClick={() => { if (window.confirm("Start the hall layout again? Seating will be cleared.")) { setPlan((p) => ({ ...p, tables: [], fixtures: [] })); setSelection(null); } }}><RotateCcw className="wos-icon" aria-hidden="true" />Start over</button>
        </aside>
      </div>

      <PartyDialog guest={editing ? byId.get(editing) : undefined} onClose={() => setEditing(null)} />

      {/* Printable seating list */}
      <section className="print-only">
        <h1 className="font-display text-[30px]">{data.wedding.brideName} &amp; {data.wedding.groomName} — seating</h1>
        {plan.tables.map((t) => (
          <div key={t.id} style={{ breakInside: "avoid", marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, margin: "8px 0 4px" }}>{t.label} ({seatsUsed(t, partySize)}/{t.seats})</h2>
            <p style={{ margin: 0, fontSize: 13 }}>{partiesAt(t, byId).filter((p) => p.guest).map(({ guest, people, whole }) => {
              const g = guest!;
              const named = size(g) > 1 && people.some((i) => typedNames(plan, g)[i].trim());
              return `${g.name} (${whole ? people.length : `${people.length} of ${size(g)}`})${named ? `: ${people.map((i) => personLabel(plan, g, i)).join(", ")}` : ""}`;
            }).join(" · ") || "—"}</p>
          </div>
        ))}
      </section>
    </>
  );
}

interface Waiting {
  guest: Guest;
  people: number[];
}

function Stat({ label, value, detail, warn }: { label: string; value: string; detail: string; warn?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="wos-overline">{label}</span>
      <span className={cx("font-display text-[30px] leading-9", warn && "text-danger")}>{value}</span>
      <span className="text-[12px] text-ink-muted">{detail}</span>
    </div>
  );
}

function Setup({ data, onCreate }: { data: WeddingData; onCreate: (p: SeatingPlan) => void }) {
  const gm = guestMetrics(data.guests, data.wedding);
  const expected = gm.expectedAttendance || data.wedding.estimatedGuests;
  const paradise = /paradise/i.test(`${data.planner.menu.venue} ${data.wedding.venue}`);
  const [hall, setHall] = useState(paradise ? "Crystal Atrium, Paradise Inn" : data.wedding.venue);
  const [tables, setTables] = useState(Math.max(1, Math.ceil(expected / 10)));
  const [outside, setOutside] = useState(paradise);
  const create = () => {
    const plan = defaultSeating(hall, tables, newId);
    if (!outside) return onCreate(plan);
    // Poruwa and bar out on the lawn, under the sky.
    const od = 12;
    onCreate({
      ...plan,
      outdoorDepth: od,
      outdoorLabel: paradise ? "Lakeside lawn" : "Garden",
      fixtures: plan.fixtures.map((f) => (f.kind === "poruwa" ? { ...f, x: plan.width / 2, y: plan.depth + od / 2 } : f.kind === "bar" ? { ...f, x: plan.width - 4, y: plan.depth + od / 2, w: 3.5, h: 1.2 } : f)),
    });
  };
  return (
    <>
      <PageHeader overline="People" title="Tables & venue" lead="Lay out your hall, move and turn everything, and seat your guests — then walk around it in 3D." />
      <section className="wos-card flex max-w-[640px] flex-col gap-4">
        <h2 className="wos-h2">Set up your hall</h2>
        <label className="wos-field"><span className="text-[14px] font-semibold">Hall</span><input className="wos-input" value={hall} onChange={(e) => setHall(e.target.value)} /></label>
        <NumberField label="Round tables (10 seats each)" value={tables} onChange={(v) => setTables(Math.max(1, Math.min(80, v ?? 1)))} min={1} max={80} help={`About ${expected} guests expected → ${Math.ceil(expected / 10)} tables`} />
        <Toggle label="Poruwa and bar outdoors (garden or lakeside)" checked={outside} onChange={setOutside} />
        <button type="button" className="wos-btn wos-btn--primary self-start" onClick={create}>Create Layout</button>
        <p className="m-0 text-[13px] text-ink-muted">You&apos;ll get a Poruwa, head table, dance floor, buffet, bar and band area to start with. Move, turn, resize or remove anything to match your hall.</p>
      </section>
    </>
  );
}

/** "Table N" with the lowest number not in use. */
function nextTableLabel(tables: SeatTable[]): string {
  const used = new Set(tables.map((t) => Number(/^Table\s*(\d+)$/i.exec(t.label)?.[1] ?? NaN)).filter((n) => !Number.isNaN(n)));
  let n = 1;
  while (used.has(n)) n++;
  return `Table ${n}`;
}

/**
 * An empty patch of floor for a new table: away from the walls, other tables
 * and areas like the Poruwa or dance floor. Fills from the back of the hall.
 */
function freeSpot(p: SeatingPlan, tables: SeatTable[], shape: SeatTable["shape"]): { x: number; y: number } {
  const gap = shape === "long" ? 3.6 : 3.1;
  const edge = 1.7;
  const clear = (x: number, y: number) =>
    tables.every((t) => Math.hypot(t.x - x, t.y - y) >= (t.shape === "long" || shape === "long" ? 3.6 : gap)) &&
    p.fixtures.every((f) => {
      const turned = Math.abs(((f.rotation ?? 0) % 180)) > 45;
      const hw = (turned ? f.h : f.w) / 2 + edge;
      const hh = (turned ? f.w : f.h) / 2 + edge;
      return Math.abs(x - f.x) >= hw || Math.abs(y - f.y) >= hh;
    });
  for (let y = p.depth - edge; y >= edge; y -= 0.5) {
    for (let x = edge; x <= p.width - edge; x += 0.5) {
      if (clear(x, y)) return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    }
  }
  // Hall is full: stack near the entrance so the couple can drag it into place.
  return { x: Math.round((p.width / 2) * 10) / 10, y: Math.round((p.depth - edge) * 10) / 10 };
}

/** Every table in one list: remove any, add several, renumber. */
function TablesManager({ plan, setPlan, partySize, onSelect, onCleared }: {
  plan: SeatingPlan;
  setPlan: (fn: (p: SeatingPlan) => SeatingPlan) => void;
  partySize: (id: string) => number;
  onSelect: (id: string) => void;
  onCleared: () => void;
}) {
  const [count, setCount] = useState(5);
  const [shape, setShape] = useState<SeatTable["shape"]>("round");
  const [seats, setSeats] = useState(10);
  const sorted = [...plan.tables].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const add = () => {
    setPlan((p) => {
      const tables = [...p.tables];
      for (let i = 0; i < count; i++) {
        const spot = freeSpot(p, tables, shape);
        tables.push({ id: newId(), label: nextTableLabel(tables), shape, seats, guestIds: [], rotation: 0, x: spot.x, y: spot.y });
      }
      return { ...p, tables };
    });
  };
  const renumber = () =>
    setPlan((p) => {
      // Front to back, left to right.
      const order = [...p.tables].sort((a, b) => a.y - b.y || a.x - b.x).map((t) => t.id);
      return { ...p, tables: p.tables.map((t) => (/^Table\s*\d+$/i.test(t.label) || t.label === "" ? { ...t, label: `Table ${order.indexOf(t.id) + 1}` } : t)) };
    });
  return (
    <details className="wos-card flex flex-col gap-3">
      <summary className="cursor-pointer text-[15px] font-semibold"><LayoutGrid className="mr-2 inline size-4 align-[-2px]" aria-hidden="true" />Manage tables ({plan.tables.length})</summary>
      <div className="mt-3 flex flex-col gap-3">
        {sorted.length === 0 ? (
          <p className="m-0 text-[14px] text-ink-muted">No tables yet. Add some below.</p>
        ) : (
          <ul className="m-0 flex max-h-[260px] list-none flex-col gap-1 overflow-y-auto p-0">
            {sorted.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-surface-sunken">
                <button type="button" className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-[14px] font-semibold text-ink" onClick={() => onSelect(t.id)}>{t.label}</button>
                <span className="wos-num text-[12px] text-ink-muted">{seatsUsed(t, partySize)}/{t.seats} · {t.shape}</span>
                <button type="button" className="border-0 bg-transparent p-1 text-ink-muted hover:text-danger" aria-label={`Delete ${t.label}`}
                  onClick={() => { if (t.guestIds.length === 0 || window.confirm(`${t.label} has guests. Delete it? They'll go back to "Waiting for a table".`)) setPlan((p) => ({ ...p, tables: p.tables.filter((x) => x.id !== t.id) })); }}>
                  <Trash2 style={{ width: 16, height: 16 }} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">How many
            <input type="number" min={1} max={60} className="wos-input !h-9" value={count} onChange={(e) => setCount(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
          </label>
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">Shape
            <select className="wos-input !h-9" value={shape} onChange={(e) => setShape(e.target.value as SeatTable["shape"])}>
              <option value="round">Round</option><option value="long">Long</option><option value="square">Square</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-muted">Seats each
            <input type="number" min={2} max={30} className="wos-input !h-9" value={seats} onChange={(e) => setSeats(Math.max(2, Math.min(30, Number(e.target.value) || 2)))} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="wos-btn wos-btn--primary wos-btn--sm" onClick={add}><Plus className="wos-icon" aria-hidden="true" />Add {count} {count === 1 ? "table" : "tables"}</button>
          <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={renumber} disabled={plan.tables.length === 0}>Renumber 1, 2, 3…</button>
          <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm text-danger" disabled={plan.tables.length === 0}
            onClick={() => { if (window.confirm(`Delete all ${plan.tables.length} tables? Areas like the Poruwa stay; guests go back to "Waiting for a table".`)) { setPlan((p) => ({ ...p, tables: [] })); onCleared(); } }}>
            <Trash2 className="wos-icon" aria-hidden="true" />Delete all tables
          </button>
        </div>
      </div>
    </details>
  );
}

function RotateControl({ value, onChange }: { value: number; onChange: (deg: number) => void }) {
  const norm = (d: number) => ((Math.round(d) % 360) + 360) % 360;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[13px] font-semibold text-ink-muted"><span>Turn</span><span className="wos-num">{value}°</span></div>
      <div className="flex items-center gap-2">
        <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm !px-2" aria-label="Turn left 15 degrees" onClick={() => onChange(norm(value - 15))}><RotateCcw className="wos-icon" /></button>
        <input type="range" min={0} max={359} value={value} onChange={(e) => onChange(Number(e.target.value))} className="money-slider__range flex-1" style={{ "--pct": `${(value / 359) * 100}%` } as CSSProperties} aria-label="Turn (degrees)" />
        <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm !px-2" aria-label="Turn right 15 degrees" onClick={() => onChange(norm(value + 15))}><RotateCw className="wos-icon" /></button>
      </div>
      <div className="flex gap-1">{[0, 45, 90, 135].map((d) => <button key={d} type="button" className="wos-chip !h-7 !px-3" aria-pressed={value === d} onClick={() => onChange(d)}>{d}°</button>)}</div>
    </div>
  );
}

function PanelActions({ onDuplicate, onDelete, onOutside, outside }: { onDuplicate: () => void; onDelete: () => void; onOutside: () => void; outside: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={onOutside}><Trees className="wos-icon" aria-hidden="true" />{outside ? "Move inside" : "Move outdoors"}</button>
      <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm" onClick={onDuplicate}><Copy className="wos-icon" aria-hidden="true" />Duplicate</button>
      <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm text-danger" onClick={onDelete}><Trash2 className="wos-icon" aria-hidden="true" />Remove</button>
    </div>
  );
}

function TablePanel({ table, plan, byId, partySize, unseated, onSeat, onUnseat, onNames, onChange, onClose, onDelete, onDuplicate, onOutside, outside }: {
  table: SeatTable; plan: SeatingPlan; byId: Map<string, Guest>; partySize: (id: string) => number; unseated: Waiting[];
  onSeat: (ref: string) => void; onUnseat: (guest: Guest, people: number[]) => void; onNames: (guestId: string) => void;
  onChange: (patch: Partial<SeatTable>) => void; onClose: () => void; onDelete: () => void; onDuplicate: () => void; onOutside: () => void; outside: boolean;
}) {
  const used = seatsUsed(table, partySize);
  return (
    <section className="wos-card vd-panel flex flex-col gap-3" aria-label={table.label}>
      <div className="flex items-center gap-2">
        <input className="wos-input !h-10 flex-1 font-semibold" value={table.label} onChange={(e) => onChange({ label: e.target.value.slice(0, 40) })} aria-label="Table name" />
        <button type="button" className="wos-iconbtn" aria-label="Close" onClick={onClose}><X className="wos-icon" /></button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-[14px]">
        <label className="flex items-center gap-2 font-semibold text-ink-muted">Seats
          <input type="number" min={2} max={30} className="wos-input !h-9 !w-20" value={table.seats} onChange={(e) => onChange({ seats: Math.max(2, Math.min(30, Number(e.target.value) || 2)) })} />
        </label>
        <div className="wos-tabs" role="tablist" aria-label="Shape">
          {(["round", "long", "square"] as const).map((sh) => <button key={sh} type="button" role="tab" className="wos-tab" aria-selected={table.shape === sh} onClick={() => onChange({ shape: sh })}>{sh[0].toUpperCase() + sh.slice(1)}</button>)}
        </div>
      </div>
      {table.shape !== "round" && <RotateControl value={table.rotation ?? 0} onChange={(rotation) => onChange({ rotation })} />}
      <div className="flex items-center justify-between">
        <b className="text-[14px]">Who sits here</b>
        <span className={cx("wos-num text-[13px] font-semibold", used > table.seats ? "text-danger" : "text-ink-muted")}>{used}/{table.seats} seats</span>
      </div>
      {table.guestIds.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-muted">Nobody here yet. Drag a guest onto the table, or add one below.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {partiesAt(table, byId).map(({ guestId, guest: g, people, whole }) => (
            <li key={guestId} className="rounded-xl bg-surface-sunken px-3 py-2">
              <div className="flex items-center gap-2">
                {g && <SideChip side={g.side} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{g?.name ?? "Removed guest"}</span>
                  {g?.category && <span className="block truncate text-[12px] text-ink-muted">{g.category}</span>}
                </span>
                <span className="wos-num text-[13px] text-ink-muted">{g && !whole ? `${people.length} of ${size(g)}` : people.length}</span>
                <button type="button" className="border-0 bg-transparent p-1 text-ink-muted" aria-label={`Move ${g?.name ?? "removed guest"} off this table`}
                  onClick={() => (g ? onUnseat(g, people) : onChange({ guestIds: table.guestIds.filter((r) => parseRef(r).guestId !== guestId) }))}><X style={{ width: 16, height: 16 }} /></button>
              </div>
              {g && size(g) > 1 && (
                <>
                  <ul className="m-0 mt-1 flex list-none flex-col p-0">
                    {people.map((i) => (
                      <li key={i} className="flex items-center gap-2 border-t border-line text-[14px]">
                        <span className="min-w-0 flex-1 truncate">{personLabel(plan, g, i)}</span>
                        <button type="button" className="border-0 bg-transparent p-1.5 text-ink-muted" aria-label={`Move ${personLabel(plan, g, i)} off this table`} onClick={() => onUnseat(g, [i])}><X style={{ width: 14, height: 14 }} /></button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="wos-btn wos-btn--ghost wos-btn--sm" onClick={() => onNames(g.id)}><Users className="wos-icon" aria-hidden="true" />Names &amp; tables</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {unseated.length > 0 && (
        <select className="wos-input" value="" onChange={(e) => e.target.value && onSeat(e.target.value)} aria-label={`Add a guest to ${table.label}`}>
          <option value="">+ Add a guest…</option>
          {unseated.map(({ guest: g, people }) => size(g) === 1 ? (
            <option key={g.id} value={g.id}>{g.name}{g.category ? ` · ${g.category}` : ""}</option>
          ) : (
            <optgroup key={g.id} label={`${g.name}${g.category ? ` · ${g.category}` : ""}`}>
              {people.length > 1 && <option value={g.id}>{g.name}: {people.length < size(g) ? "the rest" : "everyone"} ({people.length})</option>}
              {people.map((i) => <option key={i} value={personRef(g.id, i)}>{personLabel(plan, g, i)}</option>)}
            </optgroup>
          ))}
        </select>
      )}
      <PanelActions onDuplicate={onDuplicate} onDelete={onDelete} onOutside={onOutside} outside={outside} />
    </section>
  );
}

function FixturePanel({ fixture, onChange, onClose, onDelete, onDuplicate, onOutside, outside }: {
  fixture: Fixture; onChange: (patch: Partial<Fixture>) => void; onClose: () => void; onDelete: () => void; onDuplicate: () => void; onOutside: () => void; outside: boolean;
}) {
  const slider = (label: string, value: number, key: "w" | "h") => (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink-muted">
      <span className="flex justify-between"><span>{label}</span><span className="wos-num">{value.toFixed(1)} m</span></span>
      <input type="range" min={0.3} max={16} step={0.1} value={value} onChange={(e) => onChange({ [key]: Number(e.target.value) })} className="money-slider__range" style={{ "--pct": `${((value - 0.3) / 15.7) * 100}%` } as CSSProperties} />
    </label>
  );
  return (
    <section className="wos-card vd-panel flex flex-col gap-3" aria-label={fixture.label}>
      <div className="flex items-center gap-2">
        <input className="wos-input !h-10 flex-1 font-semibold" value={fixture.label} onChange={(e) => onChange({ label: e.target.value.slice(0, 40) })} aria-label="Name" />
        <button type="button" className="wos-iconbtn" aria-label="Close" onClick={onClose}><X className="wos-icon" /></button>
      </div>
      {slider("Width", fixture.w, "w")}
      {slider("Length", fixture.h, "h")}
      <RotateControl value={fixture.rotation ?? 0} onChange={(rotation) => onChange({ rotation })} />
      <PanelActions onDuplicate={onDuplicate} onDelete={onDelete} onOutside={onOutside} outside={outside} />
    </section>
  );
}

function HallPanel({ plan, setPlan }: { plan: SeatingPlan; setPlan: (fn: (p: SeatingPlan) => SeatingPlan) => void }) {
  const outdoor = plan.outdoorDepth ?? 0;
  const range = (label: string, value: number, min: number, max: number, onChange: (v: number) => void) => (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink-muted">
      <span className="flex justify-between"><span>{label}</span><span className="wos-num">{value} m</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="money-slider__range" style={{ "--pct": `${((value - min) / (max - min)) * 100}%` } as CSSProperties} />
    </label>
  );
  return (
    <details className="wos-card flex flex-col gap-3" open={false}>
      <summary className="cursor-pointer text-[15px] font-semibold"><Ruler className="mr-2 inline size-4 align-[-2px]" aria-hidden="true" />Hall size &amp; outdoor area</summary>
      <div className="mt-3 flex flex-col gap-3">
        <label className="wos-field"><span className="text-[13px] font-semibold text-ink-muted">Hall name</span><input className="wos-input" value={plan.hallName} onChange={(e) => setPlan((p) => ({ ...p, hallName: e.target.value.slice(0, 80) }))} /></label>
        {range("Width", plan.width, 8, 80, (width) => setPlan((p) => ({ ...p, width })))}
        {range("Length", plan.depth, 8, 80, (depth) => setPlan((p) => ({ ...p, depth })))}
        <Toggle label="Outdoor area (Poruwa or bar outside)" checked={outdoor > 0} onChange={(on) => setPlan((p) => ({ ...p, outdoorDepth: on ? 10 : 0, outdoorLabel: p.outdoorLabel || "Lakeside lawn" }))} />
        {outdoor > 0 && (
          <>
            {range("Outdoor depth", outdoor, 3, 40, (outdoorDepth) => setPlan((p) => ({ ...p, outdoorDepth })))}
            <label className="wos-field"><span className="text-[13px] font-semibold text-ink-muted">Outdoor name</span><input className="wos-input" value={plan.outdoorLabel ?? ""} onChange={(e) => setPlan((p) => ({ ...p, outdoorLabel: e.target.value.slice(0, 40) }))} placeholder="Lakeside lawn" /></label>
          </>
        )}
      </div>
    </details>
  );
}

function AddFixture({ onAdd }: { onAdd: (kind: FixtureKind) => void }) {
  const groups: [string, FixtureKind[]][] = [
    ["Areas", ["poruwa", "head", "dance", "buffet", "bar", "band", "cake", "entrance", "photo", "gift", "kids", "lounge"]],
    ["Decor", ["arch", "flowers", "lamp", "screen", "pillar"]],
  ];
  return (
    <section className="wos-card flex flex-col gap-3" aria-label="Add areas and decor">
      {groups.map(([title, kinds]) => (
        <div key={title} className="flex flex-col gap-2">
          <b className="text-[14px]">Add {title.toLowerCase()}</b>
          <div className="flex flex-wrap gap-2">
            {kinds.map((k) => <button key={k} type="button" className="wos-chip" onClick={() => onAdd(k)}><Plus className="size-3.5" aria-hidden="true" />{FIXTURE_LABEL[k]}</button>)}
          </div>
        </div>
      ))}
    </section>
  );
}
