---
type: Decision
title: "The root's scripts are a short named list; everything else is bun run beep"
date: 2026-12-03
state: answered
---

This supersedes one line of the commands-only decision of 2026-11-29 (frozen `DECISIONS.md`, round two): "A command's
name, what it does and its failure sentences stay as they are." A root name not on the list below goes; the command it
ran stays, reached as `bun run beep <group> <command>`. Asked by dialog on 2026-12-03, in two questions. I chose the
names; the agent recommended `check:changed` and `format`, and offered `check:full` and `db:reset`, which I also kept.

- Question: which scripts keep a root name?
- Answer, the list: `beep`, `build`, `check`, `check:changed`, `check:full`, `config-sync`, `db:migrate`, `db:reset`,
  `dev`, `format`, `lint`, `lint:fix`, `prepare`, `start`, `test`, `version-sync`.
  - `beep` is the CLI's own entry and `prepare` is the install hook that patches TypeScript, oxlint and tsrs: neither
    can go.
  - `start` is what `preview` runs today (the production build, served on localhost:4173); `preview` goes.
  - `db:migrate` forwards to the app's own (`apps/inventory`, the local D1 database), as `db:reset` does.
  - `db:make-migrations` is left off: migrations are hand-written numbered SQL and nothing generates one. It is added
    when a generator exists. `auth:schema` is reached through the app's CLI.
  - I wrote `deploy` by mistake; it was never asked for.
- Rejected: `db:make-migrations` as another name for `auth:schema` (it covers Better Auth's tables only, so the name
  would promise more than it does); a generator built now (its own exploration, if I ask for it).
- Where: root `package.json`; `CLAUDE.md` and `docs/` wherever a removed name is told to be run; the failure sentences
  in `packages/tooling` that print one; `.claude/agents/`; the workflows.
- Reverse: a name returns as one line naming its command.
