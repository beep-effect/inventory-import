---
type: History
title: "Step 6, atom-builds: what the law reads, its first ledger, and what was proven"
description: The law of where an atom is built and where Atom.family may be called, built as its syntax half in step 6, what it reads in the UI packages' source and what it cannot see, its first run's 145 places in 34 files by package, the tests proven by breaking what each guards, and what was not checked.
from: goals/ui-grammar
---

# atom-builds, 2026-11-30

The law of [atoms built only in an atoms file](../../../explorations/module-taxonomy/decisions/2026-11-29-atoms-are-built-only-in-an-atoms-file.md),
as [refined after the dry run](../../../explorations/module-taxonomy/decisions/2026-11-29-the-atoms-rule-refined-after-the-dry-run.md),
with [perKey as the one key](../../../explorations/module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-an-atom.md),
[source, not tests](../../../explorations/module-taxonomy/decisions/2026-11-30-the-atoms-law-reads-source-not-tests.md) and
[a runtime file's free-named registry functions](../../../explorations/module-taxonomy/decisions/2026-11-30-a-modules-runtime-file-holds-free-named-registry-functions.md):
`bun run atom-builds:check`, `bun run beep laws atom-builds`, in
`packages/tooling/tool/cli/src/commands/Laws/AtomBuilds.check.ts` with its reading in
`Laws/internal/atomBuildsCode.ts`. It is the syntax half the brief asked for: no import resolution through the
packages' exports and no type checker.

## What it reads

The source of every UI package as `Laws/internal/uiPackages.ts` names them (a package's `src/`, an app's `src/web/`),
not a test (Benjamin's ruling: the 49 builds in 20 test files stay and are not counted), not a declaration, not the
kit's vendored folders. Two rules:

- An atom is built only in a file whose ending is `atoms` or `runtime` (`endingOf`, so `X.atoms.tsx` counts). A build
  anywhere else (a screen, a component, a hook, a `.state.ts`, a `.form.ts`, a `.rules.ts`, a library file with no
  ending, a file under `internal/`) is a place, at module level or inside a component's body, which builds at draw
  time, a default value of a parameter or a destructured binding included (`({ open = Atom.make(false) }) => …`).
  A `.runtime.ts` may hold any build: the decisions put factories of atom kits and registry functions there.
- `Atom.family` is called only in the package whose source exports `perKey`. Elsewhere every `Atom.family` is a place,
  in an atoms or a runtime file too, nested or not. Outside those files a build that is or holds `Atom.family` is one
  place with both faults (`family-outside`), and names the `Atom.family` it holds, the call that keys an atom.

What a build is was read from the installed source (effect 4.1.7, `src/reactivity/Atom.ts`, `AtomRef.ts`,
`AtomHttpApi.ts`, `AtomRpc.ts`; `@effect/atom-react/src/ScopedAtom.ts` and its root, which re-exports it): every export
of `Atom` that answers a new atom, a runtime or a runtime factory (`make`, `readable`, `writable`, `fn`, `fnSync`,
`pull`, `family`, `subscriptionRef`, `kvs`, `searchParam`, `context`, `runtime`, and the combinators `transform`, `map`,
`mapResult`, `debounce`, `withRefresh`, `swr`, `optimistic`, `optimisticFn`, `makeRefreshOnSignal`,
`refreshOnWindowFocus`, `withFallback`, `keepAlive`, `autoDispose`, `setLazy`, `setIdleTTL`, `withEquality`,
`withLabel`, `withReactivity`, `serializable`, `withServerValue`, `withServerValueInitial`); `AtomRef.make` and
`AtomRef.collection`; `ScopedAtom.make`; `AtomHttpApi.Service` and `AtomRpc.Service`. `initialValue` only pairs an atom
with a value and is no build. A runtime's `atom`, `fn`, `pull` and `subscriptionRef` count on a name imported from a
`.runtime` module (`./Catalog.runtime.ts`, `@/lib/Api.runtime`) or bound in the file to `Atom.runtime(…)`, to a
`.pipe(…)` ending in `Atom.runtime`, or to a factory made by `Atom.context(…)`. A builder handed on as a value counts
(`[1, 2].map(Atom.make)` builds when called); one read as the object of a member (`Atom.runtime.addGlobalLayer`) does
not. One outermost build is one place: `perKey(k => Atom.make(k))`, `Atom.make(0).pipe(Atom.keepAlive)`,
`held.pipe(Atom.keepAlive, Atom.setLazy(false))` and `Atom.fn<A>()(f)` are one each.

`perKey`'s package is found from the code, not written in the law, so step 7 needs no edit: git finds the files that
write `const perKey` or `function perKey`, each in a workspace's `src/` and not a test is parsed, and the package of the
one that exports `perKey` is the home. On this branch that is `packages/client/` (`Api.atoms.ts`). No such package, or
two, refuses the run with a sentence that says so.

## What it cannot see

The type-checker half, left for a follow-up; each passes as no place:

- a helper of another file that builds for its caller: `perKey` itself (its argument is read, so `perKey(k =>
  Atom.make(k))` is caught by its `Atom.make`), `ofMember`, `answerOf`, `optimisticWrite`, a kit's `query`, `write`,
  `command` and `queried` (`catalogApi.query(…)` from `makeApiAtoms`);
- a builder reached through a re-export, or bound to a local name (`const make = Atom.make`): none in the UI source
  today (rg);
- a runtime known only by its type: a parameter, a value of a file that is not a `.runtime` module
  (`keptRuntime`, from `packages/review/src/internal/keptStore.ts`, is handed to `Atom.kvs` as an option today and
  never asked for `.atom`), a namespace import of a runtime file.

Counted with a throwaway parse outside the repository: 17 calls of house builders in 10 non-atoms source files hold no
build the law can see, for example `packages/access/web/src/AuditEvents.screen.tsx:94` `accessApi.query(…)` and `:99`
`answerOf(auditEvents)`, `packages/catalog/web/src/ItemsPage.screen.tsx:537` `catalogApi.query(…)`,
`apps/inventory/src/web/pages/ActivityPage.screen.tsx:33` `ofMember(…)`, `packages/access/web/src/AddPerson.form.ts:98`
and `:104`, three `perKey` calls in `ReviewStep.screen.tsx` whose bodies call a function of the file. That is the size
of the gap: about 17 places, beside the 145 the law sees. The design's "about 158" counted these through the
checker and the hand.

The lines the design names as calls that build nothing all pass (each is a test): `rootRegistry({…})`,
`lazyScreen(…)`, `catalogForms.make({…})` in a form file, `AtomRegistry.make()`, `Effect.fn`, `vi.fn`,
`Atom.Reset` handed to a setter, `Atom.batch`, `Atom.get`, `useAtomValue(rowsOf(id))`, `Atom.Atom<A>` in props, a type
import (a name it binds builds nothing even where the type-check would refuse its use), and `Atom.make` in a comment or
a string.

No helper was shared with `atomNamesCode.ts` or `eventPropsCode.ts`: each reads the atom modules' imports for its own
question (the event-props law reads type imports on purpose, the atom-names law refuses them, and this law reads more
modules and the runtimes), and one function for all three would change what one of them finds. Neither file changed.
`uiComponentsCode.ts` is not used.

## The ledger, by package

The first run found 145 places in 34 files: 130 builds outside an atoms or a runtime file, 10 `Atom.family` in atoms
files outside the client, and 5 that are both. `Atom.family` is 15 in 8 files, the critic's count. `packages/client`
holds none: it is the home, and every build there is in an atoms or a runtime file.

| Package | Places | Files | Two of them |
| --- | --- | --- | --- |
| `packages/catalog/web` | 51 | 11 | `TableAssistant.screen.tsx:188` `Atom.make(0).pipe(Atom.keepAlive)`; `ItemEditor.atoms.ts:131` `Atom.family` (6 in the file) |
| `apps/inventory` (`src/web/`) | 35 | 6 | `pages/ReviewGallery.screen.tsx:217` `Atom.make` (15 in the file); `components/app/AppSidebar.component.tsx:119` `Atom.fn` |
| `packages/review` | 35 | 7 | `internal/atoms/regionTable.ts:73` `Atom.map` (10 builds in a factory); `internal/keptStore.ts:66` `Atom.runtime(browserStore)` |
| `packages/foundation/ui-system/ui` | 11 | 4 | `ListTable.component.tsx:222` `ScopedAtom.make`; `ContentWidth.atoms.ts:63` `Atom.family` |
| `packages/access/web` | 9 | 4 | `SignIn.screen.tsx:42` `Atom.fn`; `People.screen.tsx:156` `Atom.readable` (the people columns) |
| `packages/foundation/ui-system/form` | 4 | 2 | `Form.ts:412` `Atom.fn` inside `makeForms`; `FormHook.component.tsx:84` `Atom.family` |

By file, the largest: `ReviewStep.screen.tsx` 15, `ReviewGallery.screen.tsx` 15, `JobsReview.screen.tsx` 12,
`regionTable.ts` 10, `TableAssistant.screen.tsx` 9, `ReviewRegion.component.tsx` 8. The ledger cannot empty before
step 7: the form package, the kit and the review region cannot import `perKey` from the client, and their 5
`Atom.family` places wait for `@beep/browser`.

The pilot passes: `Notices/Notices.atoms.ts` and `Notices/Notices.runtime.ts` build only where they may and call no
`Atom.family`; `PageHeader.component.tsx` and `Views.component.tsx` build nothing.

## What was proven

Each guard was broken once and its test seen to fail, then restored: the runtime ending among the files that may
build (3 tests failed); a `.pipe(…)` holding builders read as one build (1); `Atom.family` held to `perKey`'s package
(2); the specifier of a runtime file (2); a builder read as a member's object is no build (1); a type import binds no
builder (first run passed, so the test gained `import type { make }` and failed when broken); a test file in `src/`
is no home of `perKey` (first run passed, the case moved into `src/` and failed when broken); tests left out (1); the
ledger held (1); a sentence's words (`test/Findings.test.ts`, 2); `Atom.family` read in atoms files (2). The law run
with no ledger printed the 145 places the ledgers now hold; with them it passes.

After review: a build in a default value (a parameter's, a destructured prop's, a declarator pattern's) was not read,
since a binding's names and its defaults were dropped together; the law now reads the defaults and not the names, and
its test failed with the defaults left unread. A `family-outside` place nested in another build named the outer
builder (`Atom.make keys an atom`); it now names the `Atom.family`. Neither changed the first run: still 145 places in
34 files, file for file.

## Not checked

- The type-checker half: the 17 places above are not counted, and nothing refuses a new one of their kind.
- CI's step that runs the ledgered laws again against the last passing push now names `//#atom-builds:check`; it was
  not seen to run, since nothing was pushed.
- Main moves under the ledger: a merge of another lane that adds or moves a build in a UI package changes these
  numbers, and the ledger is corrected then.
- Five guidance sentences told a reader to build an atom where this law refuses one: a read "made once at module
  level" in a screen (`docs/building.md` step 5, `.claude/agents/frontend.md`'s Data section, `docs/kit.md`'s read)
  and `Atom.make(…)` written inline in a JSX prop (`docs/review-table.md`, the filter words and `ruleFixes`). They now
  say the module's or the page's `.atoms.ts`. The other "at module level" sentences of `docs/kit.md` and
  `docs/review-table.md` name no file and were left as they are.
