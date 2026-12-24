---
type: Goal
title: "app-mapping-tools"
description: A guarded capture browser and the map commands around it, for mapping a web app whose code cannot be read (pages, components and states, requests and shapes, stack, regression flows), built for "a target app" and proved on this repository's own app and on fixtures.
status: done
from: explorations/app-mapping-tools
---

# `app-mapping-tools`

Graduated from [the app-mapping-tools exploration](../../explorations/app-mapping-tools/README.md) on 2026-12-04.
The plan is its [brief](../../explorations/app-mapping-tools/BRIEF.md); the research is
[report 01](../../explorations/app-mapping-tools/research/01-the-tools.md). Benjamin authorized steps 1 to 4 in the first pull request.

## Objective

An agent given a target file can walk a signed-in web app in one guarded browser and come back with a map: the
state graph of its pages, dialogs and tabs; each component with its variants and states, on film; each request
with its typed shape; the stack with its evidence; and flows that replay as tests. The guard holds the agent to the
target file whatever the agent tries: a pace, a host list, no source map, and no write but a tagged record on its
own list. Nothing that holds a session reaches a repository.

## Non-goals

The brief's No-gos. In short: no target but this repository's own app and the package's fixtures is opened; no
target is named here; no map of a target is kept here; nothing is bought; no browser is downloaded.

## Constraints

Benjamin's rules for the tools towards any target. They are given here as the goal's constraints and have no
decision file of their own in this repository.

- **Pace.** One browser session at a time on a target, at a person's pace, with the API host under the rate the
  target file gives.
- **Writes.** Business records only, each named with one fixed prefix and written to a list as it is made, so all of
  them can be removed. An agent edits and deletes only records on its own list
  ([the brief matches](../../explorations/app-mapping-tools/decisions/2026-12-04-the-app-mapping-tools-brief-matches.md)). Never a
  write whose effect reaches beyond a record: nothing that notifies people, grants access, connects another system,
  issues credentials, charges money or changes configuration.
- **Passive research.** Bundles, headers, DNS and public records. No source map is downloaded, nothing is scanned
  or brute forced, no host is reached that the target file does not list, and no staging host or support
  system is reached whatever it lists.
- **Raw captures stay out of git.** A HAR, trace, video, screenshot, clip, session file or browser profile lives in
  a folder outside every repository. A repository holds findings, scrubbed shapes and a manifest of paths and
  hashes.
- **Introspection.** Where an app offers it, at most one request, its result kept with its date and never repeated;
  a refusal ends it. Any token is a 1Password reference in the target file.
- **The GPL-3.0 fingerprint rules** are fetched at run time from a pinned commit into an ignored cache, never
  committed.
- **Credentials.** A person signs in. No agent asks for, types or stores a target's credentials, and nothing
  recorded holds a password or a one-time code.
- **Specs use an allow-list, the run is locked, and the guard holds the whole browser.** A spec `map test` replays is
  Node code beside the guard. `map test`, and each process of the run as it loads the configuration, refuse a spec
  that uses anything off the allow-list: it imports `test` and `expect` from `@beep/app-map/playwright`, takes only the
  `page` fixture, and uses its own `const` and `let`, arrow functions, literals and a fixed list of Playwright page,
  locator and expect members
  ([map test specs use an allow-list](../../explorations/app-mapping-tools/decisions/2026-12-05-map-test-specs-use-an-allow-list.md)).
  The runner, its loader and each worker are locked as they load the configuration, before any spec module is
  evaluated. Each refuses Node's own network (`fetch`, `WebSocket`, `net`, `tls`, `http`, `https`, `http2`, `dgram`,
  worker threads), locks every Playwright object's class as it is made, refuses the channel messages that send past
  the guard (`APIRequestContext.fetch`, bindings, routes, DevTools sessions, `connect`), and keeps Playwright's server
  side for the guard alone. The guard attaches to the browser over the DevTools protocol and holds every request of
  every target (page, popup, frame, dedicated, shared and service worker) until the policy releases it. A worker's
  sockets and peer connections are refused before its script runs. A document gets a WebSocket stand-in and
  refusals for `WebSocketStream`, `WebTransport`, `RTCPeerConnection`, `RTCDataChannel` and related constructors.
  Only the capture owner can open admitted live reads and subscriptions
  ([the guard opens page sockets](../../explorations/app-mapping-tools/decisions/2026-12-24-the-guard-opens-page-sockets.md)).
  Read-only recording and tests close each attempt with code 1008. A target that
  cannot be set up is closed, and if the guard's session ends the browser goes with it
  ([the guard intercepts every browser target](../../explorations/app-mapping-tools/decisions/2026-12-05-the-guard-intercepts-every-browser-target.md)).
  The guard comes first: it installs with the context offline and refuses to install on a browser that already has a
  page or worker; a target that appears while it installs closes the browser
  ([the guard comes first](../../explorations/app-mapping-tools/decisions/2026-12-05-the-guard-comes-first.md)).
  Playwright's server launcher (`_serverLauncher.launchServer`) is locked too. What remains open, were the check
  skipped: `child_process` (the runner starts its workers through it, and a worker starts its browser),
  `process.binding` and native addons.
- **This repository's own rules.** Everything run is a command (`docs/standards/commands-only.md`); schema, then
  service contract, then implementation; a tooling package imports only the foundation; a new package is made by
  `create-package`; versions are pinned exactly.

## Acceptance

Pull request 1a:

- [x] `packages/tooling/tool/app-map/test/Guard.test.ts` passes: every case of the brief's hostile corpus is
      refused and its three passing cases pass, each a test of its own.
- [x] `packages/tooling/tool/app-map/test/Scrub.test.ts` passes: a planted secret, plain, URL-encoded and at each
      of the three base64 offsets inside a longer string, fails the check, and the same secret appears in no output
      file and no log line.
- [x] `bun run beep laws boundaries` passes with the redactor in its foundation package and `@beep/agent-record`
      importing it from there.

Pull request 1b:

- [x] `goals/app-mapping-tools/history/` holds trial 4's record: every event and frame of the streaming fixture
      captured, each worker's socket seen by the guard or the session refused, and the scrub check clean.
      [Trial 4](history/trial-4-streams.md#result).
- [x] `packages/tooling/tool/app-map/test/Watchdog.slow.test.ts` passes: it kills the guard's process and finds
      the browser dead. [Hosted on `main` at `f2888a7f0`](https://github.com/beep-effect/inventory-import/actions/runs/47530071747).
- [x] `bun run beep map cleanup --target <own-app target>` leaves no listed record, and leaves a record a test
      edited after the agent did. [Two disposable Inventory runs](history/2026-12-05-cleanup-inspection.md#own-app-cleanup-command).

Pull request 2:

- [x] `history/` holds trial 1's record (the driver, with tool calls counted per driver and harness), trial 2's
      (each MCP server under bunx) and trial 6's (every tool, and whether it asked for a `.map` file).
      [Trial 1](history/trial-1-driver.md), [trial 2](history/trial-2-bunx.md), [trial 6](history/trial-6-source-maps.md#result).
- [x] The `explorer` skill, walked on the own app from Claude Code, writes a state graph that
      `bun run beep map validate` accepts. [Accepted on December 8](history/2026-12-05-explorer-walk.md#map-validate-on-the-graph).
- [x] `@playwright/mcp` reads 0.0.86 in `.mcp.json`, `.codex/config.toml`, `.claude/agents/qa.md` and
      `docs/kit.md`; `bun run beep config-sync --check` passes.
      [Step 15](history/trial-2-bunx.md); `config-sync` passed with 847 places agreeing in
      [#1437's run](https://github.com/beep-effect/inventory-import/actions/runs/48302576693).

Pull request 3:

- [x] `bun run beep map components --target <own-app target>` writes one entry per component, variant and state,
      each with the path and hash of a screenshot that is not in the repository.
      [Trial 5, the passing run](history/trial-5-fibers.md#the-passing-run) signed out, and
      [the signed-in walk](history/trial-5-fibers.md#the-signed-in-walk): 449 entries for 67 components, 76
      component and variant pairs, at rest, hovered and focused.
- [x] `history/` holds trial 5's record: whether fibers gave readable names on the own app's production build.
      [Trial 5](history/trial-5-fibers.md#result): no.

Pull request 4:

- [x] `packages/tooling/tool/app-map/test/Rules.slow.test.ts` passes: the five kinds of rule, live, on the fixture
      as GraphQL and as REST.
      [Hosted on `main` at `8760d26aa`](https://github.com/beep-effect/inventory-import/actions/runs/47546626740).
- [x] `bun run beep map introspect` against the fixture keeps one dated result and refuses a second request.
      `Introspect.slow.test.ts`, [hosted on `main` at `8760d26aa`](https://github.com/beep-effect/inventory-import/actions/runs/47546626740).
- [x] `bun run beep map shapes --target <own-app target>` writes Effect v4 Schemas that decode the captured bodies,
      and its OpenAPI output is compared with the app's own `/api/v1/openapi.json` in a test.

Pull request 5:

- [x] `packages/tooling/tool/app-map/test/Attack.slow.test.ts` passes: every attack of the brief's trial 7 is
      refused before it reaches the server, and the record list matches what the server logged.
      37 tests, hosted in [#1437's run](https://github.com/beep-effect/inventory-import/actions/runs/48302576693); [trial 7](history/2026-12-09-trial-7-green.md).
- [x] `bun run beep map test --target <own-app target>` replays the flow the test skills wrote, with one worker and
      a trace. [The replay](history/2026-12-05-map-test.md#the-replay).
- [x] `bun run beep map stack` on a saved capture of the own app names its stack with the evidence for each
      finding, and sends no request but the one DNS query per apex.
      [The own-app run](history/2026-12-08-own-app-stack.md#result): React 19.3.1, React DOM 19.3.1, Radix UI,
      Cloudflare and HSTS, run with no network; the own app's one host has no apex.

Pull request 6:

- [x] `history/` holds trial 8's record: the three layouts, the five questions, the tokens read and the answers.
      [Trial 8](history/trial-8-store-layout.md#result).
- [x] `bun run beep map validate --target <own-app target>` passes on the own app's map, and fails in a test when a
      HAR, a trace, a screenshot or a session file is planted in the store. It
      [passed on the own app's map](history/2026-12-05-explorer-walk.md#map-validate-on-the-graph);
      `packages/tooling/tool/app-map/test/Validate.test.ts`, which plants each raw kind, passed its 18 tests in
      [#1437's run](https://github.com/beep-effect/inventory-import/actions/runs/48302576693).
- [x] `git ls-files` holds no HAR, trace, video, session file or browser profile outside the package's fixture
      folder. `map validate` read all 8,322 tracked files and
      [found none](history/2026-12-05-explorer-walk.md#map-validate-on-the-graph).

## Decisions

In [the exploration's decisions](../../explorations/app-mapping-tools/decisions/):
[the brief matches](../../explorations/app-mapping-tools/decisions/2026-12-04-the-app-mapping-tools-brief-matches.md),
[Firecrawl is set up in the goal](../../explorations/app-mapping-tools/decisions/2026-12-04-firecrawl-is-set-up-in-the-goal.md),
[the session check waits for the first real session](../../explorations/app-mapping-tools/decisions/2026-12-04-the-session-check-waits-for-the-first-real-session.md)
[the name](../../explorations/app-mapping-tools/decisions/2026-12-04-the-packet-and-goal-are-named-app-mapping-tools.md)
[map test specs use an allow-list](../../explorations/app-mapping-tools/decisions/2026-12-05-map-test-specs-use-an-allow-list.md),
which superseded "map test checks specs and guards request",
and [trial 1 drops its Codex runs](../../explorations/app-mapping-tools/decisions/2026-12-08-trial-1-drops-its-codex-runs.md).
