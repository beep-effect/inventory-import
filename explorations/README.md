---
type: Index
title: Explorations
description: How an exploration packet is laid out, its stages, and the rule for graduating it into a goal.
---

# Explorations

An exploration is a question being shaped before anyone builds. Each lives in `explorations/<slug>/`:

- `README.md`: frontmatter `type: Exploration`, `title`, `description`, `status` (`active`, `parked`, `graduated` or
  `dropped`), `stage` (`capture`, `research`, `shape` or `graduated`), `next` and `goals: []`. The body names the next
  open question and keeps a Trail of dated one-liners.
- `CAPTURE.md` (optional): append-only, Benjamin's words verbatim.
- `research/NN-<topic>.md`: numbered reports.
- `DECISIONS.md`: open questions first; each answered one as Question, Answer, Rationale (the options rejected and the
  recommendation given) and Reverse.
- `BRIEF.md`: Problem, Appetite, Sketch, Rabbit holes, No-gos and a Map (goal slugs, the first slice, "later, when
  <gate>", each part citing existing code or marked NET-NEW).

## Packets

- [Repository acceptance](repository-acceptance/README.md) graduated to the [goal](../goals/repository-acceptance/SPEC.md) covering the five deductions in the inventory importer review.

- [ideal-architecture](ideal-architecture/README.md): what inventory-import becomes as a model-first Turborepo of deep
  packages, shipped with Alchemy. Its goals are being built.
- [erp-ontology](erp-ontology/README.md): a vocabulary for an operations ERP that this repository's records point
  at. Graduated to the goal `erp-vocabulary`, whose thin thread is built; slice 1 is built as the goal
  `party-slice`, which is being closed, and the slices after it are not specified.
- [alchemy-domain](alchemy-domain/README.md): everything `@alchemy.run/domain` and what plugs into it offers, concept
  by concept, with how this app would use each. Research, seven rounds of trials, and a brief whose decisions 1 to 40
  he has answered but for 21a (9 fell away, 24 stands on an earlier answer). He signed the brief on 2026-11-26.
  Graduated to the goal `alchemy-domain-uptake`, which is being built.
- [module-taxonomy](module-taxonomy/README.md): whether the per-unit module shape tried on RPCs in beep-effect gives
  the library's blocks, and the rest of this repository, one consistent structure. A reading, two scratch
  experiments, the whole catalog model tried in the shape, and twenty-five decisions, all answered. Graduated to the
  goal `module-kinds` (2026-11-27), done on 2026-11-29, and to `module-kinds-everywhere` (2026-11-28), which
  takes the structure to every package.
- [fallow](fallow/README.md): how fallow's dead-code, dependency, cycle, duplication, health and changed-code
  analyses, its agent kit and its GitHub Action are adopted without duplicating the repository's own gates. Graduated
  to the goal `fallow` (2026-11-29).

An exploration that has graduated stays here, with its research and its decisions: the goals link to them, and
nothing is deleted (Benjamin, 2026-11-29). `rg '^status:' explorations/*/README.md` lists where each stands.

## Graduation

An exploration graduates when all four hold:

1. `BRIEF.md` has all five parts, the appetite included.
2. No open question blocks the first goal, and each deferred one is logged as deferred with its reason.
3. The Map names the goal, its first vertical slice, and cites existing code or NET-NEW for every part.
4. Benjamin says the brief matches, and that sentence is logged as a decision.

Then `goals/<slug>/SPEC.md` is seeded from the brief, the exploration is set to `graduated` with `goals: [<slug>]`,
and the goal links to the research and decisions rather than copying them.

`bun run docs:check` validates every file here as an Open Knowledge Format document.
