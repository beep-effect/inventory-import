---
type: Research
title: "Where the words are: every surface of this repository that says something to a person"
description: "A read-only census of the i18n-exploration worktree at 942b3b18a: where each human-readable string is written or a locale is assumed, with counts, examples, readers, whether D1 freezes the language, and a ranking by how hard each surface is to retrofit."
from: explorations/i18n
---

# Where the words are

## How this was read

Read-only, in the worktree `.claude/worktrees/i18n-exploration` at commit 942b3b18a. Counts come from `rg` over `*.ts`
and `*.tsx` with `node_modules`, `generated`, `vendor`, `scratchpad` and test files excluded unless a row says
otherwise. "Product code" means everything under `packages/` and `apps/` except `packages/tooling/`. A "prose literal"
is a string literal that starts with a capital word and holds at least three words, outside an inline `description:`
or `title:` key (PCRE `(["`])[A-Z][a-z']+(?: [^"`\n]+){2,}\1`). It overcounts code identifiers and log lines and
undercounts sentences built from pieces, so every such count is approximate. Nothing was run in a browser: what the
screens show was read from code only.

## The seams that already exist

Several parts of the repository already gather words in one place, which makes them the cheapest place to begin.

- **The words law.** `bun run check` refuses a value named `...Words` that is not a constant table in a `.data.ts` file,
  and a function named `...Sentence` outside a `.rules.ts` file
  (`packages/tooling/tool/cli/src/commands/Laws/internal/wordsCode.ts`, lines 1 to 26). Product code holds about 50
  `...Words` declarations and 51 `...Sentence` functions. Tables are already separate from sentence builders, which
  is the line an i18n catalogue draws between plain messages and messages with arguments.
- **`ReviewWords`** is a schema class whose every key has an English default (`Needs a decision`, `Cannot import`,
  `Ready`, `Left out`, `Already there`, `Auto-fixed`, ...), and the review region takes a `words` prop
  (`packages/review/src/Region/values/ReviewWords.value.ts`, line 20; `packages/review/src/Region/ReviewWords.data.ts`,
  line 12; `packages/review/src/Row/DecisionTag.component.tsx`, line 27). The catalog overrides two keys from
  `importWords` (`packages/catalog/web/src/internal/format.tsx`, lines 28 to 43).
- **Forms take their words at construction**: `makeForms(words)` (`packages/foundation/ui-system/form/src/Form.runtime.ts`,
  line 413).
- **`sayError` takes some words at start**: `installTroubleSentences` and `installRejectionSentences`
  (`packages/client/src/SayError.runtime.ts`, lines 47 to 77).
- **One Schema issue formatter already uses Effect's hooks**: `SchemaIssue.makeFormatterStandardSchemaV1({ leafHook,
  checkHook })` in `packages/catalog/web/src/Reading/Reader.main.ts`, line 59. Its hooks return the issue tag and the
  check's `expected` annotation, for a developer's defect line, not a person's sentence. Effect v4 documents the same
  hooks (`LeafHook` for leaf issues, `CheckHook` for failed checks) as the place to put custom and translated messages
  (`~/YeeBois/references/effect/effect/packages/effect/SCHEMA.md`, lines 6590 to 6650).

## Surface by surface

### 1. UI text in components and screens

| Measure | Count | Where |
| --- | --- | --- |
| Non-test `.tsx` files | 169 | ui-system 109, catalog/web 19, review 21, apps/inventory/src 13, access/web 7 |
| Prose literals, `.ts` and `.tsx` | about 1,000 in about 230 files | catalog/web 331 in 59 files; ui-system 254 in 61; access 192 in 48; review 121 in 39; apps/inventory/src 109 in 27 |
| Inline JSX text nodes (`>Text<`) | about 150 | ui-system 69, catalog/web 37, review 20 |
| Text attributes (`placeholder`, `aria-label`, `title`, `label`, `alt`) | about 120 | catalog/web 43, ui-system 35 |
| `...Words` tables | about 50 | e.g. `statusWords` in `packages/foundation/ui-system/ui/src/AgentRun.data.ts`, line 10 |
| Toast call sites | 45 | e.g. `toast.success(\`Saved ${saved.sku}\`)`, `packages/catalog/web/src/ItemEditor.atoms.ts`, line 291 |
| `<FieldError>` uses | 5 | e.g. `A cell holds at most {cellTextMax.toLocaleString("en-US")} characters.`, `packages/review/src/Row/EditForm.component.tsx`, line 59 |
| Check `message:` annotations on form fields | about 10 | `packages/access/web/src/SignIn/SignIn.form.ts`, lines 74 to 107 |

Examples. Most text is in `.ts` atoms and rules, not in JSX: the sidebar's `roleWords = { admin: "Admin", ... }`
(`apps/inventory/src/web/components/app/AppSidebar.component.tsx`, line 100) repeats
`packages/access/web/src/Access.data.ts`, line 23. Plurals are written as English ternaries inside template literals:
`` `Download the ${whole.format(held)} ${held === 1 ? "row" : "rows"} not imported (CSV)` ``
(`packages/review/src/Region/ReviewRegion.component.tsx`, line 678) and `leftToDecide`
(`packages/catalog/web/src/internal/format.tsx`, lines 47 to 60). An English ternary has two forms; Polish and Arabic
need more, which is what `Intl.PluralRules` answers
(https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules).

The field names a person reads are a second home for the same words as the ontology:
`fieldInfo` writes `label: "Unit of measure", word: "unit of measure"` by hand
(`packages/catalog/contract/src/values/Field.value.ts`, lines 87 to 92), apart from `Terms.vocab.ts`.

Reader: the person. Rendered at read time in the browser. Nothing here is stored.

### 2. Failures

| Measure | Count | Where |
| --- | --- | --- |
| `S.TaggedError` classes, product code | 120 in 67 files | e.g. `ModelCallsUsedUp`, `packages/usage/contract/src/Allowance/ModelAllowance.port.ts`, line 90 |
| Of those, carrying a sentence field (`message`, `reason`, `problem`, `todo`, `why`, `detail`) | about 35 | rough: field name within six lines of the class |
| `sayError` module | 573 lines, about 45 title or sentence literals | `packages/client/src/SayError.rules.ts` |
| Review faults and row reasons | about 486 prose literals in `packages/catalog/domain` (131 files) | e.g. `` `${label} is empty.` ``, `packages/catalog/domain/src/Review/internal/faults.ts`, line 70 |

`sayError` turns most failures into words on the client, which is the right side for translation. Three kinds of
failure arrive with their words already written in English, by the server or by the shared pure review:

- Errors with a sentence field. `ModelCallsUsedUp` carries `reason: Sentence`, "What happened, in words for the
  person" (`packages/usage/contract/src/Allowance/ModelAllowance.port.ts`, lines 90 to 98); the sentence is built from
  `usedUpWords` in the same file (line 32). `FileProblem` carries `problem` and `todo` as sentences
  (`packages/catalog/contract/src/Staging/values/FileProblem.value.ts`, lines 45 to 50), and `sayError` reads the
  page-side `FileProblem` and `ReadFailed { message }` by shape (`packages/client/src/SayError.rules.ts`, lines 74 to
  80).
- A row's reason: `Problem.reason` is "The reason in one sentence, naming the column and the value ("Code is
  empty.")" (`packages/review/src/Region/values/Problem.value.ts`, lines 39 to 44). The same pure review runs in the
  browser and on the server (CLAUDE.md, "Nothing is written until the person confirms"), so a reason is English
  wherever it is computed.
- Refusals by a hosted model are sentences given at start in each web package's words (`SayError.runtime.ts`,
  line 71).

The downloadable file of rows not imported has an English header and English reasons: `"Row", "Why it was not
imported"` (`packages/catalog/domain/src/Review/NotImported.rules.ts`, line 48; example on line 36:
`ZZZ-0003,,9,Name is empty.`).

Reader: the person; the `reference` trace id is for support (`SayError.rules.ts`, lines 44 to 56). Mostly rendered
at read time, but see section 7: reasons are also stored.

### 3. Schema annotations and OpenAPI

| Annotation key, product code | Occurrences |
| --- | --- |
| `description:` | about 3,850 in 700 files |
| `identifier:` | about 436 |
| `title:` | about 146 (some are `sayError` titles, not annotations) |
| `examples:` | about 114 |
| `message:` | about 363 (most are error fields and log lines; about 10 are check annotations) |
| `*.schema.ts` files | 87; with `*.value.ts`, 443 schema-bearing files |

Examples: `ReviewWords` keys annotated `description: "Rows that need the person"`
(`packages/review/src/Region/values/ReviewWords.value.ts`, line 23); `Activity.detail` annotated `description: "What
it was done to and what came of it, in a sentence; may be empty", examples: ["Created 11 items from items.csv"]`
(`packages/kernel/src/Activity.schema.ts`, lines 75 to 80); `HttpStatusKind` with `identifier:
"@inventory/client/SayError/HttpStatusKind"` (`packages/client/src/SayError.schema.ts`, line 17).

How they reach OpenAPI: three HttpApi contracts (`apps/inventory/src/api/v1/Api.contract.ts`,
`packages/catalog/contract/src/Catalog.contract.ts`, `packages/access/contract/src/Access.contract.ts`) are served
with `HttpApiBuilder.layer(Api, { openapiPath })` (`apps/inventory/src/server/App.layer.ts`, line 98) at
`${apiPrefix}/openapi.json` (`Api.contract.ts`, line 34). Endpoint and group words are 78 `OpenApi.Summary`,
`OpenApi.Description` and `OpenApi.Title` annotations in 3 files (e.g. `.annotate(OpenApi.Title, "Items API")`,
`Api.contract.ts`, line 182). `Document.rules.ts` rewrites the generated document after the fact
(`OpenApi.Transform`), including the session cookie scheme's English description
(`apps/inventory/src/api/v1/Document.rules.ts`, lines 1 to 30). Schema `description` annotations become the JSON
Schema descriptions in that document. Not verified: which of `title`, `examples` and `identifier` the v4 generator
copies into `openapi.json`; the document was not generated for this census.

`identifier` values are machine keys (component names in the document) and should not be translated. `description`
has two readers: a developer reading the code, and an API consumer reading OpenAPI. Rendered at build or request
time; nothing stored.

### 4. The ontology

| Measure | Count | Where |
| --- | --- | --- |
| Terms with `prefLabel` | 116 | `packages/kernel/src/Terms.vocab.ts` (1,113 lines) |
| `definition` | 116 | same |
| `altLabels` entries | 16 | same |
| `@en` literals in generated Turtle | 165 in OWL, 86 in SKOS | `packages/ontology/generated/inventory.owl.ttl`, `inventory.skos.ttl` |

The language is one constant: `const language = "en"` (`packages/ontology/src/Project.rules.ts`, line 128), applied by
`wordsOf` to `skos:prefLabel`, each `skos:altLabel` and `skos:definition` (lines 176 to 184) and to the
`skos:historyNote` of a retired term, whose text is English made in code: `` `Deprecated in ${since}.` `` (lines 201 to
204). The vocabulary schema says English in its type: "A name for people, in English, written by hand and never
derived from a key" (`packages/foundation/modeling/vocabulary/src/Model.schema.ts`, line 159), and `prefLabel` is one
`Label`, not a map (line 561). The choice is decision 11 of the erp-ontology packet: "`skos:prefLabel` and
`skos:definition`, in English" (`explorations/erp-ontology/DECISIONS.md`, lines 350 to 356). The Turtle writer already
carries a language per literal (`` `"${quoted(words.value)}"@${words.language}` ``,
`packages/ontology/src/Write.rules.ts`, line 242) and the parser lowers language tags
(`packages/ontology/src/Turtle.rules.ts`, line 132), so the RDF side takes several languages without change; the
TypeScript vocabulary and its schema do not.

Example: `prefLabel: "Tenant"`, definition "An organization for which this application keeps a workspace, ..."
(`Terms.vocab.ts`, lines 96 to 98). Record fields point at terms (`aboutProperty("inv:action")`,
`packages/kernel/src/Activity.schema.ts`, line 72), which is a path by which a field's screen label could come from
its term's label in the person's language.

Reader: a developer, an ontology reviewer, and through a FOLIO-style explorer the person. Generated at build time;
the files are compared byte for byte (`explorations/erp-ontology/DECISIONS.md`, decision 5).

### 5. Locale-bound formatting and parsing

Formatting (product code, 30 lines in about 20 files):

- 11 hard `"en-US"` locales, e.g. `new Intl.NumberFormat("en-US")` in `packages/catalog/web/src/ReviewStep.screen.tsx`
  (line 118), `packages/review/src/Region/WorkList.component.tsx` (line 26) and
  `packages/catalog/domain/src/Review/CellReading.rules.ts` (line 207); a date column in
  `packages/foundation/ui-system/ui/src/components/data-table/format.ts`, line 20.
- About 12 that pass no locale, which takes the runtime's default
  (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat):
  `new Intl.NumberFormat()` in `packages/catalog/web/src/UploadStep.screen.tsx` (line 82) and the dates of
  `packages/foundation/ui-system/ui/src/Dates.rules.ts` (lines 11 to 41). The same screen can therefore show
  `1,200` from one formatter and `1.200` from another for a German browser. Not verified on screen.
- Money is formatted by hand as US dollars: `` `$${dollars}.00` `` and a comma grouping regex
  (`packages/catalog/domain/src/Review/ValueText.rules.ts`, lines 40 to 80). A proposal says "costs are in US dollars
  already" (`packages/catalog/domain/src/Review/internal/proposals.ts`, line 154). No currency is stored with a cost.
- `packages/foundation/modeling/xlsx` reads Excel number formats (`internal/numberFormat.ts`); not read in detail.

Parsing the file (the import's input side, where the person's language is the file's language):

- A cost or decimal is plain digits with a point; `readDecimal("35,82")` is none, "the review's to ask about"
  (`packages/catalog/domain/src/Review/CellReading.rules.ts`, lines 55 to 62). A decimal comma is a question, not a
  reading.
- A whole number never reads a comma or a point (same file, line 81).
- A date is read as ISO only; a slashed date is asked per column with counts, day first against month first
  (`packages/catalog/domain/src/Review/internal/proposals.ts`, lines 306 to 342). No locale default decides 03/04,
  which already matches the import rules in `CLAUDE.md`.
- Yes and no are English: `trueWords = ["true", "yes", "y", "1", "t"]`
  (`packages/catalog/domain/src/Review/CellReading.rules.ts`, lines 111 to 112).
- Column headings match English synonyms: `headingWords.uom = ["uom", "unit", "unitofmeasure", "units"]`
  (`packages/catalog/domain/src/Review/Mapping.rules.ts`, lines 37 to 45). A Spanish file's `Descripción` matches
  nothing and falls to the person or the model.
- Units are codes (`LiteralKit(["EA", "BX", "KG", "M", "L"])`, `packages/catalog/contract/src/Item/values/Uom.value.ts`,
  line 10), which are language-neutral keys; dimensions are `cm` or `in`
  (`packages/catalog/contract/src/Item/values/Dimensions.value.ts`, line 26).

Sort and case:

- Two sorts compare with `localeCompare` (`packages/foundation/ui-system/ui/src/ListTable.runtime.ts`, line 85;
  `packages/review/src/Region/ReviewRegion.runtime.ts`, line 321, with `sensitivity: "base"`) and pass no fixed
  locale, so they follow the runtime.
- SKU lookup uses `sku COLLATE NOCASE` (`apps/inventory/migrations/20261118191225_0001_init/migration.sql`, line 312).
  SQLite folds only the 26 ASCII letters under NOCASE (https://www.sqlite.org/datatype3.html#collating_sequences), so
  `ÉTÉ-1` and `été-1` are two keys while `ABC-1` and `abc-1` are one. Whether a SKU with letters outside ASCII can
  occur is a product question; not verified against the samples.
- The table assistant's fallback reads English requests by rule: `"only preferred"`, `not`, `non-`
  (`packages/catalog/domain/src/Assistant/TableView.rules.ts`, lines 160 to 240).

Reader: the person. Rendered at read time; parsing outcomes are stored as values, not words.

### 6. Server-produced words

- **Emails**: none found. No `sendEmail`, `sendInvitation`, `sendVerification` or `sendResetPassword` in product code;
  sign-up is an invited list read from configuration (`packages/access/host/src/Auth.config.ts`, line 134). Better
  Auth's own refusal text passes through a hook (`packages/drivers/better-auth/src/BetterAuth.hook.ts`, line 23). Not
  verified: whether any Better Auth English message reaches a screen past `sayError`.
- **Activity and audit lines** are written as English: about 22 distinct `action` strings ("Imported items", "Took
  back an import", "Matched a column", "Edited an item", "Asked for a view", "Added a person", ...) and `detail`
  sentences built from templates, e.g. `` `${upload.fileName}: ${upload.rowCount} rows staged, nothing imported yet` ``
  (`packages/catalog/host/src/internal/importUploads.ts`, line 369) and
  `Said.make({ action: "Added a person", detail: ... })` (`packages/access/domain/src/internal/peopleAudit.ts`, lines
  86 to 88). They are stored: see section 7.

### 7. Words stored in D1 rendered (their language is frozen)

| Table.column | What it holds | Example of a writer or a reader |
| --- | --- | --- |
| `activity.action`, `activity.detail` | English phrase and sentence | `packages/catalog/domain/src/internal/memorySteps.ts`, lines 267 to 268 |
| `importLineRow.action`, `.detail` | same, for the import's own lines | `apps/inventory/migrations/20261201022556_0014_import_batch_rows/migration.sql`, lines 77 to 87 |
| `importOutcome.reason`, `importOutcomeRow.reason` | the row's reason sentence(s), joined | `fitted(["Name is empty.", 'Category "Misc" is not one of the 5 categories.'])`, `packages/catalog/domain/src/Confirm/Confirm.rules.ts`, line 56 |
| `importChange.how` | English words used as an enum: "applied by a rule", "accepted a proposal", "typed or chose a value" | `packages/catalog/contract/src/Import/values/Change.value.ts`, lines 142 to 162 |
| `importChange.basis`, `importSuggestion.basis` | the proposal's English reason ("... with the month first or ... with the day first") | `apps/inventory/migrations/20261118191225_0001_init/migration.sql`, lines 216 and 391 |

Three things make this the hardest surface:

1. Stored reasons are read back by parsing English. `pastReasonShortened` splits a stored reason at quotes and checks
   it against a list of past English sentence labels (`pastSentences`) with a regular expression
   (`packages/catalog/host/src/internal/importRows.ts`, lines 224 to 350), and `StoredReason` applies it on decode
   (lines 352 to 365).
2. English words are keys: `importChange.how` stores the words, and tests select by them (`AND action = 'Edited an
   item'`, `packages/catalog/host/test/Items.slow.test.ts`, line 459).
3. The ontology's record lift reads `action` as a literal (`packages/ontology/test/Lift.test.ts`, line 851), so the
   English text also becomes RDF data.

A person who switches language later reads every past Activity line, every reason on a past import's Result and its
download in English.

### 8. AI features

- System prompts are English: the table assistant's
  (`packages/catalog/domain/src/Assistant/Assistant.handler.ts`, lines 94 to 103) and the suggestions'
  (`packages/catalog/domain/src/Suggestion/Suggestions.handler.ts`, lines 71 to 80). The user's message is framed in
  English: `` `The table and its columns:\n${catalog}\n\nThe person asks: ${request.prompt}` `` (line 128).
- Model output shown to the person: the assistant's `cannot` sentence ("in one plain sentence", line 102) and
  suggested names "in title case" taken from the description's words (Suggestions handler, line 74). Title case is an
  English convention; the prompt names no output language.
- A model's `basis` is stored (section 7).

Reader: the model (prompts) and the person (output). The output is rendered by the model at request time in whatever
language it chooses, and frozen when stored.

### 9. CLI output and docs

- `*.command.ts` files: 35 in `packages/tooling`, 19 in `apps/inventory/cli`, 18 in `packages/catalog/domain`, 3 in
  `packages/ontology`, 1 in `packages/usage`. Tooling holds about 918 prose literals in 175 files, e.g.
  `` `GENERATED by bun run ontology:write from ${sources}. Do not edit.` `` (`packages/ontology/src/Project.rules.ts`,
  line 140). Reader: a developer or an agent.
- Markdown: about 669 files under `explorations/`, 336 under `goals/`, 83 under `decisions/`, 65 under `docs/`.
  Reader: Benjamin, developers, agents. Decision files are in Benjamin's own voice (CLAUDE.md, "Decisions by
  dialog"), which argues against machine translation of them.

### 10. Page shell, fonts and direction

- `<html lang="en">` and `<title>Inventory import</title>` are fixed (`apps/inventory/index.html`, lines 2 and 9).
- Both faces load only the Latin subset: `ibm-plex-sans-latin-wght-normal.woff2` with a `unicode-range` of
  `U+0000-00FF` and a few more (`packages/foundation/ui-system/ui/src/theme.css`, lines 16 to 31). Polish `ł`,
  Czech `ř`, Vietnamese, Cyrillic, Greek, Arabic and CJK fall back to `system-ui`.
- Direction: about 247 physical Tailwind classes (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`,
  `border-l`, ...) against about 30 logical ones (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`). One vendored
  component takes a `dir` (`packages/foundation/ui-system/ui/src/components/tour.tsx`, line 90). Logical properties
  flip with `dir="rtl"`; physical ones do not
  (https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_logical_properties_and_values).
- The sample files are English (`apps/inventory/public/samples/items_clean.csv`, `items_messy.csv`).

### 11. Tests that assert English

- 529 test files (product code). About 1,930 prose literals in them; about 260 single-line assertions on English text
  (`toBe`, `toEqual`, `toContain`, `getByText`, `getByRole`, ...) in 91 files, an undercount since many assertions span
  lines.
- The journey commands drive the browser by English names (33 `getByRole` or `getByText` calls in
  `apps/inventory/cli/src/commands/Journey/`), and one matches a sentence by regex:
  `/Row \d+ was changed by Marcus Oyelaran and stays/`
  (`apps/inventory/cli/src/commands/Journey/TwoReviewers.rules.ts`, line 195).
- The slow host tests query D1 by stored English (section 7).

Reader: a machine. A test pinned to English keeps passing under a key-based catalogue only if the test locale stays
English, which is the usual answer; the regex and SQL matches break as soon as stored words change shape.

## Surfaces ranked by how hard they are to retrofit later

Hardest first. "Grows" says whether the cost rises with every week of new code or new data.

| Rank | Surface | Size today | Why it is hard | Grows with |
| --- | --- | --- | --- | --- |
| 1 | Words stored rendered in D1 (Activity, reasons, `how`, `basis`) | 6 columns in 5 tables | Language frozen per row; reasons parsed back by English regex; English used as keys; lifted into RDF | every import and every action (data, not code) |
| 2 | Sentences made on the server or in the shared review and sent as text (`reason`, `problem`, `todo`, `Problem.reason`) | about 35 error classes, the review faults | The wire carries words, not a code and its arguments; changing that changes contracts | each new error and fault |
| 3 | Input-side English (headings, yes/no, decimal point, assistant fallback, prompts) | 5 rule tables, 2 prompts | Product rules, not translation: which languages a file may be in is Benjamin's call | each new reading rule |
| 4 | Sentences with counts and plurals (`...Sentence` functions, ternaries) | about 51 functions plus inline templates | Needs ICU-style plural and argument order; English word order is baked in | each new screen |
| 5 | Ontology labels and definitions | 116 terms, 1 constant, decision 11 | `Label` is one English string in the schema; the Turtle side is ready | each new term |
| 6 | Schema `description` and OpenAPI annotations | about 3,850 descriptions, 78 OpenAPI lines | Volume; two readers (developer, API consumer); translation would need to reach the generator | every schema |
| 7 | UI tables and JSX text | about 1,000 literals, about 50 tables | Mechanical once a catalogue exists; the words law already sorts tables from sentences | every screen |
| 8 | Number, date and money formatting | 30 lines, 11 `en-US`, hand-written `$` | Small, but mixed default and fixed locales give inconsistent output today | slowly |
| 9 | Tests asserting English | about 260 assertions, 1 regex, SQL matches | Fine if tests pin English; the SQL and regex matches follow rank 1 | every test |
| 10 | Shell: `lang`, fonts, direction | 1 attribute, 2 font faces, about 247 physical classes | Cheap now; physical classes multiply | every component |
| 11 | CLI output and Markdown docs | about 918 tooling literals, about 1,150 Markdown files | Readers are developers and agents; low value to translate | steadily |

## What this leaves for Benjamin to decide

1. **What does D1 store for a reason, an Activity line and a change's `how`: words, or a code with its arguments?**
   - (a) A code and arguments from now on (`{ kind: "missing", field: "name" }`), rendered in the reader's language at
     read time; existing rows stay as English text and are read as such. Recommended: it stops rank 1 from growing,
     and the reasons are already made from kinds (`faults.ts` returns `kind: "missing"`), so the code exists before
     the sentence does.
   - (b) Code and arguments, and a migration that rewrites past rows into codes by parsing their English. More
     complete, but it leans on the same regex reading `pastReasonShortened` does.
   - (c) Keep storing English and translate on read. Cheapest today; every reason then needs a reverse parse per
     language.
2. **Whose language decides what a screen says: the person's, the organization's, or the browser's?**
   - (a) The person's setting, defaulting to the browser's `Accept-Language`, stored on the user. Recommended: two
     members of one organization can read different languages, and nothing stored depends on it under 1(a).
   - (b) The organization's setting. Simpler, and the same for audit lines, but forces one language on a team.
   - (c) The browser only, no setting. Least work, no control.
3. **Should a file in another language be read without the person's help (Spanish headings, `sí`/`no`, a decimal
   comma)?**
   - (a) Not now: keep English rules, let the model and the person match other languages, and translate only what the
     app says. Recommended: the import rules make every other reading a question already, so a foreign file still
     imports with more decisions; widening the rules is product work with its own counts and examples.
   - (b) Add rule tables per supported language, chosen by the organization's language.
   - (c) Add them, chosen by evidence in the file (one decision for the column, as the date order is chosen today).
4. **Which readers get translated schema `description` and OpenAPI text?**
   - (a) Neither: descriptions and OpenAPI stay English for developers and API consumers; only text a person sees is
     translated, and a field's screen label comes from a catalogue or its ontology term, never from `description`.
     Recommended: about 3,850 descriptions serve developers, and the person never reads them.
   - (b) OpenAPI only, translated at document time through `OpenApi.Transform` per `Accept-Language`.
   - (c) Every description, through a translated annotation.
5. **Where do the ontology's other-language labels live?**
   - (a) In the TypeScript vocabulary, `prefLabel` and `definition` becoming maps from a language tag to text with
     `en` required, which changes decision 11 and the `Label` schema. Recommended: the Turtle writer already carries
     a language per literal, the packet's rule of "no fact with two hand-written homes" holds
     (`explorations/erp-ontology/DECISIONS.md`, line 111), and the field labels of
     `Field.value.ts` could then read from the terms.
   - (b) In separate translation files keyed by IRI, merged by the projector; the vocabulary stays English.
   - (c) Produced by a translation service at build time and committed as generated files.
6. **Is right-to-left in scope?**
   - (a) Not now, but new code uses logical classes (`ms-`, `ps-`, `start-`) under a check, so the 247 physical
     classes stop growing. Recommended: cheap to hold the line, costly to convert later.
   - (b) Yes: convert now and test with `dir="rtl"`.
   - (c) No, and no check.
