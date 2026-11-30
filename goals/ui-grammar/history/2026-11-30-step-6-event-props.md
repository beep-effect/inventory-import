---
type: History
title: "Step 6, event-props: a prop named on<X> is a function, never an atom"
description: What the event-props law reads and leaves out, how it decides what a prop is and which types pass, its ledger by package with real examples, what was proven by breaking it, and what was not checked.
from: goals/ui-grammar
---

# The event-props law, 2026-11-30

The rule is Benjamin's of 2026-11-29
([four smaller conventions join the ui-grammar goal](../../../explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md)):
"a prop named `on<X>` is always a function; a prop that takes an atom is named for the atom". The law is
`bun run event-props:check` (`bun run beep laws event-props`), in its own `Laws/EventProps.check.ts`, as the
critic of the design asked, with its reading in `Laws/internal/eventPropsCode.ts`. The renames themselves are step
10's.

## What it reads

- **Which files**: the source of every UI package as `Laws/internal/uiPackages.ts` names them: a package's `src/`, an
  app's `src/web/`. Tests (`isTest`), the kit's vendored folders and `.d.ts` files are left out. On this branch that
  is 215 files.
- **What a prop is**: a property signature named `on` and a capital letter in
  - a type alias or an interface at the top of a module whose name ends `Props`, in a `.ts` file too. This is how
    the review region's props are read: `ReviewRegionProps` is declared in `packages/review/src/internal/schema/props.ts`
    and handed on by `ReviewRegion.schema.ts`, not written at the component's parameter;
  - a component's first parameter's type, as the components' finder gives it (`depth: "any"`): an inline literal, the
    literals of an intersection or a union, and a type the file declares under any name, followed through its aliases.
- **Which types pass**: a function type, a type literal or an interface with a call signature, a union of functions
  with `undefined`, `null` or `void`, an alias the file declares (followed up to 8 steps), and `Props["onSave"]` into a
  type the file declares. A method signature (`onSave(): void`) is a function by its form and is not read.
  `Readonly<T>`, `NonNullable<T>`, `Partial<T>` and `Required<T>` are judged by their `T`, and a props literal inside
  `Readonly<…>`, `Partial<…>`, `Required<…>` or `PropsWithChildren<…>` (`React.` too) is read as the props.
- **Which are refused**: an atom of `effect/reactivity/Atom` (`Atom`, `Writable`, `AtomRuntime`, `AtomResultFn`), of
  `effect/reactivity/AtomRef` (`AtomRef`, `ReadonlyRef`, `Collection`) or `ScopedAtom` of
  `@effect/atom-react/ScopedAtom`, through the namespace the file imports or a name it picks out, with words that say
  to name the prop for the atom; and any other type that is not a function (a keyword, a literal, an array, a tuple,
  an object type, a `readonly` array, `ReadonlyArray<T>`, a global generic that is never called such as `Record`,
  `Promise` or `ReadonlyMap`, an interface with no call signature, a prop with no type). A name the file declares
  itself is its own type, never the global one.

## What it leaves out, and the choice made there

A type the law cannot follow passes: a name another file declares (`React.MouseEventHandler`, a handler alias
imported from a sibling), a type parameter, `typeof x`, a mapped or conditional type, a chain longer than 8 steps.
The brief left this to the code as it is. Read with the type checker for the design's census and again with this
law's own reading, the UI packages' source holds 32 props named `on<X>` inside props types: 30 functions, all written
in their own file (function types, `fn | undefined` unions, one `CellFormProps["onSave"]` in the same file), and the
2 atoms. None has an imported type, so passing what cannot be followed lets nothing through today, while refusing it
would ask a later file to write out a function type that an imported handler type already states. A test pins this
choice (`passes a type the file does not declare`).

Not props, and not read: a state's fields (`Draft.onScreen`), the review region's atom family input (`RegionInput`'s
`onState` and `onAct` in `ReviewRegion.atoms.ts:119` and `:123`: step 10 renames them by hand with the props, since
the law does not see them and nothing holds them once `props.ts` leaves the ledger), TanStack Form's `errorMap`
(`onSubmit`, `onServer`), object literals (`O.match(x, { onNone, onSome })`, `onHand` data), names that only start
with `on` (`onboarding`, `online`), and the vendored kit's props.

## The finder

The components' finder (`Laws/internal/uiComponentsCode.ts`) gave a component's props type as text only. It now
also hands the type's node, so the law reads the members from the same tree; nothing it found before changed, and
every one of its tests passes as it was. The lines changed, for the props-types lane that edits the same file:

- `Declared` gained `propsNode: O.Option<Node>` beside `props`.
- `propsOf` was split in two: `propsNodeOf` gives the node (the same code that was in `propsOf`), and `propsOf` makes
  `PropsType` from it as before.
- The three places that build a `Declared` (the `const`, the `memo`/`forwardRef` and the `function` cases) each
  gained one line, `propsNode: propsNodeOf(…)`.
- `uiComponentsOf`'s body became `uiComponentsWithPropsOf`, exported, which returns each `UiComponent` with its
  `propsNode`; `uiComponentsOf` keeps its name and signature and maps that to the components.

What counts as a component (`isCapitalised`, `drawsJsx`, `wrapperOf`, `fromDeclarator`'s rules) was not touched.

The props-types lane edits the same file. Merged with it, its fourth builder of a `Declared` (the
`declared: "value"` case) and its rewritten wrapped case need the field too: `propsNode: O.none()` for the value case,
and `propsNodeOf(…)` with the same arguments as its `props` for the wrapped case. A keep-both alone does not
type-check.

## The ledger

Its first run on this branch found 2 props in 1 file, the design's census exactly:

| Package | Files | Props | Examples |
| --- | --- | --- | --- |
| `packages/review` | 1 | 2 | `src/internal/schema/props.ts:55` `onState: Atom.Writable<unknown, ReviewState>`; `src/internal/schema/props.ts:62` `onAct?: Atom.Writable<unknown, Act>` |

Every other UI package holds none, so no other package has the file. `packages/review/ledgers/event-props.json` is
`{ "packages/review/src/internal/schema/props.ts": 2 }`, keyed by the path from the root; it only falls, compared with
main's (`internal/ledger.ts`). Step 10 renames both props and takes the line off.

## What was proven

`packages/tooling/tool/cli/test/EventProps.test.ts` (22 tests), and the law's sentences in `test/Findings.test.ts`.
Each of these was broken once, seen to fail a test, and restored:

- `Writable` taken off the atom types: the `.ts` props test and the atom-types test fail.
- `boolean` no longer plainly a type that is not a function: the refusals test fails.
- `undefined` no longer let off in a union: the functions test fails.
- `Props["at"]` not followed: the refusals test fails (`onK: Shape["at"]`, a number).
- Types named `...Props` not read: the `.ts` props test fails.
- Every declared type read as props: the not-a-props-type test fails.
- A component's parameter not read: the inline-literal test fails.
- The dedupe dropped: the "once" test fails.
- An imported name refused: the cannot-follow test fails.
- `^on` without the capital letter: the name test fails.
- Tests, files outside `src/` and the vendored folders read: the which-files test fails, once each.
- The ledger's standing ignored: the gained-a-place and lowered tests fail.
- The finder's `forwardRef` props node lost: a finder test and the props-node test fail.
- After review: the never-called globals not refused, the `Readonly<T>` family not judged by its `T`, the file's own
  name not read before the global one, and the props wrappers (bare, then `React.`-qualified) not read: each fails
  the globals test or the wrappers test.

The real files: `props.ts` gives exactly `54 onState atom` and `61 onAct atom`, and the pilot passes:
`packages/catalog/web/src/Notices/` (every file), `PageHeader.component.tsx` and `Views.component.tsx`.

`bun run event-props:check` on this branch: OK, the ledger lists 1 file. With the ledger file moved away it fails
with the two lines at `props.ts:54` and `:61` (`:55` and `:62` once main's live review was merged in).

## Not checked

- The CI step that runs the ledgered laws again against the last passing push (`.github/workflows/ci.yml`, "The
  bans' ledgers against the last passing push") now names `//#event-props:check` too, as the waits law joined it when
  it came; the step itself was not run, since it runs only in CI.
- An interface that extends an atom type (`interface W extends Atom.Writable<number> {}`) is refused as not a
  function, with the words for any other type, not the atom's: the law does not read `extends`. None exists today.
- The law is not in `bun run beep hook idioms`, so an edit is not answered at once; `bun run check` runs it.
- A component whose props are a type another file declares under a name not ending `Props` is read only where that
  file declares it as `...Props`: none was found, and no test covers a two-file case.
