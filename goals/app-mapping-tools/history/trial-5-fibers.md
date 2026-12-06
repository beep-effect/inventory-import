---
type: History
title: Trial 5, React names on the production build
description: Trial 5 answered no from our own probe; on the own app's production build every fiber carried a minified name, so the component rules stay the only key. agent-browser's react tree was not run.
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

The brief also asked for agent-browser's react tree. It was not run: agent-browser is not installed on this machine,
and it would open a browser of its own outside the guard. That half waits on trial 1's driver choice (step 10).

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

## Clips

`bun run beep map clip` was run on a video made from three of `run-eCme6H`'s screenshots (the `button` at rest,
hovered and focused, one second each, assembled with ffmpeg in the raw folder), not on a driver's recording:
`--from 0.5 --to 2.5 --fps 4 --width 334` wrote `button-states-0_5s-2_5s.gif` beside the video, 8 frames at 334 by 36,
and printed its path with a SHA-256 that `sha256sum` matched. The same command again was refused by ffmpeg ("already
exists"), and a copy of the video outside the raw folder was refused before ffmpeg ran ("The video must be inside the
target's raw folder").

## Not checked

- Fibers on a signed-in screen: the walk stopped at the signed-out first screen.
- agent-browser's react tree.
- A clip of a real interaction from a driver: that waits on trial 1's choice.
- `test/Components.test.ts` and the package's type-check ran once on this workstation on the final source (7 passed,
  no type error), before that night's rule against local test runs; `test/Clip.test.ts`, written after, has not run.
  Neither test file has run on hosted CI.
