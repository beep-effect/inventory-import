---
type: Decision
title: "typescript/unbound-method is off in every lint config"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Turn it off repo-wide"
  - "Keep it; patch Effect's types"
  - "Keep it; wrap each site in an arrow"
  - "Leave it as is"
recommended: "Turn it off repo-wide"
answer: "Turn it off repo-wide"
---

# typescript/unbound-method is off in every lint config

## Question

WebStorm's oxc plugin lints type-aware (`.idea/OxcSettings.xml`), so it runs oxlint's default `correctness` rules
with types, `typescript/unbound-method` among them. That rule flags `patchInventory = { file: PatchFile.make, … }` in
`packages/tooling/tool/cli/src/commands/Patches/Patches.schema.ts`, and every other schema maker passed on its own.
CI never sees it: a package's lint is `oxlint --quiet src test`, untyped, with warnings hidden. What does the
repository do with the rule?

## Answer

I chose to turn it off in every config; the agent recommended the same. It is set where the rule is set: the root
`.oxlintrc.json` (new: the lint of every package without its own) says why, and `.oxlintrc.web.jsonc` and the four
package configs that extend nothing repeat the line, since a package's config does not inherit the root's.

## Why

The rule reads the type, not the runtime. Effect 4 declares `make`, `makeOption` and `makeEffect` as method
signatures (`effect/src/Schema.ts`, `BottomWithoutNew`), but on a schema they are getters
(`effect/src/internal/schema/make.ts`) that build `SchemaParser.make(schema)`, a closure that never reads `this`, and
cache it on the schema. `PatchFile.make` passed on its own is safe. In `packages/tooling/tool/cli` all 11 of its
findings were false: 7 schema makers, 2 `ts.sys.readFile`, 2 methods destructured from an Effect service. About 150
point-free `X.make…` references stand in about 87 files.

## Rejected

- **Patch Effect's types** so the makers are function properties: it clears the schema findings only; `ts.sys` and
  service methods would still need wrappers, and a patch is upkeep on every Effect upgrade.
- **Wrap each site in an arrow** and make the rule a law: about 150 edits of noise, guarding against a bug Effect's
  runtime already prevents.
- **Leave it as is**: the editor keeps warning on safe code, and CI keeps ignoring it.
- A line comment (`oxlint-disable-next-line`) was never an option: `silenced:check` refuses it under `apps/` and
  `packages/`.

## Reversing it

Delete the line from the six configs. If a class with a `this`-reading method enters the code, reconsider: the rule
would then catch a real bug, and the Effect makers would need the type patch or arrows first.
