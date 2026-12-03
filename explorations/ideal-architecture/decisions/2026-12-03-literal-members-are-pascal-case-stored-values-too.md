---
type: Decision
title: "Literal and tag members are PascalCase, stored and sent values too"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Rename everywhere"
  - "Rename in code, keep stored"
  - "Skip stored unions for now"
recommended: "Rename everywhere"
answer: "Rename everywhere"
---

Raised by Benjamin, who asked for every literal union and discriminated union of ours to use Effect's PascalCase
(`ShownForm.Enum.SignIn`, not `ShownForm.Enum["sign-in"]`), and opened
[goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md) for it. He was asked by dialog, with the
recommended option first.

- Question: some members are stored in D1 (`draftStanding` `'takenBack'`, an item's `category` `'raw-materials'`,
  each held by a `CHECK`) and some inside stored JSON. Do stored and sent values change too?
- Answer: "Rename everywhere (Recommended)". The encoded and the decoded value are both PascalCase. New D1
  migrations rebuild the tables whose `CHECK` names the old words and rewrite the stored values, columns and JSON, on
  staging and production. "I chose; the agent recommended the same."
- Rationale: one spelling from the database to the screen, and no mapping on every stored union. Rejected: "Rename
  in code, keep stored" (two spellings for good, a transform on each stored union) and "Skip stored unions for now".
- Exceptions: a value a third party defines or reads as written stays as it is (the trait's applicability,
  [explorations/traits/decisions/2026-12-03-literals-are-pascal-case-approved.md](../../traits/decisions/2026-12-03-literals-are-pascal-case-approved.md)).
- Reverse: a migration that writes the old words back, and the kits' members returned to them.
