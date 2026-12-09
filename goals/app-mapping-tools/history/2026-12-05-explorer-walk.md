---
type: History
title: The explorer walk on the own app, from Claude Code
description: The explorer skill walked Inventory inside the guarded browser with the Playwright CLI and wrote a 16-state graph that map state built and map routes read back, with no write and no refusal; the Codex walk waits for December 12.
---

# The explorer walk on the own app, from Claude Code

## Result

December 5. From Claude Code (2.1.337, `claude-opus-5-5`), the Playwright CLI 0.1.25 attached to the browser
`bun run beep map capture --headless --driver-endpoint` opened, and the walk followed the
[`explorer` skill](../../../.agents/skills/explorer/SKILL.md). `bun run beep map state` wrote a graph of 16 states and
28 transitions, and `bun run beep map routes` decoded it and listed 20 routes. The capture held 236 entries, all `GET`
on the app's own host, with no refusal; the session was not stopped, and both files' hashes matched the manifest.

The Codex walk did not run: Codex's usage limit resets on December 12, 2026, as for
[trial 1](trial-1-driver.md#result). `bun run beep map validate` does not exist yet (step 26, pull request 6), so "a state graph
that `map validate` accepts" is not checked; what is checked is that the graph decodes against `StateGraph` (unique
states, every transition joining two of them) each time `map state` or `map routes` reads it.

## The run

- **App.** Inventory built with `NODE_ENV=development vite build --mode development` and served by `vite preview` on
  127.0.0.1:5291, on a freshly migrated local database under `~/data-home/app-map/own-app-explorer/state`
  (`INVENTORY_LOCAL_STATE`). Without `NODE_ENV=development` the build's Worker is a production one, wants the model
  Worker's binding, and answers 500 ("no binding to the model's Worker"); with it, the models run in memory, as under
  plain Vite.
- **Sign-in.** A throwaway headless Playwright CLI browser opened the app, which signed itself in as the first test
  account (Dana Whitfield, admin of Example Works (test)). Its three cookies went into an owner-only page served by
  `python3 -m http.server` on 127.0.0.1:5292, the target's sign-in host, which set them and moved to the app. No
  password was typed. The page was deleted when the walk ended.
- **Target.** A copy of `targets/inventory.json` outside the repository: the two ports, the sign-in page as
  `startUrl`, folders under `~/data-home/app-map/own-app-explorer/`, and the API budget raised to 600 a minute.
- **Browsers.** Every browser was headless, with `WAYLAND_DISPLAY` unset and `DISPLAY=:97`; nothing could open on
  the desktop. The viewport was set to 1440×1000, as trial 1 did.
- **Pace.** One second between two actions, the target's `actionIntervalMs`.

## What was done and read, state by state

Each line: the snapshot file, the action, what the snapshot read, and what `map state` answered.

| Snapshot | Action | Read on screen | State |
| --- | --- | --- | --- |
| s001 | (attach) | `/`, heading "Import items", tab "Upload" selected, Match, Review and Result disabled; links Import, Items, Activity, People | `597a507f1f4cef95`, new |
| s002 | click link "Items" | `/items`, empty: "Import a file" | `9d8b07f8846fb817`, new |
| s003 | click link "Activity" | `/activity`, toggle buttons "Decisions 0" (pressed), "Events 0", "Imports 0" | `63ebad59a3699bdb`, new |
| s004 | click button "Events 0" | "Events 0" pressed | `13bed30f0dec6db5`, new |
| s005 | click button "Imports 0" | "Imports 0" pressed; columns File, Status, Items, Not imported, Rows, Confirmed by, When | `249f16ad2bfe86cc`, new |
| s006 | click button "Decisions 0" | "Decisions 0" pressed again | `63ebad59a3699bdb`, seen |
| s007 | click link "People" | `/people`: Add a person, Role, View columns; rows for Dana Whitfield, Marcus Oyelaran, Priya Raman, each with a role box and Remove; Teams, Roles | `ec7106c5f928efc8`, new |
| s008 | click button "Add a person" | dialog "Add a person": Email, Add, Close | `1d853df4936e6c86`, new |
| s009 | press Escape | People, no dialog | `ec7106c5f928efc8`, seen |
| s010 | click button "Remove Marcus Oyelaran" | alertdialog "Remove Marcus Oyelaran?": Keep, Remove | `2dfae0ef47e1b168`, new |
| s012 | click button "Keep" | People, no dialog | `ec7106c5f928efc8`, seen |
| s013 | click button "View columns" | dialog "Columns" | `a7027993166dace5`, new |
| s014 | press Escape | People | `ec7106c5f928efc8`, seen |
| s015 | click button "Role" | dialog "Role filter", options Viewer, Editor, Admin | `eb98a28cf15d020f`, new |
| s016 | press Escape | People | `ec7106c5f928efc8`, seen |
| s017 | click button "Create team" | People, unchanged (Team name empty) | `ec7106c5f928efc8`, seen |
| s018 | press Escape | People | `ec7106c5f928efc8`, seen |
| s019 | click button "Dana Whitfield. Theme and sign out" | menu: Light (checked), Dark, System; English (checked), Español, Español (México), en-XA | `57de4384ae213f0e`, new |
| s020 | press Escape | People | `ec7106c5f928efc8`, seen |
| s021 | click button "Example Works (test), Admin. Choose an organization" | menu: "Example Works (test) Current", "Sample Supply Co. (test)" | `bd5e71c00cc7c87d`, new |
| s022 | press Escape | People | `ec7106c5f928efc8`, seen |
| s023 | click button "Toggle Sidebar" | sidebar collapsed | `f325a449880cfc40`, new |
| s024 | click button "Toggle Sidebar" | sidebar open | `ec7106c5f928efc8`, seen |
| s025 | click link "Import" | Import, Upload | `597a507f1f4cef95`, seen |
| s026 | click button "Items file" | unchanged | `597a507f1f4cef95`, seen |
| s027 | click link "Items" | Items, empty | `9d8b07f8846fb817`, seen |
| s028 | click button "Import a file" | Import, Upload | `597a507f1f4cef95`, seen |
| s029 | goto /organization/get-full-organization | the Import step at that address | `55905ef409e75591`, new |
| s030 | goto /organization/list-user-teams | the Import step at that address | `213f01cf8a7493d3`, new |
| s031 | goto /two-factor/get-totp-uri | the Import step at that address | `2d6008559cb89da1`, new |

Two dialogs, one alert dialog from a row action, two more dialogs (columns, role filter), two menus, one toggle group
of three views and the collapsed sidebar. Returning to a screen gave the state already held each time, so the hash is
stable across visits: element references, focus marks and counts are normalised away. The last three states carry the
same snapshot hash as `/` (`d9637941d720…`): the client's fallback draws the Import step at an address it does not
know.

## Routes

`map routes` with the preview build's client scripts (`apps/inventory/dist/client/assets`) as bundles; three of them
name a route:

| Status | Routes |
| --- | --- |
| Reached | `/`, `/items`, `/activity`, `/people` (each linked from all 13 states of the first part of the walk; the last three also named by the bundles' route tables), and the three fallback addresses above |
| Unreached | 13 paths, every one a key of Better Auth's client endpoint table: `/delete-user`, `/passkey/authenticate`, `/passkey/register`, `/revoke-other-sessions`, `/revoke-sessions`, `/sign-out` and seven `/two-factor/*` |
| Denied | none in this run |

Before the three visits `map routes` listed 16 Unreached paths. All 16 were endpoint keys of the auth client (Better
Auth) that `bundlePaths` read from the built scripts, and none is a page of the app. Benjamin chose to keep such paths
as Unreached guesses rather than give them a status of their own; a later walk that finds them in the way may raise
a "Named only" status. What each turned out to be:

| Path | Visited | What it turned out to be |
| --- | --- | --- |
| `/organization/get-full-organization` | yes (s029) | not a page: the client's fallback draws the Import step |
| `/organization/list-user-teams` | yes (s030) | not a page: the fallback, as above |
| `/two-factor/get-totp-uri` | yes (s031) | not a page: the fallback, as above |
| `/delete-user` | no, its name is an action | an auth client endpoint key, not visited |
| `/passkey/authenticate`, `/passkey/register` | no, action names | auth client endpoint keys, not visited |
| `/revoke-other-sessions`, `/revoke-sessions` | no, action names | auth client endpoint keys, not visited |
| `/sign-out` | no, an action name | an auth client endpoint key, not visited |
| `/two-factor/disable`, `/two-factor/enable`, `/two-factor/generate-backup-codes`, `/two-factor/send-otp` | no, action names | auth client endpoint keys, not visited |
| `/two-factor/verify-backup-code`, `/two-factor/verify-otp`, `/two-factor/verify-totp` | no, action names | auth client endpoint keys, not visited |

## What the walk changed in the code

The walk ran against the first build of the rules, and three of its readings were wrong on a real snapshot. Each was
fixed and given a test in `test/StateGraph.test.ts` before the graph was rebuilt from the saved snapshots:

- **Quoted link addresses and downloads.** The Playwright CLI writes `/url: "#main"` in quotes, and the sample links
  are `/samples/items_messy.csv`. Links are now unquoted, and a fragment or a path with a file ending is not a route.
- **Toggle groups.** Activity's views are toggle buttons (`[pressed]`), not ARIA tabs, so the first reading gave all
  three views no tab. A pressed toggle now counts with the selected tabs, its digits written as `0` so the count in
  "Decisions 0" does not split a state when a decision is added.
- **Bundle paths.** Reading every quoted path in the bundles listed 106 routes, 99 of them Better Auth endpoints and
  the API client's relative paths. A bundle path is now read only where a router keeps one (an object's key, or the
  value of `path`, `to`, `href`, `pathname` or `from`): 20 routes.

## Slips

- **A false step, removed.** After "Remove Marcus Oyelaran", the lookup of the Keep button's reference missed (an
  `[active]` mark sat between name and reference), so no click was sent and `map state` recorded a step from the alert
  dialog to itself under "click Keep". The graph was deleted and rebuilt from the saved snapshots without it (s011 was
  deleted), and Keep was then clicked for real (s012).
- **A submit pressed.** "Create team" is the inline Teams form's submit, not a control that opens something. It was
  clicked once with the team name empty; the client sent nothing (no write request in the server's log, no refusal,
  no `POST` in the capture) and the screen did not change. The skill now says that a button beside a text field is
  that form's submit.
- **Not pressed:** "Use items_messy.csv" and "Use items_clean.csv" (start an import), "Choose file", "Switch to dark
  theme", the role boxes in People's rows, "Define role", "Take away ac read", Remove in the alert dialog, the menu
  items, and the build's developer toolbar ("Copy element", "Collapse toolbar"). Items stayed empty, since filling it
  takes an import, a write.

## Evidence

Under `~/data-home/app-map/own-app-explorer/`, outside every repository. SHA-256:

| File | SHA-256 |
| --- | --- |
| `map/states.json`, the graph | `5f32eb487160fc3d2414d26ba15b0f267dff7542cb420ea2f868e9bb300f4a4e` |
| `routes.json`, `map routes`' answer | `04cfed2f26ceaed6e218592e1f17ee76ff256e759570256e6bbddc65f16b5abb` |
| `walk.steps`, each snapshot with its address, the state it was taken from and the action | `39b36f9a9cdfbc80230202ce4b1c50fb80211ef556a598ddf448f164229e2d96` |
| `target.json`, the walk's target | `597f53c3c0942d1e92d768ae25a2f878932b863637386963da6a064243e0e097` |
| `raw/run-KMGZ7E/session-check.json` | `9b8d69b80410474a61d0897ee5aaf4ac01581093b6aa15d9d48e5945cd1b6432` |
| `raw/run-KMGZ7E/refusals.json` (empty, not stopped) | `39d8c97dae16774d263f5bc1e0ec153efdab2328de052e473021fa21a24488a6` |
| `raw/run-KMGZ7E/run-xtJ3En/manifest.json` | `2f305fee8970f2c09a9f237bbb9bd6d17522313e01d64af835514fdcbf773895` |

The manifest names `requests.har` (`634588626ae0f52f…`) and an empty `streams.jsonl`; both matched their bytes.

## Checks on tbk-worker

Run on December 6 in a clean worktree of `app-mapping-tools/explorer` at `546d1fd34`, after `bun install`.

| Command | Result |
| --- | --- |
| `bun run check` in `packages/tooling/tool/app-map` (`tsrs -p tsconfig.test.json`) | Passed, exit 0 |
| `vitest run --project fast test/StateGraph.test.ts` | 8 of 8 passed |
| `bun run test` in the package (`vitest run --project fast`, 14 files) | 88 of 88 passed |
| `bun run check:changed` (base `f55a081d`, where HEAD and `origin/main` meet) | Failed: 58 of 117 tasks passed, 12 law tasks of `@beep/repo-cli` failed, about 40 minutes |

`check:changed` named one changed file. `test-asserts:check` flagged `StateGraph.test.ts:256`: the Git-repository
refusal test checked `Exit.isFailure` by hand. The test now flips the effect and asserts the refusal's message, "The
snapshot must be saved outside every Git repository". After that fix, the package's type-check passed, lint found no
errors, the fast tests passed 88 of 88, and `bun run beep laws test-asserts` no longer names app-map.

The other failures name files outside this goal and were left alone: `boundaries`, `configs` (type errors in
`packages/access/host`'s Drizzle tables and plugin), `format` (three `snapshot.json` files of
`packages/infra/auth-integration`), `imports`, `internals`, `literal-case`, `promises`, `sort-imports`, `tags`,
`throw`, `try`, and 18 of the 46 ledger laws (`packages/access/host`, `packages/drivers/better-auth`,
`packages/kernel` and others). `check:changed` was not run again after the fix. App-map's lint warning,
`no-useless-spread` in `Scrub.task.ts`, is in a file this branch does not change.

## map validate on the graph

On December 8, `bun run beep map validate --target <the walk's target file>`, run from this repository's root,
**accepted the graph**: the walk's map folder held `states.json` alone, it decoded as a `StateGraph`, and the report
listed no finding. It wrote the tables (16 rows to `states`, 28 to `transitions`, none to the other three) and a
`manifest.json` naming the 16 snapshots by path and hash, each outside every repository. The same run read the
repository's 8,322 tracked files and found no HAR, trace, video, session file or browser profile outside a fixture
folder. `bun run beep map query` then counted the states by route from those tables: 8 on `/people`, 3 on `/activity`,
1 each on the other five.

## Not checked

- The tests in `packages/tooling/tool/app-map/test/StateGraph.test.ts` have not run on CI. They ran on tbk-worker
  (above).

- The walk from Codex (December 12).
- agent-browser as the explorer's driver; this walk used the Playwright CLI only.
- Screens with data: Items, the import's later steps and a filled Activity need an import, which the walk does not do.
- Whether `map state` reads agent-browser's snapshot form the same way; its tests use the Playwright CLI's form.
