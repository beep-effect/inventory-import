---
type: Research
title: "The client, access/web, the form package and the app placed under the UI grammar"
description: "Every source file of packages/client, packages/access/web, the form package and apps/inventory/src/web given a place under the UI grammar decided on 2026-11-29, with what moves to the new foundation package, why perKey exists beside Atom.family, and the rulings and risks found."
from: explorations/module-taxonomy
---

# The client, access/web, the form package and the app placed under the UI grammar

> A dry run, made on 2026-11-29 by a reading agent at `a567efc6`, after the first twelve decisions on the UI packages
> and before the ten that answered what it found. Every placement below is a proposal from reading the files: no
> check, test or build was run and nothing was seen on screen. Where a decision of
> [the packet](../decisions/) or of [ideal-architecture](../../ideal-architecture/decisions/) made later that day
> says otherwise, the decision holds. "The earlier censuses" it names were working notes of the same day and are not
> in the repository. The goal it serves is [ui-grammar](../../../goals/ui-grammar/SPEC.md).

Read-only. The files were read in `.claude/worktrees/ui-grammar` (branch `explore/ui-grammar`, on `a567efc6`) on 2026-11-29.
The twelve decisions of 2026-11-29 were read first, with `decision-37` (a kind for a form). The registry's rows were
read in `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`. Effect's `Atom.family` was read in the primary
clone's `node_modules/effect/src/reactivity/Atom.ts:1605-1643`, because the worktree has no `node_modules`.

The layers, as `Kinds.schema.ts:578-585` maps them: access/web is `web`, the client is `client` (family `web-kit`), the
form package is `library` (family `ui-system`), and the app is `app`. These are the holders that matter here, before
and after the batch decision:

| Kind | Held today by | The batch adds |
| --- | --- | --- |
| `atoms` | web, client, review, app, library | — |
| `runtime` | web, client, app | review, library |
| `component` | review, app, library | web |
| `value` | contract, domain | web, review, library (**not** client, **not** app) |
| `schema` | every layer but host and web | — |
| `browser` | client, app | web, review, library |
| `hook` | driver, review | web, library (**not** app, **not** client) |
| `data` | web, review, ontology, tool, app | library (**not** client) |
| `errors` | kernel, driver, tool, library (**not** web, client or app) | — |
| `form` | web | — |
| `rules` | every layer | — |

Counts in the tables are lines today (`wc -l`). "Moved" means the file's content is unchanged, apart from its import
lines. "Split into N" counts the files that result, the original included.

---

## A. packages/client (stays flat)

18 source files, 3,546 lines. Tests: 16 test files, plus 2 fixtures and `support.ts` (19 files, 4,705 lines).
`package.json` has 15 hand-named exact keys (`./Api`, `./MemberAtoms`, `./OptimisticAtoms` ...). Under the
pattern-key decision they become one key per kind it opens (`./*.atoms`, `./*.runtime`, `./*.browser`, `./*.rules`,
`./*.schema`), so `@inventory/client/Api` becomes `@inventory/client/Api.runtime`.

| Today | Lines | What it really holds | After | Exported names after | Work |
| --- | --- | --- | --- | --- | --- |
| `src/Api.atoms.ts` | 742 | One atom runtime (`apiRuntime`) and `provideApi`; the query/write kit factory `makeApiAtoms` with its types (`ApiAtoms`, `Query`, `QueryOptions`, `Keeping`); `makeHolds`/`Holds` (used only by `Model.atoms.ts` and a test); tab-wide `Reactivity` built at load (l.69); registry helpers `later`, `apiNow`, `invalidate`, `forgetReads`, `heldReadMembers`, `keepWhenEqual`, `keepUnwatched`; one atom-answering combinator `answerOf`; and `perKey`, a strong per-key memo | `Api.runtime.ts` (runtime, factory, holds, `later`/`apiNow`/`invalidate`/`forgetReads`/`heldReadMembers`, `keepUnwatched`, `keepWhenEqual`); `Api.atoms.ts` (`answerOf`); `perKey` to the foundation package (ruling R3) | unchanged names; `perKey` leaves the client | split into 2 (3 with perKey) |
| `src/ApiRuntime.runtime.ts` | 67 | `makeApi` (the Promise `call`/`callWrite`/`fork` over a ManagedRuntime), types `Api`, `Call`, `Fork`, and `newRequestId` | `Call.runtime.ts`. Its stem would otherwise collide in meaning with the new `Api.runtime.ts` | unchanged | rename |
| `src/Chunk.browser.ts` | 56 | `ChunkNotLoaded` (TaggedError), `loadChunk`, `prefetchChunk` (on `pageRuntime`) | `Chunk.browser.ts` | unchanged | stays (one import line moves to the foundation's page runtime) |
| `src/Connection.atoms.ts` | 77 | `serverAnswered` (dispatches a window event), `askAgainEvery` (a Duration), `askedAgainWhenBack` (answers an atom) | `Connection.atoms.ts` (`askedAgainWhenBack`; `askAgainEvery` unexported: nobody outside reads it) + `Connection.browser.ts` (`serverAnswered`, the event name) | unchanged | split into 2. `Http.runtime.ts` then imports a browser file, not an atoms file, which removes the Http → Connection → Api import chain |
| `src/Early.browser.ts` | 46 | Early GETs started before the code that reads them (`early`, `takeEarly`, `forgetEarly`) | `Early.browser.ts` | unchanged | stays |
| `src/File.browser.ts` | 34 | `FileMoved` and `fileBytes` | `File.browser.ts` | unchanged | stays |
| `src/Http.runtime.ts` | 73 | `modelHttpClient` (a Layer) and `request` (the browser's fetch as an Effect). Neither is an atom runtime | `Http.browser.ts` (a browser API answering an Effect; the Layer goes with it, see R2) | unchanged | rename |
| `src/internal/consistencyTimeout.schema.ts` | 34 | The library's `ConsistencyTimeout`, matched by its shape | `ConsistencyTimeout.schema.ts` (`schema` is held by `client`; `value` is not) | unchanged | move |
| `src/internal/receipt.schema.ts` | 46 | `Commit`, `Committed` | `Receipt.schema.ts` | unchanged | move |
| `src/internal/unknownError.adapter.ts` | 11 | One predicate, `UnknownError.isWeakKey`. `adapter` is a host's kind | Folded into `SayError.rules.ts`, its one importer | — | delete (1 importer: `SayError.rules.ts:35`) |
| `src/Locks.browser.ts` | 94 | Web Locks as Effects (`holdLock`, `waitForLock`, `heldLocks`, `LockRefused`) | `Locks.browser.ts` | unchanged | stays. No other family needs it: the catalog reaches it through the client |
| `src/Member.atoms.ts` | 340 | Atoms: `memberSource`, `member`, `whoIsSignedInAskedSource`, `whoIsSignedInAsked`, `memberKey`, `beforeOwnSwitch`. Combinators answering atoms: `ofMember`, `keptOfMember`. Registry pairs: `provideMember`, `provideWhoIsSignedInAsked`. A write as a function of a registry: `askWhoIsSignedIn`. Pure functions: `keyOfMember`, `memberOfAnswer`, `askedOfAnswer`, `answeredFor`. Effects that read the registry service: `refusedForWantOfAMember`, `onceSignedInKnown`, `asPressed`, `onceBackAs`, `readAsPageMember`, `sentAsPageMember`, `settledBeforeOwnSwitch`. The error `NotSentElsewhere` and `notSentElsewhere` | `Member.atoms.ts` (the atoms, `ofMember`, `keptOfMember`, `askWhoIsSignedIn` as a write atom); `Member.runtime.ts` (`provideMember`, `provideWhoIsSignedInAsked` and the registry Effects, R2); `Member.rules.ts` (`keyOfMember`, `memberOfAnswer`, `askedOfAnswer`, `answeredFor`); `NotSentElsewhere.schema.ts` or beside its call (R4) | `askWhoIsSignedIn` keeps its name and becomes a write atom | split into 4, and rewrite `askWhoIsSignedIn` (6 caller files: app `Root.atoms.ts`, `OfThisPage.rules.ts`, 2 tests; catalog `Upload.atoms.ts`, `ReviewDraft.atoms.ts`). Callers go from `askWhoIsSignedIn(registry)` to `registry.set(askWhoIsSignedIn, undefined)` |
| `src/Model.atoms.ts` | 746 | `makeModelAtoms`, a factory over a model's Api client, with 14 exported types; `liveReadMayPass`; a re-export of `Commit`. It holds no atom of its own at module level | `Model.runtime.ts` (the factory and its types) + `Model.rules.ts` (`liveReadMayPass`) | the `Commit` re-export goes; readers import `Receipt.schema` | split into 2 |
| `src/Optimistic.atoms.ts` | 237 | `shown` (answers an atom), `optimisticWrite` (answers a write atom), `optimisticChange` (answers a record, not an atom), with types | `Optimistic.atoms.ts` (`shown`, `optimisticWrite`) + `Optimistic.rules.ts` (`optimisticChange`, `OptimisticChange`; it imports Atom for types only, R1) | unchanged | split into 2 |
| `src/PageRuntime.browser.ts` | 26 | The page's ManagedRuntime, installed once (`installPageRuntime`, `pageRuntime`). Its twin `ui/src/PageRuntime.ts` is the same 26 lines | Foundation package `Page.runtime.ts` | unchanged | move out of the package. Importers: 4 in the client (Api, Chunk, Early, Tab), `access/web/src/Session.atoms.ts:48`, `apps/inventory/src/web/web.main.tsx:16` |
| `src/SayError.rules.ts` | 649 | Three things in one file. (1) Module state set once at start: `installFailureReporting`, `installTroubleSentences` and `installRejectionSentences`, which write the `let`s at l.69, 76 and 109. (2) Side effects: `toastError` and `toastCause` call sonner's `toast.error`, `reloadAction` calls `window.location.reload()`, and `sayError` reports each failure once through the installed reporter. (3) Pure words: `Said`, `referenceLine`, `failureOf`, `sayCause`, `sayRequestIssue`, `isTransient`, `fileNotKept`, `newerVersion`, and the `Met` logic | `SayError.rules.ts` (the words and `isTransient`, plus the folded `isWeakKey`); `SayError.runtime.ts` (the three installs and `report`); `Toast.browser.ts` (`toastError`, `toastCause`, `reloadAction`). R5 | unchanged names | split into 3. No tested logic changes; `test/SayError.test.ts` and `test/Reference.test.ts` mock `sonner` by name, and that still works |
| `src/Storage.browser.ts` | 82 | `BrowserStorage`, `browserStorage`, `sharedStorage`, `tabStorage`, `storageText`, `storageKey`, plus `browserWindow` and `browserLocks` | Foundation package: `Storage.browser.ts` (the storage half) + `Window.browser.ts` (`browserWindow`, `browserLocks`) | unchanged | move out of the package, split into 2. Importers: client 2 (`Connection`, `Tab`), catalog web 5, access web 1, client test 1 |
| `src/Tab.atoms.ts` | 96 | `thisTab` (atom), `lockOf` and `takingOf` (string builders), a re-export of `browserLocks` | `Tab.atoms.ts` (`thisTab`) + `Tab.rules.ts` (`lockOf`, `takingOf`) | the `browserLocks` re-export goes | split into 2 |

### What the client gives the new foundation package, and what it keeps

I read every `.browser.ts` file, the page runtime, and the three private copies in the other families
(`ui/src/internal/browser.ts`, 13 lines, `closest`; `review/src/internal/browser.ts`, 89 lines; `catalog/web/src/internal/browser.ts`,
38 lines). Today the other families need only two of the client's files, and each keeps its own copy because
`laws boundaries` forbids the import:

- **The page runtime.** The kit imports `@inventory/ui/PageRuntime` in `SaveFile.ts:14`, in `review/src/ReviewRegion.atoms.ts:31`,
  and in the **vendored** `ui/src/hooks/use-data-table.ts:37`. The app installs both copies (`web.main.tsx:39-40`).
- **Storage.** The kit's `Theme.tsx:41-44` reads `localStorage` itself and says why ("Not `@inventory/client/Storage`,
  which this package may not use"). Review has its own `localStore`, `storedJson`, `refusal` and `fileDatabase`.

The proposed package is `packages/foundation/<category>/browser`, made with `bun run beep create-package`. It must be
family `foundation`, not `ui-system`: `Boundaries.check.ts:395` lets every family import `foundation`, while a
`ui-system` package is closed to the client (l.399). Its files:

| File | From | Who needs it |
| --- | --- | --- |
| `Page.runtime.ts` | client `PageRuntime.browser.ts` = kit `PageRuntime.ts` | client, kit, review, access, app |
| `Storage.browser.ts` | client `Storage.browser.ts`. Review's `localStore`, `fileDatabase` and `refusal` can join; its `storedJson` and `StorageText` stay in review, being its KVS's legacy reading | client, kit (`Theme`), review, catalog, access |
| `Window.browser.ts` | client `browserWindow`, `browserLocks` | client (`Connection`, `Tab`) |
| `Dom.browser.ts` | the three `internal/browser.ts` copies (`query`, `data`, `refCallback`, `closest`, `viewport`, `firstChild`, `byId`, `platform`) | kit, review, catalog |
| `Keyed.atoms.ts` (if R3 is answered as recommended) | client `perKey` | catalog (55 calls), review and kit (no calls yet) |

These stay in the client, because only the slices and the app use them and both may import the client: `Chunk`, `Early`,
`File`, `Locks`, `Http`, and everything that is atoms or runtime.

### `makeApiAtoms`, `makeModelAtoms`, `optimisticWrite`, `perKey` against "atoms only"

None of the four is an atom. `makeApiAtoms` and `makeModelAtoms` bind a runtime and return builders, `optimisticWrite`
returns a write atom, and `perKey` returns a memo. The decision's law ("only a `.atoms.ts` or `.runtime.ts` imports
`effect/reactivity/Atom`") forces every one of them into one of those two endings. "Exports atoms and writes, nothing
else" then fits `optimisticWrite`, `shown`, `answerOf`, `ofMember`, `keptOfMember` and `askedAgainWhenBack`: each answers
an atom, exactly as a keyed `rowsOf(id)` does, and the naming decision already accepts that. It does not fit the
`make<Kit>` factories. The repository already puts the binding of such a factory in `.runtime.ts`
(`access/web/src/Access.runtime.ts:42`, `accessApi = makeApiAtoms(AccessClient)`; `ApiRuntime.runtime.ts`, `makeApi`). The
placement above follows that practice (ruling R1).

### Why `perKey` exists beside `Atom.family`

- `Atom.family` (`Atom.ts:1620-1643`) keeps each entry in a `WeakRef` with a `FinalizationRegistry`. An entry lives only
  while something else holds the object it made: a mounted registry node, a component, a closure. Once collected, the
  next call makes a new object.
- `perKey` (`Api.atoms.ts:383-398`) keeps every entry in a `MutableHashMap` by ordinary reference, for the life of the
  page. It frees nothing.

The difference matters wherever a keyed object carries state or an identity outside the registry's nodes. `makeApiAtoms`
compares objects by reference (`hold.beside !== of`, l.475; `registry.getNodes().has(asked)`, l.511) and keeps a read's
`held` mounted for `keepUnwatched` (5 min) through `keepFor`, while the outer per-member object could otherwise be
collected. The comment at l.452-453 records the measurement: "a collected one would be made anew on a return, empty
(measured: after 35 s away)". For a plain atom with no outside state, the two behave the same, because the registry
drops an unmounted node after its 400 ms idle time either way. On the strong map's cost: a sign-out and a switch to
somebody else both reload the page in full (`leavePage`, `Session.atoms.ts:162`), so the map lives for one person's page.
Usage counted on the worktree: `perKey` 50 calls in catalog web (`ReviewDraft.atoms.ts` 25) and 5 in the client;
`Atom.family` 13 calls in house code (catalog 8, form 2, kit `ContentWidth.atoms.ts` 1, review `SavedProgress.hook.ts` 2),
plus 22 vendored files, which are never touched. Recommendation: R3.

---

## B. packages/access/web (gets module folders)

11 source files, 1,719 lines. Tests: 2 (`AddPerson.form.test.ts`, `Encoded.types.test.ts`). Six exact keys today
(`./Access`, `./Session`, `./SignIn`, `./People`, `./AddPerson`, `./AuditEvents`).

### Module folders

| Folder | The test it passes |
| --- | --- |
| `Access/` | One thing a reader looks for by name: the context's client, its forms, its keys and its words (roles), package-wide |
| `Session/` | One thing a reader looks for by name: who is signed in, as the browser knows it (the session's atoms, its hints in storage, the stale-page notice) |
| `SignIn/` | One thing the person sees: the sign-in page, with its sign-up mode and the "Create your organization" page that follows it |
| `People/` | One thing the person sees: the People page, with its Add person dialog |
| `AuditEvents/` | One thing the person sees: the audit trail's list, drawn on the app's Activity page |

| Today | Lines | What it really holds | After | Exported names after | Work |
| --- | --- | --- | --- | --- | --- |
| `src/Access.data.ts` | 18 | `accessKeys`, the query keys | `Access/Access.data.ts`, which also gains `roleWords`. One table replaces three copies: `People.screen.tsx:76`, `SignIn.screen.tsx:67` (`roleWord`) and the app's `AppSidebar.component.tsx:97` | `accessKeys`, `roleWords` | move (+ one table merged) |
| `src/Access.runtime.ts` | 42 | `AccessClient` (a Context.Service, key `$I\`AccessClient\`` from `create("Access")`), `accessApi = makeApiAtoms(...)`, a re-export of `accessKeys` | `Access/Access.runtime.ts`, without the re-export | unchanged | move |
| `src/AddPerson.form.ts` | 150 | The form: `EmailField` codec, the `AddPersonForm` schema, the sentences, `sendAdd`, `add`, `addPersonForm`. Also `addOpen` (`ofMember(() => false)`), which is the dialog's state, not the form's | `People/AddPerson.form.ts`; `addOpen` goes to `People/People.atoms.ts` | `addOpen` → `addPersonOpen` (a noun to read) | move, one atom out |
| `src/AuditEvents.screen.tsx` | 114 | A list panel, not a page: `AuditEvents` (component), `auditEventColumns` (column table with JSX cells), `auditEventsCaption`, the `auditEvents` query, and 3 private atoms (`auditEventAnswer`, `auditEventRows`, `auditEventColumnsAtom`) | `AuditEvents/AuditEvents.component.tsx`; `AuditEvents/AuditEvents.atoms.ts` (`auditEvents`, `auditEventRows`, the columns atom); `AuditEvents/AuditEvents.data.tsx` (`auditEventColumns`, `auditEventsCaption`; R6) | `auditEventColumnsAtom` → unexported, or `auditEventColumnList` if it is exported | split into 3 (screen → component). Takes 3 entries off the fast-refresh ledger |
| `src/internal/authWords.ts` | 19 | `authSentence`, a pure function | `SignIn/SignIn.rules.ts` | unchanged | move (merged) |
| `src/internal/forms.ts` | 51 | `accessForms = makeForms({...})`, the context's binding of the form layer, with two private helpers (`asFormIssue`, `requestIssues`; the latter reports through `sayError`) | `Access/AccessForms.runtime.ts`, the form-layer twin of `Access.runtime.ts`. Kept out of `Access.runtime.ts`: the app's `Api.runtime.ts` imports that file, and merging would bring TanStack Form into the workspace chunk | unchanged | move |
| `src/internal/identity.ts` | 10 | `$AccessWebId` | Left open by the internal decision (R8) | — | none until R8 is answered |
| `src/internal/Session.decode.ts` | 20 | `decodeSession`, a function kept as its own chunk, loaded by `import()` at `Session.atoms.ts:60` so the first download carries neither Schema nor the contract | `Session/SessionDecode.rules.ts`. The batch names it a value, but it holds no schema (R7) | unchanged | move (the `import()` specifier changes with it) |
| `src/People.screen.tsx` | 411 | The page `PeoplePage`; 2 local components (`AddPersonDialog`, `AddPersonFields`); 6 atoms (`people`, `savingRoles`, `setRole`, `remove`, `peopleRows`, `peopleColumns`, the last with JSX cells); `sendRoleChange`; the `PersonRow` type; `personOf`; `roleWords`, `roleChoices`, `roles` | `People/PeoplePage.screen.tsx`; `People/AddPerson.component.tsx` (`AddPersonDialog`, `AddPersonFields`: both start with the stem); `People/People.atoms.tsx` (the 6 atoms + `addPersonOpen`; `sendRoleChange` private; R6); `People/People.rules.ts` (`personOf`); `People/People.data.ts` (`roleChoices`, `roles`); `People/values/PersonRow.value.ts` (rewrite from a type to a schema) | `PeoplePage` keeps its name, so `module.PeoplePage` in `Workspace.component.tsx:63` stays; `remove` → `removePerson` (private) | split into 6. `promises.json` holds this path (1) |
| `src/Session.atoms.ts` | 502 | The first-download session controller. Atoms: `stalePage`, `reloadStalePage`, `session`, `actor`, `signedInAsked`, `sessionView`, `refreshSession`, `askedWhenChangedElsewhere`, `switchOrganization`. Install-once setup: `configureSession`, the `let setup`, the decoder forked at load (l.59). Storage hints: `wasSignedIn`, `signedOutHere`, `sessionEnded`, `changedKey`, the `remember*` functions, `leavePage`. Interfaces: `StalePage`, `SessionView`. Errors: `SessionUnreadable`, `SwitchRefused`, and the `SessionFailure` type. Effects: `signInAs`, `signOut`, `signInWithPassword` | `Session/Session.atoms.ts` (the atoms, the private helpers, and the three sign-in/out Effects as write atoms); `Session/Session.browser.ts` (the storage hints, `changedKey`, `leavePage`); `Session/Session.runtime.ts` (`configureSession`, the setup and the decoder fork); `Session/values/SessionView.value.ts`, `Session/values/StalePage.value.ts` (rewrite from interfaces to schemas); the two errors per R4 | `signInAs`, `signOut` and `signInWithPassword` keep their names and become write atoms | split into 7 (6 if the errors stay in the atoms file). Rewrite, tested by `apps/inventory/test/web/session.test.ts`: the three Effects become write atoms, and their 5 callers in the app switch to `get.setResult` / `useAtomSet` |
| `src/SignIn.screen.tsx` | 383 | Two exported pages, `SignIn` and `CreateOrganization`; 10 atoms (`preloadAuth`, `submitAttempt`, `lastAttempt`, `mode`, `emailTyped`, `passwordTyped`, `nameTyped`, `organizationTyped`, `createOrganization`, `organizationName`); the `OrganizationSlugStem` schema; `Attempt` (`Data.taggedEnum`); `slugFor`, `membershipsOf`, `refusalOf`, `roleWord` | `SignIn/SignIn.screen.tsx`; `SignIn/CreateOrganization.screen.tsx`; `SignIn/SignIn.atoms.ts`; `SignIn/SignIn.rules.ts` (`slugFor`, `membershipsOf`, `refusalOf`, `authSentence`); `SignIn/values/OrganizationSlug.value.ts`; `SignIn/values/Attempt.value.ts` (rewrite from `Data.taggedEnum` to a schema union) | unchanged | split into 6. **Forms step 4 changes this row:** the four typed atoms, `submitAttempt` and `lastAttempt` become `SignIn/SignIn.form.ts` (and `SignUp.form.ts`, or one form with two modes), so `SignIn.atoms.ts` keeps only `preloadAuth`, `mode`, `createOrganization` and `organizationName` |

Exports after: `./*.screen`, `./*.component`, `./*.atoms`, `./*.runtime`, `./*.form`, `./*.browser` (which kinds a `web`
package opens is the registry batch's to say). Importers outside the package: 10 lines in `apps/inventory/src/web`
and 11 in `apps/inventory/test/web` (9 in `session.test.ts`, several of them dynamic `import()`, plus 1 `vi.mock` in
`workspace.test.ts:47`).

Hard to place in access/web:

- `CreateOrganization` could sit in `SignIn/` (the sign-in flow's last page) or in an `Organization/` folder of its own.
  `SignIn/` is recommended: the person reaches it only from signing in or up, and the folder stays at five.
- The stale-page notice, `StalePage` in the app's `SignedIn.component.tsx:103`, reads only access atoms (`stalePage`,
  `reloadStalePage`) and the client's words. It could become `Session/StalePage.component.tsx` here, or stay in the
  app's `Shell/`. See R14.

---

## C. packages/foundation/ui-system/form (stays flat)

3 source files, 859 lines. Tests: 3, plus the fixture `test/fixtures/Supplier.form.ts`. Exact keys `./Form` and
`./FormHook`. Outside importers: 5 lines (`access/web/src/AddPerson.form.ts:28`, `internal/forms.ts:16-17`,
`test/AddPerson.form.test.ts:45-46`).

| Today | Lines | What it really holds | After | Exported names after | Work |
| --- | --- | --- | --- | --- | --- |
| `src/Form.ts` | 513 | No ending, which the library layer allows today (`Kinds.schema.ts:700`). Schemas `FormSentence`, `Problems`; the error `Unreadable`; pure `plainSentence`, `saidOfForm`, `hasProblems`, `boxPath`, `problemsOf`, `across`, `fieldCodec`, `noProblems`, the private `shownOn`/`putProblems`; 12 types (`Words`, `FormSpec`, `Refused`, `Opening` ...); the factory `makeForms`/`define`, which builds an `Atom.fn` submit for each form; `formState` over an `Atom.family` | `Form.rules.ts` (the pure functions and their types); `values/FormSentence.value.ts`, `values/Problems.value.ts` (R10); `Form.errors.ts` (`Unreadable`: `errors` is held by `library`); `Form.atoms.ts` (`formState`); `Form.runtime.ts` (`makeForms`, `FormDefinition`, R1) | unchanged, but there is one `makeForms` (below) | split into 6 (R11: whether the package's files take endings at all) |
| `src/FormHook.component.tsx` | 335 | Components `TextField`, `LongTextField`, `ChoiceField`, `SwitchField`, `FormProblem`, the private `SubmitButton`; React contexts `fieldContext`, `formContext`; hooks `useFieldContext`, `useFormContext`, `useAppForm`; the HOC `withForm` (no user anywhere); the focus helpers `drawnIn`, `focusFirstMarked`, `FirstMarked`, over a WeakMap and the DOM; one atom `boxRefOf` (`Atom.family`, l.91); and a **second** `makeForms` (l.304) that wraps the first and adds a `useForm` hook to each definition | `Form.component.tsx` (`FormTextField`, `FormLongTextField`, `FormChoiceField`, `FormSwitchField`, `FormProblem`, `FormSubmitButton`); `Form.hook.ts` (`useFieldContext`, `useFormContext`, `useAppForm`, and `useForm(definition, { initial, problems })`); `Focus.browser.ts` (`drawnIn`, `focusFirstMarked`); `boxRefOf` → `Form.atoms.ts` | 4 components gain the `Form` prefix. TanStack's keys stay the same (`fieldComponents: { TextField: FormTextField, ... }`), so `<field.TextField>` at `People.screen.tsx:192-199` does not change. The second `makeForms` goes. `withForm` goes. `definition.useForm(...)` becomes `useForm(definition, ...)` | split into 4, and rewrite: one `makeForms`, and `useForm` becomes a hook of its own (today it is a closure made inside a factory, which no kind holds). Callers: `People.screen.tsx` (1 form) and the goal's next forms. `focusFirstMarked` answers `void`; the `browser` row asks for an Option or an Effect, so it either answers `O.Option<void>` or the row is read loosely. The contexts: R9 |
| `src/internal/identity.ts` | 11 | `$FormId` | Left open (R8) | — | none until R8 is answered |

Hard to place in the form package:

- `Form.hook.ts` and `Form.component.tsx` reach each other. `createFormHook` needs both the components and the contexts,
  and the components need `useFieldContext`. A cycle at load would throw "Cannot access ... before initialization". So
  the contexts sit with `createFormHookContexts()` in the hook file, and `createFormHook` in a second hook file
  (`FormApp.hook.ts`) that imports both. That makes three files where one compound would read better. R9.

---

## D. apps/inventory/src/web (gets module folders; lib/, components/ and pages/ go)

27 source files plus `index.css`, 3,135 lines. Tests: 11 files in `apps/inventory/test/web`, plus `support/page.ts`. They
read src/web by relative path (26 lines) and by `@/` (2 lines); `test/server/ReachableSources.test.ts:32,46` names
`src/web/pages/gallery/JobsReview.screen.tsx`. The app has no `exports`. Inside src/web, 17 import lines use the `@/` alias.

### Module folders

| Folder | The test it passes |
| --- | --- |
| `Shell/` | One thing the person sees: the frame (sidebar, bar, crumbs, the sign-in gate, the stale-page notice) around every page |
| `Activity/` | One thing the person sees: the Activity page |
| `Gallery/` | One thing a reader looks for by name: the development galleries (`/gallery/review`, `/gallery/grid`) |
| `Runtime/` | One thing a reader looks for by name: the page's one runtime, registry and API clients |
| `Telemetry/` | One thing a reader looks for by name: what the browser logs, traces and reports |

`web.main.tsx` and `index.css` stay at the root of `src/web` as the entry (R13).

| Today | Lines | What it really holds | After | Exported names after | Work |
| --- | --- | --- | --- | --- | --- |
| `App.component.tsx` | 83 | Shell: chooses the galleries, sign-in or the workspace; builds 3 lazy screens at module level | `Shell/App.component.tsx` | `default` → `App` (`Root.component.tsx:18` imports the default) | move + rename export |
| `components/app/AppShell.component.tsx` | 104 | `AppShell` and a private `skipLink` element | `Shell/AppShell.component.tsx` | unchanged | move |
| `components/app/AppSidebar.component.tsx` | 394 | `AppSidebar`; 2 local components (`OrganizationPicker`, `UserMenu`); 3 write atoms (`switchSaid`, `signInSaid`, `signOutSaid`) that wrap access writes with toasts; `appPages`/`AppPage` (with Lucide icons); `addressInAnother` (pure); `Initials` (a schema); `roleWords` (a third copy); `themes` | `Shell/AppSidebar.component.tsx` (`AppSidebar`, `AppSidebarOrganizations`, `AppSidebarUser`); `Shell/Shell.atoms.ts` (the 3 writes, renamed as verbs, for example `switchOrganizationAloud`, `signInAsAnother`, `signOutFromMenu`); `Shell/Shell.data.ts` (`appPages`, `themes`; `AppPage` carries a component, so it stays a type); `Shell/Shell.rules.ts` (`addressInAnother`); `Shell/values/Initials.value.ts` — but the app layer holds no `value` (R15); `roleWords` → access `Access/Access.data.ts` | `appPages` and `addressInAnother` leave the component file; the fast-refresh ledger loses 2 | split into 5 |
| `components/app/BrandMark.component.tsx` | 26 | `BrandMark` | `Shell/BrandMark.component.tsx` | unchanged | move |
| `components/app/SignedIn.component.tsx` | 174 | `SignedIn` (the gate); `StalePage`, a second exported component; 2 locals (`Waiting`, `Ended`); 3 atoms (`signOutHere`, `developmentSignIn`, `staleWords`) | `Shell/SignedIn.component.tsx` (`SignedIn`, `SignedInWaiting`, `SignedInEnded`); `Shell/StalePage.component.tsx`, or access `Session/StalePage.component.tsx` (R14); atoms → `Shell/Shell.atoms.ts` | `StalePage` stays a name and moves file | split into 3 (2 if the atoms join `Shell.atoms.ts`; counted as 3) |
| `components/app/ThemeToggle.component.tsx` | 30 | `ThemeToggle` | `Shell/ThemeToggle.component.tsx` | unchanged | move |
| `index.css` | 11 | The stylesheet and its `@source` lines | stays (`vite.config.ts:128` matches `/src/web/index.css`) | — | stays |
| `lib/Actor.atoms.ts` | 24 | **No atom.** It calls `configureSession(...)` at import (l.22), a side effect `SignedIn` depends on by importing it, and re-exports 4 access functions | `Runtime/Session.runtime.ts`: the install-once call, with an explicit side-effect import kept in `Shell/SignedIn.component.tsx`. The re-exports go, and their readers import access directly | the 4 re-exports go (`sessionEnded`, `signedOutHere`, `signInWithPassword`, `wasSignedIn`) | rename + rewrite (small; the order of load must stay, see risk 3) |
| `lib/Api.runtime.ts` | 99 | `appRuntime`, `appLayer`, client types | `Runtime/Api.runtime.ts` | unchanged | move |
| `lib/DevTools.layer.ts` | 36 | `devToolsLayer` | `Telemetry/DevTools.layer.ts` | unchanged | move |
| `lib/Failures.browser.ts` | 61 | `failureReporting`, given to the client's `installFailureReporting` | `Telemetry/Failures.browser.ts` | unchanged | move |
| `lib/Failures.layer.ts` | 107 | `browserReporter`, `quietConsole`, `tagOf`, `errorType` | `Telemetry/Failures.layer.ts` | unchanged | move |
| `lib/Form.rules.ts` | 43 | `formProblems`, `problemOf`. Nothing in src imports it, and it duplicates `@inventory/form` | — | — | delete (1 importer: `apps/inventory/test/web/form.test.ts:16`, deleted with it; 2 lines of `docs/kit.md`, l.28 and l.354, which forms step 7 already corrects) |
| `lib/Models.runtime.ts` | 112 | The usage model's client and `usageAtoms = makeModelAtoms(...)` | `Runtime/Models.runtime.ts` | unchanged | move |
| `lib/OfThisPage.rules.ts` | 98 | `ofThisPage`, which wraps the API's HttpClient with the page's member header (`pageMemberHeader` from access-contract) | `Runtime/OfThisPage.rules.ts`. It cannot go to the client, which may not import access-contract. It could go to access-web (`Session/`), since the header is access's (R14) | unchanged | move |
| `lib/Otlp.layer.ts` | 63 | The OTLP exporters, a lazy chunk loaded by `import("./Otlp.layer.ts")` at `Telemetry.layer.ts:75` | `Telemetry/Otlp.layer.ts` (moves with `Telemetry.layer.ts`; the relative import is unchanged) | unchanged | move (`promises.json` holds this path, 2) |
| `lib/Root.atoms.ts` | 59 | `rootRegistry`, a function that makes the page's AtomRegistry, with 2 private atoms (`signedIn`, `sessionAskedAgain`) and the `kept` list | `Runtime/Page.runtime.ts`, with `pageRegistry` from `Root.component.tsx` | unchanged | rename + merge (a registry and its factory are no atom) |
| `lib/Settings.config.ts` | 59 | `BrowserSettings`, `publicSettings` | `Runtime/Settings.config.ts` | unchanged | move |
| `lib/Telemetry.layer.ts` | 82 | `browserTelemetry`, `startTelemetry`, `plugIn` | `Telemetry/Telemetry.layer.ts` | unchanged | move |
| `lib/TraceContext.layer.ts` | 77 | the trace-context gate | `Telemetry/TraceContext.layer.ts` | unchanged | move |
| `pages/ActivityPage.screen.tsx` | 139 | The Activity page; one atom `chosenView` (exported, read by `session.test.ts:489`) | `Activity/ActivityPage.screen.tsx` + `Activity/Activity.atoms.ts` (`chosenView`) | unchanged | split into 2 (the fast-refresh ledger loses 1) |
| `pages/gallery/JobsReview.screen.tsx` | 360 | Not a page: a piece of the review gallery. 12 atoms; schemas `View`, `JobFilter`, `JobQuestion`; word tables | `Gallery/JobsReview.component.tsx`; `Gallery/JobsReview.atoms.ts`; `Gallery/JobsReview.data.ts`; schemas as `schema` (the app holds no `value`, R15) in `Gallery/JobsReview.schema.ts` | unchanged | split into 4 (screen → component). `ReachableSources.test.ts:32,46` names this path |
| `pages/GridGallery.screen.tsx` | 113 | A dev page; 1 atom (`rows`); the column table with JSX (`shown`) | `Gallery/GridGallery.screen.tsx` + `Gallery/GridGallery.atoms.ts` + `Gallery/GridGallery.data.tsx` (R6) | `default` → `GridGallery` | split into 3. **`vite.config.ts:118` names this path** (`developmentPages`) |
| `pages/ReviewGallery.screen.tsx` | 376 | A dev page; 15 atoms; the `GallerySelection` schema; `readState` (reads `window.location`); the state, month and column tables | `Gallery/ReviewGallery.screen.tsx`; `Gallery/ReviewGallery.atoms.ts`; `Gallery/ReviewGallery.data.ts`; `Gallery/ReviewGallery.browser.ts` (`readState`); `Gallery/ReviewGallery.schema.ts` | `default` → `ReviewGallery` | split into 5 |
| `Preload.browser.ts` | 65 | the `workspace` chunk loader, `preload` | `Shell/Preload.browser.ts` | unchanged | move |
| `Root.component.tsx` | 40 | `Root` and `pageRegistry` (made at load) | `Shell/Root.component.tsx`; `pageRegistry` → `Runtime/Page.runtime.ts` | `pageRegistry` moves file (`root.test.ts:45-46` reads it) | split into 2 (the fast-refresh ledger loses 1) |
| `web.main.tsx` | 60 | the entry: installs and renders | stays (R13); one `installPageRuntime` from the foundation instead of two | — | stays (2 import lines) |
| `Workspace.component.tsx` | 240 | `Workspace` (default, a chunk of its own), 4 local components (`PageSkeleton`, `Crumbs`, `SessionNotice`, `WorkspaceFrame`), 1 atom (`noImport`), 4 lazy screens and a prefetch at load (l.55) | `Shell/Workspace.component.tsx` (`Workspace`, `WorkspaceSkeleton`, `WorkspaceCrumbs`, `WorkspaceNotice`, `WorkspaceFrame`, R12); `noImport` → `Shell/Shell.atoms.ts` | `default` → `Workspace` (`App.component.tsx:129` reads `module.default`; `Preload.browser.ts:204` types it) | split into 2 |

What belongs to a slice or to the client:

- To **access-web**: the three role-word tables (one `Access/Access.data.ts`), and probably `StalePage` (access atoms
  only). `OrganizationPicker` and `UserMenu` read only access atoms too, and could become `Account/` in access-web. They
  are drawn inside the app's sidebar chrome (`useSidebar`), so they are recommended to stay in the app (R14).
- To the **client**: nothing. `OfThisPage.rules.ts` is the only candidate, and it needs access-contract, which the client
  may not import.
- To a **slice**: `chosenView` and the Activity page stay in the app, because they assemble access's and catalog's lists.

The goal **forms** changes these placements:

- Step 4 (sign-in and sign-up) writes `SignIn/SignIn.form.ts` (and `SignUp.form.ts`) in access-web, and empties most of
  the planned `SignIn.atoms.ts`. Do the access module folders first, leave SignIn's atoms in its screen, and let step 4
  write its forms into `SignIn/`.
- Steps 4-6 use the form package. Splitting it, with one `makeForms` and a `useForm` hook, before steps 5-6 saves
  rewriting three more forms' call sites.
- Step 6 (the item editor) lands `ItemEdit.form.ts` in catalog web. Under the slice decision it is `Items/ItemEdit.form.ts`,
  and `ItemEditor.screen.tsx` becomes a `.component.tsx` (a dialog).
- Step 7 deletes `ui/src/components/form.tsx`, which is one of the 113 vendored files (R17), and the app's
  `lib/Form.rules.ts` should go with it.

---

## 1. Hard to place, with the alternatives

- `ApiRuntime.runtime.ts` → `Call.runtime.ts`. The alternative is to keep its name and call the new file
  `ApiAtoms.runtime.ts`. I prefer `Call` (its type is `Api<Client>{ call, callWrite, fork }`), so `Api.runtime.ts` is
  what `makeApiAtoms` lives in.
- `Http.runtime.ts` holds a Layer and a fetch call. It could be `.browser.ts` (fetch is a browser API) or stay `.runtime.ts`.
  The client holds no `layer` kind. `Http.browser.ts` is recommended.
- The app's `Runtime/` and `Telemetry/` folders are not things the person sees. The alternative is one `Shell/` holding
  them all: about 25 files, mixing pages' frame with OTLP exporters.
- `JobsReview.screen.tsx` is a section of the gallery page, so it becomes `.component.tsx`. The gallery pages
  themselves are screens because they fill the page; they draw their own `AppShell`.
- `CreateOrganization` (see B), `StalePage` and the sidebar menus (see D).

## 2. What the twelve decisions do not place (for Benjamin)

- **R1. Functions that make atoms.** `makeApiAtoms`, `makeModelAtoms`, `makeForms` and `makeHolds` make kits, while
  `optimisticWrite`, `shown`, `answerOf`, `ofMember`, `keptOfMember` and `askedAgainWhenBack` answer one atom. The law
  forces all of them into `.atoms.ts` or `.runtime.ts`, and "atoms only" fits neither group as written.
  - (a, recommended) `make<Kit>` factories go in `.runtime.ts`, as `accessApi = makeApiAtoms(...)` already does in
    `Access.runtime.ts`. A function that answers an atom stays in `.atoms.ts`, since a keyed `rowsOf(id)` already is one.
  - (b) Every function that makes atoms goes in `.runtime.ts`.
  - (c) In the client only, `.atoms.ts` may export any atom-making function.
  - Also: does a type-only import of `effect/reactivity/Atom` count? Recommended: it does not.
- **R2. Effects that run against the registry.** `asPressed`, `readAsPageMember`, `sentAsPageMember`,
  `onceSignedInKnown`, `onceBackAs`, `settledBeforeOwnSwitch`, `refusedForWantOfAMember`, `later` and `apiNow` take
  `AtomRegistry`, or ask for it as a service, and answer Effects. That makes them neither rules ("ask for no service")
  nor atoms.
  - (a, recommended) `.runtime.ts`, read as "the atom runtime and what runs on it".
  - (b) Widen `rules` to admit the registry.
  - (c) Leave them in `.atoms.ts` as a named exception.
- **R3. The one way to key an atom.**
  - (a, recommended) `perKey`'s strong, page-lived hold, moved to the foundation package so the kit and review can use
    it too. `Atom.family` then remains only in vendored files. The 13 house `Atom.family` calls switch (catalog 8, form 2,
    kit 1, review 2). A sign-out reloads the page, so the strong map lives for one person.
  - (b) `Atom.family` everywhere. This brings back the measured loss: a kept read is made anew and empty after GC
    (`Api.atoms.ts:383-385,452-453`, "after 35 s away").
  - (c) Keep both, `perKey` only where a keyed object holds state outside the registry. That is two ways again.
- **R4. Tagged errors in the client and web layers.** `ChunkNotLoaded`, `FileMoved`, `LockRefused`, `NotSentElsewhere`,
  `SessionUnreadable` and `SwitchRefused` have no place: `errors` is not held by client or web, and `value` does not reach
  the client.
  - (a, recommended) An error stays beside the call that fails with it, and the `browser`/`atoms` rows' sentence says so.
  - (b) Add client and web to `errors` holders, one `<Package>.errors.ts` each.
  - (c) Make them values (web only; the client is left over).
- **R5. `SayError.rules.ts` is not pure.** `sayError` reports each failure through a reporter installed at start, three
  `install*` functions write module state, and `toastError`/`toastCause` draw toasts.
  - (a, recommended) Three files: `SayError.rules.ts` (words), `SayError.runtime.ts` (the installs and `report`) and
    `Toast.browser.ts` (toasts, Reload). Callers' names stay.
  - (b) Keep one file and the name.
  - (c) Make the installed words a `Context.Reference`. This is a rewrite: `sayError` is called during render, where no
    service is at hand.
- **R6. JSX inside an atom's or a table's value.** `peopleColumns` (`People.screen.tsx:226`), `auditEventColumns`
  (`AuditEvents.screen.tsx:28`) and the grid gallery's columns draw cells, and a `.ts` file cannot hold JSX.
  - (a, recommended) Allow `.atoms.tsx` and `.data.tsx` for the same kinds.
  - (b) Cells become components passed by reference. This fails where a cell uses a hook: the role select's `setRole`.
  - (c) Keep the columns in the component's file. This breaks "builds no atom", and the screen decision.
- **R7. `Session.decode.ts`.** The batch names it a value, but it holds a decode function kept as its own lazy chunk.
  - (a, recommended) `Session/SessionDecode.rules.ts`.
  - (b) A value file exporting the schema and the decoder, against "one schema".
- **R8. `internal/identity.ts`** (access-web, form) is left open by the internal decision.
  - (a, recommended) The one named exception: `internal/identity.ts` stays in every UI package.
  - (b) A kind for it.
  - (c) Fold `$AccessWebId` into `Access.runtime.ts`.
- **R9. React contexts and `withForm`.** The form package's contexts (`fieldContext`, `formContext`) and TanStack's HOC
  have no kind: `hook` reads `use<X>` only.
  - (a, recommended) A `.hook.ts` file may export the React context its hooks read. Drop `withForm`, which has 0 users.
  - (b) Keep `FormHook` as one `.component.tsx` exception.
- **R10. A value in a flat package** (form, kit).
  - (a, recommended) `src/values/<Name>.value.ts`.
  - (b) `src/<Name>.value.ts`.
- **R11. The form package's no-ending files.** The batch decision makes "the kit's" files take endings, while the
  internal decision lists the form package as a UI package.
  - (a, recommended) `Form.ts` takes endings too.
  - (b) It keeps decision 29's freedom.
- **R12. Local components inside a `.component.tsx`.** `Workspace` has 4, `AppSidebar` 2 and `SignedIn` 2. The
  compound rule speaks only of exported names.
  - (a, recommended) Every component declared in the file is named with the stem, exported or not.
  - (b) Locals stay free.
  - (c) Locals are refused, so each becomes an export.
- **R13. The app's entry files** (`web.main.tsx`, `index.css`) sit outside any module folder. `index.html:22` and
  `vite.config.ts:128,138` name them.
  - (a, recommended) They stay at `src/web` as the entry.
  - (b) A `Shell/` home, with 3 config lines changed.
- **R14. The shell's access pieces.** `StalePage`, `OrganizationPicker`, `UserMenu`, `OfThisPage.rules.ts` and the
  role words read only access.
  - (a, recommended) The role words and `StalePage` go to access-web; the sidebar menus and `OfThisPage` stay in the app.
  - (b) All of them go to access-web.
  - (c) None go.
- **R15. The app layer holds neither `value` nor `hook`.** `Initials`, `GallerySelection`, `JobQuestion`, `View` and
  `JobFilter` are UI shapes.
  - (a, recommended) Add `app` to `value`'s holders in the same batch.
  - (b) They stay `.schema.ts`, unlike the slices.
- **R16. The vendored `ui/src/hooks/use-data-table.ts:37` imports `@inventory/ui/PageRuntime`.** One page runtime and one
  pattern key per kind both remove that key, and the file is never touched.
  - (a, recommended) The kit keeps an exact `./PageRuntime` key to a `Page.runtime.ts` that re-exports the foundation's,
    ledgered like the 113 vendored keys.
  - (b) Edit that one import line in the vendored file.
- **R17. Forms step 7 deletes the vendored `ui/src/components/form.tsx`**, against "the 113 vendored files are never
  touched".
  - (a, recommended) A deletion the goal decided is allowed; "never touched" means never edited.
  - (b) Keep `form.tsx`.
- **R18. Sign-in and sign-out as writes.** `signInAs`, `signOut` and `signInWithPassword` are Effects. The decision makes
  every write an atom, but names only registry-taking functions.
  - (a, recommended) Make them write atoms. 5 callers in the app change, tested by `session.test.ts`.
  - (b) They stay Effects as building blocks of other atoms.

## 3. Counts

| Package | Renamed or moved only | Split (files → result) | Rewritten (tested logic) | Deleted | Stays |
| --- | --- | --- | --- | --- | --- |
| client (18) | 4: `Call.runtime`, `Http.browser`, 2 internal schemas | 7: Api 2, Connection 2, Member 4, Model 2, Optimistic 2, SayError 3, Tab 2 | 1: `askWhoIsSignedIn` becomes a write atom | 1 (`unknownError.adapter.ts`) + 2 moved out to the foundation package (PageRuntime, Storage) | 4 (Chunk, Early, File, Locks) |
| access/web (11) | 6: Access.data, Access.runtime, AddPerson.form (one atom out), authWords, forms, Session.decode | 4: AuditEvents 3, People 6, Session 7, SignIn 6 | 4: sign-in/out Effects → write atoms; `SessionView`/`StalePage` interfaces → schemas; `Attempt` taggedEnum → schema; `PersonRow` type → schema | 0 | 1 (identity, R8) |
| form (3) | 0 | 2: Form 6, FormHook 4 | 1: one `makeForms`, `useForm(definition)` as a hook, `withForm` removed | 0 | 1 (identity, R8) |
| app web (28) | 16: AppShell, BrandMark, ThemeToggle, Api.runtime, DevTools, Failures ×2, Models, OfThisPage, Otlp, Settings, Telemetry, TraceContext, Preload, App (export renamed), Root.atoms → Page.runtime | 8: AppSidebar 5, SignedIn 3, ActivityPage 2, JobsReview 4, GridGallery 3, ReviewGallery 5, Root.component 2, Workspace 2 | 1: Actor glue (the side-effect import made explicit) | 1 (`lib/Form.rules.ts`, with its test) | 2 (web.main, index.css) |

- **New files:** about 56. Client 10, foundation package 4 (Page.runtime, Storage, Window, Keyed), access-web 18,
  form 8, app 16.
- **Atoms that move out of non-atoms files:** 59. Access 21 (SignIn 10, People 6, AuditEvents 4, `addOpen` 1), form 2
  (`states`, `boxRefOf`), app 36 (Shell 7, Activity 1, galleries 28). On top of these, about 40 non-atom exports leave
  the client's `.atoms.ts` files.
- **Local components that leave screens:** 3 (`AddPersonDialog`, `AddPersonFields`, and `CreateOrganization`, a second
  page in one file). Also 2 screens become components (`AuditEvents`, `JobsReview`), and 8 local parts of component files
  are renamed with their stem (R12).
- **Exported names that change:** about 18. Client 2 (re-exports of `Commit` and `browserLocks` removed); access 1
  (`addOpen` → `addPersonOpen`); form 7 (4 `Form*` components, second `makeForms`, `withForm`, `useForm`); app 8 (4
  default exports → named, 4 Actor re-exports removed). Also 4 signatures change (`askWhoIsSignedIn` and the 3 sign-in/out
  writes).
- **Import lines in other packages that change:** about 178. The client has 152 outside itself (catalog web 88, app src
  and tests 46, access web 18); access-web 21 (app 10, app tests 11); form 5. Every line changes once, by command,
  under the pattern keys. Inside the app, the 17 `@/` lines and 26 test lines also change. Outside these four packages,
  the kit (2 + 1 vendored) and review (1) lines for the page runtime change too.

## 4. Risks to the person using the app

1. **Lazy chunks named by specifier.** `Workspace.component.tsx:49-64` loads ImportPage, ItemsPage, `@/pages/ActivityPage.screen`
   and `@inventory/access-web/People`. `Preload.browser.ts:204,213-223` prefetches the same modules by its own
   specifiers. `App.component.tsx:129,134,142` loads the workspace and the galleries. The two sides must change in the
   same commit, or the prefetch fetches nothing useful and the first page waits for its code. Each deploy that renames a
   file also renames its chunk: an open tab then meets `ChunkNotLoaded` and reads "A newer version is out" with Reload.
   That is handled, but every rename step will show it to whoever has the app open.
2. **`module.default`.** `App.component.tsx:129` (`Workspace`), `:135` and `:143` (galleries) read default exports. Renaming
   them to named exports must change these lines, or the workspace draws nothing after sign-in.
3. **Work done at import.** `lib/Actor.atoms.ts:22` calls `configureSession` when `SignedIn` imports it. That call
   starts the first screen's preload for a returning person (`Session.atoms.ts:80-85`). Moved later in the load, the
   workspace arrives after the session answer, and the first paint is slower. `Session.atoms.ts:59` forks the
   decoder's import at load, `Workspace.component.tsx:55` prefetches the import page at load, and `Api.atoms.ts:69` makes
   the tab's `Reactivity` at load. Each must stay in one module instance, loaded as early as today.
4. **The first download.** `Session.atoms.ts` is in it, and so is `SignIn` (Lighthouse 97 against 76, recorded at
   `SignedIn.component.tsx:2-5`; `Session.decode.ts` exists to keep Schema out). Turning `SessionView` and `StalePage`
   into schemas (`Session.atoms.ts:174,330`) and splitting the session's files can pull more of `effect/Schema` into
   the first chunk. Measure it before merging.
5. **Storage keys and names copied literally.** `"signed-in"`, `"signed-out-here"` and `"session-ended"`
   (`Session.atoms.ts:87-88,127`); `"inventory:signed-in-changed"` (l.119); `"inventory:tab"` (`Tab.atoms.ts:25`); lock
   names `inventory-tab:` and `inventory-taking:` (l.43, 52); the event `"inventory:server-answered"`
   (`Connection.atoms.ts:22`). A change signs nobody out, but it loses the sign-in hint (a placeholder instead of the
   sign-in page at once). It also loses the tab's id, and then another tab can take up the drafts this tab kept.
6. **Identity strings.** `$AccessWebId.create("Access")` makes the Context key of `AccessClient`
   (`Access.runtime.ts:21,39`). There are also `create("Session")`, `create("AddPerson")` and `$FormId.create("Form")`,
   and review's `create("browser")` (`review/src/internal/browser.ts:17`), which changes the `StorageText` identifier if
   that code joins the foundation package. Keep the literals; do not rename them to match the new folders. Span names
   such as `Effect.fn("People.setRole")` and `"Tab.ownId"` feed dashboards.
7. **Two page runtimes into one.** `web.main.tsx:39-40` installs both. If the kit's copy survives uninstalled, the kit's
   timers, files handed over and the vendored data table's work run on an empty runtime, and their failures reach no
   logger (R16).
8. **Paths in config.** `index.html:22`; `vite.config.ts:118` (`developmentPages`: missing it puts 19 kB of grid classes
   into every page's stylesheet, as its comment measured), `:128` and `:138`; `components.json` aliases `@/components`
   and `@/lib` (a `shadcn add` would write into deleted folders); `tsconfig*.json` `@/*` stays valid. The ledgers keyed by
   path need updating in the same commit: `fast-refresh.json` (Root, AppSidebar, ActivityPage, AuditEvents) and
   `promises.json` (Otlp, People, ApiRuntime).
9. **Fast refresh.** Today Root, AppSidebar, ActivityPage and AuditEvents export non-components, so an edit reloads the
   page. Moving those exports out fixes that. A new file that mixes the two brings it back.
10. **Import cycles at load.** Splitting Member, Api, SayError or the form package across files that import each other
    can throw "Cannot access ... before initialization" and leave a blank page. Watch Member.rules ↔ Member.atoms, Api ↔
    Member, SayError ↔ Chunk/File, and Form.hook ↔ Form.component.
11. **Keying.** If `Atom.family` became the one way (R3 b), screens returning within 5 minutes could show their skeleton
    instead of the kept rows.
12. **TanStack keys.** Renaming `TextField` to `FormTextField` must keep the `fieldComponents` keys. Otherwise
    `<field.TextField>` (`People.screen.tsx:192-199`) draws nothing.
13. **Routes and workers.** None are built from file paths here: routes are literals (`Workspace.component.tsx:66`,
    `appPages`), and no worker is loaded by URL in these four packages. Tests: `vi.mock` by specifier
    (`workspace.test.ts:45-48`) stops mocking silently if the specifier changes and the mock does not.

## 5. Order of work (each step leaves the app working; one pull request each)

1. **Foundation browser package** (`create-package --family foundation`): `Page.runtime.ts`, `Storage.browser.ts`,
   `Window.browser.ts`. The client, access, the kit (`SaveFile`, `Theme`) and review switch to it, and `web.main` installs
   one runtime. The kit keeps the `./PageRuntime` key (R16). Check: a timer, a file save and a toast all log once.
2. **Form package split**: `Form.ts` and `FormHook` into kinds, one `makeForms`, `useForm(definition)`, `Form*`
   components with TanStack's keys unchanged. Update the 5 access lines. Check on screen: Add person with a bad email.
3. **access-web module folders, moves only**: the five folders, the pattern keys, the 21 app import lines and the ledger
   entries. No splits.
4. **access-web splits, except SignIn**: People (dialog out, atoms out), AuditEvents → component, the Session split, the
   role-word table merged. Look at People and Activity on screen.
5. **Forms step 4** (the goal's): sign-in and sign-up forms in `SignIn/`. Then SignIn's split: `CreateOrganization.screen.tsx`,
   the remaining atoms, rules and values.
6. **Client flat kinds, exact keys kept**: internal schemas out, `Call.runtime`, `Http.browser`, `Model.runtime`, and the
   Api, Connection, Tab and Optimistic splits.
7. **Client pattern keys**: the 152 import lines rewritten by command.
8. **SayError split** (R5) and the **Member split** with `askWhoIsSignedIn` as a write atom. That is tested logic, and it
   touches 6 caller files.
9. **Keying** (after R3): `perKey` to the foundation package, and the house `Atom.family` calls switched, one package
   at a time.
10. **App module folders, moves only**: `Shell/`, `Activity/`, `Gallery/`, `Runtime/`, `Telemetry/`; `vite.config.ts:118`,
    `components.json`, the tests' paths and the ledgers. Delete `lib/Form.rules.ts` and its test, or wait for forms step 7.
11. **App splits**: atoms out of Shell and Activity, parts named with their stem, default exports → named (with
    `App.component.tsx:129-143` in the same commit), `pageRegistry` to `Runtime/Page.runtime.ts`, the Actor glue as an
    explicit side-effect import.
12. **Galleries split** (dev only; checked at `/gallery/review` and `/gallery/grid`).
13. **Sign-in and sign-out as write atoms** (R18), after step 11, because their callers are in `Shell/`.
