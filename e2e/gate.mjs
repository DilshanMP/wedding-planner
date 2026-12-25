// Garden-gate invitation: create from the Crystal Garden Gate template in the
// wedding colours, add story chapters, publish, then open the guest link on a
// phone — greeting, English/Sinhala switch, ribbon, petals, doors, card, rings
// and golden light, the page below, and a reply. Run against a started app: node e2e/gate.mjs [baseUrl] [screenshotDir]
import { chromium } from "playwright-core";

const B = process.argv[2] ?? "http://localhost:3200";
const S = process.argv[3] ?? null;
const ok = (cond, msg) => {
  if (!cond) throw new Error(`✗ ${msg}`);
  console.log(`✓ ${msg}`);
};
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium" });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
const errors = [];
const watch = (p) => {
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
};
watch(page);

/** Average brightness (0–255) of a screen area. */
async function brightness(p, clip) {
  const png = await p.screenshot({ clip });
  return p.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return s / (d.length / 4);
  }, png.toString("base64"));
}

await page.goto(`${B}/onboarding`);
await page.getByRole("button", { name: /Explore Sample Wedding/ }).click();
await page.waitForURL("**/dashboard");

await page.goto(`${B}/invitations/new`);
ok(await page.getByRole("radio").first().getAttribute("aria-checked") === "true" && (await page.getByRole("radio").first().innerText()).includes("Crystal Garden Gate"), "Crystal Garden Gate is the first template");
await page.goto(`${B}/invitations/new?template=crystal-gate`);
ok(await page.getByLabel(/Show only this time/).isChecked(), "one time, “onwards”, is the default for the garden gate");
await page.getByLabel("Wedding date").fill("2027-05-27");
await page.getByLabel("Poruwa / ceremony time").fill("17:00");
await page.getByRole("button", { name: "Next", exact: true }).click();
ok(await page.getByRole("radio", { name: "Our wedding colours" }).getAttribute("aria-checked") === "true", "wedding colours are the default palette");
await page.getByRole("button", { name: "Next", exact: true }).click();
await page.getByRole("button", { name: /Create and open the editor/ }).click();
await page.getByRole("tab", { name: "Details" }).waitFor();

await page.getByRole("tab", { name: "Wording" }).click();
await page.getByRole("button", { name: "Start with 4 chapters" }).click();
await page.getByLabel("What happened").first().fill("A rainy evening at the Galle Fort lighthouse.");
await page.getByRole("tab", { name: "Motion & sound" }).click();
ok(await page.getByRole("radio", { name: "Garden doors, ribbon & rings" }).getAttribute("aria-checked") === "true", "opening is garden doors");
await page.getByRole("tab", { name: "Publish & share" }).click();
await page.getByRole("button", { name: "Publish", exact: true }).click();
const link = await page.getByLabel("Invitation link").inputValue();
ok(/\/i\//.test(link), `published ${link}`);

// What chats show for the link: the closed doors and who it's for, never the names or the date.
await page.getByRole("radiogroup", { name: "This link is for" }).getByRole("radio", { name: "You Both" }).click();
const linkBoth = await page.getByLabel("Invitation link").inputValue();
ok(linkBoth.endsWith("?to=both&lang=en"), "choosing “You Both” makes the link for two");
const base = link.split("?")[0];
const chatPicture = () => page.getByRole("img", { name: /for You Both/ }).evaluate(async (img) => { await img.decode(); return img.naturalWidth === 1200 && img.getAttribute("src"); });
ok((await chatPicture()).endsWith("card-en-both.jpg"), "and shows the English picture the chat will show");
await page.getByRole("radiogroup", { name: "Language of the picture and message" }).getByRole("radio", { name: "සිංහල" }).click();
ok((await page.getByLabel("Invitation link").inputValue()) === `${base}?to=both&lang=si` && (await chatPicture()).endsWith("card-si-both.jpg"), "choosing සිංහල changes the link and the picture");
const words = decodeURIComponent(await page.getByRole("link", { name: "WhatsApp" }).first().getAttribute("href")).split("text=")[1].split("http")[0];
ok(words.includes("ආරාධනාවයි") && !/[a-z]/i.test(words), "and the message is all Sinhala");
await page.evaluate(() => { navigator.canShare = undefined; });
const [sentPic] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Send as picture" }).click()]);
ok(sentPic.suggestedFilename() === "invitation.jpg", "the picture itself can be sent");
const viber = await (await fetch(link, { headers: { "user-agent": "Viber/21.0" } })).text();
ok(viber.split("</head>")[0].includes("og:image"), "Viber finds the picture too");
for (const lang of ["si", "en"]) for (const to of ["you", "both", "family", "none"]) {
  const url = `${base}?${to === "none" ? "" : `to=${to}&`}lang=${lang}`;
  const top = (await (await fetch(url, { headers: { "user-agent": "WhatsApp/2.24.1 A" } })).text()).split("</head>")[0];
  const tag = (name) => new RegExp(`property="og:${name}" content="([^"]+)"`).exec(top)?.[1].replaceAll("&amp;", "&") ?? "";
  ok(tag("url") === url, `the page names its own address (${lang}, ${to})`);
  const said = `${tag("title")} ${tag("description")}`;
  ok(tag("image").endsWith(`card-${lang}-${to}.jpg`) && (await fetch(tag("image"))).headers.get("content-type") === "image/jpeg" && !/Nethmi|Kasun|wedding/i.test(said) && (lang === "si" ? !/[a-z]/i.test(said) : !/[\u0D80-\u0DFF]/.test(said)), `chat picture and words in one language (${lang}, ${to})`);
}
ok((await fetch(new URL("/everafter/gate/link-both.jpg", base))).headers.get("content-type") === "image/jpeg", "pictures of links already sent still load");

// The card can be sent as a picture, without a link (saved here; phones open the share sheet).
await page.evaluate(() => { navigator.canShare = undefined; });
const [pic] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Share the card as a picture" }).click()]);
ok(pic.suggestedFilename().endsWith(".jpg"), `card picture ready to send (${pic.suggestedFilename()})`);
ok(await page.getByRole("status").filter({ hasText: "Attach it to a WhatsApp chat" }).isVisible(), "tells how to attach it in WhatsApp");
await page.getByRole("radiogroup", { name: "Picture language" }).getByRole("radio", { name: "සිංහල" }).click();
const [picSi] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Share the card as a picture" }).click()]);
ok(picSi.suggestedFilename().endsWith("-si.jpg"), "the card picture also comes in Sinhala");

// Same browser: without a cloud account, a published link opens where it was published.
const g = await ctx.newPage();
await g.setViewportSize({ width: 390, height: 844 });
watch(g);
// A personal greeting from the link, in either language.
await g.goto(`${base}?to=both&lang=si`);
await g.locator(".mx-hint").waitFor();
ok((await g.locator(".mx-to").innerText()).includes("ඔබ දෙදෙනාට"), "a Sinhala link opens in Sinhala");
await g.goto(`${link}${link.includes("?") ? "&" : "?"}to=family`);
await g.locator(".mx-hint").waitFor();
ok((await g.locator(".mx-to").innerText()).toLowerCase().includes("you & your family"), "greeting reads “You & Your Family”");
await g.getByRole("radio", { name: "සිංහල" }).click();
ok((await g.locator(".mx-to").innerText()).includes("ඔබට සහ ඔබේ පවුලේ සැමට"), "Sinhala greeting");
ok((await g.locator(".mx-hint").innerText()).includes("ස්පර්ශ කරන්න"), "Sinhala tap hint");
ok((await g.locator(".mx-stage").textContent()).includes("පෝරුවේ චාරිත්\u200Dරය"), "the Poruwa ceremony is written with joined letters");
ok(await g.evaluate(async () => (await Promise.all(["Display", "Text", "UI"].map((f) => document.fonts.load(`600 20px "Invite Sinhala ${f}"`, "ත්\u200Dර")))).every((f) => f.length > 0)), "the Sinhala fonts load");
await g.getByRole("radio", { name: "English" }).click();
ok((await g.locator(".mx-hint").innerText()).toLowerCase().includes("tap to open"), "back to English");
await g.waitForTimeout(800);
ok(await g.locator(".mx-door").count() === 2 && await g.locator(".mx-bow").isVisible(), "two doors tied with a ribbon bow");
const left = await brightness(g, { x: 20, y: 200, width: 150, height: 300 });
const right = await brightness(g, { x: 220, y: 200, width: 150, height: 300 });
ok(left > 150 && right > 150 && Math.abs(left - right) < 30, `both doors are carved white (left ${Math.round(left)}, right ${Math.round(right)})`);
if (S) await g.screenshot({ path: `${S}/gate-closed.png` });
const track = g.waitForResponse((r) => r.url().endsWith("/everafter/music/evening.mp3"));
await g.locator(".mx-hint").click();
ok((await track).ok(), "the evening music starts on the tap");
await g.locator(".mx-petal").first().waitFor({ state: "attached", timeout: 3000 });
ok(await g.locator(".mx-petal").count() > 20, "petals burst upward as the ribbon opens");
await g.waitForTimeout(1000);
ok(!(await g.locator(".mx-bow").isVisible().catch(() => false)) || (await g.locator(".mx-bow").evaluate((el) => Number(getComputedStyle(el).opacity))) < 0.6, "the ribbon falls away");
await g.locator(".mx-scroll-cue").waitFor({ timeout: 20_000 });
if (S) await g.screenshot({ path: `${S}/gate-open.png` });
const glow = await brightness(g, { x: 160, y: 200, width: 70, height: 60 });
ok(glow > 170, `rings rise in golden light (brightness ${Math.round(glow)})`);
ok(((await g.locator(".mx-stage").textContent()) ?? "").includes("GETTING MARRIED"), "card shown on the arch");
ok(/27 MAY 2027.*5:00 PM onwards/.test((await g.locator(".mx-stage").textContent()) ?? ""), "the card shows the date and “5:00 PM onwards”");

ok(await g.locator(".mx-ring-spin").count() === 1, "the rings turn");
const top = () => g.locator(".mx-scroll").evaluate((el) => el.scrollTop);
await g.waitForFunction(() => document.querySelector(".mx-scroll").scrollTop > 60, null, { timeout: 8000 });
ok(true, "the page glides down by itself");
await g.mouse.move(195, 400);
await g.mouse.wheel(0, 40);
await g.waitForTimeout(400);
const held = await top();
await g.waitForTimeout(700);
ok(Math.abs((await top()) - held) < 3, "touching or scrolling stops the glide");
await g.locator(".mx-env").scrollIntoViewIfNeeded();
await g.locator(".mx-butterfly").first().waitFor({ state: "attached", timeout: 4000 });
ok(await g.locator(".mx-butterfly").count() > 10, "butterflies fly out of the envelope");
for (const heading of ["Countdown", "Our Story", "Our Wedding Day", "Event Details", "Kindly Reply"]) {
  await g.getByRole("heading", { name: heading }).scrollIntoViewIfNeeded();
  ok(await g.getByRole("heading", { name: heading }).isVisible(), `page shows “${heading}”`);
}
ok(await g.locator(".mx-frame").getByText("5:00 PM onwards").isVisible(), "event details show “5:00 PM onwards”");
ok(await g.getByText(/Reception/).count() === 0, "no other times are shown");
ok(await g.getByText("A rainy evening at the Galle Fort lighthouse.").isVisible(), "story chapter text appears");
await g.locator(".ea-input").first().fill("Saman Perera");
await g.getByText("Joyfully accepts").click();
await g.getByRole("button", { name: "Send my reply" }).click();
await g.getByText("We can't wait to see you!").waitFor();
ok(true, "guest reply sent from the garden-gate invitation");

// Arriving from the chat, the doors open by themselves; the music waits for a touch.
const auto = await ctx.newPage();
await auto.setViewportSize({ width: 390, height: 844 });
watch(auto);
await auto.goto(link);
await auto.locator('.mx-root[data-phase="0"]').waitFor();
await auto.locator('.mx-root:not([data-phase="0"])').waitFor({ timeout: 9000 });
ok(true, "the doors open by themselves");
const waiting = auto.getByRole("button", { name: "Turn music on" });
ok((await waiting.innerText()).includes("Play music"), "a button offers the music");
const autoTrack = auto.waitForResponse((r) => r.url().endsWith("/everafter/music/evening.mp3"));
await waiting.click();
ok((await autoTrack).ok() && await auto.getByRole("button", { name: "Turn music off" }).isVisible(), "touching it starts the music");
const statue = auto.locator(".mx-couple-art img");
await statue.waitFor({ timeout: 20_000 });
await statue.evaluate((img) => { img.scrollIntoView(); return img.decode(); });
ok(await statue.evaluate((img) => img.naturalWidth > 900 && getComputedStyle(img.parentElement).opacity === "1"), "the carved couple shows");
ok((await fetch(`${B}/everafter/gate/couple-stone.webp`)).headers.get("content-type") === "image/webp", "pages opened before the rename still get the picture");
await auto.close();

ok(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
await browser.close();
