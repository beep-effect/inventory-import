---
type: Decision
title: "The Traits server is started without its launcher"
date: 2026-12-03
state: answered
reversal: "Point both server entries back at node_modules/.bin/traits; each session start then runs bun install in the checkout."
---

Question: which start `.mcp.json` and `.codex/config.toml` use. The brief deferred this until the goal had measured it. The package's launcher, `node_modules/.bin/traits`, runs `bun install --frozen-lockfile` in the checkout before every start, the root's `prepare` script included, in a process that holds the OpenRouter key; it took 2.2 s to 6.4 s over three starts. The server file it then imports, `node_modules/traits/dist/main.js`, started alone answered `tools/list` in 1.3 s on each of three starts.

Answer: start it directly, `node node_modules/traits/dist/main.js`. "I chose; the agent recommended the same."

Rationale: no install in the shared checkout at each session start, none to race another, and the key reaches only the server. It names a file inside the package; `traits` is pinned at 0.5.17, and an upgrade re-checks the path. Rejected: keeping the launcher as the setup guide has it.
