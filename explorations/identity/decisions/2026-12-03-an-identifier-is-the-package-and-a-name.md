---
type: Decision
title: "an identifier is the package and a name, with nothing between"
date: 2026-12-03
state: answered
---

Raised by the round-one research ([01](../research/01-composer-usage.md), [02](../research/02-unidentified-sites.md),
[07](../research/07-effect-naming-apis.md)). He was asked by dialog, with the recommended option first, and chose it.

Each file derives a composer of its own today (`const $I = $KernelId.create("Member")`, 420 lines). The segment is
typed by hand and 185 of the 420 do not name their file, 79 of them on purpose: a `values/` file keeps the identity
of the module it was split from. Counted over every composer call and every `identifier:` literal in `src`, 14 of
1,803 leaf names appear in more than one file of their package (13 in the CLI, `RowOutcome` in catalog/contract).

- Question: what comes between the package and the name?
- Answer: "Package + name (Recommended)". `@inventory/kernel/Role`. A package has one composer, imported from
  `internal/identity.ts`; no file derives its own. A law refuses a name declared twice in a package.
- Rationale: an identifier survives a file move or a split, which the repository already wanted ("a rename keeps
  every identity string as it was", PS-12); the 420 per-file lines and their drift go away; the names are already
  unique. Rejected: "Package + file path + name" (unique by construction and equal to the language service's default
  formula, but an identifier changes whenever its file moves, and every file keeps a line a law must check) and
  "Package + chosen group + name" (as today: nothing can check the group).
- Reverse: give the composer a `module` step and the law a comparison with the file's path; the names stay.
- Corrected the same day: the option he was shown also said the language service's `deterministicKeys` rule would
  hold a literal key to this formula with its pattern `package-identifier`. Probed by two of the design panel's
  agents, that pattern gives `<package>/<file stem>/<Class>`, so it cannot. The identity law refuses a literal key
  in `src` instead, and `keyPatterns` stays as it is. He was told before round three; the answer does not rest on it.
