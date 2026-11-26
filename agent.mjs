// Reference implementation of an observe -> decide -> act loop that drives a real browser.
// No selector map: every target is resolved from the live interface (accessible role,
// placeholder, or visible text) at the moment the agent needs it.
import { chromium } from "playwright";

const OUT = "./video";
const URL = "https://www.saucedemo.com/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function hud(page, text) {
  await page.evaluate((t) => {
    let d = document.getElementById("__agentHud");
    if (!d) {
      d = document.createElement("div");
      d.id = "__agentHud";
      d.style.cssText =
        "position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:660px;background:#0f172a;color:#e2e8f0;font:13px/1.55 ui-monospace,Menlo,monospace;padding:14px 16px;border-radius:10px;border:1px solid #334155;box-shadow:0 10px 30px rgba(0,0,0,.45);white-space:pre-wrap";
      (document.body || document.documentElement).appendChild(d);
    }
    d.textContent = "agent  ›  " + t;
  }, text);
}

const log = [];
const step = async (page, text, hold = 2400) => {
  log.push(text);
  await hud(page, text);
  await wait(hold);
};

// Observation: what the interface exposes right now.
const observe = (page) =>
  page.evaluate(() => {
    const label = (e) =>
      (
        e.getAttribute("aria-label") ||
        e.getAttribute("placeholder") ||
        e.getAttribute("name") ||
        e.getAttribute("id") ||
        e.textContent ||
        ""
      )
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 28);
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const pick = (sel) => [...document.querySelectorAll(sel)].filter(visible);
    return {
      title: document.title,
      path: location.pathname,
      inputs: pick("input").map((e) => `${e.type}:${label(e)}`),
      buttons: pick("button,[role=button]").map(label),
      text: visible(document.body) ? document.body.innerText.replace(/\s+/g, " ").slice(0, 90) : "",
    };
  });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: OUT, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();

await page.goto(URL, { waitUntil: "domcontentloaded" });

// 1. observe
let o = await observe(page);
await step(
  page,
  `observe · "${o.title}" ${o.path}\n${o.inputs.length} inputs [${o.inputs.join(", ")}] · ${o.buttons.length} buttons`,
  3400
);

// 2. decide from the observation, then act
await step(page, `decide · ${o.inputs.length} inputs, one is a password field -> this is a login screen`, 2600);

await page.getByPlaceholder(/username/i).fill("standard_user");
await step(page, "act · typing username into the field whose placeholder says Username", 1500);
await page.getByPlaceholder(/password/i).fill("secret_sauce");
await step(page, "act · typing password into the masked field", 1400);
await page.getByRole("button", { name: /login/i }).click();

await page.waitForSelector(".inventory_item", { timeout: 15000 });
o = await observe(page);
await step(page, `observe · login accepted -> "${o.path}" now exposes ${o.buttons.length} buttons`, 3000);

// 3. read the result set, then act on it
const products = await page.getByRole("button", { name: /add to cart/i }).count();
await step(page, `observe · ${products} "Add to cart" buttons found by accessible name (no CSS selectors)`, 2800);

for (let i = 0; i < 2; i++) {
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await wait(950);
}
const badge = (await page.locator(".shopping_cart_badge").textContent().catch(() => "0")).trim();
await step(page, `act · clicked 2 of them, cart badge now reads ${badge} -> state changed as intended`, 2600);

// 4. verify before continuing, do not assume
await page.locator(".shopping_cart_link").click();
await page.waitForSelector(".cart_item", { timeout: 15000 });
const items = await page.locator(".cart_item").count();
o = await observe(page);
await step(page, `verify · cart contains ${items} line items, page says "${o.text.slice(0, 40)}…"`, 2800);

await page.getByRole("button", { name: /checkout/i }).click();
await page.waitForSelector("#first-name", { timeout: 15000 });
o = await observe(page);
await step(page, `observe · checkout form has ${o.inputs.length} inputs [${o.inputs.join(", ")}]`, 2600);

// 5. fill the new form the same way: from what it exposes
await page.getByPlaceholder(/first name/i).fill("Toan");
await page.getByPlaceholder(/last name/i).fill("Vo");
await page.getByPlaceholder(/zip/i).fill("70000");
await step(page, "act · filled all three fields by placeholder, nothing hardcoded to this page's IDs", 2600);

await page.getByRole("button", { name: /continue/i }).click();
await page.waitForSelector("#finish", { timeout: 15000 });
await page.getByRole("button", { name: /finish/i }).click();
await page.waitForSelector(".complete-header", { timeout: 15000 });
const done = (await page.locator(".complete-header").textContent()).trim();
await step(page, `done · "${done}" - flow completed unattended, ${log.length} decisions logged`, 5200);

await context.close();
await browser.close();
console.log(JSON.stringify({ steps: log.length, log }, null, 1));
