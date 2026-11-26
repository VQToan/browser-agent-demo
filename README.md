# Browser agent demo — observe → decide → act

A browser agent that reads a live interface and operates it, then verifies the result
before moving on. Recorded end to end in [`demo.mp4`](demo.mp4) (33 s).

Target site is [saucedemo.com](https://www.saucedemo.com/), a public Playwright test app,
so the run is reproducible and uses no real account or private data.

## Run it

```bash
npm install
npx playwright install chromium
npm run demo          # writes video/ and prints the decision log
```

Requires Node 18+. No API key, no account, no environment variables.

## What it demonstrates

Every target is resolved from what the page exposes *at that moment* — accessible role,
placeholder, or visible name — instead of a hardcoded selector map:

1. `observe()` collects the inputs, buttons and visible text of the current page.
2. It decides what the page is ("3 inputs, one is a password field → login screen").
3. It acts with the narrowest stable handle (`getByRole`, `getByPlaceholder`).
4. It re-observes and **verifies** state changed (cart badge, line-item count) before continuing.

The same loop runs on a form it has never seen: the checkout fields are filled from their
placeholders, not from an ID list gathered earlier.

## Where an LLM plugs in

`decide` is the only step that is rule-based here:

```js
await page.getByPlaceholder(/username/i).fill("standard_user");
```

Swapping that for a model call means sending `observe(page)` to the model and mapping its
answer to the `getByRole` / `getByPlaceholder` handles — the observe, act and verify half of
the loop stays exactly as it is. That is the boundary this demo keeps clean on purpose.

## Failure handling

- Explicit `waitForSelector` before each interaction; no fixed sleeps between steps.
- A missing element throws with the locator that failed, so a broken assumption is visible
  instead of being silently skipped.
- `headless` is on by default; the recording is produced by Playwright's video context.

## Caveats

- The demo is deterministic automation with explicit decisions, not a model-driven agent.
  It is labelled that way so the recorded evidence matches the code.
- Two handles are still CSS selectors (`.shopping_cart_link`, `.shopping_cart_badge`) because
  saucedemo exposes those elements with no accessible name. They are the exception, not the rule.
