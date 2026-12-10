---
type: Decision
title: "Peer comparison scores every tool on a four-way verdict and includes proprietary baselines"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Four-way verdict per candidate (Adopt, Vendor/Fork, Port pattern into Effect/Alchemy, Leave/Anti-pattern) plus proprietary baselines — evaluates TS/Cloudflare Workers/D1/DO compatibility, license, and authority boundaries for every candidate, and compares closed/hybrid baselines (Claude/Codex/Cursor memory, Zep Cloud, Supermemory, Glean, Notion, Linear, Obsidian) alongside the local clones."
  - "Port-patterns-only bias plus proprietary baselines — keeps no new runtime dependencies or external memory authority as a hard constraint, focusing strictly on schemas, lifecycle mechanics, protocols, and UX patterns to port into Effect + Alchemy."
  - "Local clones and Beep dossiers only, with the four-way Adopt/Vendor/Port/Leave verdict — skips web research on proprietary SaaS tools so every finding rests strictly on cloned source code and local files."
recommended: "Four-way verdict per candidate (Adopt, Vendor/Fork, Port pattern into Effect/Alchemy, Leave/Anti-pattern) plus proprietary baselines — evaluates TS/Cloudflare Workers/D1/DO compatibility, license, and authority boundaries for every candidate, and compares closed/hybrid baselines (Claude/Codex/Cursor memory, Zep Cloud, Supermemory, Glean, Notion, Linear, Obsidian) alongside the local clones."
answer: "Four-way verdict per candidate (Adopt, Vendor/Fork, Port pattern into Effect/Alchemy, Leave/Anti-pattern) plus proprietary baselines — evaluates TS/Cloudflare Workers/D1/DO compatibility, license, and authority boundaries for every candidate, and compares closed/hybrid baselines (Claude/Codex/Cursor memory, Zep Cloud, Supermemory, Glean, Notion, Linear, Obsidian) alongside the local clones."
---

# Peer comparison scores every tool on a four-way verdict and includes proprietary baselines

I chose; the agent recommended the same.

## Question

What posture should the peer comparison take toward folding external tools into the system and covering proprietary
products alongside the cloned open-source repositories?

## Answer

Assign every evaluated project an explicit four-way verdict (`Adopt`, `Vendor/Fork`, `Port pattern into
Effect/Alchemy`, or `Leave/Anti-pattern`) grounded in TypeScript/Cloudflare Workers/D1/DO compatibility, license,
and authority boundaries, and include proprietary/hybrid baselines (Claude/Codex/Cursor memory, Zep Cloud,
Supermemory, Glean, Notion, Linear, Obsidian) alongside the local clones and prior `beep-effect` dossiers.

## Rationale

Benjamin specifically wants to know which tools to consider folding in as well as which architectural and data-model
patterns to borrow or avoid. Evaluating proprietary baselines alongside OSS checkouts avoids blind spots on ACL
inheritance, UX ergonomics, and operator memory conventions that closed products have already shipped.

## Rejected options

- **Port-patterns-only bias**: would pre-judge every tool against adopting or vendoring even where a small OSI-licensed
  TS/WASM library or dev-side tool clearly simplifies the build.
- **Local clones and Beep dossiers only**: omits live comparison against proprietary work and coding-agent memory
  baselines.

## How to reverse

Record a new decision tightening the build/vendor boundary back to port-only or narrowing the external comparison set.
