"use client";

import Link from "next/link";
import { useState } from "react";
import { Armchair, ClipboardPaste, Mail, Plus, Trash2 } from "lucide-react";
import { useStore, useWeddingData } from "@/lib/store/provider";
import { usePlanner } from "@/lib/hooks/use-planner";
import { newId, nowISO } from "@/lib/domain/ids";
import { partySize } from "@/lib/domain/guests";
import { addPeople, autoSeat, dropPerson, fillNames, freeSeats, parseNames, personLabel, seatPeople, seatsOf, setPersonName, typedNames, waitingOf, withoutPerson } from "@/lib/domain/seating";
import type { Guest } from "@/lib/domain/types";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/shell/toast";

/** Everyone in a party, one row each: their name and their table. */
export function PartyDialog({ guest, onClose }: { guest?: Guest; onClose: () => void }) {
  return (
    <Dialog
      open={Boolean(guest)}
      onClose={onClose}
      title={guest?.name ?? ""}
      description="Type each person's name and choose their table."
      footer={<><span className="spacer" /><button type="button" className="wos-btn wos-btn--primary" onClick={onClose}>Done</button></>}
    >
      {guest && <People key={guest.id} guest={guest} />}
    </Dialog>
  );
}

function People({ guest }: { guest: Guest }) {
  const store = useStore();
  const data = useWeddingData();
  const toast = useToast();
  const [plan, setPlan] = usePlanner("seating");
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");

  const size = partySize(guest);
  const names = typedNames(plan, guest);
  const seats = seatsOf(plan, guest);
  const waiting = waitingOf(plan, guest).length;
  const byId = new Map(data.guests.map((g) => [g.id, g]));
  const tables = [...plan.tables]
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    .map((t) => ({ id: t.id, label: t.label, free: freeSeats(t, byId) }));
  const roomFor = (n: number) => guest.adults + n <= 100;

  const grow = (n: number) => store.upsert("guests", { ...guest, adults: guest.adults + n, partyType: guest.partyType === "single" || guest.partyType === "couple" ? "group" : guest.partyType });
  const add = () => {
    if (!roomFor(1)) return toast("A group can have up to 100 adults.", "danger");
    setPlan((p) => addPeople(p, guest, [""]));
    grow(1);
  };
  const paste = () => {
    const list = parseNames(text);
    if (!list.length) return;
    const { plan: next, extra } = fillNames(plan, guest, list);
    if (!roomFor(extra)) return toast("A group can have up to 100 adults.", "danger");
    setPlan(next);
    if (extra) grow(extra);
    setText("");
    setPasting(false);
    toast(`${list.length} ${list.length === 1 ? "name" : "names"} added.${extra ? ` The group is now ${size + extra} people.` : ""}`);
  };
  const remove = (i: number) => {
    if (!window.confirm(`Take ${personLabel(plan, guest, i)} out? The group will be ${size - 1} ${size === 2 ? "person" : "people"}.`)) return;
    setPlan((p) => dropPerson(p, guest, i));
    store.upsert("guests", withoutPerson(guest, i));
  };
  /** One person becomes a guest of their own, with their own phone, link and reply. They keep their table. */
  const ownInvitation = (i: number) => {
    const name = names[i].trim();
    if (!name) return toast("Type their name first.", "danger");
    if (!window.confirm(`Send ${name} a separate invitation? They'll become their own guest, outside ${guest.name}, and keep their table.`)) return;
    const now = nowISO();
    const child = i >= guest.adults;
    const own: Guest = {
      ...guest, id: newId(), rsvpToken: newId(), name, phone: "", email: "", category: guest.category || guest.name.slice(0, 60), partyType: "single",
      adults: child ? 0 : 1, children: child ? 1 : 0, invitation: "not_sent", rsvp: "pending", meal: "unknown", vegCount: 0, notes: "", createdAt: now, updatedAt: now,
    };
    store.upsert("guests", [withoutPerson(guest, i), own]);
    setPlan((p) => {
      const next = dropPerson(p, guest, i);
      return seats[i] ? seatPeople(next, own, [0], seats[i]) : next;
    });
    toast(`${name} is now a guest of their own. Add their phone number under Guests.`);
  };
  const seatRest = () => {
    const next = autoSeat(plan, [guest], byId);
    const left = waitingOf(next, guest).length;
    setPlan(next);
    toast(left === waiting ? "No table has room for them together. Choose a table for each person." : left ? `${left} still need a table: there aren't enough free seats.` : "Everyone here has a table.", left ? "danger" : undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[14px] font-semibold" aria-live="polite">{size} {size === 1 ? "person" : "people"}{tables.length > 0 && ` · ${size - waiting} with a table`}</span>
        <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" aria-expanded={pasting} onClick={() => setPasting((v) => !v)}><ClipboardPaste className="wos-icon" aria-hidden="true" />Paste names</button>
        {tables.length > 0 && waiting > 0 && <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm" onClick={seatRest}><Armchair className="wos-icon" aria-hidden="true" />Seat {waiting === size ? "everyone" : "the rest"}</button>}
      </div>

      {pasting && (
        <div className="flex flex-col gap-2 rounded-2xl bg-surface-sunken p-3">
          <label className="text-[13px] font-semibold text-ink-muted" htmlFor="party-paste">One name on each line</label>
          <textarea id="party-paste" className="wos-input !h-auto" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Kasun\nNimali\nSaman"} />
          <button type="button" className="wos-btn wos-btn--primary wos-btn--sm self-start" onClick={paste} disabled={!parseNames(text).length}>Add {parseNames(text).length || ""} names</button>
        </div>
      )}

      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {names.map((name, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
            <span className="wos-num w-6 flex-none text-right text-[13px] text-ink-muted">{i + 1}</span>
            <input className="wos-input !h-10 min-w-0 flex-[1_1_120px] max-sm:basis-[calc(100%-40px)]" value={name} placeholder={size === 1 ? guest.name : i >= guest.adults ? "Child's name" : "Name"} aria-label={`Name of person ${i + 1}`}
              onChange={(e) => { const v = e.target.value; setPlan((p) => setPersonName(p, guest, i, v)); }} />
            {tables.length > 0 && (
              <select className="wos-input !h-10 !w-auto min-w-0 flex-[0_1_165px] !pl-3 max-sm:ml-8 max-sm:flex-1" value={seats[i] ?? ""} aria-label={`Table for ${personLabel(plan, guest, i)}`}
                onChange={(e) => { const to = e.target.value || null; setPlan((p) => seatPeople(p, guest, [i], to)); }}>
                <option value="">No table</option>
                {tables.map((t) => <option key={t.id} value={t.id} disabled={t.free < 1 && t.id !== seats[i]}>{t.label} ({t.free < 1 ? "full" : `${t.free} free`})</option>)}
              </select>
            )}
            {size > 1 && (
              <span className="flex flex-none">
                <button type="button" className="border-0 bg-transparent p-2 text-ink-muted" title="Send a separate invitation" aria-label={`Separate invitation for ${personLabel(plan, guest, i)}`} onClick={() => ownInvitation(i)}><Mail style={{ width: 16, height: 16 }} /></button>
                <button type="button" className="border-0 bg-transparent p-2 text-ink-muted" title="Take out of the group" aria-label={`Take out ${personLabel(plan, guest, i)}`} onClick={() => remove(i)}><Trash2 style={{ width: 16, height: 16 }} /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <button type="button" className="wos-btn wos-btn--secondary wos-btn--sm self-start" onClick={add}><Plus className="wos-icon" aria-hidden="true" />Add a person</button>
      {tables.length === 0 && <p className="m-0 text-[13px] text-ink-muted">To choose tables, first lay out the hall under <Link href="/tables" className="wos-link">Tables</Link>.</p>}
    </div>
  );
}
