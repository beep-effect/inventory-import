---
type: History
title: "Step 11, packages/access/web: every file and where it went, and every ledger line that fell"
description: Where each file of packages/access/web went, how many importers each move rewrote, each access ledger line before and after, what was proven by breaking the code, what was not checked, and what differs from the plan.
from: goals/ui-grammar
---

# packages/access/web, 2026-12-02

Step 11's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records the parts of the step's
plan, on `ui-grammar/step-11-access-web`, cut at `bcecb01b` (main after step 10, pull request 655, and its close-out
pull request 695). Each builder adds
the parts it built. The plan numbers its steps 0 to 7; a part here carries the plan step's number.

## The build before anything moved

`bun run build` in `apps/inventory` at `bcecb01b` (`tsc -b`, `vite build` and the identity step; the command
`docs/commands.md` names, run for the app alone), the browser's 56 chunks, minified size (the same list, byte for
byte in size, as a plain `vite build` gave at `e5202eb9`):

SheetLayout.rules 13.71 kB; csv 27.08 kB; xlsx 108.16 kB; reader.worker 244.52 kB; Access.data 0.12 kB;
Session.decode 0.14 kB; HeldCsv.rules 0.17 kB; rotate-ccw-clock 0.29 kB; result 0.34 kB; Views.component 0.41 kB;
NotImported.rules 0.46 kB; sparkles 0.54 kB; TablePageSkeleton.component 0.55 kB; PageHeader.component 1.32 kB;
itemText 1.52 kB; ColumnMatch.hook 1.59 kB; badge 1.61 kB; ReviewStepSkeleton.component 1.83 kB; data-table-records
2.13 kB; SavedProgress.atoms 2.19 kB; progress 2.19 kB; PastImports.screen 2.30 kB; dialog 2.49 kB; format 2.50 kB;
data-table-date-filter 2.88 kB; collapsible 3.09 kB; MatchStep.screen 3.36 kB; ProposedValue.component 4.24 kB;
alert-dialog 4.56 kB; ListTable.component 5.13 kB; data-table-sort-menu 5.94 kB; ActivityPage.screen 6.50 kB;
TableSkeleton.component 7.40 kB; People.screen 8.18 kB; data-table-toolbar 9.65 kB; ResultStep.screen 9.66 kB;
SavedProgress.rules 11.11 kB; data-table-filter-menu 13.67 kB; Otlp.layer 15.64 kB; data-table-slider-filter
15.76 kB; Workspace.component 17.52 kB; PhoneDrawer.component 31.51 kB; data-table 31.99 kB; data-table-view-options
33.08 kB; dropdown-menu 34.64 kB; Csv 38.58 kB; browserClient 40.66 kB; ReviewDraft.atoms 48.30 kB; ItemsPage.screen
51.70 kB; sortable 56.50 kB; ImportPage.screen 56.60 kB; calendar 71.96 kB; Imports.atoms 72.42 kB; NotSet.component
101.85 kB; ReviewStep.screen 258.65 kB; index (the first download) 1,393.22 kB.

Read in the chunks by a string each holds: the first download (`index`) already carries the sign-in forms and TanStack
Form (`SignInForm`, `FormPressFailed`, `getFieldValue`, "Give your email", `OrganizationSlugStem` are all in it, and so are `SessionView` and the
event name `inventory:signed-in-changed`),
since `SignedIn.component.tsx` imports the sign-in screen statically. The People screen (`PersonRow`) and the audit
list ("Uploads and imports", in `ActivityPage.screen`) are chunks of their own, and so is the session's decoder
(`Session.decode`). The task's sentence "the form package and TanStack Form stay out of the first download" is not
true of main today; what the last builder compares is that each of these stays where it is.

## What was built

0. **The pins.** Before anything moved, `test/Schemas.property.test.ts` gained "the names of the access screens'
   schemas": the identifiers of `PersonRow` (the class `Row`), `RoleChange`, `AddPersonForm`, `ShownForm`, `SignInForm`,
   `SignUpForm`, `SignInRefused`, `SignUpFieldRefused`, `OrganizationSlugStem` (through `organizationSlugCodecs.stem`),
   `StaleNoSession`, `StaleAnotherMember`, `StalePage`, `SessionView`, `LoadingView` (through
   `SessionView.cases.loading`), `SessionUnreadable` and `SwitchRefused`, and the access client's key
   (`@beep/inventory/access/web/Access/AccessClient`). They pass on the flat files. Proven by breaking once:
   `StalePage`'s identifier spelled `StalePages`, the pin failed (1 of 24); `create("Access")` spelled `create("Acces")`,
   the key's pin failed (1 of 24); each break was run again by the builder that committed the pins. Not pinned, because no test can reach them without exporting them: the private
   `StoredFlag`, `EndedSession`, `ReturnPath`, `Some`, `FormPressFailed`, `AddPersonFields` and `BrowserEmail`. Their
   `create(...)` and `annote...("<Name>")` literals are kept byte for byte by each move, as each part's diff shows. The
   stored keys and stored texts were already pinned (`Session.storedKeys.test.ts`, the app's `sessionStoredKeys.test.ts`).
1. **The registry and the keys.** Decided by dialog on 2026-12-02 (the plan's option A, the recommended one):
   [access-web opens its value and browser files](../../../explorations/module-taxonomy/decisions/2026-12-02-access-web-opens-its-value-and-browser-files.md),
   copied unchanged into `explorations/module-taxonomy/decisions/` in this part's commit. The dialog did not record who
   answered, so the file says it is listed for Benjamin to confirm, and it still waits for his confirmation: it opens
   value and browser to every slice's web package, not to access-web alone, and its last lines say how to undo it.
   `Kinds.schema.ts` adds the
   web layer (`opensToTheApp`) to `exportedBy` of the value and browser rows, and the comment over `opensToTheApp` says
   so; hook, main and form stay closed. `docs/laws.md` (pattern-keys), `docs/standards/imports.md` and
   `docs/architecture.md` (the sentence on what a slice's web package may open) say the two kinds. Two tool tests
   followed the rows: `Kinds.test.ts` (the web layer opens nine kinds; the value row's `exportedBy` names `web`) and
   `PatternKeys.test.ts` (the closed kind its refusal case writes is now `./*.hook`, and the list of what a web package
   opens is nine). access-web's `package.json` gains `./*.screen`, `./*.component`, `./*.atoms`, `./*.runtime`,
   `./*.data`, `./*.value` and `./*.browser` beside its seven exact keys, which stay in the pattern-keys ledger until
   the part that moves their last reader; `beep.modules` stays `[]`. With `./*.atoms` open, `laws imports` asked the 4
   test lines that read `../src/internal/People.atoms.ts` by a relative path to read it by name
   (`@inventory/access-web/internal/People.atoms`, until part 5 moves it); `bun run imports:fix` wrote them
   (`AddPerson.form.test.ts`, `People.test.ts` twice, `Schemas.property.test.ts`). No ledger line moved.
2. **Access/.** Git renames: `internal/forms.ts` is `Access/AccessForms.runtime.ts` (`accessForms`, `submitForm`,
   `reportFormPress`; `FormPressFailed` and the rest private as before; `create("Forms")` unchanged, its identity import
   now `../internal/identity.ts`) and `internal/pageContext.ts` is `Access/PageContext.runtime.ts` (`withPageContext`,
   unchanged), a file of its own so the first download's `Session.atoms.ts` still pulls in no form code.
   `internal/roleWords.ts` is deleted: `roleWords` and `roleCapabilities` (named `roleCapabilityWords` since the fix
   round below, a table of words) are tables in `Access.data.ts`
   (`{ viewer: "Viewer", ... } as const satisfies Record<Role, string>`, `Role` imported as a type only, so the file
   has still no import at run time), and each call `roleWords(x)` is `roleWords[x]` (People 3, SignIn 1).
   `Access.runtime.ts` lost its hand-on `export { accessKeys }`; its 3 readers (`AddPerson.form.ts`,
   `AuditEvents.screen.tsx`, `internal/People.atoms.ts`) import `Access.data.ts`. The `./Access` key went; its 3
   readers outside `src` read `@inventory/access-web/Access.runtime` (the app's `lib/Api.runtime.ts`, `test/Fixtures.ts`,
   `test/Schemas.property.test.ts`, the last added by part 0). Relative lines rewritten inside `src`: 8 files
   (`AddPerson.form`, `AuditEvents.screen`, `internal/People.atoms`, `internal/firstOrganization` (named in the plan's
   file list but not in its step 2; missed at first, and the type-check said so), `Session.atoms`, `SignIn.form`,
   `SignIn.screen`, `People.screen`). Tests read the two runtime files by key
   (`@inventory/access-web/Access/AccessForms.runtime` in `People`, `AddPerson.form` and `SignIn.form` tests,
   `.../Access/PageContext.runtime` in `SignIn.form`). `beep.modules` is `["Access"]`.

   Lines fallen: block-files 4 (`Access.runtime.ts`, `internal/forms.ts`, `internal/pageContext.ts`,
   `internal/roleWords.ts`; 16 to 12); words `internal/roleWords.ts` 1 (2 to 1); pattern-keys `Access.runtime.ts` 1
   (7 to 6). Proven by breaking once: `roleWords.viewer` spelled `Viewers`, 2 People tests failed. Nothing tested
   `roleCapabilities`, so `People.test.ts` gained three lines: the admin's role box says "Viewer: can look", "Editor:
   can import" and "Admin: can manage people"; with `editor` spelled `may import`, that test failed (1 of 7). (A first
   break, `can imports`, passed: the expected text is a part of it.) Run after the part: the 15 laws of the plan, the
   access-web (196), catalog-web (619) and app (48 files) tests, `check:changed`.
3. **AuditEvents/.** `AuditEvents.screen.tsx` (a panel of the app's Activity page, so a component) split into four;
   git sees no rename, so where each piece went:
   - `AuditEvents/AuditEvents.component.tsx`: `AuditEvents`, its props now `AuditEventsProps`
     (`{ readonly updating?: boolean }`, the default `false` kept in the `.tsx`).
   - `AuditEvents/AuditEventsTable.component.tsx`: the two cells, `AuditEventsTableDetailCell` (the detail with its
     `ReferenceLine`, which was an inline arrow) and `AuditEventsTableWhenCell`, each taking its row
     (`<Cell>Props = AuditTrail[number]`); the private `EventDate` is the private `AuditEventsTableDate` with
     `AuditEventsTableDateProps`, and the when cell returns `<AuditEventsTableDate at={event.createdAt} />`, the element
     drawn before.
   - `AuditEvents/AuditEvents.data.ts`: `auditEventColumns`, its cells `O.some(AuditEventsTableDetailCell)` and
     `O.some(AuditEventsTableWhenCell)`, and `auditEventsCaption`.
   - `AuditEvents/AuditEvents.atoms.ts`: `auditEvents` (the query, under `accessKeys.activity` as before),
     `auditEventRows` (now exported, the component reads it) and `auditEventColumnList` (the private
     `auditEventColumnsAtom`, renamed for the atom-names law); `auditEventAnswer` stays private. Imports run
     component, atoms, data, cells, never back; `fallow architecture --cycles` finds no cycle.

   The `./AuditEvents` key went. Readers rewritten: the app's `ActivityPage.screen.tsx` (one line became three: the
   atoms, the component, the data; its doc comment too), `People.test.ts` and `AddPerson.form.test.ts` (`auditEvents`
   from the atoms), and `AuditEvents.test.ts`, moved to `test/AuditEvents/` (git rename) with its fixture path
   `../Fixtures.ts`. `beep.modules` is `["Access", "AuditEvents"]`.

   Lines fallen: atom-builds `AuditEvents.screen.tsx` 2 (9 to 7); block-files 3 (12 to 9); component-names 1
   (`EventDate`; 5 to 4); fast-refresh 3 (3 to 0, the file deleted); module-folders 2 (the screen and the test; 12 to
   10); pattern-keys 1 (6 to 5); props-types 1 (3 to 2). Carried in `defaults-baseline.json`, by hand:
   `AuditEvents.screen.tsx` `[1, 0, 0, 0]` is `AuditEvents/AuditEvents.atoms.ts`
   `{ "held": [1, 0, 0, 0], "from": ["packages/access/web/src/AuditEvents.screen.tsx"] }` (the `O.match` of
   `auditEventRows`, unchanged). No test drew the cells, so `AuditEvents.test.ts` now draws the detail cell of a line
   with a reference and of one without, and the when cell (its day only, the hour being the machine's zone). Proven by
   breaking once: the `ReferenceLine` left out of the detail cell, the test failed; the when cell drawing the line's id,
   the test failed.
4. **Session/.** `Session.atoms.ts` (771 lines) split into eight files under `Session/`; git sees no rename for it, so
   where each piece went (every `$AccessWebId.create("Session")` kept, so each identifier still reads
   `@beep/inventory/access/web/Session/<Name>`, as part 0's pins prove):
   - `Session/Session.atoms.ts`: `stalePage`, `reloadStalePage`, `session`, `actor`, `signedInAsked`, `sessionView`,
     `refreshSession`, `askedWhenChangedElsewhere`, `switchOrganization` and the class `SwitchRefused`; private, as
     before: `switchingTo`, `emailOf`, `isChosen`, `Some` and `some`.
   - `Session/Session.runtime.ts`: `configureSession`, `askSession`, `settled`, the class `SessionUnreadable` and the
     type `SessionFailure`; private: `let setup`, `SessionSetup`, `loadDecoder`, `let decoder`, `startDecoder`,
     `sessionFailure`, `readSessionBody`, and the `import("./SessionDecode.rules.ts")`.
   - `Session/Session.browser.ts`: `wasSignedIn`, `signedOutHere`, `sessionEnded`, `signInAs`, `signOut`,
     `signInWithPassword`, and, for the atoms and the runtime, `rememberSignedIn`, `rememberEnded`, `takeEnded`,
     `sayChanged`, `leavePage`; private: `StoredFlag`, `EndedSession`, `ReturnPath`, the three storage key literals
     and `rememberSignedOut`.
   - `Session/Session.data.ts`: `changedKey`, with no import.
   - `Session/values/SessionView.value.ts` (`SessionView`, its `Encoded`; `LoadingView`, `answeredViews` and the field
     helpers private), `values/StalePage.value.ts`, `values/StaleNoSession.value.ts`,
     `values/StaleAnotherMember.value.ts`: one shape each.
   - `internal/Session.decode.ts` is `Session/SessionDecode.rules.ts` (git rename, `decodeSession` unchanged; its
     comment names `./Session.runtime.ts`).

   Imports run atoms to runtime to browser to data, and atoms to the values; the runtime imports no atoms, the browser
   no runtime, the data and value files nothing of the module, and no Session file imports `AccessForms.runtime.ts`.
   `fallow architecture --cycles` finds no cycle. The `./Session` key went; `beep.modules` is
   `["Access", "AuditEvents", "Session"]`.

   Readers rewritten to their final keys. The app's source, 5 files: `Workspace.component.tsx` and `Root.atoms.ts`
   (atoms), `AppSidebar.component.tsx` (atoms and browser), `SignedIn.component.tsx` (atoms, browser and
   `values/SessionView.value`), and `lib/Actor.atoms.ts`, which imports `configureSession` from `Session.runtime` and
   no longer hands on the four browser functions (the critic's correction); `SignedIn.component.tsx` imports
   `sessionEnded`, `signInWithPassword` and `signedOutHere` itself and keeps the call with a bare
   `import "@/lib/Actor.atoms"`. The app's tests, 5 files: `refusedStorage` (browser), `root` and `workspace`
   (atoms), and `session` (11 sites) and `sessionStoredKeys` (4 sites), which now load the session through a new
   helper, `test/web/support/session.ts`: `importSession` imports the atoms, browser and data files after the
   caller's `vi.resetModules` and gives them as one module (`SessionFiles`). Access tests: `People.test.ts` (the
   import and the `vi.mock`, now `@inventory/access-web/Session/Session.atoms`), `Schemas.property.test.ts` and
   `Session.storedKeys.test.ts`, both moved to `test/Session/` by git rename (the values read by key, the value kind
   being open), the fresh-page `import()` of `Session.storedKeys` reading `Session/Session.atoms` (that test uses only
   `session` and `switchOrganization`, and the atoms bring the runtime in). Inside `src`: `People.screen.tsx:67` and
   `SignIn.form.ts:29`. `Defaults.check.ts`'s absence exemption names `Session/Session.atoms.ts`.

   Lines fallen: block-files 5 (`Session.atoms.ts` 4, `internal/Session.decode.ts` 1; 9 to 4); module-folders 3
   (`Session.atoms.ts`, `test/Schemas.property.test.ts`, `test/Session.storedKeys.test.ts`; 10 to 7); pattern-keys 1
   (5 to 4). Moved with the renames: test-asserts `Schemas.property` 4 and `Session.storedKeys` 1 (5 to 5), and the
   defaults line `test/Session.storedKeys.test.ts` `[2, 0, 0, 0]`. Carried in `defaults-baseline.json`, by hand:
   `Session.atoms.ts` `[3, 0, 0, 0]` is `Session/Session.browser.ts` `{ "held": [2, 0, 0, 0], "from": [...] }`
   (`EndedSession`'s `O.match` and `O.getOrElse`) and `Session/Session.atoms.ts` `{ "held": [1, 0, 0, 0], "from":
   [...] }` (`switchOrganization`'s `O.match`): 3 in all, as before.

   Proven by breaking once:
   - `importSession` taking the atoms from a static import (a module from before the reset) while the browser and
     data files came fresh: `session.test` and `sessionStoredKeys` hung and never finished in 300 s (stopped by hand).
   - `People.test.ts`'s `vi.mock` naming `Session/Session.runtime` instead of `Session/Session.atoms`: 3 of 7 failed.
   - The decoder's `import()` naming a missing file: 19 of 64 tests under `test/Session/` failed.
   - The bare `import "@/lib/Actor.atoms"` taken out of `SignedIn.component.tsx`: no app test failed (87 of 87 under
     `test/web` passed; the plan expected a `session.test` case of the preload, and there is none). So
     `sessionStoredKeys.test.ts` gained two cases: with `signed-in` kept as `yes`, loading the sign-in gate's module asks
     for the workspace's code once (`Preload.browser.ts` mocked), and with nothing kept, not at all. With the bare
     import taken out, the first failed (1 of 15). (A test file of its own was refused by module-folders: the app
     lists no modules yet.)

   Run after the part: access-web's type-check and tests (196), the app's type-check and fast tests (48 files, then
   237 tests with the two new cases), `fallow architecture --cycles`, `check:changed` (83 tasks, the laws among them).
5. **People/.** Git renames: `internal/People.atoms.ts` is `People/People.atoms.ts` (R073), `AddPerson.form.ts` is
   `People/AddPerson.form.ts` (R092), and the tests `People.test.ts` and `AddPerson.form.test.ts` are under
   `test/People/` (R097, R098). `People.screen.tsx` (344 lines) was moved to `People/PeoplePage.screen.tsx` and cut
   down there; git counts it a deletion and an addition, so where each piece went:
   - `People/PeoplePage.screen.tsx`: `PeoplePage` alone, as before (the app reads `module.PeoplePage`).
   - `People/AddPerson.component.tsx`: `AddPersonDialog`, now exported (the screen is another file); `AddPersonFields`
     and `pressAddPerson` private, as before.
   - `People/PeopleTable.component.tsx`: the five cells, each an exported component with its own props type:
     `PeopleTableNameCell` (`{ person, you }`), `PeopleTableEmailCell` and `PeopleTableJoinedCell` (each takes its
     row), `PeopleTableRoleCell` (`{ person, saving, admin, onRole }`) and `PeopleTableRemoveCell`
     (`{ person, actor, onRemove }`, `actor` an `Option<Member>`, its `O.match` unchanged, as the critic asked).
     `roles` stays a private constant. The cells import nothing of the atoms: a role chosen and a removal confirmed are
     callbacks.
   - `People/PeopleTable.atoms.ts`: `peopleColumns`, the `Atom.readable` that reads the signed-in `actor`, and calls
     each cell as a plain function (`PeopleTableRoleCell({ person, saving, admin, onRole })`,
     `O.some(PeopleTableEmailCell)`), each returning what the inline cell returned before (an element, or a string).
   - `People/People.rules.ts`: `roleChoice`.
   - `People/People.atoms.ts`: `people`, `setRole`, `remove`, `changeRole`, `peopleRows`, and `addOpen`, which left the
     form with its name and its `ofMember(() => false)` builder; `savingRoles` and `sendRoleChange` private. It imports
     no Session file and no component, so the graphs of the form and its test keep their shape.
   - `People/values/PersonRow.value.ts` (`PersonRow`, which was the class `Row` with an alias `PersonRow`; its
     identifier was already `PersonRow`) and `People/values/RoleChange.value.ts`, both under `create("People")`.
   - `People/AddPerson.form.ts` imports `addOpen` from `./People.atoms.ts`.

   The `./People` and `./AddPerson` keys went; `beep.modules` is `["Access", "AuditEvents", "People", "Session"]`.
   Readers rewritten: the app's `Preload.browser.ts:54` and `Workspace.component.tsx:84` (both dynamic imports, now
   `@inventory/access-web/People/PeoplePage.screen`), the `vi.mock` of `workspace.test.ts:34` (the same key), and
   `session.test.ts:549`, whose `addOpen` is now read from `@inventory/access-web/People/People.atoms`. Access tests:
   `People.test.ts` (5 lines to 5: the atoms, the screen, the row by its value key, and the form by relative path,
   the form kind being closed), `AddPerson.form.test.ts` (3 lines to 3) and `Schemas.property.test.ts` (`Row` is
   `PersonRow`, read with `RoleChange` by their value keys; `AddPersonForm` by relative path). The CLI's test strings,
   in the same commit: `test/support/rootSources.ts` (`peopleScreenSource` is `addPersonSource`, the dialog's file),
   `UiComponents.test.ts` (the file now gives `AddPersonDialog`, exported, and `AddPersonFields`, private) and
   `turbo.json`'s input. The generated drift test `test/Encoded.types.test.ts` (git-ignored) was written again with
   `laws encoded --write`: the stale one named the old keys, and the type-check then read the primary clone's files.

   Lines fallen: atom-builds `People.screen.tsx` 1 (7 to 6); block-files `internal/People.atoms.ts` 1 (4 to 3);
   component-names `People.screen.tsx` 3 (4 to 1); module-folders 4 (`AddPerson.form.ts`, `People.screen.tsx` and
   the two tests; 7 to 3); pattern-keys 2 (4 to 2). Carried in `defaults-baseline.json`, by hand: `People.screen.tsx`
   `[3, 0, 0, 0]` is `People/PeopleTable.atoms.ts` `{ "held": [2, 0, 0, 0], "from": [...People.screen.tsx] }` (the
   email column's value and title) and `People/PeopleTable.component.tsx` `{ "held": [1, 0, 0, 0], "from": [...] }`
   (the email cell's `NotSet`); `internal/People.atoms.ts` `[1, 0, 0, 0]` follows the rename as a plain number to
   `People/People.atoms.ts` (`peopleRows`' `O.match`).

   Proven by breaking once:
   - `workspace.test.ts`'s `vi.mock` naming `People/People.atoms` instead of `People/PeoplePage.screen`: 1 of 3 failed.
   - `People.test.ts`'s `vi.mock` naming `Session/Session.runtime`: 3 of 7 failed (the columns' atom now reads the
     mocked `actor`).
   - The cells: only the role box's `disabled` was tested (1 failed when it was `false`). So `People.test.ts` now
     draws the name cell ("Dana Whitfield (you)" on the signed-in admin's row, the bare name on another), the email
     cell ("Not set", and the email), the joined cell ("Not set"), and reads the Remove question's words ("They lose
     access to Prairie Tools at once. ..."). Each broken once: the organization's name for the member's name, 1
     failed; "(you)" spelled "(me)", 2 failed; the `you` test turned round, 2 failed; the email cell's and the joined
     cell's `NotSet` each drawn as empty text, 2 failed each.

   Run after the part: the 15 laws, access-web's type-check, lint (both profiles) and tests (196), the app's tests
   under `test/web` (89), the CLI's `UiComponents.test.ts`, `fallow architecture --cycles` (no cycle),
   `check:changed`.
6. **SignIn/.** Git renames: `SignIn.screen.tsx` is `SignIn/SignIn.screen.tsx` (R070), `SignIn.form.ts` is
   `SignIn/SignIn.form.ts` (R093), `internal/organizationSlug.ts` is `SignIn/OrganizationSlug.browser.ts` (R098; its
   identity import `../internal/identity.ts`, `create("OrganizationSlug")` unchanged), and the test is
   `test/SignIn/SignIn.form.test.ts` (R099). `internal/authWords.ts` went into `SignIn/SignIn.rules.ts` and
   `internal/firstOrganization.ts` into `SignIn/SignIn.atoms.ts`; git counts both a deletion. Where each piece went:
   - `SignIn/SignIn.screen.tsx`: `SignIn`, its props now `SignInProps` (`{ readonly features:
     O.Option<SignInFeatures> }`).
   - `SignIn/CreateOrganization.screen.tsx`: `CreateOrganization`, with `CreateOrganizationProps`
     (`{ readonly onCreated: () => void; readonly onSignOut: () => void }`). It fills the content area, so a screen.
   - `SignIn/SignIn.atoms.ts`: `preloadAuth`, `shownForm`, `accountPressed`, `formPressed` and `organizationName`,
     now exported (the two screens are two files), and `createOrganization` from `firstOrganization.ts`;
     `pressSignIn` and `createFirstOrganization` private, as before.
   - `SignIn/SignIn.rules.ts`: `authSentence` (from `authWords.ts`), `refusalOf` and `membershipsOf`, both now exported.
   - `SignIn/values/ShownForm.value.ts`: `ShownForm` with its `Encoded`, under `create("SignIn")`, so its identifier
     is unchanged (part 0's pin). The form no longer holds it, and no longer imports `LiteralKit`.

   The `./SignIn` and `./SignInForm` keys went, so access-web's keys are `./package.json` and the seven pattern keys
   alone; `beep.modules` lists all five modules. Readers rewritten: the app's `SignedIn.component.tsx` (one line became
   two, `SignIn/CreateOrganization.screen` and `SignIn/SignIn.screen`, both still static, as the first download had
   them); `SignIn.form.test.ts` (the screens, `SignIn/SignIn.atoms` and `SignIn/OrganizationSlug.browser` by key, the
   form by relative path, the form kind being closed) and `Schemas.property.test.ts` (`ShownForm` and
   `organizationSlugCodecs` by key, the four form schemas by relative path). `internal/` now holds `identity.ts` alone.

   Lines fallen: atom-builds 6 (`SignIn.screen.tsx` 5, `internal/firstOrganization.ts` 1; 6 to 0); block-files 3
   (`authWords`, `firstOrganization`, `organizationSlug`; 3 to 0); component-names 1 (`CreateOrganization`; 1 to 0);
   module-folders 3 (the screen, the form and the test; 3 to 0); pattern-keys 2 (2 to 0); props-types 2 (2 to 0); words
   1 (`authWords.ts`; 1 to 0). The seven emptied ledger files are deleted (`atom-builds`, `block-files`,
   `component-names`, `module-folders`, `pattern-keys`, `props-types`, `words`; `fast-refresh` went in part 3), and
   nothing in the repository names them. Moved with the rename: literal-aliases `test/SignIn/SignIn.form.test.ts` 1.
   Carried in `defaults-baseline.json`, by hand: `internal/authWords.ts` `[1, 0, 0, 0]` is `SignIn/SignIn.rules.ts`
   `{ "held": [1, 0, 0, 0], "from": ["packages/access/web/src/internal/authWords.ts"] }` (`authSentence`'s `O.match`);
   `refusalOf`'s piped `O.match` is not counted, as the critic found.

   Proven by breaking once. `ShownForm`'s first value `sign-up` in `shownForm`: 6 failed; `createFirstOrganization`
   not calling `onCreated`: 1 failed; the 429 sentence changed: 2 failed. Three were not tested, so
   `SignIn.form.test.ts` gained lines: a test account with two organizations now reads "Admin, Example Works (test)"
   and "Viewer, North Line (test)" (with `in` for the comma, 1 failed), and Sign out on the page that creates an
   organization calls `onSignOut` and creates nothing (wired to `onCreated`, 2 failed). The refusal under that page was
   tested already: `refusalOf` answering at once, 1 failed.

   Run after the part: the laws (16), access-web's type-check, lint (both profiles) and tests (196), the app's
   type-check and tests under `test/web` (89), `fallow architecture --cycles` (no cycle), `check:changed`.

7. **The documents, and the build after.** The sentences that named the old keys now name the files:
   `docs/architecture.md` (People, `@inventory/access-web/People/PeoplePage.screen`), `docs/auth.md` (the browser's
   session, `Session/Session.atoms` set up through `Session/Session.runtime`; the People page),
   `docs/building.md` (the `session` atom), `docs/standards/errors.md` (`stalePage` and `reloadStalePage`) and
   `.claude/agents/frontend.md` (the page to copy is `People/PeoplePage.screen.tsx`, its cells and columns beside
   it). The doc comment of catalog-web's `Forms.runtime.ts` names `Access/AccessForms.runtime.ts`; those of
   `Actor.atoms.ts` and `ActivityPage.screen.tsx` were rewritten in parts 4 and 3. Left as written, as the plan says:
   `docs/qa/QA.md` and other goals' records (histories, censuses, inventories), which say what was true on their day,
   and the tool tests whose paths are fixtures (`AtomBuilds.test.ts`, `Failures.test.ts`, `PatternKeys.test.ts`,
   `Words.test.ts`), as is the example in `Laws/internal/wordsCode.ts`'s comment.

   access-web's source is now 34 files: `Access.runtime.ts`, `Access.data.ts` and `internal/identity.ts` at the root
   and 31 in the five module folders (Access 2, AuditEvents 4, People 9, Session 9, SignIn 7). The plan counted 35 with
   32 in the folders; its own list for People names nine files (with `AddPerson.form.ts`), so its sum was one over.
   Its keys are `./package.json` and seven pattern keys (screen, component, atoms, runtime, data, value, browser), and its ledgers are two: `literal-aliases` (1) and
   `test-asserts` (5), both lines moved with their tests. Its defaults lines are eight, 11 places, as before the step.

   **The build after**, `bun run build` in `apps/inventory` at part 6's commit `726035e2`, the browser's chunks: 55,
   one fewer than the 56 above. What moved:
   - `Access.data` (0.12 kB) is no chunk of its own: the role tables made it a module the first download needs
     (`SignIn.rules.ts` reads `roleWords`), so `accessKeys` came into `index` with them.
   - `Session.decode` 0.14 kB is `SessionDecode.rules` 0.14 kB (the rename; still its own chunk, only `import()` loads
     it, and `decodeSession` is in it).
   - `People.screen` 8.18 kB is `PeoplePage.screen` 8.43 kB (+0.25 kB: five cells as named functions with their
     props, and the columns calling them).
   - `index` 1,393.22 kB is 1,393.45 kB (+0.23 kB: `accessKeys`, the two tables in place of the two `Role.match`
     functions, and the SignIn atoms and rules as files of their own). `ActivityPage.screen` 6.50 is 6.51 kB and
     `Workspace.component` 17.52 is 17.50 kB (the new specifiers). Nine chunks that import from `index` grew by 0.01
     to 0.09 kB, most likely because `index`'s minified export list changed: `ResultStep.screen` 9.66 to 9.67,
     `data-table-slider-filter` 15.76 to 15.77, `data-table-view-options` 33.08 to 33.09, `dropdown-menu` 34.64 to
     34.65, `ReviewDraft.atoms` 48.30 to 48.32, `ItemsPage.screen` 51.70 to 51.72, `Imports.atoms` 72.42 to 72.45,
     `NotSet.component` 101.85 to 101.89 and `ReviewStep.screen` 258.65 to 258.74 kB. No code moved between chunks;
     every other chunk has the size it had. (The first version of this sentence said every other chunk kept its size;
     a reviewer measured the nine, and the fix round's build gave the same list.)

   Read in the chunks by the same strings: `SignInForm`, `FormPressFailed`, `getFieldValue`, "Give your email",
   `OrganizationSlugStem`, `SessionView`, `inventory:signed-in-changed` and "can manage people" are in `index`, as
   before; `PersonRow` and `AddPersonForm` in `PeoplePage.screen`; "Uploads and imports" in `ActivityPage.screen`.
   So the form package and TanStack Form are where they were (in the first download, as on main), and nothing new
   joined the first download but the 0.12 kB of keys.

## Not checked, and what differs from the plan (parts 0 to 4)

- Not seen on screen: nothing of parts 0 to 4 was looked at in a browser (no dev server was assigned to this builder).
  The build's chunk list after the moves was taken in part 7.
- catalog-web's tests were not run after part 4 (they ran in part 7's `check:changed`, 600 passed): it imports nothing of `@inventory/access-web/Session`, and
  `check:changed` ran what the change touches.
- The bare `import "@/lib/Actor.atoms"` is the last import of `SignedIn.component.tsx`, since side-effect imports come
  last (`docs/standards/imports.md`); it was the second-last named import. So `configureSession` now runs after
  `AppShell.component.tsx`'s module has loaded instead of before it, in the same first download and the same
  synchronous evaluation, before anything is drawn. Only the call moved: the session's modules are still evaluated
  first, through `SignedIn.component.tsx`'s named imports of `Session/Session.atoms` above `AppShell`. Checked in the
  fix round: `bun build` of `AppShell.component.tsx` with a metafile gives its static graph, 155 modules, 18 of them
  the repository's (the shell's three components, the kit's sidebar, button, tooltip, separator, theme and width files,
  and the browser package's storage and page runtimes). None of the 18 names a Session file, `configureSession` or
  `askSession`, and none has a top-level statement that is a call. So nothing `AppShell` loads can read the session's
  setup before `configureSession` runs. The order of evaluation itself was not measured in a browser.
- The docs that name `@inventory/access-web/Session` (`docs/auth.md`, `docs/building.md`, `docs/standards/errors.md`)
  are left for part 7, as the plan orders (part 7 rewrote them).

## Not checked, and what differs from the plan (parts 5 to 7)

- The decision that opens value and browser (part 1) waits for Benjamin's confirmation; the hand-back and the pull
  request body carry it.

- Not seen on screen: nothing of parts 5 to 7 was looked at in a browser either (no dev server was assigned; this
  builder may not start one). What to look at, and the words each thing should read, is in the hand-back to the
  orchestrator.
- `bun run check` (the full check) was not run: the house rule is `check:changed` before each commit and CI as the
  full gate. The tests under `apps/inventory` were run for `test/web` only, and the slow and live projects not at all.
- The plan said to call each People cell as a plain function from `PeopleTable.atoms.ts`; it is so. No law refuses
  it, and the package's oxlint (both profiles) found nothing.
- The plan's People test fixes named `People.test:28` among the import sites; the test also read `addPersonForm` from
  the form key, so it now reads the form by relative path (the form kind being closed), as `AddPerson.form.test.ts`
  and `Schemas.property.test.ts` do.
- The CLI's `UiComponents.test.ts` case now reads `People/AddPerson.component.tsx` (the plan offered it or the
  screen): it is the file that still declares a component it does not export, which is what the case is about.
- `SignIn.rules.ts` came from `internal/authWords.ts` by `git mv`, but git counts it a new file (it gained
  `refusalOf` and `membershipsOf`), so its defaults line carries a `from`, as the plan wrote it.
- The generated drift test `test/Encoded.types.test.ts` (git-ignored) must be written again after a key goes
  (`bun run beep laws encoded --write`); a stale one makes the type-check read files outside the worktree.

## The fix round, after two reviews

Two reviewers read the build. What changed for their findings:

- `roleCapabilities` is `roleCapabilityWords` (`Access.data.ts`; its one reader `People/People.rules.ts`): it is a
  table of words, and SPEC's `.data.ts` row names such a table `...Words`, as `roleWords` beside it is. Proven by
  breaking once: `editor` spelled `may import`, the role box test of `People.test.ts` failed (1 of 196).
- `Session.browser.ts` exports `rememberSignedIn`, `rememberEnded`, `takeEnded`, `sayChanged` and `leavePage`, and
  `Session.runtime.ts` exports `askSession` and `settled`, because the split put their readers in other files; with
  `./*.browser` and `./*.runtime` open, the app could call them too (none does). Each now says, in its doc comment,
  which Session file alone may read it outside its own. No law limits what an open key lets through; step 13, which turns
  the sign-in calls into write atoms (R18 of the module-taxonomy research, its step 13), is where that shape changes.
- `PeopleTable.component.tsx`'s header says a cell there may not use a hook, since `PeopleTable.atoms.ts` calls each
  cell as a plain function while the list draws; a cell that needs one draws a child component, as
  `AuditEventsTableWhenCell` draws `AuditEventsTableDate`. Each of the five cells was read: none uses a hook today.
- `apps/inventory/index.html`'s comment on the session preload named `useActor` in `lib/Actor.atoms.ts`, which no
  longer exists; it names `askSession` in `@inventory/access-web/Session/Session.runtime`.
- `docs/architecture.md` and `docs/laws.md` (pattern-keys) say access-web opens seven pattern keys, names no file by
  an exact key since step 11 and holds no ledger of the law.
- The CLI's `test/support/rootSources.ts` comment over `addPersonSource` says a component file with a private helper
  component, not a screen.
- The history above: the chunk sizes of part 7 are the measured ones, the not-checked bullet of parts 0 to 4 no
  longer contradicts part 7, part 1 says the decision waits for Benjamin, and the order of `configureSession` carries
  the check of `AppShell`'s graph.

The build after the fix round (`bun run build` in `apps/inventory`) gives the same 55 chunks with the same sizes as
part 7's list with its nine corrections, `index` 1,393.45 kB, and "can manage people", `SignInForm`, `getFieldValue`
and `inventory:signed-in-changed` in `index`.

Left for step 13 (the app's web folder), not built here:

- `apps/inventory/src/web/lib/Actor.atoms.ts` now holds no atom and exports nothing: one top-level `configureSession`
  call. SPEC's kind table says a `.atoms.ts` holds atoms; `block-files` reads exports only, so it cannot see this.
  A `.runtime.ts` or `.browser.ts` name, or the call folded into the shell's entry, is step 13's choice.
- `AppSidebar.component.tsx:100` keeps its own `roleWords` (`{ admin: "Admin", editor: "Editor", viewer: "Viewer" }`),
  a copy of `Access.data.ts`'s table, from before this step. With `./*.data` open, the sidebar can import
  `roleWords` from `@inventory/access-web/Access.data` and drop the copy, so a changed role word reaches it too.

Not done in the fix round either: nothing was seen on screen (no dev server was assigned), the full `bun run check`
was not run, and the app's slow and live test projects were not run.

## The screen check

Done by the orchestrating session after the fix round, so the three "not seen on screen" lines above are of the
builders only. Seen in the headless browser at 1440 px on a dev server of this branch (port 5177, plain Vite, a fresh
local database), after `main` was merged in.

- Sign out, from the account menu: the card read "Sign in", "Use your email and password.", with the five test
  accounts under it ("Dana Whitfield: Admin, Example Works (test); Viewer, Sample Supply Co. (test)").
- Pressed Sign in with both boxes empty: "Give your email." and "Give your password.".
- Typed dana@example-works.test, pressed "Create an account": the card read "Create an account" and the email box
  still held the address. "I already have an account" went back.
- A wrong password: "Invalid email or password". The test password: the workspace opened as Dana Whitfield, Admin.
- A reload stayed signed in, and `AppShell.component.tsx` and `Workspace.component.tsx` were asked for as it loaded.
- People, as the admin: "Example Works (test) · 3 people"; "Dana Whitfield (you)"; each role box offers "Viewer:
  can look", "Editor: can import", "Admin: can manage people". Priya Raman set to Editor: the box read Editor.
- Remove on Marcus Oyelaran: "Remove Marcus Oyelaran? They lose access to Example Works (test) at once. Their
  account and what they imported stay." Pressed Keep.
- Add a person, pressed Add with nothing typed: "Give the email the person signed up with.". Typed
  nobody@nowhere.test: "Nobody has signed up with nobody@nowhere.test yet. Ask them to create an account, then add
  them here.". Typed tom@sample-supply.test as Viewer: the toast "Tom Becker added as viewer", the line "4 people"
  and a row for Tom Becker.
- Activity: "Events 2": "Added a person, Dana Whitfield, Tom Becker as viewer" and "Changed a role, Dana Whitfield,
  Priya Raman: viewer to editor", each with its time.
- The organization menu: Sample Supply Co. (test) opened with Dana as Viewer; back to Example Works (test) as Admin.
- As Marcus Oyelaran (an editor), from the account menu: People shows "Marcus Oyelaran (you)", the roles as plain
  words, no "Add a person" and no Remove.
- No page error in any of it.

Not seen on screen: phone width, the dark theme, a Remove carried through, creating an account and an organization,
the stale-page notice when another tab signs out, a second browser.
