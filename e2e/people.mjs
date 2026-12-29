// A group of 17 on the groom's side: names, a table per person, the report,
// and a separate invitation for one of them.
// Run against a started app: node e2e/people.mjs [baseUrl] [screenshotDir]
import { chromium } from "playwright-core";

const B = process.argv[2] ?? "http://localhost:3200";
const S = process.argv[3] ?? null;
const ok = (cond, msg) => {
  if (!cond) throw new Error(`✗ ${msg}`);
  console.log(`✓ ${msg}`);
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium" });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: S ? 2 : 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
page.on("dialog", (d) => d.accept());
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name) => S && (await page.waitForTimeout(1200), page.screenshot({ path: `${S}/${name}.png` }));

await page.goto(`${B}/onboarding`);
await page.getByRole("button", { name: /Explore Sample Wedding/ }).click();
await page.waitForURL("**/dashboard");

// Add the group with ten names; seven follow by pasting.
await page.goto(`${B}/guests?new=1`);
const form = page.getByRole("dialog");
await form.getByText("Groom side", { exact: true }).click();
await form.getByLabel("Name", { exact: true }).fill("Paaviya group");
await form.getByLabel("Party", { exact: true }).selectOption("group");
await form.getByLabel("Adults", { exact: true }).fill("17");
const first = ["Kasun", "Nuwan", "Tharindu", "Chamara", "Dilan", "Sachini", "Ishara", "Ruwan", "Amaya", "Hiruni"];
const rest = ["Lahiru", "Sanduni", "Malith", "Yasiru", "Kavindi", "Pradeep", "Oshadi"];
await form.getByLabel(/Who are they/).fill(first.join("\n"));
await form.getByRole("button", { name: "Add Guest" }).click();
await page.locator("#g-search").fill("Paaviya");
await page.getByRole("button", { name: /Names and tables of the 17 people/ }).first().click();
const people = page.getByRole("dialog", { name: "Paaviya group" });
await people.getByRole("button", { name: "Paste names" }).click();
await people.getByLabel("One name on each line").fill(rest.map((n, i) => `${i + 1}. ${n}`).join("\n"));
await people.getByRole("button", { name: "Add 7 names" }).click();
const inputs = people.getByLabel(/^Name of person/);
ok(await inputs.count() === 17, "the group shows 17 people");
ok(await inputs.nth(16).inputValue() === "Oshadi", "every person has a name");
await people.getByRole("button", { name: "Done" }).click();
ok((await page.locator("tbody").innerText()).includes("Kasun · Nuwan"), "names show in the guest list");
await shot("people-guests");

// Tables: one person first, then the rest of the group.
await page.goto(`${B}/tables`);
const create = page.getByRole("button", { name: "Create Layout" });
await create.or(page.getByRole("heading", { name: /Waiting for a table/ })).first().waitFor();
if (await create.isVisible()) await create.click();
await page.getByLabel("Find a guest").fill("Kasun");
await page.getByRole("button", { name: "Show the people in Paaviya group" }).click();
await page.getByRole("button", { name: "Kasun", exact: true }).click();
const table = (n) => page.getByRole("button", { name: new RegExp(`^Table ${n}, `) });
await table(5).click();
await page.waitForFunction(() => document.querySelector('[aria-label^="Table 5, 1 of 10"]'));
ok(true, "one person sits at Table 5 on their own");
ok(await page.getByText("16 of 17").count() > 0, "the other 16 still wait");
await shot("people-tables");
await page.getByRole("button", { name: "Names & tables" }).first().click();
await people.getByLabel("Table for Nuwan").selectOption({ label: "Table 6 (10 free)" });
ok(await people.getByText("17 people · 2 with a table").count() === 1, "a table can be chosen for each person");
await shot("people-dialog");
await people.getByRole("button", { name: "Seat the rest" }).click();
await people.getByText("17 people · 17 with a table").waitFor();
ok(true, "the rest are seated together over the free tables");

// Kasun gets an invitation of his own and keeps the seat.
await people.getByRole("button", { name: "Separate invitation for Kasun" }).click();
await people.getByText("16 people · 16 with a table").waitFor();
await people.getByRole("button", { name: "Done" }).click();
await table(5).click();
await page.getByRole("region", { name: "Table 5" }).getByText("Kasun", { exact: true }).waitFor();
ok(true, "a person with a separate invitation keeps their table");
await page.goto(`${B}/invitations/send`);
const link = page.getByRole("link", { name: "Send invitation to Paaviya group on WhatsApp" });
ok((await link.getAttribute("href")).startsWith("https://wa.me/?text="), "a group without a number can be sent to a WhatsApp group");
ok(await page.getByRole("link", { name: "Send invitation to Kasun on WhatsApp" }).count() === 1, "Kasun can be invited separately");

// Report: names under their table, and never a table in the shared list.
await page.goto(`${B}/guests/report`);
await page.getByRole("tab", { name: "By table" }).click();
ok(/Nuwan/.test(await page.locator(".greport-table", { hasText: "Table 6" }).first().innerText()), "the report shows each person at their table");
await page.locator(".greport-tables").scrollIntoViewIfNeeded();
await shot("people-report");
await page.getByRole("tab", { name: /find your table/ }).click();
ok(await page.locator(".greport-alpha li", { hasText: "Oshadi" }).count() === 1, "each person can find their own table");

// Phone.
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${B}/guests?q=Paaviya`);
await page.getByRole("button", { name: /Names and tables of the 16 people/ }).last().click();
await inputs.first().waitFor();
ok(await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d.scrollWidth <= d.clientWidth + 1; }), "the list fits a phone");
await shot("people-phone");
ok(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
