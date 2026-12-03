---
type: Goal
title: PascalCase literals
description: "Every literal union and discriminated-union tag of ours names its members in PascalCase, as Effect does (ShownForm.Enum.SignIn, not ShownForm.Enum[\"sign-in\"]), stored and sent values too, with a third party's words kept and marked; held by a law of bun run check and the trait literals-are-pascal-case."
status: active
from: explorations/ideal-architecture
---

# PascalCase literals

Benjamin asked on 2026-12-03 for every literal union and discriminated union of ours to use Effect's PascalCase,
with no member that is not a valid JavaScript accessor and, beyond that, none in kebab-case, snake_case, camelCase or
lower case either. His example was `packages/access/web/src/SignIn/values/ShownForm.value.ts`, whose
`LiteralKit(["sign-in", "sign-up"])` makes every reader write `ShownForm.Enum["sign-in"]`. He asked for a trait and
documentation of the preference too, and for this goal to be created and seen through in one pull request. The order
of the work and where it stands are in [PLAN.md](PLAN.md).

## Objective

- Every string member of a `LiteralKit`, `S.Literals`, `S.Literal`, an `S.tag` or `Tagged*` tag, a `Data.TaggedEnum`
  and a plain TypeScript string-literal union defined under `apps/` and `packages/` is PascalCase, an acronym cased
  as one word (`Csv`, `Sku`, `HttpError`).
- The encoded value is the same word. Words stored in D1, in a column or inside stored JSON, are rewritten by new
  migrations, and a `CHECK` that names the old words is rebuilt with the new.
- A member a third party defines or reads as written is kept, with the mark `// literal-case: <who>` above its call.
- The rule is written down (SF-12 in `docs/standards/schema-first.md`), held by a law (`literal-case:check`, part
  of `bun run check`), and judged where no law can decide by the trait `literals-are-pascal-case`.

## Non-goals

- No change to what a person reads on screen: a word shown comes from a words map, and where a member was shown as
  it is, a words map entry takes its place with the same text.
- No change to a third party's values, to a value typed on a command line, to a member that mirrors a name (a
  property key, a column, a file ending, an API accessor), to words people write in our Markdown or `package.json`,
  or to words in a page's address: each is kept and marked (Decisions, below).
- `scratchpad/` is not read by any check and is not swept.
- Number and boolean literals are untouched.

## Constraints

- One pull request, from branch `refactor/pascal-case-literals`, built in `.claude/worktrees/pascal-literals`.
- The app is never broken between commits: each commit passes `bun run check:changed`, and the branch passes
  `bun run check` before it is pushed.
- A stored word changes only by a migration, applied by the deploy workflow; no row is edited by hand.
- Effect imports, schema-first, commands-only and the other standards bind every file the goal touches.

## Acceptance

- [x] `bun run beep laws literal-case` passes with no ledger, and fails on a fixture member `"sign-in"` (the law's
  own test).
- [ ] `bun run check` passes on the branch.
- [ ] The app's tests pass (`bun run test`), with fixtures and snapshots in the new words.
- [x] A fresh local database migrated from empty, and one migrated from main's last migration with rows in the old
  words, both hold only the new words (`bun run beep` migration test named in PLAN).
- [x] Seen on screen: sign in and sign up switch forms; the messy sample imports through review to the result with
  the same counts and words as on `main`; Items lists the imported items with their categories.
- [x] The trait `literals-are-pascal-case` is held to TR-5's pass bar, or its result is written in PLAN.
- [ ] The pull request is open, its body says what was checked and what was not.

## Decisions

- [Literal and tag members are PascalCase, stored and sent values too](../../explorations/ideal-architecture/decisions/2026-12-03-literal-members-are-pascal-case-stored-values-too.md)
- [An acronym in a PascalCase member is cased as one word](../../explorations/ideal-architecture/decisions/2026-12-03-an-acronym-in-a-member-is-one-word.md)
- [PascalCase members are held by a law, and by a trait for what a law cannot decide](../../explorations/ideal-architecture/decisions/2026-12-03-pascal-case-literals-is-a-law-and-a-trait.md)
- [A literal member that mirrors a name keeps that name's spelling](../../explorations/ideal-architecture/decisions/2026-12-03-a-member-that-mirrors-a-name-keeps-its-spelling.md)
- [Words people write by hand in our documents keep their spelling](../../explorations/ideal-architecture/decisions/2026-12-03-words-people-write-in-our-documents-are-kept.md)
- [Words in a page's address keep their spelling](../../explorations/ideal-architecture/decisions/2026-12-03-words-in-an-address-are-kept.md)
- [The trait literals-are-pascal-case is approved](../../explorations/traits/decisions/2026-12-03-literals-are-pascal-case-approved.md)
