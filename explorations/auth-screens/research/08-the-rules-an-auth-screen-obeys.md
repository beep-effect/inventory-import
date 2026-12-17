---
type: Research
title: The rules an auth screen obeys
description: A working guide, read on 2026-12-16 (branch auth-ui/exploration, main at 42adec8bc8), to every binding rule a port of better-auth-ui pieces must meet here. It gives the file kinds with one exemplar and the law for each, how a multi-step flow is modelled, how atoms are used, where words and Spanish go, the tests and the proof on screen, every recorded decision that binds an auth screen, and the shape of a packet and a goal.
---

# The rules an auth screen obeys

This report is for the person who builds the port. It says what the repository already decided, so the plan
does not ask again. Nothing was built. One check was run, the documents check on this file. Where a line was not checked it says "not
checked".

The auth screens are `packages/access/web/src` (110 source files in seven module folders: Access, AuditEvents,
People, Consent, Device, Session, SignIn; [package.json:71](../../../packages/access/web/package.json)). The shell
is `apps/inventory/src/web/Shell`.

Three facts shape everything below.

1. **Every rule has a check.** A file's ending is its kind, and `bun run beep laws <law>` refuses what the kind
   does not hold ([docs/map.md:15](../../../docs/map.md), [docs/architecture.md:659](../../../docs/architecture.md)).
   `bun run check` runs them all.
2. **The auth screens do not yet meet the grammar's best shape.** `packages/access/web` has no `.state.ts` file.
   Its flows are loose atoms and booleans (section 2). Most of its words are English constants outside the
   catalogs, and the three catalogs it has hold no Spanish (section 4).
3. **Several better-auth-ui surfaces are closed by recorded decisions**: invitations, renaming oneself, deleting
   an organization, an API-keys page, a billing page, an SSO settings panel, creating an account with Google or
   Microsoft, phone sign-in (section 6).

## 1. The file kinds a capability module takes

A module is a folder `src/<Module>/`. A file is `<Stem>.<kind>.ts` or `.tsx`. A value object is
`<Module>/values/<Name>.value.ts`. Tests mirror it under `test/<Module>/`. A new module folder is added to
`beep.modules` in the package's `package.json`
([docs/architecture.md:659](../../../docs/architecture.md), law `module-folders`,
[docs/laws.md:929](../../../docs/laws.md)). A new package is made with
`bun run beep create-package <name> --family <family>`, never copied
([docs/standards/new-packages.md](../../../docs/standards/new-packages.md)).

| Ending | What it holds | Copy this file | Laws that check it |
| --- | --- | --- | --- |
| `.value.ts` | One value object and what is worked out of it. One schema, its type, its written-out `Encoded` namespace. | [AuthStep.value.ts:22](../../../packages/access/web/src/Access/values/AuthStep.value.ts) (a `LiteralKit` of nine steps). The map's own example is [Count.value.ts](../../../packages/catalog/contract/src/Item/values/Count.value.ts). | `block-files`, `boundaries`, `pattern-keys`, `module-folders`, `opaque-structs`, `schema-types`, `encoded` ([docs/map.md:18](../../../docs/map.md)) |
| `.state.ts` | One machine: `State`, `Message`, `Intent`, `initial`, `update`. Pure. No atom, no service. | [ItemEditor.state.ts:25](../../../packages/catalog/web/src/Items/ItemEditor.state.ts) (small), [Upload.state.ts](../../../packages/catalog/web/src/Upload/Upload.state.ts) (717 lines, many steps). No auth file exists yet. | `block-files` (rule `state`), `boundaries`, `pattern-keys` ([docs/map.md:27](../../../docs/map.md)) |
| `.atoms.ts` | Atoms, write atoms and functions that answer an atom. No literal constant, exported schema, hook, component or JSX. | [People.atoms.ts:41](../../../packages/access/web/src/People/People.atoms.ts) | `block-files`, `boundaries`, `atom-names`, `atom-builds` ([docs/map.md:67](../../../docs/map.md)) |
| `.runtime.ts` | The context's atom runtime, the factories that make a kit of atoms, and what works through the registry. | [Access.runtime.ts:52](../../../packages/access/web/src/Access.runtime.ts) (`AccessClient`, `accessApi`). For forms: [AccessForms.runtime.ts:53](../../../packages/access/web/src/Access/AccessForms.runtime.ts). | `block-files`, `boundaries`, `atom-builds`, `runs` ([docs/map.md:68](../../../docs/map.md)) |
| `.rules.ts` | Functions that ask for no service. A function that builds a sentence is named `...Sentence` and lives here. | [AuthWords.rules.ts:21](../../../packages/access/web/src/Access/AuthWords.rules.ts) (`authSentence`). The map's example is [ItemSearch.rules.ts](../../../packages/catalog/domain/src/Item/ItemSearch.rules.ts). | `block-files`, `boundaries`, `pattern-keys`, `dual`, `words` ([docs/map.md:31](../../../docs/map.md)) |
| `.data.ts` | Tables of constants. A value named `...Words` is such a table. May name a component, draws no JSX. | [Access.data.ts](../../../packages/access/web/src/Access.data.ts) (`accessKeys`, `roleWords`) | `block-files`, `boundaries`, `words` ([docs/map.md:75](../../../docs/map.md)) |
| `.catalog.ts` | The words for the cases of a schema, per language. | [SignOut.catalog.ts:17](../../../packages/access/web/src/Session/SignOut.catalog.ts) (web, with a plural). The map's example is [RowReason.catalog.ts](../../../packages/catalog/contract/src/Import/RowReason.catalog.ts). | `block-files`, `boundaries` ([docs/map.md:22](../../../docs/map.md)); the four locale laws of section 4 |
| `.form.ts` | One form: the schema of its fields, the rules across them, its submit. No component, no hook. | [AddPerson.form.ts](../../../packages/access/web/src/People/AddPerson.form.ts) (one form), [SignIn.form.ts](../../../packages/access/web/src/SignIn/SignIn.form.ts) (506 lines, sign-in and sign-up) | `block-files`, `boundaries` ([docs/map.md:69](../../../docs/map.md)); FO-1 to FO-8 are judged in review ([docs/standards/forms.md:10](../../../docs/standards/forms.md)) |
| `.component.tsx` | React components that are no screen. Each is named `<Stem>` or starts with it. Its props type is `<Component>Props`. An event prop is `on<X>`. | [PeopleTable.component.tsx](../../../packages/access/web/src/People/PeopleTable.component.tsx); for a dialog that speaks from a catalog, [SignOutDialog.component.tsx:40](../../../packages/access/web/src/Session/SignOutDialog.component.tsx) | `block-files`, `boundaries`, `pattern-keys`, `component-names`, `props-types`, `event-props`, `ref-callbacks`, `fast-refresh` ([docs/map.md:78](../../../docs/map.md)) |
| `.screen.tsx` | One component, the screen. It places components and reads atoms. No other component, no atom built. | [PeoplePage.screen.tsx](../../../packages/access/web/src/People/PeoplePage.screen.tsx); a two-step one, [EmailCodeSignIn.screen.tsx:21](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx) | `block-files`, `boundaries`, `pattern-keys`, `component-names`, `fast-refresh`, `ref-callbacks`, `screens` ([docs/map.md:66](../../../docs/map.md)) |
| `.browser.ts` | A browser API, as calls that answer an `Option` or an `Effect`. No constant, schema, hook or component. | [Session.browser.ts](../../../packages/access/web/src/Session/Session.browser.ts); the Better Auth client, [Auth.browser.ts](../../../packages/access/web/src/Access/Auth.browser.ts) | `block-files`, `boundaries`, `runs` ([docs/map.md:80](../../../docs/map.md)) |

Notes for the builder.

- **What a package hands out.** `@inventory/access-web` exports seven patterns only: `*.screen`, `*.component`,
  `*.atoms`, `*.runtime`, `*.data`, `*.value`, `*.browser`
  ([package.json:14](../../../packages/access/web/package.json)). Its `.rules.ts`, `.catalog.ts` and `.form.ts`
  files are private to the package. A new `.state.ts` is private too unless a key is opened, which
  `pattern-keys` checks.
- **A `.hook.ts` is not the way.** The kind exists for a function a framework calls back
  ([docs/map.md:79](../../../docs/map.md)). React's state hooks are refused in our code (section 3), so a ported
  `useXyz` becomes atoms.
- **A schema that is no value object** has no web kind: `.schema.ts` is not offered to the web layer
  ([docs/map.md:19](../../../docs/map.md)). Today's auth code keeps such shapes private inside an atoms file
  ([Authenticator.atoms.ts:29](../../../packages/access/web/src/Session/Authenticator.atoms.ts)). An exported one
  must be a `.value.ts`.
- **Kit components** come from `@inventory/ui/components/*`, never from `@ui-sdk/*` directly; colour comes from
  tokens; a raw `button` or `input`, a hex value and a palette colour are refused
  ([docs/ui.md:17](../../../docs/ui.md)). Look in [docs/kit.md](../../../docs/kit.md) before building one
  ([docs/standards/building-screens.md:10](../../../docs/standards/building-screens.md)).
- **One filled primary button per surface**, last in the top-right action group
  ([docs/ui.md:39](../../../docs/ui.md)). `EmailCodeFlow` already takes a `primary` flag for this
  ([EmailCodeFlow.component.tsx:44](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx)).
- **Imports.** Each Effect module whole from its own path under its one name; `bun run beep laws imports --write`
  repairs ([docs/standards/effect-imports.md](../../../docs/standards/effect-imports.md),
  [docs/standards/imports.md](../../../docs/standards/imports.md)).
- **Identity.** A schema is annotated with `$I.annotate(...)` from the package's `src/internal/identity.ts`
  ([docs/building.md:46](../../../docs/building.md)).
- **A new web package** must also be named in two stylesheet lists, `@source` in
  `apps/inventory/src/web/index.css` and `screenPackages` in `vite.config.ts`; law `screens` checks it
  ([docs/architecture.md:659](../../../docs/architecture.md)). Adding files to `packages/access/web` needs
  neither.

## 2. How a multi-step flow is modelled

### What the rules say

| Question | Rule | Where |
| --- | --- | --- |
| A finite set of names with no data (which view, which step) | `LiteralKit([...])` from `@beep/schema/LiteralKit`. Read it with `.match`, `.matchOrElse`, `.is.<Name>`, `.Enum`. | SF-6, [docs/standards/schema-first.md:204](../../../docs/standards/schema-first.md); [AuthStep.value.ts:22](../../../packages/access/web/src/Access/values/AuthStep.value.ts) |
| Cases that carry data (the address a code went to, the recovery codes shown once) | `S.TaggedUnion({...})`. Read it with `.match`, `.cases.<Name>.make`, `.guards.<Name>`, `.isAnyOf`. | SF-6; [ItemEditor.state.ts:25](../../../packages/catalog/web/src/Items/ItemEditor.state.ts) |
| A union that never crosses a wire and is never stored | `Data.TaggedEnum` is allowed. | SF-6, same lines |
| Member names | PascalCase. Any other case needs a `// literal-case: <why>` mark. | [docs/laws.md:177](../../../docs/laws.md); trait [literals-are-pascal-case](../../../.agents/traits/literals-are-pascal-case.md); a marked example is [SocialSignIn.catalog.ts](../../../packages/access/web/src/SignIn/SocialSignIn.catalog.ts) |
| Telling cases apart | The union's own match. `switch`, `_tag ===` and an if-chain over a union are refused. | laws `unions`, `tags`, `switch` ([docs/laws.md:219](../../../docs/laws.md)); traits [match-with-the-owning-union](../../../.agents/traits/match-with-the-owning-union.md), [match-on-the-extracted-value](../../../.agents/traits/match-on-the-extracted-value.md) |
| Two booleans that describe one thing | One union. | trait [one-union-per-question](../../../.agents/traits/one-union-per-question.md) |
| A struct that is data | `S.Opaque` class with a brand and a written-out `Encoded` namespace. | SF-9, [docs/standards/schema-first.md:332](../../../docs/standards/schema-first.md); laws `opaque-structs`, `encoded` |
| A failure | A typed tagged error in the Effect. No `throw`, no `try`, no Promise in our code. | laws `throw`, `try`, `promises` ([docs/laws.md:478](../../../docs/laws.md), [docs/laws.md:510](../../../docs/laws.md)); [docs/standards/no-throw.md](../../../docs/standards/no-throw.md) |

### The state file

A web state file is one machine, read whole as `import * as XState from "./X.state.ts"`
([docs/ui.md:107](../../../docs/ui.md)). The exemplar is
[ItemEditor.state.ts](../../../packages/catalog/web/src/Items/ItemEditor.state.ts):

| Export | Line | What it is |
| --- | --- | --- |
| `State` | 25 | `S.TaggedUnion({ Closed: {}, Open: {...} })`, annotated with `$I.annotate` |
| `Message` | 99 | what can happen: `Opened`, `Reopened`, `DraftKept`, `Saved`, `Closed` |
| `Intent` | 136 | what the machine asks the outside to do: `Send: { save }` |
| `initial` | 156 | `State.cases.Closed.make({})` |
| `update` | 163 | a `dual` of two arguments that returns `{ state, intents }`; its body is `Message.match(message, {...})` (line 194) and it narrows with `State.guards.Open(state)` (line 200) |

The atoms file runs it. [ItemEditor.atoms.ts:72](../../../packages/catalog/web/src/Items/ItemEditor.atoms.ts)
builds an `Atom.Writable<State, Message>`; line 86 calls `ItemEditorState.update(current, message)` and carries
out the intents. Its test is
[ItemEditor.state.test.ts](../../../packages/catalog/web/test/Items/ItemEditor.state.test.ts).

### What the auth flows are today

None of them is a state file. This is the largest gap between the code and the grammar.

| Flow | How it is held today | Where |
| --- | --- | --- |
| Email-code sign-in (ask, then redeem) | `destination = Atom.make(O.none<Redacted<string>>())`; two `Atom.fn` writes, `ask` and `redeem`. The screen branches on `O.isSome(to)`. | [EmailCodeSignIn.atoms.ts:20](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignIn.atoms.ts), [EmailCodeSignIn.screen.tsx:27](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx) |
| The shared two-step code form (verify address, reset password, change address) | Props `awaitingCode: boolean` and `done: boolean`. | [EmailCodeFlow.component.tsx:37](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx), [EmailCodeFlow.rules.ts:43](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.rules.ts) |
| Authenticator enrol, challenge and recover | A bag of atoms (`enrollment.status`, `send`, `byPassword`, `byEmail`, `activate`) and three boolean atoms: `authenticatorOpen`, `recoveryCodeChosen`, `browserTrusted`. The second-factor write ends with `window.location.replace("/")`. | [Authenticator.atoms.ts:202](../../../packages/access/web/src/Session/Authenticator.atoms.ts), lines 246, 253, 266 |
| Which sign-in view shows | A `LiteralKit`: `Password`, `EmailCode`, `WorkAccount`, `ResetPassword`, `VerifyAddress`, `Handoff`. | [SignInView.value.ts:21](../../../packages/access/web/src/SignIn/values/SignInView.value.ts) |
| Passkeys | `passkeysOpen = Atom.make(false)` and a `perKey` kit of `list`, `add`, `remove`. | [Passkey.atoms.ts:20](../../../packages/access/web/src/Session/Passkey.atoms.ts) |

A port of an enrol, challenge or recover flow should be written as a state file. A sketch, not compiled, of the
shape the rules ask for:

```ts
// Enrollment.state.ts (sketch)
export const State = S.TaggedUnion({
  Closed: {},
  Confirming: { by: ConfirmBy },                       // ConfirmBy: LiteralKit(["Password", "EmailCode"])
  Scanning: { totpURI: Secret, backupCodes: S.NonEmptyArray(Secret) },
  Done: {}
}).pipe($I.annotate("EnrollmentState", { description: "..." }))
export const Message = S.TaggedUnion({ Opened: {}, Confirmed: { material: Material }, Activated: {}, Closed: {} })
export const Intent = S.TaggedUnion({ Send: { activate: Secret } })
export const initial = State.cases.Closed.make({})
export const update = dual(2, (state, message) => Message.match(message, { ... })) // returns { state, intents }
```

### AsyncResult

- When code chooses between two or more states of one `AsyncResult`, it uses `AsyncResult.match`,
  `matchWithError` or `matchWithWaiting`. A lone guard may stay
  ([match-async-results](../../../.agents/traits/match-async-results.md), lines 4 and 10;
  [goals/async-result-match/SPEC.md](../../../goals/async-result-match/SPEC.md), done).
- The auth screens still hold lone guards: `AsyncResult.isFailure(signingIn) && !signingIn.waiting`
  ([EmailCodeSignIn.screen.tsx:31](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx)). A state
  file that takes the answer as a `Message` removes them.
- A screen shows the four async states: loading, empty, error, there ([docs/ui.md:64](../../../docs/ui.md)).
- Waiting for an atom by hand is refused (`beep/no-manual-atom-wait`,
  [.oxlintrc.atoms.jsonc:13](../../../.oxlintrc.atoms.jsonc)); use `AtomRegistry.getResult` or `toStream`
  ([docs/laws.md:744](../../../docs/laws.md)).

### Redacted values

- A password, a code, an address in flight, a TOTP URI and each recovery code is
  `S.String.pipe(S.RedactedFromValue)` in its schema
  ([Authenticator.atoms.ts:29](../../../packages/access/web/src/Session/Authenticator.atoms.ts), lines 37 and 38).
- It is opened once, with `Redacted.value`, at the request
  ([Authenticator.atoms.ts:92](../../../packages/access/web/src/Session/Authenticator.atoms.ts), line 150).
- A native form is read through `readScalarForm(Fields)` from `@inventory/form/ScalarForm.browser`, which decodes
  the submitted form into the schema; a component never reads `event.target.value` into a string
  ([EmailCodeFlow.rules.ts:16](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.rules.ts); trait
  [decode-the-active-form-submission](../../../.agents/traits/decode-the-active-form-submission.md)).
- Nothing redacted is logged (law `logging-privacy`, [docs/map.md:89](../../../docs/map.md)). A state that holds
  recovery codes must not be kept by saved progress; sign-out erases what the browser kept
  ([docs/standards/saved-progress.md:27](../../../docs/standards/saved-progress.md)).

## 3. How effect/reactivity and @effect/atom-react are used here

State is atoms. Atoms are built only in `.atoms.ts` and `.runtime.ts` files
([docs/ui.md:84](../../../docs/ui.md), [docs/ui.md:92](../../../docs/ui.md); law `atom-builds`,
[docs/laws.md:837](../../../docs/laws.md)). A component reads them with the hooks of `@effect/atom-react`
(`useAtomValue`, `useAtomSet`, `useAtom`:
[EmailCodeSignIn.screen.tsx:7](../../../packages/access/web/src/SignIn/EmailCodeSignIn.screen.tsx)).

| Need | Use | Exemplar |
| --- | --- | --- |
| A value the screen holds | `Atom.make(initial)` | [EmailCodeSignIn.atoms.ts:20](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignIn.atoms.ts) |
| A derived value | `Atom.readable`, `Atom.map` | `peopleRows` in [People.atoms.ts](../../../packages/access/web/src/People/People.atoms.ts); `actor` in [Session.atoms.ts:219](../../../packages/access/web/src/Session/Session.atoms.ts) |
| An action (a mutation) | `Atom.fn((input, get) => Effect)`. Its value is the `AsyncResult` of the last press. | [EmailCodeSignIn.atoms.ts:26](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeSignIn.atoms.ts), [Passkey.atoms.ts:45](../../../packages/access/web/src/Session/Passkey.atoms.ts) |
| A call to our API | `makeApiAtoms(tag)` gives `query`, `write`, `send`, `ask`. The slice's root runtime exports `<Context>Client` and `<context>Api`. | [Api.runtime.ts:711](../../../packages/client/src/Api.runtime.ts); [Access.runtime.ts:59](../../../packages/access/web/src/Access.runtime.ts) |
| A list that stays fresh | `accessApi.query(..., { keep: "Unwatched", reactivityKeys: O.some(accessKeys.people) })` wrapped in `shown(...)`. Keys live in the slice's `.data.ts`. | [People.atoms.ts:41](../../../packages/access/web/src/People/People.atoms.ts); `invalidate(keys)` at [Api.runtime.ts:92](../../../packages/client/src/Api.runtime.ts) |
| A write the person sees at once | `optimisticWrite({ send, changes: [optimisticChange(...)], failed, settled, onAnswer })` | [People.atoms.ts:84](../../../packages/access/web/src/People/People.atoms.ts) |
| State per key (per member, per target account) | `perKey((key) => kit)` from `@beep/browser/PerKey`. The name ends `Of`. | [PerKey.runtime.ts:34](../../../packages/foundation/browser/browser/src/PerKey.runtime.ts); `passkeySettingsOf` at [Passkey.atoms.ts:27](../../../packages/access/web/src/Session/Passkey.atoms.ts); `reviewedRecoveryOf` at [Authenticator.atoms.ts:175](../../../packages/access/web/src/Session/Authenticator.atoms.ts) |
| State that belongs to the signed-in member and is dropped on a switch | `ofMember(() => initial)`, `keptOfMember` | [People.atoms.ts:22](../../../packages/access/web/src/People/People.atoms.ts); [ItemEditor.atoms.ts:53](../../../packages/catalog/web/src/Items/ItemEditor.atoms.ts) |
| State scoped to one mounted subtree (a dialog's draft) | `ScopedAtom.make((input) => Atom.make(...))` from `@effect/atom-react/ScopedAtom`. The name ends `Scope`. Used as `<XScope.Provider value=...>` and `useAtom(XScope.use())`. | [EditForm.atoms.ts:17](../../../packages/review/src/Row/EditForm.atoms.ts), [EditForm.component.tsx:47](../../../packages/review/src/Row/EditForm.component.tsx) |
| A form | `makeForms` through the context's forms runtime, one `<Name>.form.ts` each. A one-box action stays on atoms. | [AccessForms.runtime.ts:53](../../../packages/access/web/src/Access/AccessForms.runtime.ts); [goals/forms/SPEC.md](../../../goals/forms/SPEC.md) |
| The session after a sign-in | `get.set(refreshSession, undefined)` inside the action. | [Passkey.atoms.ts:46](../../../packages/access/web/src/Session/Passkey.atoms.ts); [Session.atoms.ts:285](../../../packages/access/web/src/Session/Session.atoms.ts) |
| The registry, outside React | `AtomRegistry`; an Effect that must outlive the page uses `outlivesThePage`. | [Api.runtime.ts:252](../../../packages/client/src/Api.runtime.ts); tests in section 5 |
| The reader's words | `useAtomValue(readerWording).say(book)` | [Reader.atoms.ts:63](../../../packages/client/src/Reader.atoms.ts) |

Atom names: a keyed family ends `Of`, a scope ends `Scope`, and the rest are plain nouns or verbs (law
`atom-names`, [docs/laws.md:856](../../../docs/laws.md); [docs/ui.md:100](../../../docs/ui.md)). One way to key an
atom exists, `perKey`
([PerKey.runtime.ts](../../../packages/foundation/browser/browser/src/PerKey.runtime.ts) names its decision).

Before writing any coordination, look for the installed primitive: `Atom.optimistic`, `Atom.optimisticFn`,
`AtomRegistry.getResult`, `AtomRegistry.toStream`, an effect atom's scope
([effect-first-development/SKILL.md](../../../.agents/skills/effect-first-development/SKILL.md), lines 17 to 30;
trait [compose-effect-reactivity-primitives](../../../.agents/traits/compose-effect-reactivity-primitives.md)).

### What is refused

All of it is in [.oxlintrc.atoms.jsonc](../../../.oxlintrc.atoms.jsonc), which `bun run check` runs.

| Refused | Line |
| --- | --- |
| `React.useState`, `useReducer`, `useMemo`, `useCallback`, `useEffect`, `useLayoutEffect`, `useInsertionEffect`, `useContext`, `useSyncExternalStore`, `useImperativeHandle`, `use`, `useOptimistic`, `useActionState`; `ReactDOM.useFormStatus`, `useFormState` | from 98 |
| Any import of `@tanstack/react-query` | 33, 62 |
| `@tanstack/store`, `@tanstack/react-store`, `use-sync-external-store`; `useSelector` and `useStore` of `@tanstack/react-form` | not checked line by line |
| ui-sdk's own state hooks: `useAsyncOptions`, `usePreference`, `useShortcut`, `useShortcutHint` | 48, 53, 58 |
| The kit's `use-debounced-callback` | 21 |
| Waiting on an atom by hand (`beep/no-manual-atom-wait`) | 13 |

Kept: the hooks of `@effect/atom-react`, `useRef` for a DOM node only, `useId`, `useDeferredValue`,
`useTransition` ([.oxlintrc.atoms.jsonc:6](../../../.oxlintrc.atoms.jsonc)). A ref callback keeps its scope read
beside it (law `ref-callbacks`).

What this means for a port: a better-auth-ui component that holds its step, its pending flag or its fetched
data in React hooks, a query client or a context provider cannot be copied in. Its markup and layout can be
kept; its state is rewritten as a state file plus atoms. Which hooks each better-auth-ui file uses was not
checked in this report.

Requests: every request goes through the client (`request` from `@inventory/client/Http.browser`, or the API
atoms), which names the page's member. Today the authenticator atoms post to raw `/api/auth/...` paths through
that `request` ([Authenticator.atoms.ts:92](../../../packages/access/web/src/Session/Authenticator.atoms.ts));
other steps go through the typed `auth` client of
[Auth.browser.ts](../../../packages/access/web/src/Access/Auth.browser.ts), which is loaded lazily and maps a
missing chunk to its own failure.

## 4. Words and locales

### Where a sentence goes

| The words | Where they go | Law or rule |
| --- | --- | --- |
| A sentence a person reads, with or without a count or a name | A case of a schema and an entry in a `.catalog.ts`: `{ cases, en: {...}, es: {}, "es-MX": {} } satisfies Book<typeof Cases>` (`@beep/locale/Catalog`). Entries are MessageFormat 2, so a plural is in the entry. | [docs/standards/locale.md:14](../../../docs/standards/locale.md); [SignOut.catalog.ts:46](../../../packages/access/web/src/Session/SignOut.catalog.ts) |
| Saying it | `const say = useAtomValue(readerWording).say(book)`, then `say(Title.make({}))` | [SignOutDialog.component.tsx:40](../../../packages/access/web/src/Session/SignOutDialog.component.tsx), line 64 |
| A table of fixed labels | A value named `...Words` in a `.data.ts` | [docs/ui.md:53](../../../docs/ui.md); law `words`, [docs/laws.md:978](../../../docs/laws.md) |
| A function that builds a sentence | Named `...Sentence`, in a `.rules.ts` | same |
| A failure | `sayError` (or `sayCause`, `toastCause`) from `@inventory/client/SayError.rules`, with a `refusal:` that maps a `BetterAuthRefused` to `authSentence({ refused, step })` | [EmailCode.rules.ts:20](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCode.rules.ts); [AuthWords.rules.ts:21](../../../packages/access/web/src/Access/AuthWords.rules.ts); [docs/standards/errors.md:10](../../../docs/standards/errors.md) |
| Better Auth's own codes | A contract catalog that a screen never shows. | [AuthRefusal.catalog.ts](../../../packages/access/contract/src/Session/AuthRefusal.catalog.ts) |
| A status | Words plus colour through `StatusPill`. | [docs/ui.md:48](../../../docs/ui.md) |
| A number, a date, a list | The reader's `Formatters`; no `toLocaleString`, no hand plural helper, no message inside a schema. | laws `locale-format`, `plural-helpers`, `schema-messages` ([docs/laws.md:919](../../../docs/laws.md), 945, 970) |
| Left and right | Logical classes (`ms-`, `pe-`, `start-`), never `ml-`, `pr-`, `left-`. | law `direction-classes` ([docs/laws.md:897](../../../docs/laws.md)) |

The reader's language is the person's setting, then the organization's default, then the browser's
([docs/standards/locale.md:20](../../../docs/standards/locale.md)). The picker writes through our API
([Language.atoms.ts](../../../packages/access/web/src/Session/Language.atoms.ts); decision in section 6).

### How Spanish is added

1. Write the English entry in the catalog. Leave `es: {}` and `"es-MX": {}`.
2. Run `bun run beep i18n fill --locale es`. The inventory model fills missing and stale entries and checks each
   against the English variables, plural branches and markup
   ([docs/standards/locale.md:32](../../../docs/standards/locale.md)). It finds catalog files with `git grep` over
   tracked files ([Catalog.task.ts:219](../../../apps/inventory/cli/src/commands/I18n/Catalog.task.ts)), so a new
   catalog must be added to git first. This was read, not run.
3. A filled entry is `modelEntry({ text, sourceHash, model, on, reviewed: false })`
   ([ReviewNotice.catalog.ts:11](../../../packages/catalog/contract/src/Import/ReviewNotice.catalog.ts)). An agent
   does not type Spanish by hand.
4. Check Spanish and the preview language `en-XA` on the screen and write down any English still showing
   ([docs/standards/locale.md:38](../../../docs/standards/locale.md)).

### Where the auth screens stand

- `packages/access/web/src` has three catalogs: `Session/SignOut.catalog.ts`, `SignIn/LastLogin.catalog.ts`,
  `SignIn/SocialSignIn.catalog.ts`. All three hold `es: {}` and `"es-MX": {}`
  ([SignOut.catalog.ts:56](../../../packages/access/web/src/Session/SignOut.catalog.ts),
  [LastLogin.catalog.ts:23](../../../packages/access/web/src/SignIn/LastLogin.catalog.ts),
  [SocialSignIn.catalog.ts:44](../../../packages/access/web/src/SignIn/SocialSignIn.catalog.ts)).
- The rest are English constants: `tooManyAttempts`, `emailRefused`, `signUpClosed`, `signInAsRefused`,
  `emailCodeWords` and more in
  [AuthWords.data.ts:17](../../../packages/access/web/src/Access/AuthWords.data.ts) (line 131), and labels passed
  as an `EmailCodeCopy` of plain strings
  ([EmailCodeFlow.component.tsx:23](https://github.com/beep-effect/inventory-import/blob/42adec8bc8286d01da0018d8aa8b7c080837e31d/packages/access/web/src/SignIn/EmailCodeFlow.component.tsx)). A
  Spanish reader sees these in English. Whether the locale laws hold a ledger entry for this package was not
  checked.
- Many sentences are fixed by decision (section 6). Moving one into a catalog must keep its English word for
  word.

## 5. Tests, fixtures and "seen on screen"

Test the rules where a wrong result hurts. Plumbing and screens get none by default
([docs/building.md:126](../../../docs/building.md)). Tests use `@effect/vitest`; no Promise in a test; layers are
given with `layer(...)`; many inputs are one `it.prop` from the schema; anything timed uses the `TestClock`; a
test that needs sign-in or a real database is named `*.slow.test.ts`
([docs/building.md:129](../../../docs/building.md), line 138).

| Kind | Test expected | Exemplar |
| --- | --- | --- |
| `.value.ts` | A property test from the schema (`it.prop`). The exemplar checks the names of the access screens' schemas; its other cases were not read. | [Schemas.property.test.ts](../../../packages/access/web/test/Session/Schemas.property.test.ts) |
| `.state.ts` | Each `Message` from each `State`: the next state and the intents. Pure, no registry. | [ItemEditor.state.test.ts](../../../packages/catalog/web/test/Items/ItemEditor.state.test.ts) |
| `.rules.ts` | Each sentence and each branch. | [AuthWords.rules.test.ts](../../../packages/access/web/test/Access/AuthWords.rules.test.ts) |
| `.form.ts` | The form's schema, its cross-field rules, its submit, each refusal on its box (FO-4 asks for a parity test before an old form is deleted). | [AddPerson.form.test.ts](../../../packages/access/web/test/People/AddPerson.form.test.ts), [SignIn.form.test.ts](../../../packages/access/web/test/SignIn/SignIn.form.test.ts) |
| `.atoms.ts` | Drive the registry against a test network; read the atoms and the requests sent. | [People.test.ts](../../../packages/access/web/test/People/People.test.ts), [Session.storedKeys.test.ts](../../../packages/access/web/test/Session/Session.storedKeys.test.ts) |
| `.browser.ts` | The call's answer and its failure, with the browser API stood in. | [Auth.browser.test.ts](../../../packages/access/web/test/Access/Auth.browser.test.ts) |
| `.component.tsx` with a native form | jsdom: submit the form, read what reached the action atom; secrets compared as `Redacted`. | [NativeSubmission.test.ts](../../../packages/access/web/test/Session/NativeSubmission.test.ts) |
| `.component.tsx` that is a table or a page part | Rendered with `ReactDOMServer` under a `RegistryContext`, with the toast stood in. | [People.test.ts](../../../packages/access/web/test/People/People.test.ts); [PeopleTable.test.ts](../../../packages/access/web/test/People/PeopleTable.test.ts) was read by name only |
| `.catalog.ts` | No per-catalog test was found in `packages/access/web/test`. `Book<typeof Cases>` makes a missing English case a type error. Whether a shared test walks every catalog was not checked. | none |
| `.screen.tsx`, `.runtime.ts`, `.data.ts` | None by default. A screen is proven on screen. | none |

### Fixtures for a signed-in page

| Where | How a signed-in member is given | Source |
| --- | --- | --- |
| A unit test | `accessRegistry({ network, initialValues })` builds the real typed client on a test `HttpClient` (through `provideApi`). The signed-in member is an initial value for the `actor` atom. `makeRegistry` and `mount` are beside it. | [Fixtures.ts:14](../../../packages/access/web/test/Fixtures.ts), lines 21 and 26; [Session.atoms.ts:219](../../../packages/access/web/src/Session/Session.atoms.ts); [Api.runtime.ts:76](../../../packages/client/src/Api.runtime.ts) |
| The dev server | It opens signed in as the first seeded test account (Dana Whitfield) through Better Auth's own `signIn.email`: a real session cookie, no click. Other accounts are in the user menu. | [docs/auth.md:61](../../../docs/auth.md); `developmentSignIn` at [Shell.atoms.ts:184](../../../apps/inventory/src/web/Shell/Shell.atoms.ts) |
| The sign-in page itself | `TEST_ACCOUNTS` is off in a production build, so that build always shows the sign-in page. | [docs/auth.md:65](../../../docs/auth.md), line 99 |
| A slow test | A real session against the Worker's own `fetch`. | [docs/building.md:129](../../../docs/building.md) |

### What "seen on screen" requires

- A change to what the person sees is done only when it was seen in the running app, and the message says what
  was typed and what was read. A test or an API call alone is not enough. Where nobody looked, write "not seen
  on screen" ([CLAUDE.md](../../../CLAUDE.md), "Look at it").
- Each screenshot a report names is "inspected", "shot, not inspected" or "not shot"
  ([docs/standards/handing-over.md:13](../../../docs/standards/handing-over.md)). Screenshots go to
  `.scratch/shots/`; the evidence is the text.
- Measure at 1440 x 900 and at 390 x 844 ([.claude/agents/qa.md:47](../../../.claude/agents/qa.md));
  [docs/standards/phone.md](../../../docs/standards/phone.md) holds the phone rules.
- Look at Spanish and `en-XA` too ([docs/standards/locale.md:38](../../../docs/standards/locale.md)).
- Reach a case from a real action on a fresh database, never by editing stored rows ([CLAUDE.md](../../../CLAUDE.md)).
- Read [docs/reviewing/screen-review.md](../../../docs/reviewing/screen-review.md) and
  [docs/reviewing/recurring-defects.md](../../../docs/reviewing/recurring-defects.md) before calling a screen done.
- Some flows cannot be seen locally: a passkey is bound to one host, the social buttons and One Tap need the
  integration stage, SSO and SCIM need a PostgreSQL stage, and live Google and Microsoft sign-ins are Benjamin's
  to run (section 6). For those the honest line is "not seen on screen".
- Before a commit, check changed TypeScript against the traits with `check_traits`, naming files, never a
  folder; a finding is advice; a server that did not start is "traits not checked"
  ([traits/SKILL.md](../../../.agents/skills/traits/SKILL.md)).

## 6. Every recorded decision that binds an auth screen

How this was built. The root `decisions/` folder holds 279 files. 133 matched a search of names and bodies for
sign-in, account, session, people, role, team, operator, key, passkey, two factor, handoff, language and
sign-out. 89 of those bind or touch an auth screen and are listed, with one more reached by a link (90 rows). The other 44
are about the data table, the upload, AI calls and releases, and are named after the tables. Each file was read through its title and its
first 400 to 1,300 characters, not always to its end.

The first two columns are the decision's ruling. The third column is this report's reading of it for a screen;
it is the decision's own words only where it is in quotation marks.

### Root `decisions/`

**Sign-in, sign-up and the words a refusal uses**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-11-29-a-name-of-spaces-only-at-sign-up](../../../decisions/2026-11-29-a-name-of-spaces-only-at-sign-up.md) | A name of spaces only is refused at sign-up. | The box says its empty sentence ("Give your name.", "Give the organization a name."). No new sentence for "only spaces". |
| [2026-11-29-how-sign-in-shows-a-refusal](../../../decisions/2026-11-29-how-sign-in-shows-a-refusal.md) | A sign-in refusal is a red line under the boxes, with no title. | No alert title, no toast, no dialog for a refused sign-in. |
| [2026-11-29-what-the-sign-in-and-sign-up-boxes-say](../../../decisions/2026-11-29-what-the-sign-in-and-sign-up-boxes-say.md) | The five box sentences are fixed. | Use "Give your name.", "Give your email.", "Give your password.", "Use at least 12 characters.", "Give the organization a name." word for word. |
| [2026-11-29-where-a-sign-up-refusal-about-one-box-is-said](../../../decisions/2026-11-29-where-a-sign-up-refusal-about-one-box-is-said.md) | A refusal about one box is said on that box, told by Better Auth's error code. | "Invalid email or password" stays on the form, since it names no box. A ported form must map codes to boxes, not show one banner. |
| [2026-11-29-when-a-form-field-shows-its-problem](../../../decisions/2026-11-29-when-a-form-field-shows-its-problem.md) | Problems show on Save, all at once, then as the person types. | No validation on first keystroke or on blur before the first Save. |
| [2026-11-29-where-focus-goes-when-a-form-refuses-a-save](../../../decisions/2026-11-29-where-focus-goes-when-a-form-refuses-a-save.md) | Focus goes to the first marked box. | Every ported form moves focus on a refused submit. |
| [2026-12-01-a-refused-box-keeps-its-reason-when-left](../../../decisions/2026-12-01-a-refused-box-keeps-its-reason-when-left.md) | A refused box keeps its reason when the person leaves it. | Fixed in the form kit; a ported form uses `@inventory/form` and does not clear a refusal on blur. |
| [2026-12-03-an-email-with-no-dot-after-the-at-is-refused-at-the-box](../../../decisions/2026-12-03-an-email-with-no-dot-after-the-at-is-refused-at-the-box.md) | The kit's Email rule refuses `a@b` at the box, on every screen. | Every email box uses the kit's Email schema; no own regex, no `type="email"` alone. |
| [2026-12-03-sign-in-refusals-are-said-in-the-apps-words](../../../decisions/2026-12-03-sign-in-refusals-are-said-in-the-apps-words.md) | A wrong email or password reads "The email or password is wrong. Check both, then sign in again." | Never Better Auth's "Invalid email or password". |
| [2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload](../../../decisions/2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload.md) | Every failure is said in the app's words; a missing chunk offers Reload. | A screen never renders `error.message` from Better Auth or from better-auth-ui's localization table; a failed lazy load shows the Reload sentence. |
| [2026-12-01-better-auth-refusal-words-wait-for-access-web](../../../decisions/2026-12-01-better-auth-refusal-words-wait-for-access-web.md) | The driver carries Better Auth's code; the words are `@inventory/access-web`'s. | Refusal words live in the web package (`authSentence`), keyed by the code, not in the driver. |
| [2026-12-01-better-auth-test-fetch-stand-in-is-a-promise-entry-point](../../../decisions/2026-12-01-better-auth-test-fetch-stand-in-is-a-promise-entry-point.md) | The test fetch stand-in for Better Auth is a named Promise entry point. | Tests only: a stand-in fetch may return a Promise; screen code may not. |
| [2026-12-01-better-auth-parts-before-csv-and-vocabulary](../../../decisions/2026-12-01-better-auth-parts-before-csv-and-vocabulary.md) | Order of the quality shortlist's parts. | Nothing for a screen. |
| [2026-12-01-access-contract-api-descriptions-next](../../../decisions/2026-12-01-access-contract-api-descriptions-next.md) | Order of the quality shortlist's parts. | Nothing for a screen. |
| [2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes](../../../decisions/2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes.md) | 26 fixes: Activity records only real changes, invited emails are normalised, failures reach the person in words. | A ported flow keeps these: one reference code per crash, no duplicate Activity line from a double press. |
| [2026-12-01-the-shared-form-applies-all-eleven-save-fixes](../../../decisions/2026-12-01-the-shared-form-applies-all-eleven-save-fixes.md) | 11 fixes in `@inventory/form`: a failed Save always says so, a success is never called a failure, each open form saves on its own. | A reason to use the form kit and not a hand-built submit. |
| [2026-12-01-the-screen-kit-applies-all-seventeen-fixes-and-the-latest-action-wins](../../../decisions/2026-12-01-the-screen-kit-applies-all-seventeen-fixes-and-the-latest-action-wins.md) | 17 fixes in `@inventory/ui`: the latest thing the person did wins. | A stepper or a tab strip in a ported flow never moves after a newer click. |
| [2026-12-01-when-the-records-cannot-be-reached-the-person-is-told-what-was-not-done](../../../decisions/2026-12-01-when-the-records-cannot-be-reached-the-person-is-told-what-was-not-done.md) | Title "The records could not be reached"; a read says "Nothing could be loaded just now. Try again in a moment."; a write says "Nothing was saved. Try again in a moment." | Account, session, passkey and people lists use these sentences through `sayError`, not their own. |
| [2026-11-29-a-stale-page-says-so-before-it-reloads](../../../decisions/2026-11-29-a-stale-page-says-so-before-it-reloads.md) | A stale page shows a sentence with a Reload button; it never reloads silently. | No `window.location.reload()` on a version mismatch. |
| [2026-12-03-first-email-otp-existing-account](../../../decisions/2026-12-03-first-email-otp-existing-account.md) | An email code signs in an existing approved account only. | The email-code screen never creates an account and never says whether the address is known. |
| [2026-12-04-email-codes-serve-verified-accounts-only](../../../decisions/2026-12-04-email-codes-serve-verified-accounts-only.md) | A sign-in code is sent to verified accounts only (against the recommendation). | An unverified account gets no code; the screen answers the same either way. |
| [2026-12-05-only-a-verified-account-resets-its-password-by-code](../../../decisions/2026-12-05-only-a-verified-account-resets-its-password-by-code.md) | Only a verified account resets its password by code; the answer is the same either way. | "Forgot password" shows one neutral sentence; no "no such account". |
| [2026-12-05-google-and-microsoft-open-a-verified-account-only](../../../decisions/2026-12-05-google-and-microsoft-open-a-verified-account-only.md) | Google and Microsoft open an existing verified account; they never create one. | No "Sign up with Google". An unverified account is told to use its password. |
| [2026-12-05-a-first-sso-sign-in-opens-only-an-existing-membership](../../../decisions/2026-12-05-a-first-sso-sign-in-opens-only-an-existing-membership.md) | A first SSO sign-in opens only an existing membership; an invitation does not count. | The work-account screen has no "join" or "accept invitation" path. |
| [2026-12-05-a-browser-offers-continue-as-the-account-still-signed-in](../../../decisions/2026-12-05-a-browser-offers-continue-as-the-account-still-signed-in.md) | The sign-in page offers "Continue as Elena" for an account still signed in on this browser. | Offered, never opened by itself. |
| [2026-12-05-usernames-follow-better-auths-validation](../../../decisions/2026-12-05-usernames-follow-better-auths-validation.md) | A username is 3 to 30 ASCII letters, digits, underscores and periods, compared without case. | The username box carries this rule as its schema. |
| [2026-12-05-members-claim-their-own-sign-in-usernames](../../../decisions/2026-12-05-members-claim-their-own-sign-in-usernames.md) | A member claims a username in account settings. | No username box at sign-up; no admin sets one. |
| [2026-12-05-members-can-change-their-username](../../../decisions/2026-12-05-members-can-change-their-username.md) | A member can replace the username; the old one becomes free. | Account settings offer the change; email and display name stay. |
| [2026-12-05-phone-number-is-out-of-the-better-auth-goal](../../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) | Phone-number sign-in is out. | No phone box, no SMS code screen. |
| [2026-12-16-create-organization-closes-per-stage-with-words-for-a-new-account](../../../decisions/2026-12-16-create-organization-closes-per-stage-with-words-for-a-new-account.md) | Create-organization closes stage by stage; a new account with no organization reads "An operator or an admin adds you to an organization". | Do not port an organization-creation or onboarding screen as a standing feature; production keeps the current one until the release. |

**Sign-out, sessions and the organization switch**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-03-sign-out-asks-whether-to-discard-unsaved-work](../../../decisions/2026-12-03-sign-out-asks-whether-to-discard-unsaved-work.md) | Sign-out asks "Sign out and discard unsaved work?" with exact counts and "Stay signed in". | The dialog's words and counts are fixed; they are a catalog already (`SignOut.catalog.ts`). |
| [2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent](../../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md) | Sign-out erases what the browser kept; it asks first only when something is unsent. | No confirm dialog when nothing is unsent. |
| [2026-12-03-sign-out-can-read-my-member-id-in-each-organization](../../../decisions/2026-12-03-sign-out-can-read-my-member-id-in-each-organization.md) | Each organization in the session answer may carry the person's own member id. | Sign-out uses it to erase kept work; a screen must not show it or accept one from the person. |
| [2026-12-05-sign-out-all-accounts-on-this-browser](../../../decisions/2026-12-05-sign-out-all-accounts-on-this-browser.md) | With several accounts on one browser, the label is "Sign out of all accounts on this browser". | No per-account sign-out in the menu. A session list that revokes one session is a new product question. |
| [2026-12-05-signing-out-clears-authenticator-trust-on-this-browser](../../../decisions/2026-12-05-signing-out-clears-authenticator-trust-on-this-browser.md) | Sign-out clears "Trust this browser". | The next sign-in asks for the authenticator again; say so nowhere else. |
| [2026-12-01-switching-organization-locks-until-the-session-answers](../../../decisions/2026-12-01-switching-organization-locks-until-the-session-answers.md) | The organization picker is disabled and writes are blocked until the session answers. | A ported organization switcher is disabled while switching; a failed "sign in as" lands signed out. |
| [2026-12-03-writes-are-held-from-the-switch-being-sent](../../../decisions/2026-12-03-writes-are-held-from-the-switch-being-sent.md) | Writes are held from the moment the switch is sent, not from the press. | Use `beforeOwnSwitch`; do not build an own lock. |
| [2026-11-29-the-upload-names-its-pages-member](../../../decisions/2026-11-29-the-upload-names-its-pages-member.md) | Every request names the member its page was opened for (`x-page-member`). | Requests go through the client's atoms, which add it; a raw `fetch` loses it. |
| [2026-12-05-a-member-can-hand-off-a-session-to-another-inventory-browser](../../../decisions/2026-12-05-a-member-can-hand-off-a-session-to-another-inventory-browser.md) | A member hands a session to another browser of the same site; the code is redeemed once. | Start and redeem are explicit presses; no cross-site or QR flow to another domain. |
| [2026-12-05-a-handoff-starts-an-independent-browser-session](../../../decisions/2026-12-05-a-handoff-starts-an-independent-browser-session.md) | The receiving browser keeps its own session, with the original expiry. | Signing out on the first browser does not end the second; do not say it does. |
| [2026-12-03-a-failed-sign-in-as-lands-on-a-plain-sign-in-page](../../../decisions/2026-12-03-a-failed-sign-in-as-lands-on-a-plain-sign-in-page.md) | A failed "sign in as" lands on the plain sign-in page and says nothing new. | No extra banner. |
| [2026-12-03-a-refused-sign-in-as-has-its-own-sentence](../../../decisions/2026-12-03-a-refused-sign-in-as-has-its-own-sentence.md) | A refused "sign in as" reads "That account could not be signed in. Try again, or sign out and sign in with its email." | Fixed sentence. |

**Second factor, recovery, passkeys**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md) | Ten single-use recovery codes are shown at enrolment; after them, a named operator resets. An organization's admin cannot remove a second factor. | The enrol flow must show the codes once. People has no "remove 2FA" action. No "email me a reset link" for 2FA. |
| [2026-12-05-passwordless-members-confirm-enrollment-by-email](../../../decisions/2026-12-05-passwordless-members-confirm-enrollment-by-email.md) | A member with no password confirms enrolment with a fresh email code. | The enrol flow has two entry steps (password or email code), then the authenticator code. |
| [2026-12-05-operator-recovery-ends-the-members-sessions](../../../decisions/2026-12-05-operator-recovery-ends-the-members-sessions.md) | An operator's reset signs the member out everywhere and clears trusted browsers. | The operator screen says so before the press. |
| [2026-12-05-a-different-operator-approves-operator-recovery](../../../decisions/2026-12-05-a-different-operator-approves-operator-recovery.md) | An operator's own reset is approved by a different named operator. | The recovery screen refuses self-approval and names the reviewer. |
| [2026-12-05-recovery-activity-is-private-to-the-account](../../../decisions/2026-12-05-recovery-activity-is-private-to-the-account.md) | Recovery activity is read by the member and the named operators only. | Never in the organization's Activity or the People page. |

**People, roles, teams**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-11-29-what-a-malformed-email-says-in-add-person](../../../decisions/2026-11-29-what-a-malformed-email-says-in-add-person.md) | Add person keeps "Email was not accepted. Check it and try again." | Fixed sentence. |
| [2026-11-29-what-add-person-opens-on-after-a-cancel](../../../decisions/2026-11-29-what-add-person-opens-on-after-a-cancel.md) | Add person reopens blank (Email empty, role Editor). | No draft kept across a cancel. |
| [2026-11-30-every-press-carries-the-pressers-name](../../../decisions/2026-11-30-every-press-carries-the-pressers-name.md) | The catalog's Actor carries the presser's name as a plain string. | The session always has a name; a screen that lets a name be emptied breaks this. |
| [2026-12-04-the-editor-role-edits-a-cell](../../../decisions/2026-12-04-the-editor-role-edits-a-cell.md) | The editor role edits; a viewer sees the same table with no sign of editing. | A screen mirrors the server's role check with `hasRole`; it shows nothing a role cannot do. |
| [2026-12-04-text-sorts-in-the-persons-language](../../../decisions/2026-12-04-text-sorts-in-the-persons-language.md) | Text sorts in the person's language. | People and any ported list sort with the reader's collator, not `localeCompare()` bare. |
| [2026-12-05-peoples-joined-reads-as-today](../../../decisions/2026-12-05-peoples-joined-reads-as-today.md) | People's Joined is a medium date with the time on hover. | Keep the format when People is restyled. |
| [2026-12-05-a-team-is-a-group-and-a-defined-role-sits-under-the-three](../../../decisions/2026-12-05-a-team-is-a-group-and-a-defined-role-sits-under-the-three.md) | A team is a group; a defined role sits under one of the three base roles. Teams are managed on People. | No separate Teams page; no fourth base role. |
| [2026-12-05-a-defined-role-is-granted-only-on-its-own-base](../../../decisions/2026-12-05-a-defined-role-is-granted-only-on-its-own-base.md) | A defined role is granted only to a person on its base role. | The grant is refused with words that say to change the role to the base first. |
| [2026-12-05-a-defined-role-takes-away-only-better-auths-permissions](../../../decisions/2026-12-05-a-defined-role-takes-away-only-better-auths-permissions.md) | A defined role only takes away permissions. | The role editor offers no "add permission" beyond the base. |
| [2026-12-05-a-person-without-an-account-is-refused-a-team-with-the-reason](../../../decisions/2026-12-05-a-person-without-an-account-is-refused-a-team-with-the-reason.md) | A person who never signed in is refused a team, with the reason. | They are offered in the list; the add is refused with a sentence. |
| [2026-12-05-team-and-defined-role-changes-write-activity-lines](../../../decisions/2026-12-05-team-and-defined-role-changes-write-activity-lines.md) | Each team and defined-role change writes one Activity line. | Nothing for the screen but the write goes through our API, never Better Auth's client directly. |
| [2026-12-05-scim-groups-stay-directory-records-until-teams-land](../../../decisions/2026-12-05-scim-groups-stay-directory-records-until-teams-land.md) | SCIM groups stay directory records. | People does not show directory groups as teams. |
| [2026-12-05-an-organization-has-one-directory](../../../decisions/2026-12-05-an-organization-has-one-directory.md) | One directory connection per organization. | A second is refused; no "add another directory". |
| [2026-12-05-a-reactivated-person-returns-with-the-directorys-current-grant](../../../decisions/2026-12-05-a-reactivated-person-returns-with-the-directorys-current-grant.md) | A reactivated directory person returns with the directory's grant (part superseded by alchemy-domain 2026-12-16, "a directory change is held for an admin"). | Read the superseding decision before drawing any directory action. |
| [2026-12-15-a-removed-person-can-be-added-again](../../../decisions/2026-12-15-a-removed-person-can-be-added-again.md) | A removed person can be added again, with a new member id. | Add person does not refuse a removed address. |
| [2026-12-15-a-command-no-one-pressed-acts-as-the-presser-or-no-one](../../../decisions/2026-12-15-a-command-no-one-pressed-acts-as-the-presser-or-no-one.md) | A command no person pressed acts as the member whose press caused it. | Nothing for an auth screen; Activity names the presser. |
| [2026-12-16-a-members-name-is-copied-at-join](../../../decisions/2026-12-16-a-members-name-is-copied-at-join.md) | A member's name is copied at join. | A later rename of the account does not rename the member row; a "change my name" screen would not change People. Renaming is closed anyway (see the API table). |
| [2026-12-16-a-recorded-people-act-says-so-when-the-list-is-behind](../../../decisions/2026-12-16-a-recorded-people-act-says-so-when-the-list-is-behind.md) | "Tom Becker was added. The list will show the change in a moment." | People says this when its list lags; no optimistic row that is not stored. |
| [2026-12-16-an-add-of-a-stored-person-at-another-role-says-already-a-member](../../../decisions/2026-12-16-an-add-of-a-stored-person-at-another-role-says-already-a-member.md) | "Marcus is already in Prairie as an editor". | Fixed shape of the sentence. |
| [2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account](../../../decisions/2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account.md) | An add adopts a stored row only when it is unlinked or the same account. | Server rule; the screen shows the refusal's words. |
| [2026-12-16-a-stored-member-row-is-adopted-with-no-new-line](../../../decisions/2026-12-16-a-stored-member-row-is-adopted-with-no-new-line.md) | A stored row is adopted with no new Activity line (part superseded the same day). | Nothing for a screen. |
| [2026-12-16-the-add-mints-the-member-id-or-refuses-one-stored-elsewhere](../../../decisions/2026-12-16-the-add-mints-the-member-id-or-refuses-one-stored-elsewhere.md) | The add mints the member id. | A screen never sends a member id. |
| [2026-12-16-a-change-for-a-member-whose-row-is-gone-stops-that-organizations-rows](../../../decisions/2026-12-16-a-change-for-a-member-whose-row-is-gone-stops-that-organizations-rows.md) | A change for a member whose row is gone stops that organization's rows. | Server rule; nothing for a screen. |
| [2026-12-16-founding-writes-no-activity-line](../../../decisions/2026-12-16-founding-writes-no-activity-line.md) | Founding an organization writes no Activity line. | Nothing for a screen. |

**Operators, keys, machines, billing**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md) | Operators are a named list; one may sign in as a person for at most an hour, in a marked session (against the recommendation). | An impersonated session is marked on screen. An operator cannot change memberships or set a password, so no such button. |
| [2026-12-05-an-operator-changes-no-membership-even-as-an-organizations-admin](../../../decisions/2026-12-05-an-operator-changes-no-membership-even-as-an-organizations-admin.md) | An operator changes no membership, even as an admin of that organization. | People's actions are hidden or refused in an operator's session. |
| [2026-12-05-keys-have-no-screen-yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md) | API keys have no screen in that step; a later decision can add a page. | An API-keys page is a new product decision, not a default of the port. |
| [2026-12-05-a-key-lasts-up-to-a-year](../../../decisions/2026-12-05-a-key-lasts-up-to-a-year.md) | A key lasts 1 to 365 days, or has no expiry. | If a keys page is decided, its expiry box carries this range. |
| [2026-12-05-a-keys-ceiling-is-stored-and-writes-wait](../../../decisions/2026-12-05-a-keys-ceiling-is-stored-and-writes-wait.md) | A key stores a viewer or editor ceiling; writes by key wait. | A keys page offers two ceilings and no admin key. |
| [2026-12-05-a-machine-credential-is-the-organizations-or-a-persons](../../../decisions/2026-12-05-a-machine-credential-is-the-organizations-or-a-persons.md) | A machine credential is the organization's or a person's (against the recommendation). | A keys page shows which kind a key is. |
| [2026-12-05-an-organization-admin-registers-an-mcp-client-through-the-api](../../../decisions/2026-12-05-an-organization-admin-registers-an-mcp-client-through-the-api.md) | An admin registers an MCP client through the API; "There is no screen yet". | An OAuth-clients page is a new product decision. |
| [2026-12-03-read-only-mcp-first](../../../decisions/2026-12-03-read-only-mcp-first.md) | The MCP server is read-only first. | A consent screen offers read scopes only. |
| [2026-12-05-a-device-code-lives-thirty-minutes](../../../decisions/2026-12-05-a-device-code-lives-thirty-minutes.md) | A device code lives thirty minutes; polling is every five seconds. | The Device screen's words for an expired code follow this. |
| [2026-12-05-cimd-waits-for-a-worker-transport](../../../decisions/2026-12-05-cimd-waits-for-a-worker-transport.md) | Superseded by 2026-12-14-move-cimd-out-of-better-auth-plugins. | Nothing for a screen. |
| [2026-12-14-move-cimd-out-of-better-auth-plugins](../../../decisions/2026-12-14-move-cimd-out-of-better-auth-plugins.md) | CIMD moves to its own follow-up goal. | No client-metadata screen in this work. |
| [2026-12-05-no-billing-plans-are-named-yet](../../../decisions/2026-12-05-no-billing-plans-are-named-yet.md) | No billing plans are named. | No plan picker. |
| [2026-12-05-the-billing-page-comes-with-the-plans](../../../decisions/2026-12-05-the-billing-page-comes-with-the-plans.md) | The billing page comes with the plans. | No billing page until plans are named. |
| [2026-12-05-the-organization-subscribes-and-no-feature-is-gated](../../../decisions/2026-12-05-the-organization-subscribes-and-no-feature-is-gated.md) | The organization subscribes; no feature is gated. | No "upgrade to unlock" in any screen. |
| [2026-12-05-a-dub-lead-is-named-sign-up](../../../decisions/2026-12-05-a-dub-lead-is-named-sign-up.md) | A Dub lead is named "Sign Up". | Nothing for a screen. |
| [2026-12-05-dub-receives-its-click-id-and-the-user-id-only](../../../decisions/2026-12-05-dub-receives-its-click-id-and-the-user-id-only.md) | Dub receives the click id and the user id only. | A screen sends no email or name to Dub. |
| [2026-12-05-an-address-change-is-confirmed-from-the-current-address-first](../../../decisions/2026-12-05-an-address-change-is-confirmed-from-the-current-address-first.md) | An address change is confirmed by a code to the current address, then one to the new address. | The change-email flow has two code steps in that order. |

**Language**

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-03-the-inventory-model-fills-spanish-catalogs](../../../decisions/2026-12-03-the-inventory-model-fills-spanish-catalogs.md) | The inventory model fills the Spanish catalogs. | Spanish is filled by `bun run beep i18n fill --locale es`, never typed by an agent into a screen. |
| [2026-12-03-spanish-item-editor-keeps-current-number-input](../../../decisions/2026-12-03-spanish-item-editor-keeps-current-number-input.md) | In Spanish the item editor keeps today's number input. | A number box does not change how it reads digits by language. |

Matched by the search and not binding on an auth screen (44, named so nobody reads them twice):

`2026-11-29-how-the-seeded-organization-s-catalogue-items-arrive-in-the`, `2026-11-29-not-imported-downloads-a-bom-and-no-formula-guard`, `2026-11-29-whether-accepting-the-same-fixes-on-a-row-in-another-order`, `2026-11-30-a-match-line-with-no-recorded-name-keeps-its-sentence`, `2026-11-30-a-table-too-large-for-the-model-is-answered-by-the-rules-for-free`, `2026-11-30-how-the-forms-spec-box-on-what-was-seen-closes`, `2026-12-01-ai-turned-off-is-said-as-off-not-as-a-missing-key`, `2026-12-01-the-published-api-document-applies-all-fourteen-fixes`, `2026-12-01-the-review-screen-applies-all-nine-fixes`, `2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once`, `2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer`, `2026-12-03-https-and-the-model-key-wait-for-the-release`, `2026-12-03-no-release-to-production-yet`, `2026-12-03-the-next-release-is-cut-when-i-say`, `2026-12-04-a-code-reads-in-its-owners-words`, `2026-12-04-a-code-sorts-by-the-words-shown`, `2026-12-04-a-facet-counts-the-rows-the-other-filters-leave`, `2026-12-04-a-key-a-link-says-twice-reads-the-first`, `2026-12-04-a-link-cannot-pin-a-column-to-the-end`, `2026-12-04-a-number-box-reads-plain-digits-only`, `2026-12-04-a-picked-day-is-read-in-the-readers-zone`, `2026-12-04-a-picked-day-reads-in-words-on-its-filter`, `2026-12-04-a-picked-days-month-is-written-in-full`, `2026-12-04-a-saved-edit-is-undone-while-the-record-is-unchanged`, `2026-12-04-an-upload-refused-for-good-is-not-offered-to-continue`, `2026-12-04-ctrl-home-and-ctrl-end-move-focus-and-leave-the-rows`, `2026-12-04-editing-a-cell-starts-with-enter-f2-or-a-double-click`, `2026-12-04-f2-reaches-a-columns-resize-handle-and-a-key-press-is-8-px`, `2026-12-04-focus-stays-on-a-cell-after-enter-saves`, `2026-12-04-tab-at-a-rows-last-cell-stays-then-leaves-the-grid`, `2026-12-04-text-matches-with-capitals-and-accents-ignored`, `2026-12-05-a-preview-that-ran-a-corrected-migration-does-not-block-the-mend`, `2026-12-09-the-review-needs-the-alchemy-stack-until-the-member-socket-is-fixed`, `2026-12-15-a-retried-upload-begin-is-a-second-upload-record`, `2026-12-15-a-take-back-removes-the-seeded-items-too`, `2026-12-15-admins-read-the-day-history-on-model-calls-today`, `2026-12-15-an-unfinished-upload-ends-an-hour-after-it-began`, `2026-12-15-launch-staging-remediation-and-better-auth-api-step-11`, `2026-12-15-move-inventory-import-ci-to-aws-self-hosted-runners`, `2026-12-15-start-app-sandbox-and-catalog-and-shacl`, `2026-12-15-start-doc-migration-and-close-onepassword-write-route`, `2026-12-15-the-ai-check-endpoint-is-removed`, `2026-12-15-the-day-history-keeps-90-days`, `2026-12-15-the-seed-runs-every-ten-minutes`.

### `explorations/better-auth/decisions/` (30 files, all listed)

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-05-a-passkey-is-bound-to-its-stages-exact-host](../../better-auth/decisions/2026-12-05-a-passkey-is-bound-to-its-stages-exact-host.md) | A passkey is bound to its stage's exact host. | A passkey made on a preview or staging never opens production. The passkey screen must not promise it works "everywhere"; a browser walk of passkeys proves one host only. |
| [2026-12-05-postgresql-serves-integration-then-staging](../../better-auth/decisions/2026-12-05-postgresql-serves-integration-then-staging.md) | PostgreSQL serves the integration stage, then staging. | SCIM and SSO exist only on PostgreSQL stages; a screen for them shows nothing on a D1 stage. |
| [2026-12-05-inventory-gets-its-own-google-and-entra-test-clients](../../better-auth/decisions/2026-12-05-inventory-gets-its-own-google-and-entra-test-clients.md) | Inventory has its own Google and Entra test clients. | The social buttons can be walked on the integration stage only. |
| [2026-12-05-the-sso-proof-uses-the-existing-entra-tenant](../../better-auth/decisions/2026-12-05-the-sso-proof-uses-the-existing-entra-tenant.md) | The SSO proof uses the existing Entra tenant. | Same: where a work-account walk can be seen. |
| [2026-12-05-stripes-proof-uses-benjamins-account-in-test-mode](../../better-auth/decisions/2026-12-05-stripes-proof-uses-benjamins-account-in-test-mode.md) | Stripe's proof runs in test mode on Benjamin's account. | Nothing for a screen (no billing page). |
| [2026-12-05-the-integration-stage-runs-for-this-goal-and-is-torn-down-between-proofs](../../better-auth/decisions/2026-12-05-the-integration-stage-runs-for-this-goal-and-is-torn-down-between-proofs.md) | The integration stage is stood up per proof and torn down. | A "seen on screen" claim for a hosted-only flow needs the stage stood up; say "not seen" otherwise. |
| [2026-12-03-jwt-consumer-boundary](../../better-auth/decisions/2026-12-03-jwt-consumer-boundary.md) | Tokens signed by Inventory go to OAuth and MCP callers only. | No screen hands a JWT to the browser app. |
| [2026-12-03-directory-connection-acts](../../better-auth/decisions/2026-12-03-directory-connection-acts.md) | Who acts on a directory role change. | Server rule; Activity names the directory. |
| [2026-12-04-preserve-other-organization-sessions](../../better-auth/decisions/2026-12-04-preserve-other-organization-sessions.md) | Keep the other organization's session after a directory deactivation (part superseded by alchemy-domain 2026-12-16). | Nothing for a screen. |
| [2026-12-04-adopt-tested-auth-foundation](../../better-auth/decisions/2026-12-04-adopt-tested-auth-foundation.md) | Adopt the tested foundation. | Nothing for a screen. |
| [2026-12-03-better-auth-brief-matches](../../better-auth/decisions/2026-12-03-better-auth-brief-matches.md) | The brief matches and graduates. | Example of the graduation decision. |
| [2026-12-03-dedicated-auth-integration-stage](../../better-auth/decisions/2026-12-03-dedicated-auth-integration-stage.md) | A dedicated stage for hosted proofs. | Nothing for a screen. |
| [2026-12-03-neon-and-cloudflare-email](../../better-auth/decisions/2026-12-03-neon-and-cloudflare-email.md) | Neon and Cloudflare Email for the first proof (has a superseded_by entry). | Nothing for a screen. |
| [2026-12-03-provider-goal-is-the-handoff](../../better-auth/decisions/2026-12-03-provider-goal-is-the-handoff.md) | Hand back an implementation-ready goal. | Nothing for a screen. |
| [2026-12-03-publish-packet-with-main-gate-disclosure](../../better-auth/decisions/2026-12-03-publish-packet-with-main-gate-disclosure.md) | Publish the packet with the inherited check disclosed. | Nothing for a screen. |
| [2026-12-03-run-the-local-scim-trial](../../better-auth/decisions/2026-12-03-run-the-local-scim-trial.md) | Run the local SCIM trial. | Nothing for a screen. |
| [2026-12-03-start-the-provider-stage](../../better-auth/decisions/2026-12-03-start-the-provider-stage.md) | Start the provider stage as one pull request. | Nothing for a screen. |
| [2026-12-03-transactional-auth-storage-trial](../../better-auth/decisions/2026-12-03-transactional-auth-storage-trial.md) | Which storage to test for directory provisioning. | Nothing for a screen. |
| [2026-12-04-allow-metered-access-trial](../../better-auth/decisions/2026-12-04-allow-metered-access-trial.md) | One metered access trial. | Nothing for a screen. |
| [2026-12-04-allow-metered-inbox-trial](../../better-auth/decisions/2026-12-04-allow-metered-inbox-trial.md) | One inbox trial. | Nothing for a screen. |
| [2026-12-04-defer-inbox-trial-until-sender-ready](../../better-auth/decisions/2026-12-04-defer-inbox-trial-until-sender-ready.md) | Defer the inbox trial. | Nothing for a screen. |
| [2026-12-04-free-capacity-hosted-trial](../../better-auth/decisions/2026-12-04-free-capacity-hosted-trial.md) | Use free capacity (has a superseded_by entry). | Nothing for a screen. |
| [2026-12-04-hold-adoption-for-inbox](../../better-auth/decisions/2026-12-04-hold-adoption-for-inbox.md) | Hold adoption for the inbox result (superseded). | Nothing for a screen. |
| [2026-12-04-hosted-inbox-unmeasured](../../better-auth/decisions/2026-12-04-hosted-inbox-unmeasured.md) | Only the access stage ran. | Nothing for a screen. |
| [2026-12-04-only-access-stage-needed-teardown](../../better-auth/decisions/2026-12-04-only-access-stage-needed-teardown.md) | The access stage was the only deployed stage. | Nothing for a screen. |
| [2026-12-04-resend-for-hosted-inbox](../../better-auth/decisions/2026-12-04-resend-for-hosted-inbox.md) | Resend sends hosted mail. | Codes arrive by Resend; a stage without its secrets sends no code. |
| [2026-12-04-run-dedicated-trial-after-ci](../../better-auth/decisions/2026-12-04-run-dedicated-trial-after-ci.md) | Run the trial after CI. | Nothing for a screen. |
| [2026-12-04-tear-down-dedicated-access-stage](../../better-auth/decisions/2026-12-04-tear-down-dedicated-access-stage.md) | Remove the access stage after its receipt. | Nothing for a screen. |
| [2026-12-04-test-access-before-email](../../better-auth/decisions/2026-12-04-test-access-before-email.md) | Test access before email (has a superseded_by entry). | Nothing for a screen. |
| [2026-12-04-trial-incremental-charge-unmeasured](../../better-auth/decisions/2026-12-04-trial-incremental-charge-unmeasured.md) | The trial cost is unmeasured. | Nothing for a screen. |

### `goals/better-auth-plugins/decisions/` (31 files, all listed)

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-16-the-invitation-delivery-credit-is-withdrawn](../../../goals/better-auth-plugins/decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md) | Better Auth's routes that write a member or an invitation are closed on every stage; an invitation answers 404 and sends no mail. | "No screen of the app sends invitations." Do not port better-auth-ui's invite-member dialog, pending-invitations list or accept-invitation page. |
| [2026-12-12-step-13-walks-work-account-sign-in](../../../goals/better-auth-plugins/decisions/2026-12-12-step-13-walks-work-account-sign-in.md) | The existing WorkAccountSignIn is walked; "no new admin SSO settings panel". | An SSO-provider settings page is a new product decision. |
| [2026-12-12-google-gis-header-exception](../../../goals/better-auth-plugins/decisions/2026-12-12-google-gis-header-exception.md) | `public/_headers` allows Google GIS for One Tap, with COOP same-origin-allow-popups. | A port adds no other third-party script, frame or image host (avatars from a CDN, a captcha other than Turnstile) without a new header decision. |
| [2026-12-09-integration-stage-test-keys-and-routes](../../../goals/better-auth-plugins/decisions/2026-12-09-integration-stage-test-keys-and-routes.md) | Turnstile's test keys and the plugin routes are served on the integration stage only. | A plugin's screen must render nothing, or its off state, where the route is closed. |
| [2026-12-09-staging-on-postgres-serves-the-integration-routes](../../../goals/better-auth-plugins/decisions/2026-12-09-staging-on-postgres-serves-the-integration-routes.md) | Staging on PostgreSQL serves the integration routes; sign-up stays closed there. | Same. |
| [2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes](../../../goals/better-auth-plugins/decisions/2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes.md) | Staging reopened non-creating routes (the member and invitation routes were closed again by alchemy-domain 2026-12-15). | Read the superseding decision; the People page writes through our API. |
| [2026-12-12-catalog-activity-names-the-operator](../../../goals/better-auth-plugins/decisions/2026-12-12-catalog-activity-names-the-operator.md) | Activity lines carry the acting operator. | Activity shows the operator beside the person in an impersonated session. |
| [2026-12-12-operator-is-a-plain-string-on-the-actor](../../../goals/better-auth-plugins/decisions/2026-12-12-operator-is-a-plain-string-on-the-actor.md) | The operator is a bounded plain string on the Actor. | Nothing for a screen. |
| [2026-12-11-step-17-api-key-route-and-agent-auth](../../../goals/better-auth-plugins/decisions/2026-12-11-step-17-api-key-route-and-agent-auth.md) | Step 17 builds a read-only API-key items route and Agent Auth. | No screen came with it. |
| [2026-12-15-keep-the-live-microsoft-address-check-open](../../../goals/better-auth-plugins/decisions/2026-12-15-keep-the-live-microsoft-address-check-open.md) | The live Microsoft address change stays open. | The Microsoft walk is not proven end to end; say so in any claim. |
| [2026-12-12-step-9-holds-live-interactive-sign-ins](../../../goals/better-auth-plugins/decisions/2026-12-12-step-9-holds-live-interactive-sign-ins.md) | Live Microsoft and One Tap sign-ins wait for Benjamin. | Agents do not walk a live social sign-in; "not seen on screen" is the honest line. |
| [2026-12-14-agents-run-stripe-and-dub-benjamin-runs-the-sign-ins](../../../goals/better-auth-plugins/decisions/2026-12-14-agents-run-stripe-and-dub-benjamin-runs-the-sign-ins.md) | Agents run Stripe and Dub; Benjamin runs the live sign-ins. | Same. |
| [2026-12-09-the-entra-proof-signs-in-as-benjamin](../../../goals/better-auth-plugins/decisions/2026-12-09-the-entra-proof-signs-in-as-benjamin.md) | The Entra proof signs in as Benjamin. | Same. |
| [2026-12-09-the-google-proof-signs-in-as-benjamin](../../../goals/better-auth-plugins/decisions/2026-12-09-the-google-proof-signs-in-as-benjamin.md) | The Google proof signs in with one of Benjamin's accounts. | Same. |
| [2026-12-16-use-a-dedicated-entra-member-for-the-address-check](../../../goals/better-auth-plugins/decisions/2026-12-16-use-a-dedicated-entra-member-for-the-address-check.md) | A dedicated Entra member for the address check. | Nothing for a screen. |
| [2026-12-09-a-read-key-for-the-email-code-check](../../../goals/better-auth-plugins/decisions/2026-12-09-a-read-key-for-the-email-code-check.md) | A second Resend key reads the email-code check's mail. | An email-code walk on a hosted stage reads its code through that key. |
| [2026-12-09-agents-register-the-oauth-apps](../../../goals/better-auth-plugins/decisions/2026-12-09-agents-register-the-oauth-apps.md) | An agent registers the OAuth apps for the integration stage. | Nothing for a screen. |
| [2026-12-09-hold-entra-sso-until-staging-postgres-merges](../../../goals/better-auth-plugins/decisions/2026-12-09-hold-entra-sso-until-staging-postgres-merges.md) | Hold one pull request for another. | Nothing for a screen. |
| [2026-12-09-hosted-proofs-on-main-tonight](../../../goals/better-auth-plugins/decisions/2026-12-09-hosted-proofs-on-main-tonight.md) | Hosted proofs on main cover merged plugins only. | Hosted proofs run from `main`, not from a branch. |
| [2026-12-09-oauth-apps-in-the-oppoldiplaw-tenant](../../../goals/better-auth-plugins/decisions/2026-12-09-oauth-apps-in-the-oppoldiplaw-tenant.md) | Where the Microsoft and Entra apps live. | Nothing for a screen. |
| [2026-12-09-pin-the-integration-worker-name](../../../goals/better-auth-plugins/decisions/2026-12-09-pin-the-integration-worker-name.md) | The integration Worker has a pinned name. | Nothing for a screen. |
| [2026-12-11-credit-slow-test-for-device-code-expiry](../../../goals/better-auth-plugins/decisions/2026-12-11-credit-slow-test-for-device-code-expiry.md) | A slow test is credited for device-code expiry. | Nothing for a screen. |
| [2026-12-11-hold-stripe-and-dub-live-proofs-for-benjamin](../../../goals/better-auth-plugins/decisions/2026-12-11-hold-stripe-and-dub-live-proofs-for-benjamin.md) | Hold live Stripe and Dub proofs. | Nothing for a screen. |
| [2026-12-12-credit-slow-test-for-txt-admission](../../../goals/better-auth-plugins/decisions/2026-12-12-credit-slow-test-for-txt-admission.md) | A slow test is credited for TXT admission. | Nothing for a screen. |
| [2026-12-14-credit-dub-slow-test-for-step-19](../../../goals/better-auth-plugins/decisions/2026-12-14-credit-dub-slow-test-for-step-19.md) | A slow test is credited for Dub. | Nothing for a screen. |
| [2026-12-14-stripe-proof-waits-for-test-key-in-beep-dev-secrets](../../../goals/better-auth-plugins/decisions/2026-12-14-stripe-proof-waits-for-test-key-in-beep-dev-secrets.md) | The Stripe proof waits for a test key. | Nothing for a screen. |
| [2026-12-14-the-staging-cutover-runs-now](../../../goals/better-auth-plugins/decisions/2026-12-14-the-staging-cutover-runs-now.md) | The staging cutover runs. | Nothing for a screen. |
| [2026-12-15-a-support-case-is-opened-for-the-stuck-stage-worker](../../../goals/better-auth-plugins/decisions/2026-12-15-a-support-case-is-opened-for-the-stuck-stage-worker.md) | A support case for a stuck Worker. | Nothing for a screen. |
| [2026-12-15-the-integration-stage-is-stood-up-now-for-the-live-sign-ins](../../../goals/better-auth-plugins/decisions/2026-12-15-the-integration-stage-is-stood-up-now-for-the-live-sign-ins.md) | The integration stage is stood up for live sign-ins. | Nothing for a screen. |
| [2026-12-15-the-stripe-test-key-is-handed-over-in-a-private-card](../../../goals/better-auth-plugins/decisions/2026-12-15-the-stripe-test-key-is-handed-over-in-a-private-card.md) | The Stripe test key is handed over in a private card. | Nothing for a screen. |
| [2026-12-16-only-the-trial-stage-runs-on-github-hosted-ubuntu](../../../goals/better-auth-plugins/decisions/2026-12-16-only-the-trial-stage-runs-on-github-hosted-ubuntu.md) | Only the trial stage runs on GitHub-hosted Ubuntu. | Nothing for a screen. |

### `goals/better-auth-api/decisions/` (12 files, all listed)

| Decision | Ruling | What it forbids or requires of a screen |
| --- | --- | --- |
| [2026-12-09-the-readers-language-goes-through-update-user](../../../goals/better-auth-api/decisions/2026-12-09-the-readers-language-goes-through-update-user.md) | Language is written through `api.updateUser` with the person's headers; `/update-user` stays disabled over HTTP. | "A person still cannot rename themselves." Do not port a change-name or change-avatar card that calls `authClient.updateUser`; the language picker calls our `api.identity.setLanguage`. |
| [2026-12-09-the-trial-reopens-organization-update-only](../../../goals/better-auth-api/decisions/2026-12-09-the-trial-reopens-organization-update-only.md) | `/organization/update` is reopened on the trial; `/organization/delete` stays off. | No delete-organization card. |
| [2026-12-09-removing-a-member-stays-our-own-write](../../../goals/better-auth-api/decisions/2026-12-09-removing-a-member-stays-our-own-write.md) | Removing a member is our write: the row is kept, unlinked and stamped removed. | People's Remove calls our API, not `authClient.organization.removeMember`. |
| [2026-12-09-session-scoped-endpoints-get-the-acting-persons-headers](../../../goals/better-auth-api/decisions/2026-12-09-session-scoped-endpoints-get-the-acting-persons-headers.md) | Our policy runs first, then Better Auth's endpoint with the person's headers (role, team, defined role, user). | Screens call our API for these; the browser's Better Auth client is not the write path for people, teams or roles. |
| [2026-12-09-reads-go-through-better-auths-adapter](../../../goals/better-auth-api/decisions/2026-12-09-reads-go-through-better-auths-adapter.md) | The host reads Better Auth's records through its adapter. | Nothing for a screen. |
| [2026-12-09-auth-callbacks-run-on-a-managed-runtime](../../../goals/better-auth-api/decisions/2026-12-09-auth-callbacks-run-on-a-managed-runtime.md) | Hooks run on one ManagedRuntime. | Nothing for a screen. |
| [2026-12-09-the-hook-runtime-is-per-isolate-with-the-request-database](../../../goals/better-auth-api/decisions/2026-12-09-the-hook-runtime-is-per-isolate-with-the-request-database.md) | One hook runtime per isolate. | Nothing for a screen. |
| [2026-12-09-the-site-uses-the-model-workers-drizzle-layer](../../../goals/better-auth-api/decisions/2026-12-09-the-site-uses-the-model-workers-drizzle-layer.md) | The site uses Alchemy's Drizzle layer over D1. | Nothing for a screen. |
| [2026-12-09-audit-lines-are-written-in-organization-after-hooks](../../../goals/better-auth-api/decisions/2026-12-09-audit-lines-are-written-in-organization-after-hooks.md) | Activity lines in Better Auth's after-hooks (part superseded by alchemy-domain 2026-12-15, MemberRows writes them). | Nothing for a screen. |
| [2026-12-10-directory-handoff-role-grant-stays-ours](../../../goals/better-auth-api/decisions/2026-12-10-directory-handoff-role-grant-stays-ours.md) | The directory's role write stays ours (part superseded by alchemy-domain 2026-12-16). | Nothing for a screen. |
| [2026-12-10-step-1-starts-after-entra-sso-lands](../../../goals/better-auth-api/decisions/2026-12-10-step-1-starts-after-entra-sso-lands.md) | Sequencing. | Nothing for a screen. |
| [2026-12-11-account-recovery-user-write-stays-ours](../../../goals/better-auth-api/decisions/2026-12-11-account-recovery-user-write-stays-ours.md) | Account recovery keeps its own atomic user write. | The recovery screens call our `account-recovery/*` routes, not a Better Auth client method. |

### What the decisions close, in one table

These are the better-auth-ui surfaces a port most likely reaches for. Each is closed or deferred by a recorded
decision, and several are closed in code too.

| Surface | State here | Evidence |
| --- | --- | --- |
| Invite a member, pending invitations, accept an invitation | Closed on every stage; the route answers 404. | [the-invitation-delivery-credit-is-withdrawn](../../../goals/better-auth-plugins/decisions/2026-12-16-the-invitation-delivery-credit-is-withdrawn.md); `closedMemberPaths` at [AuthOptions.config.ts:504](../../../packages/access/host/src/AuthOptions.config.ts) |
| Change a member's role, remove a member, leave an organization through Better Auth's client | Closed routes. People writes through our API. | [AuthOptions.config.ts:504](../../../packages/access/host/src/AuthOptions.config.ts); [an-organizations-people-writes-move-to-the-model-at-its-founding](../../alchemy-domain/decisions/2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding.md) (title read only) |
| Change my name or avatar (`/update-user`) | Closed over HTTP. | [the-readers-language-goes-through-update-user](../../../goals/better-auth-api/decisions/2026-12-09-the-readers-language-goes-through-update-user.md); [AuthOptions.config.ts:606](../../../packages/access/host/src/AuthOptions.config.ts) |
| Delete an organization | Closed. | [the-trial-reopens-organization-update-only](../../../goals/better-auth-api/decisions/2026-12-09-the-trial-reopens-organization-update-only.md); [AuthOptions.config.ts:606](../../../packages/access/host/src/AuthOptions.config.ts) |
| Create an organization | Closes stage by stage (`closedCreationPaths`). | [create-organization-closes-per-stage](../../../decisions/2026-12-16-create-organization-closes-per-stage-with-words-for-a-new-account.md); [AuthOptions.config.ts:533](../../../packages/access/host/src/AuthOptions.config.ts) |
| Better Auth's own two-factor routes (`/two-factor/get-totp-uri`, `send-otp`, `verify-otp`, `disable`, `generate-backup-codes`) | Disabled. The app has its own `/authenticator/*` and `account-recovery/*` routes. A ported two-factor card cannot call `authClient.twoFactor.*` for these. | [Authenticator.config.ts:186](../../../packages/access/host/src/Authenticator.config.ts) |
| Rename a passkey (`/passkey/update-passkey`) | Disabled. | [Passkey.config.ts:30](../../../packages/access/host/src/Passkey.config.ts) |
| Check whether a username is free (`/is-username-available`) | Disabled. No live "available" tick beside the box. | [Username.config.ts:146](../../../packages/access/host/src/Username.config.ts) |
| Admin plugin: set role, set a user's password, create, remove or update a user | Disabled. | `closedOperatorPaths` at [Operators.config.ts:49](../../../packages/access/host/src/Operators.config.ts) |
| Change a password while impersonating | Refused. | [Operators.config.ts:387](../../../packages/access/host/src/Operators.config.ts) |
| API keys page | No screen yet; a later decision can add one. | [keys-have-no-screen-yet](../../../decisions/2026-12-05-keys-have-no-screen-yet.md) |
| OAuth or MCP clients page | API only. | [an-organization-admin-registers-an-mcp-client-through-the-api](../../../decisions/2026-12-05-an-organization-admin-registers-an-mcp-client-through-the-api.md) |
| SSO provider settings panel | None. | [step-13-walks-work-account-sign-in](../../../goals/better-auth-plugins/decisions/2026-12-12-step-13-walks-work-account-sign-in.md) |
| Billing page, plan picker | After the plans are named. | [the-billing-page-comes-with-the-plans](../../../decisions/2026-12-05-the-billing-page-comes-with-the-plans.md) |
| Sign up with Google or Microsoft | Never creates an account. | [google-and-microsoft-open-a-verified-account-only](../../../decisions/2026-12-05-google-and-microsoft-open-a-verified-account-only.md) |
| Phone number, SMS code | Out. | [phone-number-is-out-of-the-better-auth-goal](../../../decisions/2026-12-05-phone-number-is-out-of-the-better-auth-goal.md) |
| Remove a member's second factor as an organization admin | Not allowed. | [a-lost-second-factor-is-recovery-codes-then-an-operator](../../../decisions/2026-12-05-a-lost-second-factor-is-recovery-codes-then-an-operator.md) |
| Sign out of one account of several on a browser | The one action is "Sign out of all accounts on this browser". | [sign-out-all-accounts-on-this-browser](../../../decisions/2026-12-05-sign-out-all-accounts-on-this-browser.md) |
| Sign-up in production | Closed by the `SIGN_UP` setting. | [docs/standards/sign-in.md](../../../docs/standards/sign-in.md); [docs/auth.md:101](../../../docs/auth.md) |

The full lists of `disabledPaths` in every plugin's config were not read to the end. `KeyRules.config.ts`,
`Sso.config.ts`, `BrowserHandoff.config.ts`, `OrganizationBilling.config.ts` and `DirectoryHandoff.adapter.ts`
each declare an empty list.

### Two more holds that are not in those folders

| Where | What it says | What it means here |
| --- | --- | --- |
| [goals/person-session/SPEC.md:20](../../../goals/person-session/SPEC.md) (status `active`) | "New ontology slices, new laws and new vendored libraries wait until objective 1 is recorded." Fixes to what exists go on. Its last decision, [person-session-stays-parked-behind-sutton-walk](../../../goals/person-session/decisions/2026-12-14-person-session-stays-parked-behind-sutton-walk.md), was read by title only. | A plan that adds a law for auth screens, or that vendors better-auth-ui source as a library, meets this hold. A port written by hand into our kinds, with no new law, reads as work on what exists. Whether Benjamin sees it so is his call (open question 1). |
| [explorations/auth-screens/CAPTURE.md:30](../CAPTURE.md) | "do all of this work in a singular PR to save CI costs" and (line 32) "use /grill-with-docs to align with me". | One pull request. The precedent for one pull request cut into lanes is `goals/ui-sdk-migration` (section 7). |

Stale document: [docs/auth.md:230](../../../docs/auth.md), "Not done", still lists the second factor, passkeys,
social sign-in and a session list as absent. The done goal `better-auth-plugins` built the first three on the
server and `packages/access/web/src/Session` has screens for them. The section was not compared line by line.

## 7. How packets, briefs and goals are shaped on main today

### Files and frontmatter

Every frontmatter schema is closed: a key the type does not declare is refused by `bun run beep docs check`
([explorations/README.md:206](../../README.md);
[DocumentType.schema.ts:446](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts)).

| File | `type` | Keys | Body |
| --- | --- | --- | --- |
| `explorations/<slug>/README.md` | `Exploration` | `title`, `description`, `status` (`active`, `parked`, `graduated`, `dropped`), `stage` (`capture`, `research`, `shape`, `graduated`), `next` | The next open question and a Trail of dated one-liners ([explorations/README.md:11](../../README.md)) |
| `explorations/<slug>/CAPTURE.md` | `Capture` | `title`, `description` | Benjamin's words verbatim, append-only |
| `explorations/<slug>/research/NN-<topic>.md` | `Research` | `title`, `description`, optional `tags`, optional term references. **No `date` key.** | A numbered report |
| `explorations/<slug>/decisions/<date>-<slug>.md` | `Decision` | `title`, `date`, `state` (`open`, `answered`, `superseded`); a new one also `chose`, `asked`, `options`, `recommended`, `answer`; optional `decides`, `supersedes`, `confirms` | Question, Answer, Rationale, how to reverse ([explorations/README.md:16](../../README.md)) |
| `explorations/<slug>/BRIEF.md` | `Brief` | `title`, `description` | Problem, Appetite, Sketch, Rabbit holes, No-gos, Map ([explorations/README.md:38](../../README.md)) |
| `goals/<slug>/SPEC.md` | `Goal` | `title`, `description`, `status` (`active`, `done`, `dropped`), `from: explorations/<slug>`, optional `carriedFrom` | Objective, Non-goals, Constraints, Acceptance (checkboxes, each naming the command or screen that proves it), Decisions (links) ([goals/README.md:15](../../../goals/README.md)) |
| `goals/<slug>/PLAN.md` | `Plan` | `title`, `description` | A table `# / Step / Status`; a status cell is one word (`todo`, `doing`, `done`, ...); the blocker; a closing note ([goals/README.md:20](../../../goals/README.md)) |
| `goals/<slug>/history/<date>-<lane>.md` | `History` | has a `date` | What a lane has to say beyond its word ([goals/README.md:32](../../../goals/README.md)) |

**About this file's frontmatter.** The task asked for `date: 2026-12-16`. The `Research` schema declares `type`,
`title`, `description`, `tags` and term references only, and is closed
([DocumentType.schema.ts:446](../../../packages/tooling/tool/cli/src/commands/Docs/DocumentType.schema.ts)). The
research files of `explorations/ui-sdk-migration/research/` carry `type`, `title` and `description` and put the
date in the description ([03-repository-census.md](../../ui-sdk-migration/research/03-repository-census.md)). This
file does the same. This was tried: with `date: 2026-12-16` added, `bun run beep docs check` ended with exit 1 and
"gives a Research the key `date`, which the type does not declare". Without it the check ended with exit 0, this
file among the 249 Research documents held to their schema.

### What `explorations/auth-screens` holds now

`CAPTURE.md`, an empty `decisions/` and this `research/` folder. It has no `README.md` yet, so it has no
`status` and no `stage`. Every packet listed in [explorations/README.md](../../README.md) under "Packets"
(line 41 on) has a line there. Whether a check requires that line was not checked.

### The two examples to copy

| Copy | Why this one | Files |
| --- | --- | --- |
| Exploration: [explorations/ui-sdk-verification](../../ui-sdk-verification/README.md) | Graduated on 2026-12-15, small and whole. | [README.md](../../ui-sdk-verification/README.md) (34 lines), [CAPTURE.md](../../ui-sdk-verification/CAPTURE.md), [BRIEF.md](../../ui-sdk-verification/BRIEF.md) (93 lines: Problem 14, Appetite 21, Sketch 28, Rabbit holes 58, No-gos 69, Map 76), two research reports, five decisions, of which [the brief matches](../../ui-sdk-verification/decisions/2026-12-15-ui-sdk-verification-brief-matches.md) is the graduation decision |
| Goal: [goals/ui-sdk-verification](../../../goals/ui-sdk-verification/SPEC.md) | Seeded from that brief and closed on 2026-12-16. | [SPEC.md](../../../goals/ui-sdk-verification/SPEC.md) (53 lines: Objective 11, Non-goals 18, Constraints 24, Acceptance 33, Decisions 47), [PLAN.md](../../../goals/ui-sdk-verification/PLAN.md) (25 lines: six steps, one-word status, Evidence), one history file |

For a goal built as one pull request in lanes, which is what the capture asks for, read
[goals/ui-sdk-migration](../../../goals/ui-sdk-migration/SPEC.md) too: it adds
[CONTRACT.md](../../../goals/ui-sdk-migration/CONTRACT.md) and [LANE.md](../../../goals/ui-sdk-migration/LANE.md),
and its exploration's [BRIEF.md](../../ui-sdk-migration/BRIEF.md) is 144 lines with three research reports.

### The commands that check them

| Command | What it does | Source |
| --- | --- | --- |
| `bun run beep docs check` | Holds every file to its type's schema, its links and the decision rules. Part of `bun run check`. | [explorations/README.md:206](../../README.md) |
| `bun run beep docs links explorations/<slug>` | Lists a packet's goals and their status. | [CLAUDE.md](../../../CLAUDE.md) |
| `bun run beep docs packet goals/<slug>` | Prints a goal's files, its deciding files and the frozen logs it cites. | [CLAUDE.md](../../../CLAUDE.md) |
| `bun run beep decisions list explorations/<slug>` | Prints a packet's decisions; `--against <packet>` those taken against the recommendation; `--unconfirmed` delegated ones not yet confirmed. | [explorations/README.md:27](../../README.md) |
| `bun run beep decisions supersede <new file>` | Marks the old decision when a new one supersedes it. | [explorations/README.md:31](../../README.md) |
| `bun run beep goals done <slug>` | Prints `goals/<slug>: complete` when the SPEC is `done`, every Acceptance box is checked, every step is `done` or `dropped` and no pull request of the goal is open. | [goals/README.md:49](../../../goals/README.md) |
| `rg '^status:' explorations/*/README.md` | Where each exploration stands. | [explorations/README.md:189](../../README.md) |

Only `bun run beep docs check` was run for this report (exit 0, 14 lines of OK). The others were not run.

### What graduation requires

All four ([explorations/README.md:193](../../README.md)):

1. `BRIEF.md` has all five parts, the appetite included.
2. No open question blocks the first goal, and each deferred one is logged as deferred with its reason.
3. The Map names the goal, its first vertical slice, and cites existing code or NET-NEW for every part.
4. Benjamin says the brief matches, and that sentence is logged as a decision.

Then `goals/<slug>/SPEC.md` is seeded from the brief, the exploration's README is set to `status: graduated` and
`stage: graduated`, and the goal links to the research and the decisions instead of copying them. A decision is
asked through the ask tool, at most four questions a round, and written at once as its own file; a sub-agent
hands a question up under "Needs Benjamin" ([CLAUDE.md](../../../CLAUDE.md), "Decisions by dialog"). The capture
asks for `/grill-with-docs` for this ([grill-with-docs](../../../.agents/skills/grill-with-docs/ADR-FORMAT.md)
holds the decision format).

## Not checked

- One command was run, `bun run beep docs check` (exit 0 with this file in place). Not run: `bun run check`, any
  law, any test, `i18n fill`. Every "is refused" above, but the `date` key, is read from the rule's text or its
  configuration.
- Nothing was seen on screen. No screenshot was taken.
- The two clones (better-auth-ui and ui-sdk) were not opened for this report. Which React hooks, query client
  or context each better-auth-ui component uses is not checked here.
- Decisions were read through the title and the first 400 to 1,300 characters. A late paragraph may add a rule.
  The third column of each decision table is this report's reading, not a quotation, unless quoted.
- Decisions folders other than the four named were not swept. Three files of
  `explorations/alchemy-domain/decisions/` are cited because they supersede or govern the ones listed; that
  folder, `explorations/i18n/decisions/` and `explorations/ui-grammar` may hold more that bind an auth screen.
- The frozen `DECISIONS.md` logs (the root's and the explorations') were not read for this report.
- `goals/schema-and-unions/SPEC.md` was read to line 60 of 234. The four skills were read at their heads:
  `crispen` (the schema carries the invariant; laws win over the lens), `effect-first-development` (look for the
  installed primitive first), `schema-first-development` (run `bun run beep schema-idioms lookup <kind>` before
  a field becomes a bare `S.String`) and `traits` (read whole).
- `.oxlintrc.atoms.jsonc` line numbers are given for the entries looked up; the rest of the list is from one
  earlier whole read.
- Whether the locale laws hold ledger entries for `packages/access/web`, and how many English literals sit in
  its components, was not counted.
- `docs/auth.md` "Not done" was judged stale from its headings, not line by line.
- Test files of `packages/access/web/test` other than `Fixtures.ts`, `People.test.ts` and
  `NativeSubmission.test.ts` were read by name and size only.
