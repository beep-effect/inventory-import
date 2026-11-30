---
type: Decision
title: "`beep create-package`, round three: the rule, the goal and the surface"
date: 2026-11-29
state: answered
---

Rounds one and two settled what `bun run beep create-package` makes and how it is held. Four questions close the
design. I chose; the agent recommended the same each time.

- Once the command exists, what is the rule? Options: "A standard, said to agents (Recommended)"; "A standard plus a
  law"; "No rule, just the command". Answer: a short rule in `docs/standards/`: a package of an offered family is made
  with `bun run beep create-package`, never by copying a sibling. `CLAUDE.md` and `docs/commands.md` name it. No new
  law: the checks there are (fallow-projects, config-sync, boundaries) already fail a half-registered package, and the
  parity test holds the template to the siblings.
- Where does the work go? Options: "A goal now: goals/create-package (Recommended)"; "An exploration first". Answer:
  the goal `create-package`, opened by my request and these three rounds, `from: explorations/ideal-architecture`,
  with no brief.
- What is the surface? Options: "Derived, flags only (Recommended)"; "Derived, with overrides"; "Interactive when
  flags are missing". Answer: `<name>` and `--family`, with `--layer` for context and ui-system and `--kind` for
  foundation, each a closed list refused with the allowed values; `--description` and `--dry-run`. Scope and folder
  are computed from the family: context and ui-system are `@inventory`; drivers, foundation and tooling are `@beep`.
  `create-package pricing --family context --layer domain` makes `@inventory/pricing-domain` at
  `packages/pricing/domain`; `create-package stripe --family drivers` makes `@beep/stripe` at
  `packages/drivers/stripe`. A name already taken, or a folder that exists, is refused before anything is written. No
  `--scope`, no `--parent-dir`, no prompt.
- Is that the shared understanding, and what now? Options: "Yes: goal packet PR, then build (Recommended)"; "Yes:
  goal packet PR only"; "Not yet: more to settle". Answer: yes. The decisions, SPEC and PLAN go in one pull request,
  and the steps are then built in the same session in a second, coming back to me only if a law refuses the empty
  package.

Reverse: delete the standard and its two mentions; the goal's status becomes `dropped`.
