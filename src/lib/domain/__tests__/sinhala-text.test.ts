import { describe, expect, it } from "vitest";
import { coupleNames, localise } from "../invite-i18n";
import { contentFromWedding, designFromTemplate, musicOf, normalizeInvites } from "../invite-studio";
import { joinSinhala, sinhalaName } from "../sinhala-text";

const Z = "\u200D";
const wedding = { brideName: "Pasiduni", groomName: "Pasidu", weddingDate: "2027-05-27", venue: "Lotus Hall", location: "Kandy" };

describe("Sinhala invitation text", () => {
  it("joins letters typed without the invisible joiner, once", () => {
    expect(joinSinhala("චාරිත්රය මංගල්යය")).toBe(`චාරිත්${Z}රය මංගල්${Z}යය`);
    expect(joinSinhala(`චාරිත්${Z}රය`)).toBe(`චාරිත්${Z}රය`);
    expect(joinSinhala("Lotus Hall, අම්මා")).toBe("Lotus Hall, අම්මා");
  });

  it("writes the names in Sinhala: the couple's spelling, then a known name, then as typed", () => {
    const c = contentFromWedding(wedding);
    const si = localise(c, "", "si").content;
    expect(coupleNames(si, "si")).toEqual(["පසිදු", "පසිදුනි"]);
    expect(coupleNames(localise(c, "", "en").content, "en")).toEqual(["Pasiduni", "Pasidu"]);
    expect(localise({ ...c, si: { ...c.si, groomName: "පසිඳු" } }, "", "si").content.groomName).toBe("පසිඳු");
    expect(sinhalaName("Xavier")).toBe("Xavier");
  });

  it("shows the app's own wording in Sinhala but keeps the couple's English", () => {
    const c = contentFromWedding(wedding);
    const { content, closing } = localise(c, designFromTemplate("crystal-gate").closingMessage, "si");
    for (const text of [content.blessing, content.inviteMessage, content.ceremonyTitle, closing]) expect(text).not.toMatch(/[A-Za-z]/);
    expect(content.ceremonyTitle).toBe(`පෝරුවේ චාරිත්${Z}රය`);
    expect(localise({ ...c, inviteMessage: "Come dance with us" }, "", "si").content.inviteMessage).toBe("Come dance with us");
  });
});

describe("evening music", () => {
  it("is the garden-gate default, also for invitations saved before it existed", () => {
    expect(designFromTemplate("crystal-gate").music).toBe("evening");
    const old = (design: object) => normalizeInvites({ projects: [{ id: "a", design } as never] }, "2026-12-25T00:00:00Z").projects[0].design.music;
    expect(old({ templateId: "crystal-gate", opening: "gate", music: "piano" })).toBe("evening");
    expect(old({ templateId: "crystal-gate", opening: "gate", music: "piano", musicSet: true })).toBe("piano");
    expect(old({ templateId: "crystal-gate", opening: "gate", music: "none" })).toBe("none");
    expect(old({ templateId: "ivory-champagne", opening: "envelope", music: "music-box" })).toBe("music-box");
    expect(musicOf({ opening: "gate", music: "piano" })).toBe("evening");
  });
});
