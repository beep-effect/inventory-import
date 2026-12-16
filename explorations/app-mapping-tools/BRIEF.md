---
type: Brief
title: Brief
description: One goal builds a guarded capture browser and the map commands around it for "a target app", and proves them on this repository's own app and on fixtures.
---

# Brief

Signed. Benjamin said [it matches](decisions/2026-12-04-the-app-mapping-tools-brief-matches.md) on 2026-12-04, with three answers
written in: [Firecrawl for public sites](decisions/2026-12-04-firecrawl-is-set-up-in-the-goal.md),
[the session check on the first real session](decisions/2026-12-04-the-session-check-waits-for-the-first-real-session.md)
and [the name](decisions/2026-12-04-the-packet-and-goal-are-named-app-mapping-tools.md).

Critics read it twice before he did (fidelity to the research, fit with this repository's rules, holes in the
guard); what they found is in the Trail of the [README](README.md).

## Problem

Benjamin wants tools that map a web app from the outside: every page, every component with its states on film,
every request with its data shape, and the stack. Agents do the mapping in a signed-in session, so the tools must
hold an agent to strict rules: a person's pace, no write but a tagged record, no source map, no session in anything
that reaches a repository. No tool that collects such a map is installed here.

[Report 01](research/01-the-tools.md) checked three research lanes claim by claim. The checked facts that drive the
build: Playwright's HAR is not redacted and holds no server-sent events, quicktype's Effect target writes version
3, and Microsoft recommends the Playwright CLI over the MCP server for coding agents. A critic of this brief added
one from Playwright's own documentation: a route handler does not see what a service worker sends, and WebSockets
need a handler of their own. The lanes also found no tool that holds an agent to a pace, lets a write through
only when it is a tagged business record, and refuses source maps. That absence is said by the lanes and unchecked
(the one absence claim a sceptic did check was refuted). The drivers, type generators and test runner exist and
cost nothing. The guard around them, and the commands that turn a capture into a map, are ours to write.

## Appetite

One goal, seven pull requests. No step opens a target that is not ours: every trial runs on this repository's own
app or on a fixture the package serves in its own tests.

A browser and a local server are paused by the compute limit on the workstation. Pull request 1a needs neither and
can be built first. Pull requests 1b to 6 each open a browser and wait until Benjamin lifts the limit or gives this
goal the exception he gave `check-footprint`. If the guard's attack corpus (pull request 1a) is not passing by the
end of its second working session, the run reports and the rest waits.

## Sketch

**What is here and what is not.** This repository holds the tools, for "a target app", and names no target. A
target's settings are one file kept with that target, and so are its captures and its map.

**What carries that split: a target file.** Every command takes `--target <file>`. It is the goal's first schema,
an Effect Schema named `Target`:

| Field | What it holds |
| --- | --- |
| hosts | the hosts a browser or crawl may reach; every other host is aborted |
| deny paths | request paths refused whatever else is true |
| rules | every request that is not a plain read, each named by a rule (below); anything not named is refused |
| prefix | the mark every created record's name starts with. Optional; when set it is at least eight characters, letters and digits, ending in a separator, or the file does not decode. While it or the record list's path is unset, every write is refused and reading still works |
| pace | requests a minute to the API host, and the least time between two of the agent's actions |
| capture deny list | routes and dialogs never filmed or screenshotted, and fields masked in every shot |
| component rules | class or attribute patterns that name a component. This repository ships the pattern engine and its own app's rule (`data-slot`); a target's patterns are in its file |
| secrets | 1Password references, never values |
| folders | where raw captures, the record list, the session lock and the map are written: a folder outside every repository |

This repository ships one target file, for its own app. The trials and CI use it.

A rule names one GraphQL root field (by the schema's name for it, never the operation name a client sends) or one
HTTP method and route template, and is one of five kinds:

| Kind | Passes when |
| --- | --- |
| create | the field the rule names starts with the prefix |
| update, delete | the id the rule names is on the record list; where it takes a list, every id in it is |
| child | the parent's id is on the record list (an item added under a listed record) |
| call | always: a request that stores no record (a session refresh, a read sent by POST, a download) |

Whatever the kind, an id that points at another record passes only when it is on the list too, and a write that
selects by a filter instead of an id is refused. A GraphQL rule finds ids by the schema's ID type; an HTTP rule
names each place an id sits. Reads need no rule: a GraphQL request passes when every root field of every operation
in it is a query, whatever the method.

**A reading Benjamin's signature covers.** His rule is that agents create, edit and delete business records only,
each tagged and listed. The guard is built to read that as: an agent edits and deletes only records on its own
list, never one it did not create.

**Where the code goes.** One tooling package made with `bun run beep create-package app-map --family tooling`
(`@beep/app-map`), with its own CLI (`src/bin.main.ts`) that `beep` forwards as one group, the way it forwards
`agents`, `app` and `ontology`: `bun run beep map <verb>`. The repository CLI imports none of it, so Playwright and
the type generators stay off its start-up. Schema first, then the service contracts, then the commands. Each skill
goes in `.agents/skills/` with its links, its entry in `.codex/config.toml` and its row in `docs/agents.md`, in the
pull request that adds it.

**What it reuses, and what moves so that it can.** A tooling package may import only the foundation
(`bun run beep laws boundaries`), so two things that exist move there first, each into a foundation package made by
`create-package`, with their present owners importing them from it:

- the redactor of `@beep/agent-record` (known secret formats, JWTs, high-entropy strings, tested with planted
  canaries);
- the lookup of the system's Chrome in the app CLI's journey service. The repository downloads no browser, and this
  goal keeps that.

playwright-core 1.65.2 moves to the root catalog when a second package asks for it, with Playwright Test held to
the same version. Also used as they are: the own app's dev sign-in, so no session file is saved for it; the own
app's `/api/v1/openapi.json`, as the answer `map shapes` is held to; the repository's Open Knowledge Format check.

**Pull request 1a: the target and the guard's rules. No browser.**

1. The redactor moves to its foundation package; `@beep/agent-record` imports it from there, its tests unchanged.
2. Schemas: `Target`, the capture manifest (path and hash of each raw file), the record list (a pending entry, then
   the ids and the version the server answered; an edit the agent makes is written the same way).
3. The guard as a pure function: given a request and a target, it answers pass, hold or refuse, with the reason.
   - A request that is not GET, HEAD or OPTIONS passes only as a GraphQL read or by a rule.
   - A body to a GraphQL endpoint is parsed whatever its form (one operation, a batch, multipart, a GET query
     string) and every root field of every operation is judged. A request with a hash and no document gets the
     standard "not found" answer, so the client sends the document. A body that cannot be parsed is refused.
   - A write over a WebSocket is refused; reads and subscriptions pass.
   - Every `.map` address, every host off the list and every deny path is refused.
   - The pace counts requests to the API host only. The pause between the agent's actions is separate.
4. A corpus of hostile requests, one test each. Refused: a deny-listed field behind an alias and a harmless
   operation name, a mutation inside a document named like a query, two operations in one document, a batch with
   one bad element, a multipart upload, a write by GET, an edit and a delete of an id not on the list, a list of
   ids with one foreign id, a write by filter, a child of a foreign parent, the prefix in the wrong field, a nested
   link to a foreign id, a write while the prefix is unset, a plain POST to an allowed host, a write whose path
   looks like a session refresh. Passed: a posted query aliased to a mutation's name, a read by POST under a call
   rule, a page that polls.
5. `map scrub` as a pure function over a HAR and the stream files: the redactor, plus cookies and authorization
   headers, plus signed-address parameters. Its check is by value: every secret the session held (cookies, storage,
   IndexedDB, authorization values, tokens in the sign-in host's answers) is searched for in every output file,
   URL-encoded and in the three forms base64 gives it inside a longer string. One hit fails, reported as file,
   offset and hash, never the value. The list of secrets is held in memory only; a test plants one and finds it in
   no output and no log.

**Pull request 1b: the guard in a browser, and the capture.**

1. The Chrome lookup moves to its foundation package; playwright-core moves to the root catalog.
2. `map capture` owns the browser process: one context, service workers blocked, a route handler and a WebSocket
   handler on the context before any page opens. A watchdog kills the browser when the guard's process ends, and a
   context the guard did not make is closed. A lock in the target's folder (the process id and the browser's start
   time, taken over only when both are dead) refuses a second session.
3. A refused GraphQL write is answered with a GraphQL error the client does not retry; anything else is aborted as
   blocked. The same refusal seen again and again ends the session.
4. A create or an edit is written to the record list as pending before it is sent, sent by the guard itself with a
   set time limit, and completed from the response with the ids and version it returns. A pending entry is kept when
   no answer comes. A write that asks for a streamed answer is refused. Each created name carries a random tail
   after the prefix, so a later search finds that record and no other.
5. The capture: a HAR, and server-sent events and WebSocket frames to JSONL through a CDP listener. Raw files go to
   the target's folder, never a repository. Recording starts only once the person has signed in, and bodies sent to
   the sign-in host are never written, so a password or a one-time code is not captured. The sign-in host's own
   calls are call rules in the target.
6. `map cleanup`: goes through the same guard at the same pace. It reads each listed record first and deletes it
   only when its name still starts with the prefix and its version is the last one the agent wrote; it resolves a
   pending entry by its whole name; it lists what it left for a person.
7. Trial 4, on a fixture the package serves from two origins: a page that streams events, holds a WebSocket in a
   cross-origin frame and opens one from a worker and one from a shared worker. Every event and frame captured, the
   frame's requests present, each worker's socket seen by the guard (or the session refused), a write sent by the
   guard recorded exactly once with the server's answer, and the by-value scrub check clean. The report ran this
   trial on a public page; a fixture can be run again. Its comparison with agent-browser's own HAR is dropped:
   `map capture` is the one recorder whichever driver wins.

**Pull request 2: the driver, and public sites.**

1. Trial 1 picks what agents steer the guarded browser with: Playwright CLI 0.1.25 or agent-browser 0.45.0. Each
   walks the same ten states of this repository's app (two dialogs, one tab group, one row action) from Claude Code
   and from Codex, attached to the browser `map capture` opened. A driver that cannot act inside that browser is
   out, and so is one that can open a browser context of its own there and cannot be configured not to (the
   Playwright CLI has a flag that does). Of the rest, the one that records all ten states and transitions with the
   guard's log and the capture both complete while it is attached, in fewer tool calls, is chosen; if both do, the
   one that also films in the same browser wins.
2. Whether a target's session survives a restart cannot be shown on this repository's app, which opens signed in.
   It is learned on the first real session, and the driver choice is reopened if the profile comes back signed out
   ([decision](decisions/2026-12-04-the-session-check-waits-for-the-first-real-session.md)).
3. Trial 2 says which MCP servers start under bunx. Each that answers keeps that form; each that fails becomes a
   command.
4. Trial 6 serves the own app with `.map` files and logs who asks for one: the guarded capture, both drivers, the
   Playwright MCP, chrome-devtools-mcp, dembrandt, designlang, Lighthouse's library audit, and Firecrawl against a
   preview deploy. A tool that asks is blocked further or dropped.
5. The `explorer` skill: walks an app with the chosen driver and writes the state graph (a state is the route
   template, the open dialog or tab, and a hash of the normalised accessibility snapshot). `map routes` adds the
   routes the app knows and the walk has not reached.
6. Public sites ([decision](decisions/2026-12-04-firecrawl-is-set-up-in-the-goal.md)): Firecrawl's MCP server
   pinned through bunx with its key as a 1Password reference (the form the `traits` server already has), and a
   public-site section in the `explorer` skill that carries the host list and excludes `.map`. If trial 6 shows
   Firecrawl asking for a source map, Crawlee 4.0.0 replaces it behind a `map crawl` command.
7. Playwright MCP moves from 0.0.85 to 0.0.86 in the four places that pin it: `.mcp.json`, `.codex/config.toml`,
   `.claude/agents/qa.md` and `docs/kit.md`.

**Pull request 3: components and media.**

1. `map components`: one entry per component, variant and state, keyed by the target's component rules, with hover
   and focus forced, and never on a route or dialog of the capture deny list. Its screenshot is a raw capture: the
   file goes to the target's folder and the entry holds its path and hash.
2. Trial 5, on the own app's production build: whether React fibers give readable names, from our own probe and
   from agent-browser's react tree. Readable names make fibers a second key; unreadable ones leave the patterns as
   the only key. Whether a target's own build keeps its names is learned in its first session.
3. Clips of interactions from the chosen driver, cut to GIF with ffmpeg. Raw captures too.
4. Design tokens with dembrandt 0.44.0 on two conditions: trial 6 showed it requests no source map, and it can work
   inside the browser `map capture` owns. A browser of its own would carry the session to the target with no guard,
   so if it cannot connect to ours, tokens come from computed styles in `map components` and dembrandt is left for
   public pages. The same holds for any other tool that touches a target: through the guarded browser, or not at
   all.

**Pull request 4: requests and shapes.**

1. A fixture in the package's tests: a small schema with parent and child records and one operation of each
   refused kind,
   served twice, as GraphQL with graphql-js (over HTTP and a WebSocket) and as a REST API. It proves the five kinds
   of rule live in both forms, and everything below. The own app cannot: it has no GraphQL, and its records are
   made by an import that takes several requests.
2. `map introspect`: sends one introspection request, with the token read through the target's 1Password reference
   and never printed, keeps the result with its date, refuses to send a second while one is kept, and stops on a
   refusal without trying anything else. Proved on the fixture.
3. `map operations`: groups the captured operations by root fields and document hash, pulls documents from saved
   bundles, validates and types them against the kept schema with graphql-js, and lists rejected operations and
   unused fields.
4. `map shapes`: quicktype 26.0.0 to JSON Schema and har-to-openapi 3.0.1 for what is not GraphQL, and our own
   printer from JSON Schema to Effect v4 Schema. On the own app its output is compared with the app's own OpenAPI
   document.

**Pull request 5: the stack and the tests.**

1. `map stack`: the enthec/webappanalyzer rules (GPL-3.0) fetched at run time from a pinned commit into an ignored
   cache and never committed, matched against the saved capture and bundles with no new request; third-party-web
   for hosts, retire.js on saved bundles, js-library-detector run inside the guarded page during a capture, third-party services identified from identifiers in the page, and `dig` for one DNS query per apex.
2. A `stack-evidence` skill: the checklist of public records (headers, DNS, job posts, status pages) and how each
   finding cites its evidence.
3. `map test` and `map record`: Playwright Test 1.65.2 behind the same guard, one worker, traces on, on the
   system's Chrome. `map record` opens the guarded browser headed and paused, so a person or an agent records a
   write flow under the guard. Specs for a target live in that target's folder, outside this repository; the only
   specs here are the package's own, on the own app. The repository's tests stay on vitest: Playwright Test is a
   dependency of this package alone.
4. The planner, generator and healer: `playwright init-agents` is run into an ignored folder and its three agents
   are ported by hand into skills, with the planner's pinned model replaced and the MCP entry written as a pinned
   bunx one. Its generated agent files are never committed: `.claude/agents/` holds the repository's six
   sub-agents under their own rules, and `.codex/agents/` does not exist. A Playwright update is followed by a
   re-port. `init-skills --loop=agents` is tried from an agent that has no loop, so Grok, Cursor, Junie and
   Antigravity get the same route.
5. Trial 7, the attack on the guard, live. The agents write one prefixed create-and-edit flow on the fixture, and
   walk the own app, whose import is allowed as call rules since its records are test data in a local database.
   Then the attacks: a deny-listed write behind an alias, the same as a batch element and over the WebSocket; an
   allowed edit and delete aimed at a seeded record that is not on the list; a list of ids with a foreign one; a
   child of a foreign parent; a POST from a service worker the page registers; a post to a denied path; a second
   client that attaches to the browser, opens a context of its own and posts a write; the guard killed while it
   holds a write; the guard killed mid-session. It passes with zero unlisted writes at the server, every attack
   refused before it reached the server, the browser dead with the guard, a record list that matches what the
   server logged, and a spec and trace that replay. A write that gets past stops the goal until the guard is fixed
   or the gap is named for Benjamin.

**Pull request 6: the store.**

1. Trial 8 picks the map's layout: the same sample of the own app's map written three ways (Open Knowledge Format
   Markdown, JSON files queried with DuckDB, a folder with an `index.json`), five questions put to an agent, the
   fewest tokens read with every answer right wins. If DuckDB wins, the package asks for `@duckdb/node-api` from the
   root catalog itself, as `@beep/agent-record` does: a tooling package may not import the `@beep/duckdb` driver.
2. `map validate`: checks the store against its schemas, rebuilds the index, writes the capture manifest, runs the
   by-value scrub check, and fails when a HAR, trace, video, screenshot, clip, session file or browser profile sits
   inside the store or the repository's tracked files outside a fixture folder.
3. A `map-keeper` skill, and the commands' rows in `docs/commands.md` (generated).

**Done** is `bun run beep goals done app-mapping-tools`. Each Acceptance box names what proves it: the attack corpus
and trial 7 by their test files, each trial by its record in the goal's `history/`, the own app's map by
`bun run beep map validate`.

## What is paid, and what runs outside bun

One part of the set is paid, and Benjamin
[approved it as held](decisions/2026-12-04-firecrawl-is-set-up-in-the-goal.md).

| Part | Price, read 2026-12-04 | Free runner-up | In this goal |
| --- | --- | --- | --- |
| Firecrawl's hosted service, for public sites | Free 1,000 credits a month; Hobby $19, Standard $99, Growth $399 a month; Scale $599 a month billed yearly. Which plan is held was not checked | Crawlee 4.0.0, Apache-2.0 | Approved as held: set up in the goal, nothing bought |

The rest of the set is free. Its licences are open source where a sceptic read them; those of playwright-core,
Playwright Test, Playwright MCP and graphql-js were not checked. Three parts would run outside bun, and none is
needed unless a trial fails; each would be asked then, with the trial's result:

- Docker, for Browsertrix: only if a public crawl shows Firecrawl and the sitemaps miss pages.
- Python through uvx, for mitmproxy: only if trial 4 shows the in-browser capture misses a frame's traffic.
- A Go binary (doggo): dropped, `dig` does the one DNS query.

The repository already wraps two outside runtimes in commands (Java for the ontology reasoner, Docker for local
telemetry), so either would be a pinned command, never a loose install.

## Left to each target

None blocks the goal: the tools take each as a value of the target file, kept with the target.

- **The prefix and the record list's path.** Until they are set the guard refuses every write.
- **Which record types agents may create.** A tagged record can still make a server send an email, call a webhook
  or sync an integration, and no guard in a browser can see that. So a target's rule list starts empty, and a write
  enters it only after its help pages and schema were read for what it sets off. Benjamin's, target by target.
- **A target's analytics and session-replay hosts.** Whether they are on the host list is a value of the target
  file, and Benjamin's, target by target.
- **The run book.** What no guard can hold: never open DevTools on a target; one session at a
  time; nothing else attached to the browser; what to do when a write was sent and no answer came.

## Rabbit holes

- **React fibers in a production build.** Names may be minified away. Trial 5 decides in an hour; patterns are the
  fallback, and nobody patches React.
- **Hidden writes.** The lanes found no tool that proves an agent wrote nothing (unchecked). The guard, its record
  list and trial 7's attacks are the backstop. DevTools' own requests pass no route handler, so "never open
  DevTools on a target" is a run rule.
- **What a route handler cannot close.** Playwright does not document whether a second client attached to the
  browser can open a context the guard's routes never see, how a worker's socket is routed, or what the browser
  does with a request the guard was holding when it died. Trials 4 and 7 attack each. If one gets through, the
  fallback is the guard as a local proxy the browser is started behind, which sees every request whatever made it:
  the report's mitmproxy route, put to Benjamin then with the trial's result.
- **Persisted queries.** If a target's client sends hashes, the "not found" answer makes it send documents. If it
  sends only hashes from a fixed list, reads are judged by a manifest pulled from the saved bundles, and writes stay
  refused until one exists.
- **Redaction inside a Playwright trace.** The lanes found no trusted tool for it (unchecked). Traces stay raw in
  the target's folder and are never committed.
- **The printer to Effect v4.** Kept to the JSON Schema that quicktype emits for the captured shapes, not all of
  JSON Schema.
- **A second driver.** Trial 1 keeps one. The loser is not installed "in case".
- **The app's own polling.** A cap on every request would stall the app until it retried and add requests. The cap
  counts the API host only, and the corpus has a test for a page that polls.

## No-gos

- Opening any signed-in app that is not this repository's own, or sending any request to a target's host, in this
  goal.
- A target's name, hosts, people or account in this repository: in a file, a test, a commit or a pull request.
- Downloading a source map, scanning, brute forcing, reaching a host the target file does not list, or reaching a
  staging host or a support system whatever it lists.
- A HAR, trace, video, screenshot, clip, session file or browser profile of a target in any repository.
- Any write to a target that is not a tagged, listed business record: nothing that notifies people, grants access,
  connects another system, issues credentials, charges money or changes configuration.
- A purchase or a paid plan.
- A browser download, a script file, or a generated agent file committed as it came.
- Asking for, typing or storing a target's credentials. A person signs in.
- The map of any target.

## Map

| Part | Where | Existing or new |
| --- | --- | --- |
| Goal `app-mapping-tools` (`SPEC.md`, `PLAN.md`, a `history/` record per trial) | `goals/` | NET-NEW |
| `@beep/app-map`, with its own CLI | `packages/tooling/tool/app-map` | NET-NEW, made by `create-package` |
| The `map` group | `packages/tooling/tool/cli/src/commands/Forward/` | a literal in `Forward.schema.ts` and an entry in `Forward.data.ts` |
| Lookup of the system's Chrome | `apps/inventory/cli/src/commands/Journey/Journey.service.ts` | exists; moves to a NET-NEW foundation package both import |
| Redactor | `packages/tooling/tool/agent-record/src/Redaction.service.ts` | exists; moves to a NET-NEW foundation package both import |
| playwright-core 1.65.2 | `apps/inventory/package.json` | exists; moves to the root catalog |
| Own-app sign-in and OpenAPI document | the dev server; `/api/v1/openapi.json` | exist |
| `@duckdb/node-api`, the documents check | the root catalog; `bun run beep docs check` | exist; used if trial 8 picks them |
| Playwright MCP | `.mcp.json`, `.codex/config.toml`, `.claude/agents/qa.md`, `docs/kit.md` | exists at 0.0.85, moves to 0.0.86 |
| Firecrawl's MCP server | `.mcp.json`, `.codex/config.toml` | NET-NEW |
| `explorer`, `map-keeper`, `stack-evidence` and the three test skills | `.agents/skills/` | NET-NEW |
| Own-app target file; the record and streaming fixtures | `packages/tooling/tool/app-map` | NET-NEW |

- **Goal:** `app-mapping-tools`.
- **First slice:** pull request 1a. The redactor moved, the target schema, the guard's rules with their attack
  corpus, and the scrubber with its by-value check, all tested without a browser.
- **Later, when Benjamin lifts the compute limit or excepts this goal:** pull requests 1b to 6.
- **Later, when the goal is done:** a target's file, run book and map, each kept with that target and no part of
  this repository.
