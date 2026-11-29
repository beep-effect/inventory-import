---
type: Decisions
title: Decisions
description: Module taxonomy decisions. No question is open. The answered ones, one decision each, with the options he rejected and how to reverse them. Decision 1 was answered twice, and decision 25 replaces 5, 8a and 8c and answers 23b; the later answer stands.
---

# Decisions

> Frozen on 2026-11-29: this log takes no further entry. A new decision is its own file in the folder `decisions/` beside
> this file, named `<date>-<slug>.md`; `bun run beep decisions move` moves an entry a branch added here. The reason is in
> `explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md`.

Open questions are listed first. Each is put to Benjamin with its options, the recommended one first; nothing below
is decided until he answers, and no recommendation here is his. Answered decisions move under "Answered" with the
date, the answer and how to reverse it. Where an entry there says the agent placed or decided it, the call is the
agent's, made from his answers beside it, and his to overturn.

## Open

None. Decisions 6 and 7 and the home of a model's merged Live were answered on 2026-11-27, after the review loop,
decisions 14 to 21 on 2026-11-28, decisions 22 and 23, the first raised by him, the same day, and decisions 24 to 36 on
2026-11-29.

## Answered

### 2026-11-29: decision 37, a kind for a form

Raised by the forms goal: a form's definition was decided as one file, `<Name>.form.ts`, and the registry has no such
ending, so `block-files` would refuse it in a context's web package. Asked by dialog, the recommended option first. He
chose the recommended option.

- Question: what is the file that defines one form?
- Answer: "A new kind, `form` (Recommended)": one record in `Kinds.schema.ts`. `form` declares one form (the schema
  of its fields, the rules across them, its submit), is held by `web`, and is imported by a screen (`web`, `app`).
- Rationale: one file is one form, so a form is found by its name and its parity test stands beside it. Rejected:
  "Split across existing kinds" (the schema in `.state.ts`, the definition in `.atoms.ts`: a form in two files that
  hold other things); "Inside `.atoms.ts` whole" (schemas in a file whose kind says atoms).
- Lands with: step 2 of [goals/forms](../../goals/forms/PLAN.md), with the package it is written for.
- Reverse: remove the record and move each form's file into its screen's `.atoms.ts`.

### 2026-11-29: decision 36, the scratchpad's four open experiments end with the goal

Raised by him: once the goal is finished, a session removes the experiments in `scratchpad/`. Asked by dialog, four
questions, the recommended option first. He chose the recommended option in each.

- **36a. When.** Question: which goal finishing starts it? Three of the four open experiments (`catalog-model`,
  `kind-registry`, `pattern-keys`) were asked by this exploration and `module-kinds-everywhere`; `agent-context` by
  `alchemy-domain-uptake` (access-05 and catalog-28). Answer: "module-kinds-everywhere". I chose; the agent
  recommended the same. The lane starts when that goal's status is set to done, after step 23 merges, and ends
  `agent-context` too: research 10 of the alchemy-domain exploration holds its answer. Rejected: waiting for both
  goals; starting now. Reverse: start it at another goal's end.
- **36b. What.** Question: the four folders, or the whole scratchpad? Answer: "The four folders only". I chose; the
  agent recommended the same. The scratchpad stays for the next idea: `scratch:*`, its templates,
  `docs/scratchpad.md` and `LOG.md`. Rejected: deleting the scratchpad, its commands and every law's `scratchpad/`
  exclusion. Reverse: `scratch:new` from history for a folder; the scratchpad's removal is its own question.
- **36c. How each ends.** Question: graduate or drop? Answer: "Graduate one, drop three". I chose; the agent
  recommended the same. `kind-registry` ends by `bun run scratch:graduate kind-registry --to
  packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`, where its table went in `module-kinds` step 1;
  `catalog-model`, `pattern-keys` and `agent-context` by `bun run scratch:drop`, each `--learned` line naming where
  its finding lives (this log's decisions 25 and 31, research 03, the alchemy-domain exploration's research 10).
  Rejected: dropping all four. Reverse: the LOG lines are text; edit one.
- **36d. The links to them.** Question: about fifteen dated documents link to the four folders (this exploration's
  BRIEF, README and DECISIONS, research 03 and 10, the plans of `module-kinds`, `module-kinds-everywhere` and
  `alchemy-domain-uptake`); what happens to them? Answer: "Keep, name the commit". I chose; the agent recommended
  the same. Dated records stay as written, and each `--learned` line names the commit whose history holds the
  files, as `command-file`'s did ("in history at ba3ac17f"). Rejected: rewriting each link to a permalink; turning
  each into plain text. Reverse: rewrite the links in one pull request.

### 2026-11-29: decision 35, after the second reading of the values

Asked by dialog after [research 04](research/04-the-values-read-a-second-time.md) re-ran research 01's list and
found 48 schemas it never named, with the three questions the plan of `module-kinds-everywhere` held open since step
15 and 19. Four questions, the recommended option first. He chose the recommended option in each.

- **35a. The 48 values.** Question: 31 parts of a contract's read or payload (the sort of the eight above) and 17
  schemas a port takes or answers with (the sort of `StoredDecisions`, `ChoicesSaved` and `DraftStatus`, which step
  14 moved): do they move? Answer: "Move both kinds". I chose; the agent recommended the same. All 48 move by
  decision 23, as a step of their own after pull request 107 and the shape-rules goal's step 4 have merged, so no file
  is rewritten under an open branch. Rejected: a part of a read, a payload or a port is that block's and stays; and
  moving the contract parts only. Reverse: move a value back into its `.read.ts`, `.payload.ts` or `.port.ts`.
- **35b. The nine `make` calls built unchecked.** Question: step 19 gave nine calls in three files (staging, the
  vendor and dimensions readers, the Items page's column catalog) `{ disableChecks: true }`, so a too-long cell
  reaches the checks and the reason it reached before; do they check at construction? Answer: "Keep them
  unchecked". I chose; the agent recommended the same. Rejected: checking at construction, where a too-long cell
  would throw in `make` instead of becoming a reason the person reads. Reverse: drop `unchecked` from the calls and
  give the throw a reason.
- **35c. The four Defaults exemptions the tree passes without.** Question: `access/host`'s
  `internal/authOptions.ts`, the client's `Storage.browser.ts`, and the `internal/browser.ts` of `catalog/web` and of
  `ui` pass the Defaults law with their entry removed (step 15); do the entries stay? Answer: "Take all four out". I
  chose; the agent recommended the same. An exemption on a file with nothing to exempt lets the next absence written
  there pass unseen. Rejected: keeping them as places named on 2026-11-26. Reverse: put an entry back, with its
  reason, when a place there needs one.
- **35d. The domain agent's two rows on `Allowance.rules.ts`.** Question: rows of `.claude/agents/domain.md` name a
  file deleted when usage's model replaced it; are they rewritten? Answer: "Rewrite both now". I chose; the agent
  recommended the same. Rejected: leaving them for the uptake goal's next pass over its inventory. Reverse: the old
  text is in git.

### 2026-11-29: the eight values research 01's reader missed in the contracts

Step 19 moved the 87 values [research 01](research/01-the-values-of-the-models.md) lists for the contracts. Its
checker named eight more the reader missed: the catalog's `RowOutcome`, `FileProblem` and `UploadDiscard`, and
access's `Membership`, `TestAccount`, `TestAccountsOffer`, `SignInFeatures` and `OrganizationChoice`.

Question: should they move under decision 23 too? Answer: "Read each, move by decision 23". I chose; the agent
recommended the same. Each of the eight is read for what it is: a value a second file reads takes a `.value.ts` in
`values/`; a record of fields, or a value one file reads, stays. Where `Membership` or `OrganizationChoice` moves,
the ontology's enrolment names the new path in the same pull request. Rejected: "Leave all 8". Reverse: move a
value back into its `.read.ts` or `.payload.ts`.

### 2026-11-29: decision 25d after step 14, the check is about values

Step 14 moved every value `Import/`, `Row/` and `Group/` read from `Review/` into `values/`. No file of `Row/` or
`Group/` imports `Review/` now. Two files of `Import/` still import its functions: `Import/Rematch.rules.ts`
(`matchColumns`, `carryDecisions`, `readsAsItem`, `review`, `ruleFixes`) and `Import/Imports.handler.ts` (`review`,
`carryDecisions`, `ruleFixes`, `firstDecisions`, `noHistory`, and `ItemsOfRow` of `Review/ItemsOfRow.reference.ts`).

Question: what does 25d ask of those two files? Answer: "Values only". I chose; the agent recommended the same. 25d
was written about `Change.schema.ts`: its check reads "no file of `Import/`, `Row/` or `Group/` imports a value from
`Review/`", and it holds. `Import/` calling `Review/`'s rules is one module using another's functions; no code
moves. Rejected: "Functions leave too", which moves seven rules and a reference out of `Review/`; "The two files
move into Review/", which puts the Import aggregate's handler outside its module. Reverse: move the rules to where
both modules may read them, in a pull request of its own.

### 2026-11-29: decision 25b after its experiment, step 18 goes ahead

[Research 03](research/03-a-pattern-export-key-in-six-tools.md) ran the experiment 25b asks for. The type-check,
Vite, the Worker's build, Verify, the docs check and the app's two `.mjs` scripts each resolve a pattern key. One law
outside the six does not read one: `laws boundaries` looks an import up in `exports` by the key as written, so under
a pattern key it passes a screen that loads a port.

Question: should step 18 go ahead with `laws boundaries` taught to read a pattern key in the same change? Answer:
"Yes, go ahead". I chose; the agent recommended the same. The change that writes the first pattern key also makes
the law read the kind from the specifier's own ending, with a test that a screen loading a port through a pattern
key is refused; no key changes in a change that leaves the law as it is. Rejected: "Hold step 18". Reverse: write
the keys out by hand again, as 25b says; the law keeps reading both.

### 2026-11-29: decision 34, three kinds with nothing of their own to check

Asked by dialog after decision 25e reached the census ([research 02](research/02-the-census.md), "Each kind outside
a model"): three questions, the recommended option first. He chose the recommended option in each.

- **34a. `machine`.** Question: its 3 files in `catalog/web` use no state-machine library; each exports tagged
  unions of states and the functions over them (`Upload.machine.ts`, 136 lines). What happens to the kind? Answer:
  "Merge into state". `Upload.machine.ts`, `Conversation.machine.ts` and `Draft.machine.ts` become `.state.ts` and
  the row goes. Rejected: "Keep the machine row" and "Only the two small ones".
- **34b. `controller`.** Question: its 3 files hold three different things. What happens to the kind? Answer:
  "Rename all three". `Upload.controller.ts` becomes `Upload.atoms.ts`, `ImportReview.controller.ts` becomes
  `ImportReview.rules.ts`, the client's `SayError.controller.ts` becomes `SayError.rules.ts`, and the row goes. The
  web layer then holds `.rules.ts`. Rejected: "Keep the controller row" and "Rename two, keep SayError".
- **34c. `keys`.** Question: its 2 files are each one exported record of reactivity keys (`Access.keys.ts`, 14
  lines). What happens to the kind? Answer: "Merge into data". Both become `.data.ts`, the web layer holds `data`,
  and the row goes. Rejected: "Keep the keys row".
- Reverse, each: put the row back in `Kinds.schema.ts` and rename the files back; no export key is involved.

### 2026-11-29: decisions 26 to 33, the new kinds and the rules of the `.rules.ts` files

Step 4 of [module-kinds-everywhere](../../goals/module-kinds-everywhere/PLAN.md), asked when
[research 02](research/02-the-census.md) was in: two rounds by dialog, four questions each, the recommended option
first. He chose the recommended option in all eight. Counts are of code files under `src` at `760ef4d8`. They were
first written down as 25 to 32; decision 25 was taken the same day in another session, so they are 26 to 33.

**26. The new kinds of kernel, the drivers, client, review, infra and the ontology.**

- Question: 20 files of the eight packages have an ending the registry does not know. Which new kinds do they get?
- Answer: "All eight rows". `service` (5 files, `packages/drivers/d1/src/D1.service.ts`), `errors` (4,
  `D1.errors.ts`), `stack` (3, infra's `Inventory.stack.ts`), `browser` (2, client's `Storage.browser.ts`), `hook`
  (2, review's `SavedProgress.hook.ts`), `data` (3), `component` (1) and `vocab` (1, kernel's `Terms.vocab.ts`).
- Rationale: each file keeps or gains the ending that says what it is. Rejected: "Seven: errors become rejection"
  (the `rejection` row would mean any tagged failure) and "Four rows only" (a React hook and a browser API would be
  `.rules.ts`).
- Reverse: take a row out of `Kinds.schema.ts` and rename its files to the nearest row left.

**27. The CLI's kinds, and its `.command.ts` files.**

- Question: the CLI's 15 `.command.ts` files are terminal commands and no `Domain.Command`, and 8 files ask for
  `service`, `errors`, `data` and `main`. What does the CLI get?
- Answer: "Rows added; .command.ts kept". `service` (3), `errors` (1), `data` (3) and `main` (`bin.ts`) are rows. The
  `command` row says what it holds for each layer: one `Domain.Command` in a model or a contract, one terminal command
  in the CLI. None of the 15 is renamed.
- Rationale: no rename, and the ending is the word the CLI's library uses. Rejected: "Rows added; commands renamed"
  and "Only service and errors" (`bin.ts` named by path).
- Reverse: give the 15 an ending of their own and the `command` row its one meaning back.

**28. The apps' kinds.**

- Question: the two apps' 54 files have no ending; 24 fit a row the registry has and 27 ask for a new one. Which new
  kinds do the apps get?
- Answer: "layer, component, service, main, data". `layer` is one Layer that provides what others ask for (13 files,
  `server/Observability.ts`); `component` (8), `service` (3), `main` (3, `server/worker.ts`), `data` (4). Three files
  are read whole at step 9 before they are placed.
- Rationale: Rejected: "No layer row" (`host` would mean more than a context's merged Layer) and "No main or data
  rows" (seven files named by path).
- Reverse: as decision 26.

**29. The libraries: foundation and `ui`.**

- Question: 26 of their files have an unknown ending, and 56 of foundation's are vendored and cannot be renamed. What
  rule do they get?
- Answer: "Module names; vendored not asked". `ui`'s nine `.component.tsx` files and the two `.errors.ts` files that
  are not vendored keep their endings under the rows of decision 26. The rest are named for their module
  (`Csv.codec.ts` becomes `Csv.ts`), with no export key changed. A file that opens "Vendored from" is not asked, as a
  file under `internal/` is not.
- Rationale: decision 15 already lets a library's file be named for its module, and `vendor check` holds a vendored
  file to its upstream name. Rejected: "Module names; a types row" and "Keep the endings as rows" (six kinds used by
  one to three files each).
- Reverse: ask vendored files and add the rows they need; rename a module's file back to its ending and add the row.

**30. The rule of a check of the CLI.**

- Question: 26 of the CLI's `.rules.ts` files are checks: a schema of what is found, an Effect over the `Repo`
  service that reads the repository, and the sentence it prints (`commands/Laws/Keys.rules.ts`). What is their rule?
- Answer: "A new kind, .check.ts". The row says: one check, its finding's schema, the Effect that reports and its
  sentence. The 26 are renamed, and the laws that name them by path with them.
- Rationale: none is a pure function. Rejected: "Keep .rules.ts in the CLI" (one ending, two things) and "A new kind,
  .law.ts" (seven of the 26 are not under `Laws/`).
- Reverse: rename the 26 back and take the row out.

**31. The rule of what a command of the CLI does.**

- Question: 14 of the CLI's `.rules.ts` files, and `CheckRunner.ts`, plan and then change files or run tools
  (`commands/Patches/PatchesBuild.rules.ts`). What is their rule?
- Answer: "A new kind, .task.ts". The row says: the Effects a command runs, with the schemas of what they report. The
  15 are renamed, each beside the `.command.ts` that declares its flags.
- Rationale: Rejected: "Keep .rules.ts in the CLI" and "Same kind as the checks".
- Reverse: as decision 30.

**32. What "pure" allows in a `.rules.ts` file.**

- Question: 34 `.rules.ts` files hold functions that ask for no service. Six functions of three files return an
  Effect that needs nothing provided (`planMatch` of `Import/Rematch.rules.ts`), and infra's two files declare 7
  tagged errors beside the functions that return them. What does the row allow?
- Answer: "No service asked". The row says: functions that ask for no service. An Effect with nothing to provide and
  a tagged error beside the function that returns it both stay. None of the 34 is renamed; their values still leave
  at step 14 by decision 23.
- Rationale: Rejected: "No Effect at all" (`Rematch`'s rule text is in the catalog's lock) and "Effects stay, errors
  move".
- Reverse: move the six functions and the seven errors to files of the kind that names them.

**33. The barrels nothing imports.**

- Question: six `src/index.ts` files (kernel, the three drivers, `csv`, `xlsx`) sit behind a `"."` export key that no
  file of the repository imports. What happens to them?
- Answer: "Remove the six". The files and their `"."` keys go, as access's `./Adapters` went. Decision 5 leaves every
  other key as it is.
- Rationale: Rejected: "Keep; index is allowed" and "Keep in the libraries only".
- Reverse: write the barrel and its key again.

**Placed by the agent from these answers, his to overturn**: the ontology's `Reason.ts` as a `service`,
`Enrolled.ts` and `Generated.ts` as `data`, and its four files of functions as `.rules.ts`; the one-off endings
renamed as research 02's table proposes (`.hooks` to `.hook`, `.pointer` to `.rules`, `.secrets` to `.stack`,
`.templates` and review's `.words` to `.data`, review's `.types` to `.schema`); and the kind of each of the apps'
54 files, read whole at step 9.

### 2026-11-29: decision 25, six changes to the structure

On 2026-11-28 he asked the agent what it thought of the structure. It named six things it would change. On
2026-11-29 he asked whether they were in the goal's packet (they were not; two were its non-goals) and said: "I like
your suggestions & think we should do them". Two of the six reverse an answer of his, so each was put to him by
dialog; he chose the recommended option of both. The other four are the agent's proposals, taken by that sentence.

- **25a. Kind folders.** Replaces 8a and 8c. Question: what replaces "Per kind, over 5 files"? Answer: "Always a
  folder". Every command and event of a model's module sits in `commands/` or `events/`, and every value and id that
  has its own file in `values/`, whatever the count; a union stays beside the files it joins (8b). Rationale: a
  count makes the sixth command move six files, and refuses five until they move back; with no number, adding or
  removing a file moves no other. It moves `Review/`'s four commands, `Row/`'s and `Group/`'s two events each with
  their unions, and usage's `Allowance` once it is split; a folder may hold one file. Rejected: "A band, 4 to 8"
  (two legal shapes for one module, and the law checks less) and keeping "over 5". It also takes back what decision
  22 rejected, a `values/` folder whatever the count. Reverse: move the files back beside their aggregate and put
  the count back in `block-files`; no export or rule changes.
- **25b. Export keys.** Replaces 5 and answers 23b. Question: what replaces "Leave them"? Answer: "A pattern per
  kind, proved first". A model's and a contract's `exports` hold one key for each kind another package may read
  (as `"./*.event": "./src/*.event.ts"`), and none for a closed kind, so an import names the file's path and kind.
  An experiment comes first: the type-check, Vite, the Worker's build, Verify, the docs check and the app's two
  `.mjs` scripts each resolve such a key on a copy of the catalog's model and contract. If one does not, it comes
  back to him before any key changes. Then the six packages move (113 hand-written keys today: 58, 21, 15, 7, 9 and
  3) and the contracts' 87 values move as the models' do. Rationale: one block to a file with hand-written keys
  grows the map by hand; module-kinds' steps 8 and 9 added 16 entries for one test file. Rejected: "Patterns for
  values and ids only" (two styles of key in one package) and keeping "Leave them". Reverse: write the keys out by
  hand again; no file moves.
- **25c. Patches `04` and `05`.** The shape rests on both (a rule listed by its name, a struct's defaults). Each
  gets an upstream note under `docs/`, as the third patch has (`docs/upstream-prover-schema-guards.md`). Sending a
  note to the library's authors is his.
- **25d. `Review/Change.schema.ts`.** Decision 22 already names it. Added as a check: when the models' values have
  moved, no file of `Import/`, `Row/` or `Group/` imports from `Review/`. Read on 2026-11-29 as "imports no value
  from `Review/`" ("decision 25d after step 14", above).
- **25e. A kind earns its row.** The census reads every kind outside a model for what its files must declare that a
  law could check. A kind with nothing to check, or one whose files declare what another kind's do (`.machine`,
  `.controller`, `.keys`, `.runtime` are the ones to read first), is proposed for a merge or a rename in step 4's
  batch, with its count and one example. The merge is his.
- **25f. Tests under the laws.** The laws read `src` only. A test reads a block file as a namespace, as source
  does, and `laws block-files` refuses a test that picks `Event`, `Command`, `decide` or `evolve` by name. A count
  on 2026-11-29 found none on one line; the census counts them properly.

### 2026-11-29: decision 24, the kinds closed to a screen

Asked before `module-kinds`' step 4 made `laws boundaries` read who imports a kind. The registry's rows for the nine
blocks `block-files` already placed were the agent's call in that goal's first slice.

- Question: a policy, a saga, a projection, a rewrite, a compaction and an external system are closed to a screen
  (imported by a model, a host and the app); a view, a query and a stream are open. No file of the six is in the
  packages (0 files, 0 imports refused); the one block file of the nine is usage's `AllowanceToday.view.ts`. Does the
  split stand?
- Answer: "Keep the six closed", the recommended option.
- Rationale: a client asks a model for a view, a query or a stream; the other six run after the fact or call out, on
  the server.
- Rejected: "Open all nine" and "Open projection too".
- Reverse: give a row `everyone` in `Kinds.schema.ts`; `boundaries` reads it on its next run.

### 2026-11-28: decision 23, what the count of values changed

Decision 22 was put to him with "4 of the 44 `.schema.ts` files are in a model", a count of files by their ending,
and that was wrong as a picture of the work. [Research 01](research/01-the-values-of-the-models.md), made after his
answer by four readers each checked by a second, reads the same packages by what they declare: 153 values in 39
files (66 in the three models, 87 in the three contracts), most of them in `.rules.ts`, `.read.ts` and `.payload.ts`
files. He was told so and asked four things by dialog; he chose the recommended option of each.

- **23a. A value only its own file reads** (64 of the 153; `AllowanceAnswerKind` is read only by its port). Answer:
  "Stays in its file". A value takes its own `.value.ts` once a second file reads it. Rejected: "Every value moves"
  (64 files with one importer each, the file they left) and "Stays unless exported".
- **23b. A contract's values** (the catalog contract's 80, 69 of them in `.read.ts` and `.payload.ts`, reached
  through 17 export keys named for those files). Answer: "Models first, contracts after their own look". The goal
  moves the models' values; the contracts' wait for a decision on export keys, and decision 22 still holds for them.
  Rejected: every old file kept as a re-export, and a key for each value against decision 5. Answered on
  2026-11-29 by decision 25b: a pattern key per kind, and the contracts' values move once it is proved.
- **23c. A branded id** (8; six sit in `Catalog.id.ts`, and the model's `ImportKey` and `RowKey` in
  `Change.schema.ts`). Answer: "Ids keep .id.ts, one to a file", with a value's folder rule. Answers what decision 22
  left. Rejected: an id as a `.value.ts`, and `Catalog.id.ts` left as one file. He was asked with "7 sit in Catalog.id.ts"; the seventh declaration there is `Uuid`, a plain value.
- **23d. A record of fields that an event and a state both spread** (12; `GroupState.act`, `decision`, `whose`).
  Answer: "Not a value; it stays with its state or block". Rejected: a `.value.ts` for each, and a kind of its own,
  `.fields.ts`.
- Placed by the agent, his to overturn: a union and its cases are one value in one file (`SignUpRule` with
  `SignUpOpen` and `SignUpInvited`), and a helper or constant that exists only for a value moves with it (`seal`,
  `CUT`, `MOST_BELOW`, read by named import, since three locked rules call them by bare name).
- Reverse: each part alone. 23a by moving the single-reader values out; 23b by moving the contracts' with the
  models'; 23c by renaming `.id.ts` files; 23d by giving each record a file.

### 2026-11-28: decision 22, a value's ending and its folder

Raised by him, of `Review/Change.schema.ts` and `Group/Size.schema.ts`: "To me these are remeniscent of 'value
objects' in DDD I'm wondering if a .value.ts would be better than `.schema.ts` & whether a folder based structure
like what we have in beep-effect for example would be better for these kinds of concepts", with
`packages/law-practice/domain/src/values` of beep-effect as the folder he meant (53 entries, one value each).

- Question: does a value take `.value.ts`, where, and does it take a folder?
- Answer: "Yes, models only", the recommended option. `.value.ts` is a kind of a model and a contract only: one
  value to a file named for it, with what is worked out of it (`Level` with `noLevel`, `letGo` and `seal`).
  `.schema.ts` stays for a schema that is no value object (a wire shape, a tool's input, a registry) and for every
  other package. A module with more than five takes a `values/` folder by decision 8's count, and a value several
  modules of a model read sits in the model's own `values/`.
- Rationale: the registry's `schema` row already said "value schemas", so the ending now says what the row did.
  Of 44 `.schema.ts` files, 4 are in a model. `Change.schema.ts` holds eleven values, two of them branded ids, and
  is why `Import/`, `Row/` and `Group/` import `Review/`; one value to a file, with the shared ones at the model's
  root, takes that import away. The folder's count was replaced on 2026-11-29 by decision 25a: always `values/`.
  Rejected: `.value.ts` everywhere `.schema.ts` is (44 renames, most of them no value
  object); a `values/` folder in every model whatever the count, as beep-effect has, against decision 8's "no folder
  for one block"; and leaving it.
- Not decided by it: whether a branded id is a `.value.ts` or keeps `.id.ts`. Answered as decision 23c.
- Corrected the same day: "4 are in a model" counts files by ending and understates the work; decision 23 has the
  count by what files declare.
- Reverse: rename each file back to `.schema.ts` and drop the `value` row.

### 2026-11-28: decisions 14 to 21, the structure in every package

He asked whether a goal migrates every existing package and module to the structure of the two experiments. The
goal `module-kinds` does not: it names every package outside a context a non-goal. Asked by dialog in three rounds,
each with its options, the recommended one first. Counts are of code files under `src` at `e3673012`.

**14. Where the repository-wide migration lives.**

- Question: a new goal from this packet, `module-kinds` widened, or a new exploration first?
- Answer: "New goal, same exploration". [module-kinds-everywhere](../../goals/module-kinds-everywhere/SPEC.md);
  `module-kinds` closes on its own step 4, and new decisions about kinds are logged here.
- Rationale: a goal at eight steps of nine stays closable, and the wide work has its own definition of done.
  Rejected: "Widen module-kinds" and "New exploration first" (a research stage before any file moves; the census is
  the goal's step 3 instead).
- Reverse: set the new goal to `dropped`; its step 1 stands on its own.

**15. How far the registry reaches.** Replaces decision 3's "Every context layer".

- Question: about 300 files outside the contexts have no kind ending (110 under `packages/ui/src/components`, 54 in
  the two apps, 48 in foundation). Does every package come under the registry, and does every file take an ending?
- Answer: "Registry everywhere, libraries by module name". Every package gets a layer and the laws read it. Kernel,
  drivers, client, review, infra, ontology, the CLI and the apps take kind endings. A library's file is named for
  its module (`Array.ts`, as Effect's own are) or carries a kind, stated as the layer's rule.
- Placed by the agent, his to overturn: the libraries are the eight packages of `packages/foundation` and
  `packages/ui`; a library's file that has an ending must have one the registry knows.
- Rationale: one rule everywhere without renaming what is already read as a module. Rejected: "Every file takes an
  ending" (about 300 renames and every import of them) and "Product packages only" (foundation, `ui`, ontology and
  the CLI left uncounted).
- Reverse: drop the layers added for packages outside a context; no file is renamed back by that alone.

**16. The `.rules.ts` files.** Replaces the non-goal of `module-kinds`.

- Question: 74 files end `.rules.ts` (41 in the CLI, 17 in catalog's model, 5 in access's, 11 elsewhere), the one
  ending that does not say what its file is. Classified, kept as one kind, or the models' only?
- Answer: "Classify, then rename what is another kind". The census reads each and says what it declares; a file that
  is a transition, a schema or a fold takes that ending, and what is left keeps `.rules.ts` with a stated meaning.
  Each group's rule comes back to him, with its count and one example, before a rename.
- Rejected: "Keep as one kind" and "Models only".
- Reverse: rename the files back; the registry's `rules` row loses its meaning.

**17. An ending used once or twice.**

- Question: about twenty endings outside the contexts are held by one or two files (`.pointer`, `.mark`,
  `.measure`, `.format`, `.words`, `.hook`, `.keys`, `.data`, `.templates`, `.d1`). What is the standing rule?
- Answer: "Rename by default, a new kind by your word". The census proposes for each the kind it already is, or a
  new row with its count and one example. A rename to an existing kind goes ahead; new kinds reach him in one batch
  for each family of packages.
- Rejected: "Every ending in use becomes a kind" (about seventy kinds, many held by one file) and "Ask me each one".
- Reverse: add a row for each ending renamed away and rename the files back.

**18. `@category` and `@since`.**

- Question: `packages/catalog/model/src` carries 534 of these tags in 50 files, written with the experiment's shape,
  and `docs/building.md` said never to write them. Which governs?
- Answer: "Tags on every block file of a model". `docs/building.md` is amended; no other package's files carry
  them, and nothing is stripped.
- Rejected: "Tags on every export, everywhere" and "building.md stands, strip them".
- Reverse: put the sentence of `docs/building.md` back and take the tags out of the three models.

**19. This structure and the alchemy-domain-uptake goal.**

- Question: asked who splits the models still unsplit, he said: "I'm afraid alchemy-domain was created before I
  locked in the structure & its usage so I'm afraid that goal wont result in the shape I want. we can edit the
  domain uptake goal & start from it once it has been aligned with the desired structure." Its inventory, written
  on 2026-11-26, named `.store.ts` 109 times, `.gateway.ts` 24 and `.handler.ts` 244, and `.event.ts`,
  `.transition.ts`, `.union.ts` and `.host.ts` never. How do the goals divide, how is the inventory brought across,
  and which brief governs?
- Answer, three of his: "New goal moves, uptake builds"; "Rule now, renames now, re-read per move"; "Taxonomy for
  where, domain brief for what". The new goal's first step aligns the uptake goal and no uptake brief is written
  before it lands. After that the new goal renames and splits files that exist; the uptake goal builds new blocks
  into the registry's homes. This packet decides a file's ending, home, exports and how it is imported;
  alchemy-domain decides which blocks exist, their rules and the order of moves.
- Rejected: the uptake goal carrying every move inside a context; pausing it until the migration is done; a fresh
  sweep of every open item now (the first ran the model's quota out); the rule alone; rewriting the domain brief's
  sketches; asking each time.
- Reverse: take the constraint out of the uptake goal's SPEC, the paragraph out of `.claude/agents/domain.md` and
  the "Homes" note out of the domain brief. The inventory's rewritten paths are true either way.

**20. Usage's `Allowance`.** Answers the open item of the `module-kinds` plan.

- Question: `packages/usage/model/src/Allowance/Allowance.aggregate.ts` declares its event and its command in the
  aggregate's file, the last file that keeps the allowance in `block-files`. Who splits it?
- Answer: "The new goal, early, as a pure move". The recipe of catalog's steps 8 and 9, the usage model's lock byte
  for byte unchanged; then the allowance comes out of `block-files`.
- Rejected: the uptake goal at its move 7, which leaves the law accepting an inline event or command until then.
- Reverse: move the blocks back into the aggregate's file and put the allowance back.

**21. What the pull request that opens the goal holds.**

- Answer: "The packet and the uptake alignment": the goal's SPEC and PLAN, these decisions, and the goal's step 1.
  Rejected: "The packet only".

### 2026-11-27: graduation

- Question: with every decision answered and pull request 57 open, what next?
- Answer: "Graduate to an uptake goal". The brief stands as the design of the goal
  [module-kinds](../../goals/module-kinds/SPEC.md).
- Rationale: the brief has its five parts, no open question blocks the first slice, and the Map names the goal and
  its slice. Deferred, with the reason: the three module groups the brief marks "to name" (named by whoever builds
  their blocks) and the order with `alchemy-domain-uptake` on `packages/catalog/model` (asked before the goal's
  step 8, which is the first to need it). Rejected: watching the pull request, taking the review's three notes, and
  stopping.
- Reverse: set the goal's status to `dropped` and this packet back to `active`, stage `shape`.

### 2026-11-27: decisions 6, 7 and 13, the files with no ending, the endings used once and the merged Live

Asked together once the experiment's review loop closed with no required finding. He chose the recommended option in
each. Nothing in a package was renamed for them here; the uptake does that.

**6. The two files with no ending in access's host.**

- Question: what ending do `Config.ts` (the `StagePassword` schema and `authSettings`, an Effect Config that sign-in
  reads) and `Adapters.ts` (one `Layer.mergeAll` of the four D1 adapters) take?
- Answer: "`Auth.config.ts`, a new kind" and "Fold it into `Host.ts`". `.config.ts` is a typed settings contract read
  through Effect Config, named for its subject. `AccessAdaptersD1` keeps its name as an export of `Host.ts`.
- Rationale: a host's settings are a kind catalog's host will need too, so the ending is not used once. Both hosts
  then read alike: `Host.ts` holds every merge of its host, as catalog's holds `CatalogLive`. Rejected for the
  config: "`Access.config.ts`" (one file every later setting lands in) and "Keep `Config.ts`" (an exception the law
  lists by name). Rejected for the adapters: "Keep it, give catalog one too" and "Keep `Adapters.ts` as it is".
- Reverse: rename `Auth.config.ts` to `Config.ts` and drop the kind; move the merge back to its own file.

**7. The three endings used once.**

- Question: is each of `.state` (`ItemEditor.state.ts` in catalog's web), `.reference` (`ItemsOfRow.reference.ts`, a
  `Context.Reference` with a default) and `.route` (`SignIn.route.ts` in access's host) a kind, or is its file
  renamed?
- Answer: "state, route kinds; reference → context". `.state.ts` and `.route.ts` are kinds;
  `ItemsOfRow.reference.ts` becomes `ItemsOfRow.context.ts`.
- Rationale: `.state.ts` is a model kind already (decision 12), and the web file is the same thing, the tagged union
  of the states its subject is in with the pure functions over it, so the ending keeps one meaning. A host gains
  routes. `.context.ts` already names what a block reads from context, and a Reference is that with a default.
  Rejected: "All three are kinds" (two kinds for values read from context) and "Only state is a kind" (the route
  folded into `Access.http.ts`, which grows by about 100 lines).
- Reverse: rename `ItemsOfRow.context.ts` back and add `.reference` to the registry; fold or rename the route.
- Corrected the same day, by him, when the goal reached the rename: `.reference.ts` is a kind too, and
  `ItemsOfRow.reference.ts` keeps its name ("Keep `.reference.ts`, as a kind"). On 2026-11-26 he had ruled it "never
  a `.context.ts`": the catalog model's proofs read every `.context.ts`, and this file imports `Review.rules.ts`, so
  the rename would have made every edit to a rule run the proofs again. The agent's recommendation above was made
  without that ruling in view. All three endings are kinds; no file is renamed for decision 7.

**13. The Layer that merges every Live of a model.**

- Question: decision 9b puts each block's Live in the block's file. Where does the one Layer that merges them live?
- Answer: "In `<Model>.model.ts`". It sits beside the model class, which imports every block already, and still
  needs the model's ports and external systems from the host.
- Rationale: one import gives a host the model and its handlers, and no host or test repeats the list or forgets
  one. Tried: `CatalogTrialHandlers` in the experiment's `Trial.model.ts`, provided to an in-memory host and to a
  test Api. Rejected: "In the host's `Host.ts`" and "Its own `<Model>.handlers.ts`" (a kind used once a model).
- Reverse: move the merge to the host and export each Live from the model package.

The three module groups the brief marks "to name" were not asked: the brief leaves each to the uptake goal that
builds its blocks.

### 2026-11-27: decision 11, sealed values and the Vault

Asked when he said "add Sealed fields and the Vault to the taxonomy too". In the library at `e1c3e6d` a sealed value
is a schema, `Domain.Sealed(S.String)`, used as a field of events and commands; the Vault that opens and shreds it is
`Domain.VaultLive` over a `Domain.KeyStore` and a `Domain.KeyWrap`, provided where the model's Layer is built.

**11a. A sealed value's file.**

- Question: the taxonomy puts a shared value in `<Noun>.schema.ts`. Does a sealed one go there?
- Answer: "Its own ending: .sealed.ts". `Member/Email.sealed.ts`, one sealed value to a file, in the module of the
  subject it is about.
- Rationale: every piece of personal data in a model is found by file name, and the registry can hold rules for the
  kind alone: the file declares one `Domain.Sealed`, and no `.schema.ts` holds one. `block-files` does not read the
  ending yet. Rejected: "A .schema.ts like any value" (found only by searching the code) and "Inside the command that
  sets it" (every other block imports a command to get a value).
- Reverse: rename each to `.schema.ts` and drop the kind from the registry.

**11b. The Vault.** Placed by the agent from decisions 9 and 10; he chose no option.

- Question: does the Vault add a kind, and where is it provided?
- Answer (the agent's): it adds no kind. A query, policy or saga reads it in its own Live (`yield* Domain.Vault`).
  `VaultLive`, its key store and its key wrap are provided in `<Model>.host.ts`, where the model's Layer is built; the
  library's own stores and wraps are used as they are, and one written here is a `.adapter.ts` in the host. A story
  uses the library's test Vault.
- Rationale: 9b (a Live reaches what it needs through what is provided to it) and 10a (`<Model>.host.ts` builds the
  model's Layer). No file declares a Vault, so the registry has nothing to read.
- Reverse: nothing to undo.
- Neither is tried in the experiment: the model has no personal data sealed today, and a sealed field on an event
  changes an aggregate the lock holds.

### 2026-11-27: decision 10, hosts and the surfaces of an Api

Asked when he added Effect Cluster, the CLI and the agent tools and MCP server. None adds a block to a model: in the
library at `e1c3e6d`, `toHttpApi`, `toCli`, `toToolkit` and `toMcp` each take an Api, and
`@alchemy.run/domain/EffectCluster` is a host beside the Cloudflare one. The alchemy-domain brief plans all of them
(its moves 7 and 9).

**10a. A file that runs a model on a platform.**

- Question: what ending does it take, on Durable Objects today and on Effect Cluster later?
- Answer: "One ending: .host.ts". `Catalog.host.ts`, `Usage.host.ts`; the platform is in the file. Cluster's cron and
  singleton are files of their own, `.cron.ts` and `.singleton.ts`. This answers decision 6 for `Host.ts` in both
  hosts; `Adapters.ts` and `Config.ts` stay open.
- Rationale: a model can move between Durable Objects and the Cluster pool (the alchemy-domain decision 27) with no
  rename, and the registry gains one kind. Rejected: "An ending per platform" (`.worker.ts`, `.cluster.ts`) and "A
  folder per platform" (a second folder rule beside decision 8).
- Reverse: rename each to its platform's ending and give the registry one kind per platform.

**10b. A surface derived from an Api.**

- Question: how is the file named and which layer holds it?
- Answer: "An ending per surface, in the host", named for the Api it serves: `Admin.http.ts`, `Admin.cli.ts`,
  `Assistant.toolkit.ts`, `Assistant.mcp.ts`. The model holds only the Api, one `.api.ts` per kind of client.
- Rationale: it is the `.http.ts` kind the hosts have already, and no CLI or AI module reaches a model package.
  Rejected: "One ending: .surface.ts", which renames today's `.http.ts`, and "Beside the Api, in the model".
- Reverse: move each surface beside its Api and open the model layer to those kinds.
- Not tried on Effect Cluster: `@alchemy.run/effect-cluster` is not installed here, so 10a's cluster half is on paper.

### 2026-11-27: decision 9, the blocks the model does not have yet

Asked when he said views, queries, policies, projections, sagas and external systems are coming and the layout
should be settled for them now. None exists in a package today: the model is verified and not hosted. The alchemy-domain
exploration's brief names 26 of them (streams included) and `goals/alchemy-domain-uptake` builds them.

**9a. Where they live.**

- Question: do the read-side and reaction blocks live with the aggregate they read, or elsewhere?
- Answer: "By subject, own modules". A module is a subject and need not hold an aggregate. A view keyed by an
  aggregate sits with it. A projection, its store port and the queries over that store are one module. A policy, a
  saga and an external system sit with the process they drive.
- Rationale: 8a counts per kind, and with everything about the import in `Import/` its root gains a view, two streams,
  five queries, a projection and several policies, none past five, so about twenty files with no folder. By subject,
  `Import/` stays the write side and 8a stands. It is the library's own layout (`Ledger/` beside `Account/`), and the
  package already has `Item/`, `Suggestion/` and `Staging/`. Rejected: "With the aggregate they read", which changes
  8a to count the root, and "Write side and read side split" (`Reading/`, `Reacting/`).
- Reverse: move each block beside the aggregate it reads and reopen 8a.

**9b. Where a block's Live goes.**

- Question: a view, stream, query, projection, policy and saga each have a declaration and a handler Layer. One file
  or two?
- Answer: "Same file as the block". The Live reaches a store only through a `.port.ts`. An external system is the
  exception the library makes: declared in the model, its adapter in the host.
- Rationale: the registry reads one kind per file, and `.handler.ts` retires with the HTTP handlers it holds.
  Rejected: "A sibling .live.ts" (a second file and a new kind per block) and "Keep .handler.ts per module".
- Reverse: split each Live into a sibling file and give the registry the ending.

**9d. Rewrites and compactions.** Added the same day, when he said "add Rewrite and Compaction to the taxonomy too".
Placed by the agent from 9a and 9b; he chose neither option himself.

- Question: where do `Domain.Rewrite` and `Domain.Compaction` live, and where does a compaction's Live go?
- Answer: each is one file, `<Name>.rewrite.ts` or `<Name>.compaction.ts`, in the module of the aggregate it is `of`
  (the endings `block-files` reads already). A rewrite is pure and has no Live. A compaction's Live is in its file and
  writes the replaced events through a `.port.ts`, whose adapter is the host's.
- Rationale: 9b with no exception. The library's example puts a compaction's handler in a sibling `.live.ts` that
  imports an R2 bucket; a model package here imports the library, `effect`, the kernel and its own contract, and
  no driver (`laws boundaries`), so the bucket is behind a port.
  Rejected: the library's `.live.ts`, a second file and a kind for one block.
- The alchemy-domain brief names no rewrite and no compaction. A rewrite is tried in the experiment; a compaction is
  not: its roll-up is an event of its aggregate that `evolve` folds, which changes an aggregate the lock holds.
- Reverse: split a compaction's Live into `<Name>.live.ts` and give the registry the ending.

**9c. How far this exploration goes.**

- Question: the real blocks are the uptake goal's. What does this packet do to prove the layout?
- Answer: "One trial block per kind". All 26 are placed in the brief, and the catalog-model experiment gets one small
  block of each of the seven read and reaction kinds in its decided home, and a rewrite (9d), with what Verify, the
  lock and the type check do with them recorded in its `NOTE.md`. A trial block is never copied into a package.
- Rationale: rejected "Paper only" (the uptake goal would find any surprise) and "Build the import's real ones"
  (overlaps the uptake goal's move 3 and the session on it).
- Reverse: drop the trial blocks from the experiment.

### 2026-11-27: decision 8, kind folders

Asked after he proposed `commands/` and `events/` folders for `Import/`, which holds 7 commands and 9 events among 21
files in one flat listing.

**8a. When a kind gets a folder.**

- Question: when does a module's files of one kind move into a folder named for the kind?
- Replaced on 2026-11-29 by decision 25a, "Always a folder". What follows is the answer as it was.
- Answer: "Per kind, over 5 files". The folder takes the kind's plural (`commands/`, `events/`); the file keeps its
  singular ending (`.command.ts`, `.event.ts`, and `.transition.ts`, `.rejection.ts` at the module's root).
- Rationale: a flat listing sorts by noun, so `Import.aggregate.ts` falls between `GroupCounted.event.ts` and
  `ImportConfirmed.event.ts`; with the folders the module's own four files are what the folder shows. A number lets
  `block-files` refuse both a folder of five or fewer and a flat kind of six or more. The union file is not counted.
  Today `Import/` folds both kinds; `Row/`, `Group/` and `Review/` stay flat. Rejected: "Per module, all or nothing",
  "Always folders" (a `Row/events/` of two files) and "Author's judgment" (no check).
- Reverse: move the files back beside the aggregate and rewrite the imports; no export or rule changes.

**8b. Where a union lives.**

- Question: `Import.union.ts` holds `ImportCommand` and `ImportEvent`. Where do they live beside the folders?
- Answer: "A .union.ts in each folder": `commands/ImportCommand.union.ts` and `events/ImportEvent.union.ts`.
- Rationale: an import here names its file, so `index.ts` shortens no path, and it has no ending for the registry of
  decision 3 to read. One ending serves folded and flat modules. Rejected: "index.ts holding only the union",
  "index.ts as union plus barrel" (the repository's import standard refuses barrels, and whether Verify follows a
  schema through a re-export was not tried) and "Keep Import.union.ts at the root".
- Decided by the agent from this answer, for one rule everywhere: a union file is named for the union it exports, so
  the flat modules' `Row.union.ts` and `Group.union.ts` become `RowEvent.union.ts` and `GroupEvent.union.ts`.
- Reverse: put both unions back in `Import/Import.union.ts`; rename the two flat files back.

**8c. `Review/`.**

- Question: `Review/` has 4 commands, 4 decisions and 4 transition files among 14. Folders by kind, by act, or none?
- Replaced on 2026-11-29 by decision 25a: `Review/`'s commands take a `commands/` folder.
- Answer: "Stay flat".
- Rationale: no kind passes five, so 8a decides it with no exception, and `Deciding.decision.ts` sorts beside the
  `Deciding.transition.ts` it lists. Rejected: "A folder per act" (a second folder rule) and "Kind folders here too".
- Reverse: nothing to undo.

### 2026-11-27: decision 12, the shape past decision 1

Recorded on review, after the fact. Each call below was his, made in conversation the same day as the experiments
ran (the README's Trail has each); none had an entry here, and decision 1 as replaced still said the transitions and
the unions stay in the aggregate's file.

- Question: do the transitions, the unions and the state's cases stay as decision 1 left them?
- Answer: no, three calls of his. The transitions are listed by name from `<Noun>.transition.ts` ("the transitions by
  name"). Both patches to the library go into `packages/patches` ("Yes, both patches": `04-a-rule-by-its-name` and
  `05-a-structs-defaults`). A state's cases are exported under their own names as branded classes, with starting
  values on their fields and the union under the name `State`. The unions' own files are decision 8b.
- Rationale: an aggregate's file becomes a listing, as an Api's and a model's are, and a starting value is said once,
  on the schema. Tried on the whole model in `scratchpad/experiments/catalog-model`: verified against the package's
  lock, the lock unchanged, and a weakened moved rule refused by name.
- Costs he took: two patches to carry until the library does the same; a rule's type is written on its name and
  never on its parameters, or its text is not the locked text; a default only on the case a value starts in.
- Reverse: write each rule back inline in its aggregate's or decision's file and each starting value back in its
  `make`; patches `04` and `05` can then go. The lock holds in both directions, since no rule's text changes.

### 2026-11-27: decision 2

Asked by dialog after decision 1 was replaced. He picked the recommended option.

**2. Who holds the stem, the exports and the namespace import.**

- Question: is "an event's or a command's file has its tag for a stem, exports its kind's names and is imported as a
  namespace" a law or a convention?
- Answer: "A law". `laws block-files` compares each block's tag with its file's stem, holds a `.event.ts` to `Event`
  and `evolve` and a `.command.ts` to `Command`, `decide` and its own rejections, and refuses a named import of
  `Event` or `Command`.
- Rationale: nine classes of `Import` are named `Event`, and an editor offers `import { Event }` for each. Rejected:
  "A law, without the import rule"; "A convention", held by review. Nothing of the law is written or tried.
- Not decided by it: what a decision's, an aggregate's or a rejection's file exports. They keep their own names.
- Added by the agent on review, his to overturn: a command's file may also export a helper its decision's rules call
  by name. The verified model has one, `changesNothing` in `DecideRow.command.ts`, which fourteen locked rules call.
- Reverse: take the three checks out of `block-files`; no file changes.

### 2026-11-27: decision 1, replaced

Asked by dialog twice after the first answer below: whether the namespace shape replaces it ("Yes, adopt it"), then
which names the files export ("Role names, event per file"). Both were the recommended option.

**1. Where an event, a command and their logic live.**

- Question: does an event's `evolve` sit beside the event and a command's `decide` beside the command, and what does
  each file export?
- Answer: "Role names, event per file". One event to `<Tag>.event.ts`, exporting `Event` and `evolve`. One command to
  `<Tag>.command.ts`, exporting `Command`, `decide` and the rejections only it returns. Each is imported as a
  namespace named for its stem: `ImportStaged.Event`, `ImportStaged.evolve`, `StageImport.Command`,
  `StageImport.decide`. The state and the invariants are in `<Aggregate>.state.ts`; the aggregate's file keeps the two
  unions, the transitions and the listing (superseded for the unions by decision 8b and for the transitions by
  decision 12).
- Rationale: his, that Effect's and the library's own modules are read this way (`Option.map`) and that a file read
  as a namespace gives every block of a kind the same names. An event has its own file because four of the model's
  eleven commands record an event another file declares, and `UndoGroup` records two. Tried on `Import` as sixteen
  files (`scratchpad/experiments/import-module`): it proves what the package's one file proves, a broken moved
  `decide` and a broken moved `evolve` are each caught, and the whole model verifies against the package's lock, the
  lock unchanged (`scratchpad/experiments/command-file`, `model-role`). Both experiments were dropped the same day
  and are in history at `ba3ac17f`; `catalog-model` carries their findings.
- Rejected: "Role names, events stay with commands" (`StageImport.Event`), which loses the event's word and has no
  place for a second event; "Named exports, as built" (`StageImport.ImportStaged`, `ActCounted.ActCounted`), also
  verified; `evolve` and `decide` as statics of the class, which the prover reads only with about forty lines added
  to it (`prover-static-member.patch`); and the first answer below.
- Costs he took: the 60 mutants that name `Import.aggregate.ts` each change a line of a `decide` and are written
  again; `.state.ts` and `.event.ts` become kinds; every event's class is named `Event` where a hover or a stack
  trace shows a class's name; the transitions do not move, because the lock keeps each rule's text (until decision
  12's patch).
- Reverse: move each `evolve` and `decide` back into the aggregate's or the decision's file and each event back
  beside the command that records it, and rename the classes to their tags. No rule and no tag changes either way,
  so the lock holds in both directions.

### 2026-11-27: decisions 1, 3, 4 and 5

Asked by dialog, each with its options, the recommended one first. He picked the recommended option of each.

**1. Where a command of the model lives.** Replaced the same day; see above.

- Question: does a command stay in the file of the aggregate or decision that decides it, or take a file of its own,
  and does its `decide` go with it?
- Answer: "Own file, decide stays". One command to a `.command.ts`, with its events and the rejections only it
  returns; its `decide` stays in the aggregate or the decision.
- Rationale: the library's own layout, and verified on a copy of the whole model against the package's lock
  (`scratchpad/experiments/command-file`, `model-split-command`, run after his answer; in history at `ba3ac17f`).
  Rejected: "Own file with its decide", also verified, which needs the state in a file of its own (an ending
  `block-files` does not have) and 60 of the model's 192 mutants written again; and
  "As today". It replaces "Hold all kinds" (2026-11-26) for commands. A rejection several commands return moves to a
  `.rejection.ts` with the first of them that moves.
- Reverse: move each command, its events and its rejections back into its decider's file; `block-files` allows both
  places today.

**3. A registry of kinds.**

- Question: is there one registry of kinds (the ending, what the file declares, which layer holds it, who may import
  it) that the laws read, and how far does it reach?
- Answer: "Every context layer". `contract`, `model`, `host` and `web`.
- Rationale: sixteen of the 173 files of the catalog and access contexts are refused by a first cut of it
  (`scratchpad/experiments/kind-registry`), and no import crosses a door it closes. Rejected: "Every package" (not
  counted yet), "Model and contract only" (the reach of `block-files` today) and "No registry".
- Reverse: `block-files` and `boundaries` go back to their own tables; no file is renamed back by that alone.

**4. A port's ending.**

- Question: eight `.store.ts` files and one `.gateway.ts` declare a `Context.Service` port, as the two `.port.ts`
  files do. Do the three endings become one?
- Answer: "One ending, .port.ts".
- Rationale: `block-files` reads the three as one kind already. Rejected: "Keep three kinds", each with what it must
  declare.
- Reverse: rename the nine files back and give the registry the two endings as kinds.

**5. Export keys.**

- Question: do a package's export keys take the file's path and kind?
- Replaced on 2026-11-29 by decision 25b, "A pattern per kind, proved first".
- Answer: "Leave them".
- Rationale: the doors are checked by resolving an import through the package's `exports`, as the kind-registry
  experiment does. Rejected: "Path and kind in the key", which rewrites 150 keys and the 312 imports of them in the
  two contexts.
- Reverse: nothing to undo.
