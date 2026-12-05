---
type: Goal
title: "doc-loop"
description: A model-free queue of doc blocks whose code changed since the block did, and a command that runs one documentation lens over a package and opens one pull request.
status: active
from: explorations/documentation
---

# `doc-loop`

Graduated from [the documentation exploration](../../explorations/documentation/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/documentation/BRIEF.md); the research is its eleven reports.

## Objective

`bun run beep docs stale` lists, with no model, each export whose code hash changed since its block was last
written. `bun run beep docs loop <package>` reads that queue and the package's comments through one lens, has each
finding verified, has it fixed, and ends in one pull request for the package.

## Non-goals

A model call in CI; a blocking verdict on prose; the migration sweeps (`doc-migration`); a scheduled cloud agent.

## Constraints

- Commands only. The lens is verified on Opus and fixed on Opus ([decision](../../explorations/documentation/decisions/2026-12-05-the-loop-fixer-runs-on-opus-on-the-anthropic-subscription.md)).
- The loop never proposes deleting a `// hazard:` comment or a **Gotchas** section.
- A block the loop rewrote is not proposed again while its code hash is unchanged.
- Waits on `doc-standard`: the queue reads its model.

## Acceptance

- [x] `bun run beep docs stale` on a branch that changes one function's body and not its block lists that export
      and no other; a test holds it.
- [x] The hash file is generated, and two branches that touch different packages do not conflict in it.
- [ ] `bun run beep docs loop <package>` run on one package opens one pull request whose findings each carry a
      verifier's verdict; the pull request passes `bun run check`.
- [x] A second run on the same package with no code change proposes nothing.
- [x] `docs/agents.md` says how the loop is run and on which pools.

## Decisions

All in [the exploration's `decisions/`](../../explorations/documentation/decisions/); `bun run beep decisions list explorations/documentation`
prints them. The ones this goal builds on:

- [the loop is a stale queue and a command per package](../../explorations/documentation/decisions/2026-12-03-the-loop-is-a-stale-queue-and-a-command-per-package.md)
- [prose comments stay and the loop proposes](../../explorations/documentation/decisions/2026-12-03-prose-comments-stay-and-the-loop-proposes.md)
- [four goals in order](../../explorations/documentation/decisions/2026-12-03-documentation-four-goals-in-order.md)
