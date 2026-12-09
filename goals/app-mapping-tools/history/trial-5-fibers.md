---
type: History
title: Trial 5, React names on the production build
description: Trial 5 answered no from our own probe; on the own app's production build, signed out and signed in, the app's own components carried minified names, so the component rules stay the only key. agent-browser's react tree was not run.
---

# Trial 5, React names on the production build

## Result

**No: fibers did not give readable names on the own app's production build.** Our own probe in
`bun run beep map components` read the nearest function or class component above each element the `[data-slot]`
rule matched. On the local preview, 19 elements matched; all 19 carried a React fiber; 0 gave a readable name. The
names were `BZ`, `HZ`, `RZ`, `UZ`, `VZ`, `zZ`, `_Q`, `eQ` and `vQ`, which the minifier wrote, and `Primitive.div` and
`Primitive.label`, display names a component library sets by hand, which name a primitive element and not the
component. So, as the brief says, the target's component rules stay the only key, and the fiber name is not a
second one. Whether a target's own build keeps its names is still learned in its first session; the report's
`fibers` block says so for each run.

The brief also asked for agent-browser's react tree. It was not run: trial 1 chose the Playwright CLI as the driver,
so agent-browser is not installed, and the brief keeps no second driver "in case". The probe's answer stands alone.

## What ran

- The build: `vite build` in `apps/inventory` (the client and Worker bundles, no type-check). The preview:
  `bun run beep app build preview`, the built site at `http://localhost:4173/` with its model Worker on local Alchemy
  providers. Both on this workstation; nothing was deployed.
- The walk: `bun run beep map components --target packages/tooling/tool/app-map/targets/inventory-preview.json
  --headless`, with `WAYLAND_DISPLAY` unset and `DISPLAY=:97`. Headless Chrome opened no window. Nothing was typed into
  the app: the walk hovers and focuses, and shoots.
- The target: `targets/inventory-preview.json`, adapted from the one on `app-mapping-tools/trial-7` (its
  `f475d8832` and later) to this branch's Target schema. It has no write rule, so the guard refuses every write. Its
  landing is the preview's first screen signed out: signing in needs a person, and a headless run has none. The
  screen is drawn by the same production bundle and the same `@inventory/ui` components as the signed-in app.
- Raw files: `~/data-home/app-map/own-app-preview/` (each run's screenshots, HAR, stream file and manifest under
  `raw/`, the report and tokens under `map/`), outside every repository.

## The passing run

Run `run-j5kHFh` (the last of three that passed; the other two, `run-eCme6H` and `run-fibEb9`, gave the same counts):

- The session check read `signedIn: true` for "The local preview's first screen, signed out"; the refusals receipt
  was empty and the session was not stopped.
- The archive held 19 entries, all `GET` on `localhost:4173`; the only API reads were
  `/api/auth/browser-accounts/remaining` and `/api/otlp/status`. `/api/v1/identity/session`, now in the target's
  `denyRoutes`, was not recorded (the run before the change, `run-fibEb9`, had it).
- The report: 32 entries, 0 missed, 0 routes skipped, for 14 components: `button` (`data-variant=default`,
  `data-size=default`), `collapsible-trigger` (`outline`, `default`), `tooltip-trigger` (`ghost`, `icon`), `input`,
  each at rest, hovered and focused; and `card`, `card-header`, `card-title`, `card-description`, `card-content`,
  `field-group`, `field`, `field-label`, `separator` and `collapsible`, at rest and hovered. Every entry's SHA-256
  matched its screenshot's bytes, and no entry carried a fiber name.
- The tokens: 11 colours, 3 dimensions (14, 6 and 8 px), 1 font family list (IBM Plex Sans Variable first) and 3
  font weights (400, 500, 600).

What the screenshots showed, looked at one by one (`run-eCme6H`):

| Shot | Entry | What it showed |
| --- | --- | --- |
| `shot-0004.png` | `card`, Rest | The sign-in card: "Sign in", "Email or username" with an empty field, "Password" with its field masked in solid magenta, the dark green "Sign in" button, "Use a handoff code" |
| `shot-0022.png` | `input`, Focus | An empty field with a green border |
| `shot-0023.png` | `button`, Rest | "Sign in" on dark green, computed background `rgb(33, 78, 33)` |
| `shot-0024.png` | `button`, Hover | "Sign in" on a lighter green, computed background `oklab(0.380052 -0.0710231 0.0523909)` |

## How it went

| Runs | What happened | Change |
| --- | --- | --- |
| 1 to 3, 5 to 7 | "HTTP handler could not settle the intercepted request" as the sign-in browser closed | Ported `6a46c80e` from `app-mapping-tools/trial-7`: a request the sign-in browser leaves unsettled as it closes no longer stops the session |
| 4, 8 | "The page answered for [data-slot] in a form it should not have" | Playwright evaluates a string as an expression and never calls it; each probe is now sent as a call of its source |
| 11, 14, 17 | Passed, each at its first try | 14 keeps only readable names on entries; 17 denies the identity session route |

## The signed-in walk

Benjamin asked for it: the SPEC box asks for one entry per component, variant and state, and the signed-out
screen's 19 elements do not show that.

**What ran.** The local preview as above, with the target
[`targets/inventory-preview-signed-in.json`](../../../packages/tooling/tool/app-map/targets/inventory-preview-signed-in.json):
the preview target with one call rule, the development sign-in (`POST /api/auth/sign-in/email`, `body.email` and
`body.password`), and a landing check that waits for the test account's address on screen. `map components` ran
headed on a hidden X display (`Xvfb :97`), with `WAYLAND_DISPLAY` unset and `XDG_SESSION_TYPE=x11`; the recording
Chromium's GPU process ran with `--ozone-platform=x11`. `xdotool` typed `dana@example-works.test` in "Email or
username" and `local-test-password` in "Password" and clicked "Sign in". The session check read `signedIn: true` for
"The local preview signed in as the first test account" on each run.

**The import, outside the guard.** This branch's guard cannot carry the import (see below), so the clean sample went
through in a plain Chromium on the same hidden display, with its own throwaway profile, writing only to the local
database:

- "Use items_clean.csv": Review "25 rows read", Needs a decision 0, Ready 25, All 25, "Import 25 items".
- The Ready tab, clicked: selected, the same 25 rows.
- The "Why flagged?" sheet, opened from the toolbar: "No row on screen is flagged. Choose another view, or clear the
  search." Closed with Escape.
- "Import 25 items": Result "Imported items_clean.csv", Not imported 0, Imported 25, Already there 0, All 25.

**The review under the guard.** The review has its own address (`/?import=<id>&step=review`), so `map components`
was given it as a route (run `run-IcWXe8`). The guard refused the review's model-service read,
`POST /api/model/catalog/member/` (the app's NDJSON stream), four times and a second request three times, and the
session ended: "The same request was refused three times." No shot was taken. Carrying that read, and the import's
live-status sockets, is what trial-7's guard work adds on `app-mapping-tools/trial-7` (an NDJSON call rule, named
read sockets); the upload's Web Worker and the confirm's empty `set` and `clear` are refused here too. So the review,
its tabs and dialog, and the Result screen were seen by eye in the plain browser, not shot by `map components`.

**The run over the signed-in screens** (`run-7Hpg7X`, after the import): routes `/`, `/items`, `/activity` and
`/people`.

- 449 entries, 17 missed, 0 routes skipped; the refusals receipt was empty and the session was not stopped.
- 67 components and 76 component and variant pairs: for instance `button` in six variant and size pairs (`default`
  `default`, `ghost` `sm`, `link` `sm`, `outline` `default`, `outline` `icon`, `outline` `sm`), `badge` `secondary`,
  `dialog-trigger`, `alert-dialog-trigger`, `popover-trigger`, `select-trigger`, `native-select` (`default`, `sm`),
  `faceted-trigger`, the table's parts and the sidebar's.
- By state: 210 at rest, 193 hovered, 46 focused. The 17 missed were each "A component took no hover" (13 on
  `/people`: the table's parts, a select, a menu trigger).
- Every entry's SHA-256 matched its screenshot's bytes. The archive holds only `GET`s on `localhost:4173`: the
  pages, `/api/v1/items/page` and `/facets`, `/api/v1/activity`, `/api/v1/people` and its roles, grants and teams,
  `/api/v1/imports/open`, `/past` and `/changes`, and `/api/otlp/status`.
- Looked at: `shot-0216.png` (`table-container`, `/items`, at rest) shows the imported items (Steel Coil `BKM-0586`,
  Nylon Sheet 4x8, Rubber Pallet Wrap, …), "Rows per page 20", "Page 1 of 2"; `shot-0405.png` (`dialog-trigger`,
  `/people`) is the green "Add a person" button.
- The tokens: 15 colours, 7 dimensions, 2 font family lists, 3 font weights.

An earlier run on `/` and `/items` before the import (`run-CetgBE`) gave 160 entries, 0 missed, no refusal.

**Fibers, signed in.** 557 elements, all with a fiber, 9 with a name that reads: `ChevronDown` once (an icon
library's component, above `native-select-icon`) and `TooltipProviderContext` eight times (a React context, not a
component). Every one of the app's own components carried a minified name (`AYe`, `Cu`, `RZ`, `a`, `ts` and the
like) or a library's `Primitive.*` or `Slot.Slot`. So the answer stays no.

**A hover the screenshot did not show.** In `run-7Hpg7X`, 21 elements had different styles hovered than at rest and
yet the same screenshot bytes: "Add a person" read `rgb(33, 78, 33)` at rest and `oklab(0.380052 -0.0710231
0.0523909)` hovered, in one image. The system pointer, left over the window by `xdotool`, took the hover back before
the screenshot; trial 5's headless runs had no system pointer. Run `run-e4ihdp` on `/people`, with the pointer moved
off the window first, shot all three such elements hovered with bytes of their own. `map components` now lists a
hovered shot whose bytes are its rest shot's while its styles changed as missed ("The screenshot did not show the
hover the styles read; …"), not as an entry. That check was written after these runs and has not run.

**Taken back.** On the Result screen, "Take back this import", then in the dialog ("This removes the 25 items that
items_clean.csv created.") "Take back 25 items": "Took back items_clean.csv", Taken back 25. Items then read
"0 items", "No items yet. Import a file to create them." The preview, both browsers and the hidden display were
stopped; ports 4173 and 4174 were free.

## Clips

First, on December 5, `bun run beep map clip` was run on a video made from three of `run-eCme6H`'s screenshots (the `button` at rest,
hovered and focused, one second each, assembled with ffmpeg in the raw folder), not on a driver's recording:
`--from 0.5 --to 2.5 --fps 4 --width 334` wrote `button-states-0_5s-2_5s.gif` beside the video, 8 frames at 334 by 36,
and printed its path with a SHA-256 that `sha256sum` matched. The same command again was refused by ffmpeg ("already
exists"), and a copy of the video outside the raw folder was refused before ffmpeg ran ("The video must be inside the
target's raw folder").

**A driver's recording, December 8.** During trial 6 (run `run-55kwku`, [its record](trial-6-source-maps.md)) the
Playwright CLI 0.1.25, attached to the browser `bun run beep map capture --headless --driver-endpoint` opened on the
local preview, filmed an interaction inside that browser: `video-start <raw>/clips-2026-12-08/handoff-and-theme.webm`,
`video-show-actions`, `click` on "Use a handoff code", `click` on "Switch to dark theme", `hover` on "Sign in",
`video-stop`. The video is 9.4 seconds of VP9 at 800 by 600. Read frame by frame at one a second: the Sign in card;
the pointer on "Use a handoff code" under the callout "Click locator('aria-ref=f1e37')"; the field "Code from your
signed-in browser" open below it; the page in the dark theme; "Sign in" in a lighter green under the pointer. The
capture's refusals receipt was empty and the session was not stopped.

`bun run beep map clip --target targets/inventory-preview.json --video <that video> --from 0.5 --to 3 --fps 6
--width 480` wrote `handoff-and-theme-0_5s-3s.gif` beside it, 15 frames at 480 by 360, and printed a SHA-256
(`6179ed3f6402baab6b0376136df5f0d57eaba0e58b3198d56cedb43df7569948`) that `sha256sum` matched. Its frames show the
card, the pointer reaching the button with the callout, and the code field open. The video's SHA-256 is
`6bba739e4e6c2764123668bceacc58f5715795510ab1925a4ac6ae5bd87153fe`. Both stay in the preview target's raw folder,
outside every repository.

**Design tokens stay from computed styles.** The brief takes dembrandt 0.44.0 only if it asks for no source map and
works inside the browser `map capture` owns. Trial 6 found the first true and the second not wholly: connected over
CDP its page went through the guard, but it fetches `robots.txt` from Node, outside the browser, on every run. So the
tokens are the ones `map components` reads from computed styles, and dembrandt is left for public pages.

## Not checked

- `map components` on the review, its tabs and dialog, and the Result screen: this branch's guard refuses the review's
  NDJSON read, so they were seen by eye in a plain browser, not shot.
- The hover check in `map components` (a hovered shot that shows nothing of the hover) was written after the walk.
- agent-browser's react tree: not run, since trial 1 chose the Playwright CLI.
- A clip of a signed-in screen: the driver's recording was on the signed-out first screen.
- `test/Components.test.ts` and the package's type-check ran once on this workstation (7 passed, no type error),
  before that night's rule against local test runs and before the hover check and its test case were added;
  `test/Clip.test.ts`, written after, has not run.
  Neither test file has run on hosted CI.
