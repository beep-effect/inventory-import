---
type: History
title: "Step 9: the lock-held bodies, before and after, for one approval"
description: The bodies of Catalog.lock.json that read a sentinel the census found, grouped in eight families, each with its rewrite and every body's text before and a drafted after; for Benjamin's one round.
from: goals/schema-and-unions
---

# Step 9, 2026-12-01

**What this is.** Decision 6 holds the lock-held rule bodies for one round at the close: one list, each body before
and after, approved once ([decision](../../../explorations/ideal-architecture/decisions/2026-11-30-lock-held-rule-bodies-wait-for-one-round-at-the-close.md)).
This is that list, drawn up on 2026-12-01 ([decision](../../../explorations/ideal-architecture/decisions/2026-12-01-the-step-9-list-is-drawn-up-now-and-waits-for-benjamin.md)).
Nothing in `packages/catalog/domain/test/Catalog.lock.json`, in a body or in a stored row has changed. The lock
changes only after Benjamin approves this list.

**Where it comes from.** The 29 census lines in catalog-domain kept for the lock: 15 to 19, 21, 37 to 39, 41, 43,
61, 77, 101, 102, 115 to 119, 121 to 123, 125, 126, 138 and 160 to 162. They name eight families of sentinel. Of
the lock's 179 bodies, 58 read a field of one of them, and each is listed below, with its text exactly as the lock
holds it.

**What is asked of Benjamin.** Approve, change or refuse each family's rewrite. A family approved is applied to every
body it names, in one change of the lock. A family refused stays as it is, and its census lines stay kept with "the
lock, refused at step 9" as their reason.

**How far the afters go.** The "Drafted after" of a body is the family's rewrite applied by a throwaway program,
which ran from the scratchpad and is not committed. It is not compiled and not run through the model prover. Five
drafts still read a sentinel in part, and thirteen bodies have no draft, because they read the field as a number or a
text and need a hand rewrite. Each body says which. Two risks come before any approval is applied:

- **The prover.** It reads `.guards` on a state's own union, as the lock's bodies already do (`State.guards.Imported`).
  Whether it reads a union nested in a state's field (`ActStanding` in `standing`) is not known. Order 6 found that it
  cannot read `Schema.is` of a pattern, and that an array in a state makes its proofs "short lists only". So a family
  approved is applied first on a branch, and the prove tests decide. A family the prover cannot read comes back to
  Benjamin, not into the lock.
- **`LevelState` is not written.** Family B names a union that does not exist yet; `noLevel` and `letGo` are
  constants today. A, C and D name unions order 5 landed (`ActStanding`, `BelowState`) or an `Option` with a getter.

**The recommendation.** Approve A, C and D, the families whose union already exists and is tested. Approve B with
`LevelState` written first. E, F and G are small, each to one command or one state. Keep H as it is, with its
reason below.

## The families

### A. An act in force or undone: `undoneAt` 0

Census lines: catalog-domain 38, 43, 61, 102, 115, 119, 125. Bodies: 9.

The group state and the decision step keep `standing: ActStanding` (`InForce` or `Undone { at }`, order 5, `values/ActStanding.value.ts`) in place of `undoneAt: Change`. A body tests `ActStanding.guards.inForce(x.standing)` where it compared `x.undoneAt === 0`, and reads `x.standing.at` behind `ActStanding.guards.undone` where it read the number.

### B. What lies under a decision: `under.change` 0, -1 or a level

Census lines: catalog-domain 117, 126, 161. Bodies: 12.

A proposed `LevelState` union (`NoLevel`, `LetGo`, `Kept { change, by, flags, madeOn, step }`, a `LiteralKit` closed with `S.toTaggedUnion("kind")`) in place of `Level` with its 0 and -1. It is not written yet: `noLevel` and `letGo` are constants today. A body tests `LevelState.guards.none(x.under)` for `=== 0` and `LevelState.guards.letGo(x.under)` for `=== -1`, and reads `x.under.change` behind `LevelState.guards.kept`.

### C. What lies below: `below` as "", `CUT` or a seal

Census lines: catalog-domain 16, 101, 160, 162. Bodies: 4.

The row keeps `below: BelowState` (`NothingBelow`, `CutBelow`, `SealedBelow { seal }`, order 5, `values/Below.value.ts`), read from and written to the stored text by `BelowStateFromText`. A body tests `BelowState.guards.cut(x.below)` for `=== CUT`, and builds the case it expects (`CutBelow.make({})`, `SealedBelow.make({ seal: seal(...) })`) where it built the text. `belowSize` stays a number.

### D. Which decision a row holds: `holds` 0

Census lines: catalog-domain 17, 21, 39, 41, 118. Bodies: 2.

An `ActCounted` event and a `DraftFact.Own` keep `holds: S.Option(Change)`, with the stored 0 read as none by a getter as `optionalPart` does for a part. A body compares `O.contains(e.holds, x.change)` where it compared `e.holds === x.change`.

### E. An act that changes nothing: `covered` and `asItReads`

Census lines: catalog-domain 121. Bodies: 15.

The command keeps `coverage: NotCovered | Covered { asItReads }` in place of two booleans. `changesNothing` becomes `Coverage.guards.covered(c.coverage) && c.coverage.asItReads`; the bodies that call it read the same, so only the helper changes, and the prover reads the helper as written.

### F. What a screen saw: `saw`, `sawUndone` and `undone` 0

Census lines: catalog-domain 122, 138. Bodies: 7.

The command keeps `saw` and `sawUndone` as `S.Option(Change)`, and the row keeps `undone: S.Option(Undone)` in place of the empty `Undone`. A body compares `O.getEquivalence(Change.equals)(command.sawUndone, O.map(before.row.undone, (u) => u.change))`, or the prover`s equal on the two Options, where it compared two numbers.

### G. No decision and no group yet: `flags` "{}" and `lastGroup` 0

Census lines: catalog-domain 123. Bodies: 11.

The command keeps `act: Decision { flags } | Nothing` in place of the `{}` text, and the import keeps `lastGroup: S.Option(Change)`. A body compares `O.contains(before.life.lastGroup, command.sawGroup)` where it compared the numbers.

### H. Stored texts read at use: plan, columns, rows, patch

Census lines: catalog-domain 15, 18, 19, 37, 77, 116. Bodies: 6.

The events and facts would type their text fields (`ConfirmId` for `plan`, `S.fromJsonString(FieldColumns)` for `columns`, `GroupRows` and `GroupPatches`). These bodies compare the same field on two sides (`after.rows === before.rows`). Typed as arrays in the state, they would make the prover`s proofs "short lists only" and fail the prove tests: order 6 met exactly this with the plan history. So the proposal for this family is to keep the texts in the state and the bodies as they are, and type the fields only where an event or a fact is read outside the model. If you agree, these bodies do not change.

## The bodies

### `Import.APlanDoesWhatWasShown` (transition; H)

Before:

```ts
({ before, after, command }) =>
        !ImportCommand.guards.ConfirmImport(command) ||
        !ImportState.guards.Open(before) ||
        !ImportState.guards.Imported(after) ||
        command.plan === command.shown
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Import.AMatchIsMadeOnTheLastOne` (transition; F)

Before:

```ts
({ before, after, command }) =>
        !ImportCommand.guards.MatchColumn(command) ||
        !ImportState.guards.Open(before) ||
        !ImportState.guards.Open(after) ||
        command.saw === before.matching
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Import.AMatchHoldsTheColumnsItSays` (transition; H)

Before:

```ts
({ before, after, command }) =>
        !ImportCommand.guards.MatchColumn(command) ||
        !ImportState.guards.Open(before) ||
        !ImportState.guards.Open(after) ||
        after.columns === command.columns
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Row.TheSizeOfFlagsIsTrue` (invariant; G)

Before:

```ts
(s: State): boolean =>
  !State.guards.Decided(s) || s.under.flagsSize === s.under.flags.length
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Row.ARowIsUndecidedOnlyWhenNothingWasUnder` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before) || !RowState.guards.Undecided(after) || before.under.change === 0
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before) || !RowState.guards.Undecided(after) || LevelState.guards.none(before.under)
```

### `Group.AGroupKeepsItsRows` (transition; H)

Before:

```ts
({ before, after }) =>
        !GroupState.guards.Decided(before) || !GroupState.guards.Decided(after) || after.rows === before.rows
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Group.AGroupKeepsItsPatch` (transition; H)

Before:

```ts
({ before, after }) =>
        !GroupState.guards.Decided(before) || !GroupState.guards.Decided(after) || after.patch === before.patch
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `Group.AGroupTakenBackStaysTakenBack` (transition; A)

Before:

```ts
({ before, after }) =>
        !GroupState.guards.Decided(before) ||
        !GroupState.guards.Decided(after) ||
        before.undoneAt === 0 ||
        after.undoneAt === before.undoneAt
```

Drafted after:

```ts
({ before, after }) =>
        !GroupState.guards.Decided(before) ||
        !GroupState.guards.Decided(after) ||
        ActStanding.guards.inForce(before.standing) ||
        after.undoneAt === before.undoneAt
```

The draft still reads `undoneAt`: that part is rewritten by hand under its family's rule.

### `DecideRow.ARowsActSawTheLastGroupAct` (transition; G)

Before:

```ts
({ before, command }) =>
        ImportState.guards.Open(before.life) && command.sawGroup === before.life.lastGroup
```

Drafted after:

```ts
({ before, command }) =>
        ImportState.guards.Open(before.life) && O.contains(before.life.lastGroup, command.sawGroup)
```

### `DecideRow.AnActThatChangesNothingLeavesTheImport` (transition; E)

Before:

```ts
({ before, after, command }) =>
        !changesNothing({ row: before.row, command }) ||
        !ImportState.guards.Open(before.life) ||
        !ImportState.guards.Open(after.life) ||
        after.life.changes === before.life.changes
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AnActThatChangesNothingLeavesTheRow` (transition; E)

Before:

```ts
({ before, after, command }) =>
        !changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(before.row) ||
        !RowState.guards.Decided(after.row) ||
        after.row.change === before.row.change
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AnyOtherActIsRecorded` (transition; E)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) || RowState.guards.Decided(after.row)
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.WithItsText` (transition; E, G)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.flags === command.flags
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.OnItsMatching` (transition; E)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.madeOn === command.madeOn
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.UnderItsStep` (transition; E)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.step === command.step
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AsItsSenders` (transition; E)

Before:

```ts
Effect.fn("Deciding.AsItsSenders")(function* ({ before, after, command }) {
        if (changesNothing({ row: before.row, command }) || !RowState.guards.Decided(after.row)) return true
        const actor = yield* CurrentActor
        return after.row.by === actor.memberId
      })
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AndGetsTheNextNumber` (transition; E)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) ||
        !ImportState.guards.Open(before.life) ||
        !ImportState.guards.Open(after.life) ||
        after.life.changes === before.life.changes + 1
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.OnTheRowToo` (transition; E)

Before:

```ts
({ before, after, command }) =>
        changesNothing({ row: before.row, command }) ||
        !ImportState.guards.Open(after.life) ||
        !RowState.guards.Decided(after.row) ||
        after.row.change === after.life.changes
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.TheImportsEventSaysWhichDecisionTheRowHolds` (transition; D)

Before:

```ts
({ after, events }) =>
        A.every(
          events,
          (e) =>
            !ImportEvent.guards.ActCounted(e) || !RowState.guards.Decided(after.row) || e.holds === after.row.change
        )
```

Drafted after:

```ts
({ after, events }) =>
        A.every(
          events,
          (e) =>
            !ImportEvent.guards.ActCounted(e) || !RowState.guards.Decided(after.row) || O.contains(e.holds, after.row.change)
        )
```

### `DecideRow.TheImportsEventSaysItsText` (transition; G)

Before:

```ts
({ after, events }) =>
        A.every(
          events,
          (e) => !ImportEvent.guards.ActCounted(e) || !RowState.guards.Decided(after.row) || e.flags === after.row.flags
        )
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AnActKeepsWhichDecisionItReplaces` (transition; B, E)

Before:

```ts
({ before, after, command }) =>
        !RowState.guards.Decided(before.row) ||
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.under.change === before.row.change
```

After: no draft. It reads `under.change` as written, so it is rewritten by hand under its family's rule.

### `DecideRow.AndWhose` (transition; E)

Before:

```ts
({ before, after, command }) =>
        !RowState.guards.Decided(before.row) ||
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.under.by === before.row.by
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AndItsText` (transition; E, G)

Before:

```ts
({ before, after, command }) =>
        !RowState.guards.Decided(before.row) ||
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.under.flags === before.row.flags
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AndItsMatching` (transition; E)

Before:

```ts
({ before, after, command }) =>
        !RowState.guards.Decided(before.row) ||
        changesNothing({ row: before.row, command }) ||
        !RowState.guards.Decided(after.row) ||
        after.row.under.madeOn === before.row.madeOn
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.AndWhatWasBelowStaysBelow` (transition; B, C, E)

Before:

```ts
({ before, after, command }) =>
  !RowState.guards.Decided(before.row)
  || changesNothing({ row: before.row, command })
  || !RowState.guards.Decided(after.row)
  || after.row.below
    === (before.row.under.change === 0
      ? ""
      : before.row.belowSize > MOST_BELOW
        ? CUT
        : seal({ level: before.row.under, below: before.row.below }))
```

Drafted after:

```ts
({ before, after, command }) =>
  !RowState.guards.Decided(before.row)
  || changesNothing({ row: before.row, command })
  || !RowState.guards.Decided(after.row)
  || after.row.below
    === (LevelState.guards.none(before.row.under)
      ? ""
      : before.row.belowSize > MOST_BELOW
        ? CUT
        : seal({ level: before.row.under, below: before.row.below }))
```

The draft still reads `seal`: that part is rewritten by hand under its family's rule.

### `UndoRowStep.ARowsUndoSawTheLastGroupAct` (transition; G)

Before:

```ts
({ before, command }) =>
        ImportState.guards.Open(before.life) && command.sawGroup === before.life.lastGroup
```

Drafted after:

```ts
({ before, command }) =>
        ImportState.guards.Open(before.life) && O.contains(before.life.lastGroup, command.sawGroup)
```

### `UndoRowStep.AnUndoLeavesADecisionWhenOneWasUnder` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) || before.row.under.change === 0 || RowState.guards.Decided(after.row)
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) || LevelState.guards.none(before.row.under) || RowState.guards.Decided(after.row)
```

### `UndoRowStep.AndNoneWhenNoneWas` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) || before.row.under.change !== 0 || RowState.guards.Undecided(after.row)
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) || !LevelState.guards.none(before.row.under) || RowState.guards.Undecided(after.row)
```

### `UndoRowStep.AnUndoPutsBackTheDecisionThatWasThere` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        before.row.under.change === 0 ||
        !RowState.guards.Decided(after.row) ||
        after.row.change === before.row.under.change
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        LevelState.guards.none(before.row.under) ||
        !RowState.guards.Decided(after.row) ||
        after.row.change === before.row.under.change
```

The draft still reads `under.change`: that part is rewritten by hand under its family's rule.

### `UndoRowStep.AsTheirsWhoMadeIt` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        before.row.under.change === 0 ||
        !RowState.guards.Decided(after.row) ||
        after.row.by === before.row.under.by
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        LevelState.guards.none(before.row.under) ||
        !RowState.guards.Decided(after.row) ||
        after.row.by === before.row.under.by
```

### `UndoRowStep.WithItsTextAsItWas` (transition; B, G)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        before.row.under.change === 0 ||
        !RowState.guards.Decided(after.row) ||
        after.row.flags === before.row.under.flags
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        LevelState.guards.none(before.row.under) ||
        !RowState.guards.Decided(after.row) ||
        after.row.flags === before.row.under.flags
```

### `UndoRowStep.OnItsMatchingAsItWas` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        before.row.under.change === 0 ||
        !RowState.guards.Decided(after.row) ||
        after.row.madeOn === before.row.under.madeOn
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        LevelState.guards.none(before.row.under) ||
        !RowState.guards.Decided(after.row) ||
        after.row.madeOn === before.row.under.madeOn
```

### `UndoRowStep.UnderItsStepAsItWas` (transition; B)

Before:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        before.row.under.change === 0 ||
        !RowState.guards.Decided(after.row) ||
        after.row.step === before.row.under.step
```

Drafted after:

```ts
({ before, after }) =>
        !RowState.guards.Decided(before.row) ||
        LevelState.guards.none(before.row.under) ||
        !RowState.guards.Decided(after.row) ||
        after.row.step === before.row.under.step
```

### `UndoRowStep.NothingIsBelowWhatWasTheLastKept` (transition; C)

Before:

```ts
({ before, after }) =>
  !RowState.guards.Decided(before.row) ||
  !RowState.guards.Decided(after.row) ||
  (Str.isNonEmpty(before.row.below) && before.row.below !== CUT) ||
  Str.isEmpty(after.row.below)
```

Drafted after:

```ts
({ before, after }) =>
  !RowState.guards.Decided(before.row) ||
  !RowState.guards.Decided(after.row) ||
  (Str.isNonEmpty(before.row.below) && !BelowState.guards.cut(before.row.below)) ||
  Str.isEmpty(after.row.below)
```

The draft still reads `below` as text: that part is rewritten by hand under its family's rule.

### `UndoRowStep.WhatLiesUnderIsWhatWasRecorded` (transition; B, C)

Before:

```ts
({ before, after }) =>
  !RowState.guards.Decided(before.row) ||
  before.row.under.change === 0 ||
  !RowState.guards.Decided(after.row) ||
  (Str.isEmpty(before.row.below)
    ? after.row.under.change === 0
    : before.row.below === CUT
      ? after.row.under.change === -1
      : seal({ level: after.row.under, below: after.row.below }) === before.row.below)
```

Drafted after:

```ts
({ before, after }) =>
  !RowState.guards.Decided(before.row) ||
  LevelState.guards.none(before.row.under) ||
  !RowState.guards.Decided(after.row) ||
  (Str.isEmpty(before.row.below)
    ? LevelState.guards.none(after.row.under)
    : BelowState.guards.cut(before.row.below)
      ? LevelState.guards.letGo(after.row.under)
      : seal({ level: after.row.under, below: after.row.below }) === before.row.below)
```

The draft still reads `below` as text, `seal`: that part is rewritten by hand under its family's rule.

### `UndoRowStep.TheImportsEventSaysWhichDecisionTheRowHolds` (transition; D)

Before:

```ts
({ after, events }) =>
        A.every(
          events,
          (e) =>
            !ImportEvent.guards.ActCounted(e) || e.holds === (RowState.guards.Decided(after.row) ? after.row.change : 0)
        )
```

After: no draft. It reads `holds` as written, so it is rewritten by hand under its family's rule.

### `UndoRowStep.TheImportsEventSaysItsText` (transition; G)

Before:

```ts
({ after, events }) =>
        A.every(
          events,
          (e) => !ImportEvent.guards.ActCounted(e) || !RowState.guards.Decided(after.row) || e.flags === after.row.flags
        )
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideGroup.WithEveryRowItNames` (transition; H)

Before:

```ts
({ after, command }) =>
        !GroupState.guards.Decided(after.group) || after.group.rows === command.rows
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideGroup.WithWhatItDoes` (transition; H)

Before:

```ts
({ after, command }) =>
        !GroupState.guards.Decided(after.group) || after.group.patch === command.patch
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideGroup.InForce` (transition; A)

Before:

```ts
({ after }) => !GroupState.guards.Decided(after.group) || after.group.undoneAt === 0
```

Drafted after:

```ts
({ after }) => !GroupState.guards.Decided(after.group) || ActStanding.guards.inForce(after.group.standing)
```

### `DecideGroup.TheImportHoldsItAsItsLastGroupAct` (transition; G)

Before:

```ts
({ after }) =>
        !ImportState.guards.Open(after.life) || after.life.lastGroup === after.life.changes
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `UndoGroup.AGroupIsTakenBackOnce` (transition; A)

Before:

```ts
({ before }) => GroupState.guards.Decided(before.group) && before.group.undoneAt === 0
```

Drafted after:

```ts
({ before }) => GroupState.guards.Decided(before.group) && ActStanding.guards.inForce(before.group.standing)
```

### `UndoGroup.AndTheGroupSaysWhen` (transition; A)

Before:

```ts
({ after }) =>
        !ImportState.guards.Open(after.life) ||
        !GroupState.guards.Decided(after.group) ||
        after.group.undoneAt === after.life.changes
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `UndoGroup.TheImportHoldsItAsItsLastGroupAct` (transition; G)

Before:

```ts
({ after }) =>
        !ImportState.guards.Open(after.life) || after.life.lastGroup === after.life.changes
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `UndoGroup.NobodyUndoesAnotherPersonsGroup` (transition; A)

Before:

```ts
Effect.fn("UndoingGroup.NobodyUndoesAnotherPersonsGroup")(function* ({
        before,
        after
      }) {
        if (
          !GroupState.guards.Decided(before.group) ||
          !GroupState.guards.Decided(after.group) ||
          after.group.undoneAt === before.group.undoneAt
        ) {
          return true
        }
        const actor = yield* CurrentActor
        return actor.memberId === before.group.by
      })
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `Catalog.NoRowAndGroupHoldTheSameChange` (model invariant; A)

Before:

```ts
(all) =>
        everyHeld(all.Row, RowState.guards.Decided, (row) =>
          everyHeld(
            all.Group,
            GroupState.guards.Decided,
            (group) => row.importId !== group.importId || (row.change !== group.change && row.change !== group.undoneAt)
          )
        )
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `Catalog.AGroupsChangeIsOneItsImportGave` (model invariant; A)

Before:

```ts
(all) =>
        everyGroupOfItsImport(
          all,
          (group, life) => group.change >= 1 && group.change <= life.changes && group.undoneAt <= life.changes
        )
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `Catalog.AGroupsUndoComesAfterIt` (model invariant; A)

Before:

```ts
(all) =>
        everyHeld(
          all.Group,
          GroupState.guards.Decided,
          (group) => GroupState.inForce(group) || group.undoneAt > group.change
        )
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `Catalog.NoGroupActIsLaterThanTheImportsLast` (model invariant; A, G)

Before:

```ts
(all) =>
        everyGroupOfItsImport(all, (group, life) => group.change <= life.lastGroup && group.undoneAt <= life.lastGroup)
```

After: no draft. It reads `undoneAt` as written, so it is rewritten by hand under its family's rule.

### `UndoRowStep.TheRowKeepsWhichChangeWasTakenBack` (transition; F)

Before:

```ts
({ after, command }) =>
        !RowState.guards.Untouched(after.row) && after.row.undone.change === command.undo
```

After: no draft. It reads `undone` / `sawUndone` as written, so it is rewritten by hand under its family's rule.

### `UndoRowStep.AndTheStepItWasPressedIn` (transition; F)

Before:

```ts
({ after, command }) =>
        !RowState.guards.Untouched(after.row) && after.row.undone.step === command.step
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `UndoRowStep.AndWhoPressed` (transition; F)

Before:

```ts
Effect.fn("Undoing.AndWhoPressed")(function* ({ after }) {
        if (RowState.guards.Untouched(after.row)) return false
        const actor = yield* CurrentActor
        return after.row.undone.by === actor.memberId
      })
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `DecideRow.ADecisionIsMadeOnAScreenThatHasTheRowsLastUndo` (transition; F)

Before:

```ts
({ before, command }) =>
        command.sawUndone === before.row.undone.change
```

After: no draft. It reads `undone` / `sawUndone` as written, so it is rewritten by hand under its family's rule.

### `UndoRowStep.ARowsUndoSaysNoLaterGroupCoversIt` (transition; E)

Before:

```ts
({ command }) => !command.covered
```

After: the same text. It holds no sentinel of its own; it reads its field through the new type, or its family keeps the field as it is.

### `UndoRowStep.AnUndoStopsWhereTheHistoryWasLetGo` (transition; B)

Before:

```ts
({ before }) =>
        !RowState.guards.Decided(before.row) || before.row.under.change !== -1
```

Drafted after:

```ts
({ before }) =>
        !RowState.guards.Decided(before.row) || !LevelState.guards.letGo(before.row.under)
```

### `UndoRowStep.AnUndoIsMadeOnAScreenThatHasTheRowsLastUndo` (transition; F)

Before:

```ts
({ before, command }) =>
        command.sawUndone === before.row.undone.change
```

After: no draft. It reads `undone` / `sawUndone` as written, so it is rewritten by hand under its family's rule.

### `Catalog.ARowsChangeIsOneItsImportGave` (model invariant; F)

Before:

```ts
(all) =>
        everyRowOfItsImport(
          all,
          (row, life) =>
            row.undone.change >= 0 &&
            row.undone.change <= life.changes &&
            (!RowState.guards.Decided(row) || (row.change >= 1 && row.change <= life.changes))
        )
```

After: no draft. It reads `undone` / `sawUndone` as written, so it is rewritten by hand under its family's rule.

### `Row.ARowKeepsTheSizeOfBelow` (transition; C)

Before:

```ts
({ after }) =>
  !RowState.guards.Decided(after) || after.belowSize === after.below.length
```

After: no draft. It reads `below` as text as written, so it is rewritten by hand under its family's rule.

