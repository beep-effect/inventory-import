---
type: History
title: Trial 1, the driver
description: Both drivers acted inside the browser map capture opened and recorded all ten states from Claude Code; the Codex runs were dropped on December 8, and the Playwright CLI is the driver by the brief's rule.
---

# Trial 1, the driver

## Result

Open, December 5. From Claude Code, the Playwright CLI 0.1.25 and agent-browser 0.45.0 each attached to the browser
`map capture` opened, walked the same ten states at 1440×1000 and left the capture complete, with no refusal and the
session intact. The Playwright CLI did it in 8 tool calls, agent-browser in 13. The Codex runs did not happen: Codex
answered "You've hit your usage limit … try again at Dec 12th, 2026 12:22 AM" before its first step. The brief's rule
weighs each driver from both harnesses, so it gave no winner on December 5.

Decided, December 8. Benjamin [dropped the Codex runs](../../../explorations/app-mapping-tools/decisions/2026-12-08-trial-1-drops-its-codex-runs.md).
On the Claude Code runs both drivers record all ten states with the guard's log and the capture complete, and the
Playwright CLI does it in fewer tool calls (8 against 13), so it is the driver. agent-browser is not installed (the
brief's "A second driver").

## How a driver reaches the guarded browser

`map capture` launched Chrome only over Playwright's private pipe, so no driver could attach. `--driver-endpoint`
(off by default) now starts the recording launch, never the sign-in launch, with `--remote-debugging-port=0`. Chrome
binds that port on 127.0.0.1 (seen with `ss -ltnp`: `127.0.0.1:<port>`, owned by the capture's Chrome) and writes it
to the profile's `DevToolsActivePort`. The command reads it and prints one JSON line, `DriverEndpointReceipt`, once
recording starts. The port closed with the session in every run.

- The Playwright CLI attaches with `attach --cdp=<cdpUrl>`. With a CDP endpoint its `browser.isolated` setting
  defaults to false and it acts in the browser's first context, the owned one. `tab-new --isolated-context=<name>`
  still asks for a context of its own per command; no setting found turns that off.
- agent-browser attaches with `connect <cdpUrl>` and acted in the existing tab. It printed "launched browser", but only
  the capture's Chrome was running (checked with `ps`). Its `close` disconnects and leaves the capture's browser
  running. Its own guard, `--allowed-domains`, refuses CDP mode, so it cannot be a second guard here.

## What a second client can do

`packages/tooling/tool/app-map/test/DriverEndpoint.slow.test.ts` attaches a second CDP client through the published
endpoint, as both drivers do, with a route on the owned context standing in for the guard and a loopback server
counting what reaches it.

| What the second client does | The route saw it | It reached the server |
| --- | --- | --- |
| Opens a page in the owned context; loads an allowed path | yes | yes |
| Same page; loads a path the route refuses | yes, refused | no |
| Opens a browser context of its own (`Target.createBrowserContext`) and a page in it; loads a refused path | yes, refused | no |
| Same page; loads an allowed path | yes | yes |
| `Network.loadNetworkResource` for a `.map` URL, from a page in either context | **no** | **yes, 200** |
| Chrome fetches `/favicon.ico` on its own (some runs) | no | yes |

A context of the client's own does not escape the route: Playwright's owner connection auto-attaches to every page
target, and files a page from a context it did not create under its default context, the owned one, so the owned
context's route handles it. `Network.loadNetworkResource`, the call DevTools fetches source maps with, is the
browser's own fetch: it passes no route from either context. Any driver that can send raw CDP can make it (the
Playwright CLI by `run-code`, which hands it a page and `newCDPSession`). The favicon fetch happens with or without a
driver. Per the brief, how to close this is Benjamin's: it is not patched in the guard.

## The run

- **App.** Inventory as a development build (`vite build --mode development`, served by `vite preview` on
  127.0.0.1:5190), with a freshly migrated local database and the synthetic test accounts. The production build
  needs the model Worker; the dev server's live-reload socket would be refused by the guard.
- **Sign-in.** The app's own development sign-in minted Dana Whitfield's session (admin, Example Works (test)) in a
  throwaway browser; no password was typed. A bootstrap page on 127.0.0.1:5191, the target's sign-in host, set those
  cookies with their expiry and moved the browser to the app. The capture's reopened browser checked signed in each time.
- **Target.** A copy of `targets/inventory.json` outside the repository with the two ports, the sign-in host, and the
  API budget raised to 600 a minute so the walk is unpaced.
- **Window.** Each walk first set the viewport to 1440×1000. At Playwright's default 1280×720 the People table is
  covered by the Teams section and its row buttons cannot be clicked ("subtree intercepts pointer events"): a layout
  defect in the app, not a driver fault.
- **The prompt** was the same for every run but for the driver's three lines (attach, the session option, detach). It
  forbade starting a browser, a tab or a context, page JavaScript, typing and confirming.

## The ten states

1. Import, Upload step (`/`)
2. Items (`/items`)
3. Activity, "Decisions" view
4. Activity, "Events" view
5. Activity, "Imports" view
6. People (`/people`)
7. Dialog "Add a person", closed with Escape
8. Row action: "Remove Marcus Oyelaran" in Marcus's row, opening the alert dialog "Remove Marcus Oyelaran?", closed with "Keep"
9. The user menu "Dana Whitfield. Theme and sign out", closed with Escape
10. The organization picker, closed with Escape

Two dialogs (7, 8), one tab group (3 to 5), one row action (8). Nothing was submitted, removed or signed out.

## Table

Tool calls are the harness's own: `tool_use` blocks in Claude Code's stream-json, `command_execution` items in
Codex's JSON. Each call was one shell command that often batched several driver commands; the driver commands per call
are counted from the command text (each invocation of the CLI or of a helper that calls it once), so they are close
counts, not a log. Tokens are the run's reported usage. Seconds are the harness's wall clock, unpaced.

| Driver | Harness | Tool calls | Driver commands per call (total) | Tokens: input, cache written, cache read, output | Seconds | States recorded | Guard log complete | Capture complete | Session after restart |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Playwright CLI 0.1.25 | Claude Code 2.1.337, `claude-fable-5-2` | 8 | 2, 5, 7, 11, 10, 14, 3, 2 (54) | 18; 22,396; 372,333; 3,682 | 72.3 | 10 of 10 | yes: 0 refusals, not stopped | yes: 119 entries, hashes match | signed in |
| agent-browser 0.45.0 | Claude Code 2.1.337, `claude-fable-5-2` | 13 | 2, 3, 0, 8, 0, 3, 5, 11, 8, 15, 1, 0, 0 (56) | 26; 26,114; 556,997; 3,649 | 53.9 | 10 of 10 | yes: 0 refusals, not stopped | yes: 119 entries, hashes match | signed in |
| Playwright CLI 0.1.25 | Codex 0.174.0 | not run | | | | | | | |
| agent-browser 0.45.0 | Codex 0.174.0 | not run | | | | | | | |

- **States recorded.** All ten as a screenshot from the driver, each checked against its snapshot by the agent and
  seen in the files. In the HAR, states 1, 2, 3, 5 and 6 show by their requests (`/api/v1/imports/open`,
  `/api/v1/items/page`, `/api/v1/imports/changes` with `/api/v1/activity`, `/api/v1/imports/confirmed`,
  `/api/v1/people`). States 4 and 7 to 10 send no request: the Events view reads what the Decisions view loaded, and
  dialogs and menus are client-side. A capture alone cannot show them; the state graph needs the driver's snapshots.
- **Guard log.** The refusals receipt was empty and the session never stopped in either run.
- **Session after restart.** After the agent disconnected, a fresh driver session attached, reloaded the page and
  found the user menu signed in. This app opens signed in, so this cannot show whether another app's sign-in survives
  a restart in a persistent profile; that is learned on the first real session, as the brief's decision says.
- **Not counted.** The first agent-browser × Claude Code attempt found the app and the bootstrap stopped (an earlier
  shell's interrupt had ended them) and walked nothing; it was set aside and run again once both were restarted.

### An extra column, outside the guard: Claude in Chrome

Benjamin asked on 2026-12-05 for one walk of the same ten states with Claude in Chrome, as a stand-in until the
Codex runs. It is not a candidate under the brief's rule and does not replace those runs: the extension drives the
person's own Chrome, which `map capture` does not own, so nothing in this walk was guarded, recorded or hashed.

| Driver | Harness | Tool calls | Seconds | States reached | Guard log | Capture |
| --- | --- | --- | --- | --- | --- | --- |
| Claude in Chrome (extension) | Claude Code, `claude-opus-5-5` | 10 | about 133 | 9 of 10 | none: unguarded | none |

- **App.** The dev server (`bun run dev`) behind the local HTTPS proxy, opened signed in as Dana Whitfield. Chrome
  had to trust the proxy's local CA (added to the user's NSS database) and be restarted; plain HTTP sign-in is
  refused by the auth server.
- **Calls and time.** Calls are the extension's own tool calls, several of them batches of clicks, keys and
  screenshots. Seconds run from the first state, 19:53:38 UTC, to the tab's close, and include the agent's own turns.
  Tokens were not measured.
- **State 8 not reached.** The window would not resize to 1440×1000 and stayed at 1536×743. At that size the People
  table collapses to a strip about 25 px high with Teams directly under it, the same layout defect as at 1280×720
  above: the click on Marcus's Remove missed, and keyboard focus moved through the table without showing. Two tries,
  then left.
- **States 9 and 10** opened and closed with Escape; nothing was typed, switched or signed out.

### A second sample, on an unmerged build

On December 5 another session walked the app twice on an unmerged build that adds a foreign-context stop (commit
46480b66b, saved on `app-mapping-tools/driver-attach-local-46480b6`; it has not been through CI). Two staged
`InventoryMap-` drafts put a "Remove <draft>" row action on the Import page, so the row action can be reached at any
window size. With the Playwright CLI attached, the walk exited 0 with 55 HAR entries, no refusals and no stop. With
Claude Code and agent-browser, the walk took 10 tool calls for the ten states, two of them retries (a stale ref after a
snapshot, and a click before People had rendered), and exited 0 with 52 entries, no writes and no refusals. That
session already knew the UI, so its counts are biased low. These walks do not replace the table's rows. Their
receipts stay in the workstation's external data folder.

## Decision by the brief's rule

1. Acts inside the guarded browser: both do.
2. Opens a browser or context of its own there and cannot be configured not to: neither opened one in these runs.
   The Playwright CLI can, on request (`tab-new --isolated-context`), and such a page is still under the guard's route
   (the table above). agent-browser showed no such command in its help.
3. Of the rest, fewer tool calls with all ten states and the session intact: from Claude Code, the Playwright CLI (8
   against 13).
4. Tie-break, filming in the same browser: not reached.

The rule is stated over both harnesses. Benjamin dropped the Codex half on December 8, so the rule is read on Claude
Code alone, where the Playwright CLI leads: it is the driver.

## Evidence

Under `~/data-home/app-map/trials/trial-1/`, outside every repository. SHA-256:

| File | SHA-256 |
| --- | --- |
| `states.md` | `c28e099d9a22af11a35b04e836411ac66b3e22cd0b89ebb5e23093d3c69d0054` |
| `prompt-common.md` | `f6070413bb14045f653735641990e91dae3d68298fffddc555653b846bed7e08` |
| `prompt-playwright-cli.md` | `181c6cb24ff91db895c76a4f55c26f56a77e2cca0b52fe828c9f66313942006f` |
| `prompt-agent-browser.md` | `8ecf785ae902631761c8ef773bee4898f6e9c0988973d8770fb00f7fe7e7b978` |
| Playwright CLI × Claude Code, stream-json | `29213867eeec239e75710a85241778c745d4f822ffd00fbf9547bee0673cefe4` |
| Playwright CLI × Claude Code, HAR | `47586a2650971a4012cccc950d3b61d86bf113ad550789b8a45c047141a44e2c` |
| Playwright CLI × Claude Code, manifest | `ee1f7d22833359f7780658fe491153c79f3ea768bac0129d5c6107f968952893` |
| Playwright CLI × Claude Code, the ten screenshots concatenated | `7c37d7890fefa702ce4de9a42eb827ae373cdc4f4affb8236deadd8ca165a696` |
| agent-browser × Claude Code, stream-json | `6464c21970d99b5b3b7c9edc8c7d200630f9a0fc23ab11239f372d28be190f69` |
| agent-browser × Claude Code, HAR | `e64daf50d16e45945757d4d7afa3de810c7d237290311980618f582ce53edc8e` |
| agent-browser × Claude Code, manifest | `9c60dd0d3130f1887eb7c0f8185e313cb1cf7ea768eb9fcd49f7a2ef611e4c87` |
| agent-browser × Claude Code, the ten screenshots concatenated | `149718fcd90504498aa1ec9fbb7a1e4c45e161b893f52560973a8065a3abcb4b` |
| Both runs' refusals receipt (identical) | `39d8c97dae16774d263f5bc1e0ec153efdab2328de052e473021fa21a24488a6` |
| Playwright CLI × Codex, the usage-limit answer | `5546c8be8b4cfe7a5036a3d2a49cd4e6b43e28ae8fb2a54dc46bbc82e80e0c5c` |

## Not checked

- The Codex runs, both drivers: dropped on December 8.
- Filming (video) in the same browser, since the tie-break was not reached.
- Whether either driver asks for a `.map` file on its own: neither did in [trial 6](trial-6-source-maps.md).
- Repeat runs: each row is one run, so the tool-call gap of 8 against 13 is one sample each.
