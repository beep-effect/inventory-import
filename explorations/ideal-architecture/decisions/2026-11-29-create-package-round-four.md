---
type: Decision
title: "`beep create-package`, round four: a ui-system package's folder and a domain's proof scripts"
date: 2026-11-29
state: answered
---

Two questions the build raised. I chose; the agent recommended the same each time.

- Where does a new ui-system package go? The kit moves to `packages/foundation/ui-system/ui` as the first step of
  `goals/forms`, but had not moved when I answered: the two ui-system packages sat at `packages/ui` and
  `packages/review`. Options: "packages/foundation/ui-system/<name> (Recommended)"; "Refuse ui-system until the kit
  moves"; "packages/<name>, beside ui and review". Answer: `packages/foundation/ui-system/<name>`, the folder the kit
  decision names. A package made before the kit moves is the first one there.
- What does an empty domain package get? The existing domain packages have `prove` and `verify` scripts, and vitest
  exits 1 when a project matches no file, so an empty package carrying them fails `bun run check`. Options: "Config
  now, scripts with the first proof (Recommended)"; "Scripts now, with `--passWithNoTests`"; "Scripts now, with a
  placeholder proof". Answer: the three-project vitest config and the `turbo.json` naming the prove and verify inputs,
  and no `prove` or `verify` script. The command prints "add each script with the package's first proof" as a next
  step, and the parity test names this one difference from catalog-domain with its reason. No flag that lets an empty
  proof pass, and no placeholder.

Reverse: change the folder in the request's rules; add the two scripts to the domain's manifest data.
