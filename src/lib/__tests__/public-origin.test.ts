import { describe, expect, it } from "vitest";
import { publicOrigin } from "../public-origin";

describe("publicOrigin", () => {
  const site = "https://wedding.vercel.app";
  it("sends guests to the public address, not one that asks for a login", () => {
    expect(publicOrigin("https://wedding-team.vercel.app", site, true)).toBe(site);
    expect(publicOrigin(site, site, true)).toBe(site);
  });
  it("follows a new vercel.app name at once, before the app is built again", () => {
    expect(publicOrigin("https://our-day.vercel.app", site, true, "pasindu24")).toBe("https://our-day.vercel.app");
    expect(publicOrigin("https://wedding-pasindu24.vercel.app", site, true, "pasindu24")).toBe(site);
    expect(publicOrigin("https://wedding-git-main-pasindu24.vercel.app", site, true, "pasindu24")).toBe(site);
  });
  it("keeps the current address on a custom domain, locally, or without a cloud account", () => {
    expect(publicOrigin("https://our-day.lk", site, true)).toBe("https://our-day.lk");
    expect(publicOrigin("http://localhost:3000", site, true)).toBe("http://localhost:3000");
    expect(publicOrigin("https://wedding-team.vercel.app", site, false)).toBe("https://wedding-team.vercel.app");
    expect(publicOrigin("https://wedding-team.vercel.app", "", true)).toBe("https://wedding-team.vercel.app");
  });
});
