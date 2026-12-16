---
type: Decision
title: "A driver package may hold its own commands"
date: 2026-12-16
state: answered
decides: goals/knowledge-substrate-ports#9
chose: benjamin
asked: dialog
options:
  - "Let drivers hold commands"
  - "Move it to the repo CLI"
  - "A separate tool package"
recommended: "Let drivers hold commands"
answer: "Let drivers hold commands"
---

# A driver package may hold its own commands

I chose; the agent recommended the same.

## Question

[Box ports through its generator, rewritten as a command](2026-12-16-box-ports-through-a-generator-command.md) put
the generator in box's own CLI. The law registry let only the domain words, the ontology and the tool layer hold a
`bin.main.ts` or a `*.command.ts`, never a driver. Should drivers hold commands, should the generator move to the
repository's CLI, or should it get a tool package of its own?

## Answer

Drivers hold commands as the ontology does: the drivers layer joins the holders of the `main` and `command` kinds, and
its `bin.main.ts` and `*.command.ts` are programs, not library modules, for PS-14. The change is to the law, not an
exception to it.

## Consequences

- `packages/drivers/box` runs its generator as `bun run generate`, on its own `src/bin.main.ts`.
- Any driver may own a CLI for what concerns that driver alone, under the commands-only standard.
