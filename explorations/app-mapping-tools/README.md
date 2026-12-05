---
type: Exploration
title: App mapping tools
description: Which tools let coding agents map a web app whose code they cannot read (its pages, components and their states, requests and data shapes, and stack), and the one goal that builds them here for "a target app".
status: graduated
stage: graduated
next: nothing; the goal `app-mapping-tools` is written and not started, and Benjamin starts it
---

# App mapping tools

Benjamin asked which tools would let coding agents map a web app from the outside: every page, every component with
its states on film, every request with its data shape, and the stack. The tools are built here for "a target app".
A target's own settings (its hosts, what may be written to it, how fast) are a file kept with that target, and so is
its map; this repository's own app is the first.

The [brief](BRIEF.md) is the plan. The research is one report:

| Report | Headline |
| --- | --- |
| [01 The tools](research/01-the-tools.md) | Three research lanes, 124 claims, 100 sceptic verdicts. The drivers, type generators and test runner exist and cost nothing. No tool found keeps an agent to a pace, lets through only tagged writes and refuses source maps, so the guard and the map commands are written here. |

The rules the tools keep towards any target are Benjamin's, and are the goal's Constraints.

## Goals

Graduated on 2026-12-04 to the goal [app-mapping-tools](../../goals/app-mapping-tools/SPEC.md), when Benjamin said
[the brief matches](decisions/2026-12-04-the-app-mapping-tools-brief-matches.md).

List this packet’s goals and their status with `bun run beep docs links explorations/app-mapping-tools`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/app-mapping-tools[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.

## Trail

- 2026-12-04. Three research lanes on one brief that named no target (Claude Fable 5.2 with its deep-research
  skill, Gemini 4 Neon through Antigravity, Grok 4.7 through its own CLI with X search). Their 124 claims were
  clustered and 89 went to sceptics who read the primary source; the result is report 01.
- 2026-12-04. The brief was drafted and read twice by critics (fidelity to the research, fit with this repository's
  rules, holes in the guard). The first round found that a guard keyed on operation names and a name prefix let
  edits and deletes of other people's records through, and that this repository's app has no GraphQL to prove half
  the plan on. The second found that a tooling package may import only the foundation. Both rounds are in the
  brief.
- 2026-12-04. Benjamin answered four: [Firecrawl for public sites](decisions/2026-12-04-firecrawl-is-set-up-in-the-goal.md),
  [the session check](decisions/2026-12-04-the-session-check-waits-for-the-first-real-session.md),
  [the name](decisions/2026-12-04-the-packet-and-goal-are-named-app-mapping-tools.md) and
  [the brief matches](decisions/2026-12-04-the-app-mapping-tools-brief-matches.md). The packet graduated.
