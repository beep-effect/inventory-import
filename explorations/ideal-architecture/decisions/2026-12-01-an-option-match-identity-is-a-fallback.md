---
type: Decision
title: "An O.match identity is a fallback, counted by the defaults law"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/defaultsCode.ts
  - packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts
---

**Decision:** The option-identity law (decision of 2026-12-01, "four law candidates start as laws") printed
`O.getOrElse` as the fix for `O.match(x, { onNone: () => fallback, onSome: (v) => v })`. Outside packages/tooling the
defaults law already refuses `O.getOrElse` as a hidden default (SF-5), so 295 of the law's 322 places, in 19 packages,
were told to write what the next check refuses. For example, `packages/foundation/modeling/csv/src/Csv.ts` reads a
missing cell as `O.match(R.get(row, name), { onNone: () => emptyHeaderCell, onSome: (text) => text })`, and the
defaults hook refused `O.getOrElse` there. What should option-identity ask for? Asked while building
goals/quality-shortlist-build, part 1 (pull request #482).

**Answer:** Fold it into the defaults law. The defaults law counts an `O.match` whose `onSome` gives its value back as a
fallback, beside `getOrElse`, and its printed fix (SF-5) applies. The option-identity law reads only where the defaults
law does not, and asks for `O.getOrElse` there. I chose; the agent recommended the same.

**As built (pull request #482):** of the 322 places, the defaults law counts 275 (its baseline written anew for the
reader that counts more; main's held no fallback), its `exemptions` keep 3 on purpose (`packages/client/src/Api.atoms.ts`,
`packages/foundation/modeling/csv/src/internal/header.ts`, `packages/foundation/ui-system/ui/test/support/Storage.twin.ts`),
and option-identity holds 44 where the defaults law does not read: packages/tooling 27, the kit's vendored folders 14,
`apps/inventory/cli` 3 (`defaultsReads` in `Laws/Defaults.check.ts`).

**Why:** No law tells a writer to write what another law refuses, and the identity match stops being the way around
the defaults law. The defaults baseline is written anew for the reader that counts more, and only falls from there.
Rejected: option-identity reads packages/tooling only (the other 295 identity matches stay unrefused and uncounted);
one law over every package with two fixes by place; ship #482 as built (writers outside tooling sent back and forth
between the two laws).

**Where:** `packages/tooling/tool/cli/src/commands/Laws/internal/defaultsCode.ts` (`isIdentityMatch`, counted as a
fallback), `Laws/LoopLaws.check.ts` (`optionIdentitySpec`), `defaults-baseline.json`, `docs/laws.md`.
