---
type: Goal
title: "Atoms"
description: The front end's state moves from React's hooks and TanStack Query onto effect/reactivity and @effect/atom-react, package by package, with useEffect gone from our code with no exception and TanStack Query gone from the repository at the end.
status: done
from: explorations/ideal-architecture
---

# Atoms

The design is [BRIEF-atoms.md](../../explorations/ideal-architecture/BRIEF-atoms.md), signed "The brief matches
(Recommended)"; its tables of hooks and effects are the specification. The decisions are A1 to A6 in
[DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md). Benjamin's rule, in his words: "Also no react hooks
where effect/reactivity + @effect/react-atom should can be used." and "useEffect banned with no exceptions." (the
package is `@effect/atom-react`).

## Objective

Every web package holds its state in atoms: server state in query atoms from one runtime, writes in function atoms with
reactivity keys, an optimistic write as `Atom.optimistic` with `Atom.optimisticFn`, the address in one atom over the
app's own `navigate` (A5), stored state in `Atom.kvs`. Our code calls no `useEffect`, `useLayoutEffect` or
`useInsertionEffect`, and none of `useState`, `useReducer`, `useMemo`, `useCallback`, `useContext`,
`useSyncExternalStore`, `useImperativeHandle` or a TanStack Query hook (A1). What stays: the hooks of
`@effect/atom-react`, `useRef` for a DOM node only, `useId`, `useDeferredValue`, `useTransition`. The review's state is
remodelled in the same pass as its move (A6).

## Non-goals

From the brief's No-gos: no change to what a person sees or to any rule, count or sentence; no server-side rendering, hydration or `AtomRpc`; no new state
library beside atoms. TanStack Table, TanStack Virtual and react-hook-form stay (A4).

The brief's no-go "no edit to the vendored kit" ended on 2026-11-22 (decision "atoms A1, the kit too"): the kit
(`packages/foundation/ui-system/ui/src/components`, `packages/foundation/ui-system/ui/src/hooks`) moves to atoms under the same rule as our code, the data
table first. A changed file is no longer as published: it is marked as changed here, and a later update of it from
its registry is merged by hand. PLAN.md, "The kit on atoms", has the batches.

## Constraints

- Order (A3): `client`, `access-web`, the app's shell, `ui`'s own pieces, `catalog-web`, then `review`. The app works
  after every commit.
- `effect` and `@effect/atom-react` are pinned to one exact version together (4.1.4): every reactivity export is
  marked unstable.
- Every API atom keeps its failures typed; a defect is not a sentence for a person.
- The strict ceilings only fall; their sum stays at most 657.
- The schema rules ([schema-first.md](../../docs/standards/schema-first.md)) and the Effect imports
  ([effect-imports.md](../../docs/standards/effect-imports.md)) bind every file touched.

## Acceptance

- [x] The lint (`.oxlintrc.atoms.jsonc`) refuses the effect hooks and the state hooks in our code, held by
  `bun run check`, on in every package by the end.
- [x] `git grep "@tanstack/react-query"` finds nothing (A2), and the lint refuses it.
- [x] Tests of the three rebuilds: the previous page's rows stay while the next loads; two edits in flight end with the
  newer value and one refresh; undo and redo on the region's atom.
- [x] The existing tests pass, moved to a registry.
- [x] After each package: `bun run check:full` and a browser pass on a fresh database (PLAN, "Proof").
- [x] At the end, on a fresh database: `items_messy.csv` through Confirm with the three numbers read (200 rows, 155
  imported, 155 stored); undo, redo and a refresh mid-review; the Items table paged, sorted, searched, an edit with a
  failed save rolled back; the assistant; a take-back; People; Activity; sign-in and sign-out; phone width; dark theme;
  a 50,000-row file scrolled in the review region; the console read for errors.
- [x] `Action` is a `Data.taggedEnum` with an exhaustive `$match` in `act`; `Outcome`, `UndoStep` and `RowDecision` use
  `Option` for absence, no `except?:` arrays, `revert.how` a named literal domain (A6).
- [x] The hook count of the brief's inventory, before and after, in PLAN.

Checked item by item on 2026-11-29 at `d037dbbe` (the close, PLAN "The kit's close"):

1. The lint: `apps/inventory`, `access-web`, `catalog-web` and `review` extend `.oxlintrc.atoms.jsonc`, and the kit's
   two folders are read whole by `packages/foundation/ui-system/ui/.oxlintrc.kit.json`; `bun run check` holds both.
2. `git grep "@tanstack/react-query"` finds only the atoms lint's own refusal of it; no package declares it.
3. The rebuilds' tests: `Paging.atoms.test.ts` ("keeps the previous page's rows, waiting, until the next page has
   come"), `Optimistic.atoms.test.ts` ("shows both at once and ends with both, read again once"),
   `ReviewRegion.atoms.test.ts` ("undoes and brings back a decision on the caller's atom ...").
4. The tests drive atoms through a registry (38 test files), none names `QueryClient`, `react-query` or `renderHook`,
   and `bun run check:full` passes, 138 of 138.
5. Each step's `check:full` and screen pass are in PLAN, "Proof", and the kit's batches in their entries.
6. The end pass: `docs/qa/QA.md`, "the atoms goal's last pass" (200 rows, 155 imported, 155 stored, and the rest of
   the list). The two findings there that come from `main` are left for Benjamin.
7. `Action` is a tagged union read with one exhaustive `Action.match` in `act`. It is the schema's form
   (`ActionType.toTaggedUnion("type")`), not `Data.taggedEnum`: "no `switch`" (2026-11-20) allows either, and the
   schema form came with the dependency update of that day (`476d1794`). `Outcome.focus`, `UndoStep.before` and
   `UndoStep.focus` are `Option`s; no `except?:` is left; `revert.how` is the literal domain `"undo" | "reject"`.
8. The hook count: PLAN, "The hook count", the last line "After step 11 (the kit)".

## Decisions

[DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md): "client state, reversed", "atoms A1" to "atoms A5",
"atoms brief" and "atoms A6".

Opened from [BRIEF-atoms.md](../../explorations/ideal-architecture/BRIEF-atoms.md), after infra.
