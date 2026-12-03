---
type: Research
title: "Internationalization: what the reports say together, the candidate designs and the decisions to ask"
description: "Reads reports 01 to 08 and the four decisions already answered, sets out where the reports agree and disagree, maps every surface across three whole designs (General Translation, a typed compiled catalog, words as Effect Schema data), recommends the third, and lists the decisions to ask Benjamin in order with their prerequisites."
from: explorations/i18n
---

# Internationalization: what the reports say together

> Status, 2026-12-03: [report 10](10-checked-claims.md) checked this report and found claims 6, 8, 13, 17 and 19
> wrong or out of date, and 12 and 24 not confirmed. Where the two differ, report 10 stands. The decisions were asked
> with those corrections, and each answer is a file in `../decisions/`.

## What this reads

Reports 01 to 08 of this packet, read whole:
[01](01-where-the-words-are.md) (the census of surfaces), [02](02-effect-and-localized-words.md) (Effect 4.2.0's hooks,
annotations, OpenAPI and locale seams), [03](03-general-translation.md) (General Translation, "GT" below),
[04](04-libraries.md) (fourteen libraries and MessageFormat 2), [05](05-translation-services.md) (services and
pipelines), [06](06-multilingual-ontology.md) (FOLIO and the standards for labels per language),
[07](07-locale-beyond-words.md) (numbers, dates, plurals, direction, whose language) and [08](08-adhd-run.md) (the
ADHD run). Also Benjamin's request ([CAPTURE.md](../CAPTURE.md)), the explorations index
(`explorations/README.md`), `docs/architecture.md`, and the ideal-architecture decisions on where a package goes
(listed under Design W). Nothing was run for this report; every count below is a report's count, and where two reports
counted the same thing differently both are given.

Four decisions were answered on 2026-12-03, before this synthesis, and bind it:

- English is the source language, and the first goal ships Spanish only: `es`, with `es-MX` as its regional form
  ([decision](../decisions/2026-12-03-spanish-is-the-first-language.md)).
- A person's language is their own setting, then the organization's default, then the browser's `Accept-Language`;
  an email goes out in its recipient's language
  ([decision](../decisions/2026-12-03-person-then-organization-then-browser.md)).
- Every translation is a file in this repository; a service may produce the files, but the app runs with the service
  gone and a translation changes by pull request ([decision](../decisions/2026-12-03-translations-live-in-git.md)).
- A translated ontology term ships as a machine draft, marked, until a reviewer Benjamin names ratifies it
  ([decision](../decisions/2026-12-03-translated-terms-are-machine-drafts-until-reviewed.md)).

## 1. What the reports agree on, and where they disagree

### Where they agree

1. **Stored English is the hardest surface, and the fix gets dearer every day.** `activity.action` and `detail`,
   `importOutcome.reason`, `importChange.how` and `basis` hold English sentences whose language is fixed per row; a
   stored reason is parsed back by English regular expressions (`pastReasonShortened`), tests select by English text,
   and the ontology lift turns `action` into RDF (01, section 7 and rank 1). Every report that looked at it says store
   a code with its parameters and render at read time: 01 question 1, 02 section 4, 07 question 3, and five of the
   ADHD run's branches independently (08, shortlist). They differ only on what else is kept (below).
2. **Words stay in keyed tables, not inline in the source.** The repository already sets words once: about 50
   `...Words` tables in `.data.ts` files and 51 `...Sentence` functions in `.rules.ts`, held apart by the words law
   (01, "The seams that already exist"). 03 recommends keeping the tables over GT's inline `<T>` (question 4); 04
   drops Lingui, gt-react and wuchale for their source-string authoring model; 05 names the tables as the first
   catalogs to extract.
3. **The locale is a value provided per boundary, never a module global.** The Worker serves concurrent requests
   (04, fact 3); Effect has no locale service, and a middleware providing it fits the way `Identity` provides
   `CurrentActor` (02, section 3); 07 sketches a `Formatting` service per request or session; the ADHD run's top idea
   is one locale service at every boundary with a law against bare `Intl` (08, top three, 1).
4. **Translations live in git.** 03 (question 2), 05 (question 1) and 06 (section 4.1) recommend it, and the answered
   decision settles it.
5. **An ontology term carries one `skos:prefLabel` per language tag.** The Turtle writer already prints any tag and
   the parser lowers it; the TypeScript `Label` schema ("A name for people, in English"), `const language = "en"` and
   erp-ontology decision 11 are what fix English (01 section 4, 02 question 5, 05 question 3, 06 sections 3.1 and 5,
   08 focus 2). FOLIO's way, translations as tagged `skos:altLabel`, is rejected by 06 because SKOS gives the name to
   show to `prefLabel` (integrity condition S14) and FOLIO has 75 classes with two altLabels under one tag.
6. **The ontology is the term base for every engine, and the check after translation is ours.** No vendor below
   enterprise tier guarantees that a glossary term comes out as its approved translation; a glossary sent to a model
   is guidance (05, "Glossary, translation memory and context"). Sending the English definition with the term removes
   most ambiguity ("Tenant", "Member", "Grant": 06, section 4.2; FOLIO's "Actor Attributes" became a stage actor in
   German and Japanese, 06 section 1.1).
7. **Drift is caught by a source hash per entry and a pseudo-locale.** 05 (question 5), 07 (section 7) and 08 (focus
   3 and the shortlist) converge on a stored hash of the English each translation was made from, checked by
   `bun run check`, and a generated `en-XA` walked in the headless browser so a hard-coded string shows on screen.
8. **The file's locale is not the reader's locale.** "1.234,56" in a German workbook is read by the file's
   convention, never by the viewer's (02, section 4); 07 proposes detecting a file reading once per file with counts
   (question 1); 08's first deepened branch keeps `ReaderLocale` and `FileLocale` as two services on purpose, and its
   provocation asks the same. Today nothing is decoded silently: a foreign file produces many questions but no wrong
   records (07, section 1).
9. **Two-form plurals and spliced sentences do not translate.** `plural(n, a, b)` takes two forms where Polish needs
   four and Arabic six; sentences built from fragments cannot be reordered by a translator (01 section 1, 07 section
   3). A message format with plural selection is required whatever the library (04, MessageFormat 2).
10. **Right-to-left is out for now, with a check that stops physical CSS classes growing** (01 question 6, 06
    question 7, 07 question 7).
11. **Schema descriptions are developer text.** About 3,850 (01) or 6,885 (02) `description` annotations serve
    developers and API consumers, and the person never reads them (01 question 4). The reports disagree on what to do
    about OpenAPI (below), not on the descriptions' main reader.

### Where they disagree

1. **Which runtime carries the words.** 04 recommends Paraglide 3 after a spike to confirm a per-call locale. 02
   sketches the repository's own `Words` service over a tagged union of cases (Shape A). 03 recommends GT as engine
   only, with "our own or a standard library" as runtime. 08 builds its top idea around the repository's own
   `Formatters` and locale services. 04 also notes that Paraglide's unreleased 3.3.0 changelog moves its copyright to
   General Translation, Inc., which would make Paraglide plus GT one vendor's pipeline (Not verified).
2. **What produces the translations.** 03 recommends GT's CLI as the engine over the repository's own catalogs. 05
   recommends a self-built `effect/cli` command over the existing OpenRouter model service. 08's starred idea is the
   same self-built command, with model and date recorded and the files byte-compared like the Turtle, used also as a
   fair benchmark to judge GT against.
3. **Schema descriptions and OpenAPI.** 01 keeps them English (question 4a). 02 recommends extracting the English by
   the `$I` identifier and slot and passing a per-locale OpenAPI document over the generated one (Shape C, question
   2a). 08's shortlist proposes a law that refuses any schema, error, term or endpoint whose title or description has
   no key in the source catalog, which would translate all of them. 06 adds that a field pointing at a term could
   take its label and definition from the term, so its hand-written `description` becomes a second home of one fact.
4. **Where the ontology's other languages are written.** 01, 02 and 08 put a map from language tag to text in the
   vocabulary module itself. 06 recommends a sidecar TypeScript file a language, typed by the vocabulary's keys, so the
   1,113-line module stays readable and each language is one diff. 05 accepts either.
5. **What is projected before ratification.** 06 recommends projecting only ratified translations (question 3a). The
   answered decision chose to ship machine drafts marked. 08's child idea reconciles them: drafts go to a separate
   property (`inv:draftLabel` or `skos:hiddenLabel`) and only ratified text becomes `skos:prefLabel`. How a draft is
   marked in the Turtle is therefore still open (decision 10 below).
6. **What else a stored row keeps beside its code.** 07 keeps the sentence as written for audit (question 3a). 01
   leaves old rows English and stores codes from now on (question 1a). 08's regulator branch records the locale and
   the catalog hash on every Confirm, download and email, so the words seen can be rebuilt without storing them.
7. **How the locale reaches code.** 02 recommends a `Context.Service`, so wording without a locale fails to compile,
   over a `Context.Reference` that silently says English. 08's deepened branch warns that most formatting runs outside
   Effect (pure `*.rules.ts`, React render, module constants) and proposes passing a `Formatters` value as the first
   argument of the existing `dual` functions and reading it from one atom in React. These are compatible: the service
   at the edges, a plain value inside pure code.
8. **Which language first.** 07 recommended `fr-CA` for Quebec's Bill 96, the only legal driver found. 06 recommended
   the least specific tag (`es`, then `es-MX` only where the words differ). The answered decision chose `es` with
   `es-MX`; fr-CA moves to the deferred list with its reason.
9. **Where a person's language is stored.** 07 recommends Better Auth's `user` (question 5a), with `member` as the
   option that lets one person read French in one organization and English in another. The answered decision says
   "stored on the member, so it follows the person across devices", which both columns do; only `user` follows the
   person across organizations. This is asked again as a clarification (decision 15 below).
10. **Counts.** The reports counted with different scopes, so the figures differ: `S.TaggedError` classes 120 in
    product code (01) against 177 (02); `description:` about 3,850 (01) against 6,885 (02); `*.schema.ts` files 87
    (01, 02) against 84 (03, 08); hard-coded `"en-US"` 11 sites (01, 07), 13 calls in 12 files (03), 18
    `Intl.NumberFormat(` in 16 files (04, every `NumberFormat` call) and about 23 files with `"en-US"` or `new Intl.`
    (08); physical direction classes about 247 against 30 logical (01, all utilities) and about 120 against 14 (07,
    margin, padding and inset only). None of the conclusions rests on the difference.

### What only one report found, and matters

- **Effect's documentation is out of date in three places** (02, section 1): a custom formatter hook overrides the
  `message` and `messageMissingKey` annotations (SCHEMA.md says the opposite), a function passed as `message` is
  ignored, and `meta._tag` is gone in favour of `representation: { id: "effect/schema/<name>", payload }`. A hook does
  not see the field's path. The wire type `StandardSchemaV1FailureResult` carries finished words only. Effect's own
  formatting (`SchemaError.message`, the RPC server, `ProblemDetails`) takes no hooks and stays English; the HttpApi
  side can be replaced through `layerSchemaErrorTransform`.
- **The Worker carries a pruned ICU** (07, section 2): workerd resolved Icelandic to `en-US` without an error, and
  `Temporal` was absent there while bun had both, so a test can pass in bun for a locale the Worker cannot format.
  Whether workerd carries `es` and `es-MX`: Not verified.
- **GT's dashboard auto-approves translations by default**, sends strings and optional source snippets to its
  US-hosted API and onward to AI vendors it does not name, and documents no Workers support (03).
- **Spanish needs no font work.** The two faces load `U+0000-00FF` and a few more ranges
  (`packages/foundation/ui-system/ui/src/theme.css`, lines 22 to 24, 33 to 35), which holds á, é, í, ó, ú, ñ, ü, ¿
  and ¡. Polish, Czech, Cyrillic and CJK would fall back to `system-ui` (01, section 10).
- **The left-out CSV has no byte order mark**, which likely garbles accents in Excel on Windows (07, section 2; Not
  verified). With Spanish first, this is no longer hypothetical.

## 2. The surfaces across the designs

The three designs are set out whole in section 3: **G** is built around General Translation, **P** around a compiled
typed catalog (Paraglide 3) with a git-native pipeline, **W** around words as Effect Schema data. Each design cell says
how the surface's words are **A**uthored, **T**ranslated, chosen at **R**un time and **C**hecked.

| Surface | Reader | Where its words live today | G: General Translation | P: Paraglide, git-native | W: words as schema data |
| --- | --- | --- | --- | --- | --- |
| UI words, attributes, toasts | The person | About 50 `...Words` tables, about 1,000 prose literals, about 150 JSX text nodes, about 120 text attributes, 45 toast calls (01, section 1) | A: `<T>` around JSX, `msg()` in tables, `useGT()` in hooks. T: `gt translate` writes `src/_gt/es.json`, committed. R: GT's cookie and the browser; switching reloads the page (03). C: `gt validate`, no typed keys, one open issue where it reports success on a skipped file (03) | A: keyed messages in `messages/en.json`, called as `m.key(params)`; the tables hold the functions. T: the chosen engine writes `messages/es.json`. R: Paraglide's locale, bridged from the locale service (per-call locale Not verified, 04). C: an unknown key or parameter is a type error; inlang's CLI counts missing ones | A: the tables stay `.data.ts`; each value becomes MF2 text under its table key. T: `beep i18n fill` writes the `es` table with a source hash and provenance per entry. R: one `readerLocale` atom fed by the runtime. C: each locale's table is typed by the English keys; the coverage ledger fails a missing or stale entry in a shipped locale; a ratcheted law counts prose literals outside word files |
| Sentences with counts, plurals, lists | The person | 51 `...Sentence` functions, English ternary plurals, `plural(n, a, b)`, `A.join(missing, " and no ")` (01 section 1, 07 section 3) | A: `<Plural>`, `<Branch>`, ICU in `gt()`. T, R as above. C: none beyond `validate` | A: plural variants in the message (MF2-shaped, ICU by plugin). C: parameters typed by the compiler | A: MF2 `.match` on `:integer`; lists through `Formatters.list` (`Intl.ListFormat`). C: a law parses each message with `messageformat` and compares its variables with the case's schema fields; a law refuses a two-form plural helper |
| Failures said to the person | The person; the trace id for support | `sayError` (573 lines); about 35 error classes with a sentence field; `FileProblem.problem` and `todo`; `reason: Sentence` sent over the wire (01 section 2, 02 section 4) | A: `msg()` plus `useMessages` in the browser; `gt-node` on the Worker (Workers Not verified). The error classes keep their English fields unless changed by hand. C: none typed | A: errors carry a tag and parameters; `sayError` maps the tag to `m.error_*`. C: compile errors on parameters | A: each sentence field becomes typed parameters; failures are cases of a `Said` union; `sayError` becomes `Words.say`. C: the catalog is a mapped type over the cases, so a missing case does not compile; a law refuses a `Sentence` field on an error that crosses the wire |
| Row reasons and proposals from the shared pure review | The person | `faults.ts` returns kinds, then `` `${label} is empty.` ``; `Problem.reason`; proposal `basis` (01 section 2, 07 section 1) | A: either `gt-i18n` inside the domain package ("runtime agnostic", undocumented, 03) or the review returns codes that web wraps. Neither is GT's documented path | A: the review returns codes and parameters and stays pure; web calls `m.*`. C: compile | A: the review returns `Reason` values (the kinds already exist); rendered at read by `Words`. C: as for failures |
| Form field messages | The person | About 37 `messageMissingKey` and about 10 check `message` annotations; one module-level Standard Schema formatter (02, section 4) | A: annotations stay English or hold GT ids; a formatter hook calls GT. C: none | A: a `LeafHook` and `CheckHook` map `representation.id` to `m.*`; annotations retired | A: a formatter built per locale from the hooks turns each issue into a `Said` case; `message` annotations retired by a law (02 question 4) |
| Stored text in D1 | The person reading history; tests; the ontology lift | `activity.action`, `detail`; `importLineRow`; `importOutcome.reason`; `importChange.how`; `basis` (01 section 7, 07 section 5) | GT has no answer for stored rows beyond `tx`, a charged network call per string at read time (03). Codes and parameters would be the app's own work | The column holds `{ code, params }` JSON; rendered at read; old rows read as English, their language recorded | The column's schema is the `Said` union, so a string cannot be written (type); rendered at read; old rows decode as an `asWritten` case with `en` recorded |
| Downloads (rows not imported) | The person, in Excel | English header and reasons, `text/csv`, no BOM (01 section 2, 07 section 2) | Rendered in the browser with GT | Rendered at download time from the codes, in the downloader's locale | Same as P, through `Words` and `Formatters`; the file format is decision 21 deferred |
| Numbers, dates, money, collation | The person | 11 `"en-US"`, about 12 browser defaults, a hand-written `$`, `localeCompare` with no locale (01 section 5, 07 section 2) | `<Num>`, `<Currency>`, `formatNum`; nothing stops a raw `Intl` call | Paraglide formats inside messages only; the other call sites still need the app's own formatters (inference) | `Formatters` (count, money, day, moment, list, collator) from `ReaderLocale`, a plain first argument in pure rules; a law refuses `new Intl.*`, `toLocaleString` and locale literals elsewhere (08, focus 1) |
| Reading the imported file | The conventions of whoever wrote the file | English yes/no, headings, month names and total row; `$` only; point decimal; dates asked per column (01 section 5, 07 section 1) | Not covered: GT formats, it does not parse | Not covered: the app's own code | `FileLocale`, a service apart from `ReaderLocale`; reading Spanish files is decision 14 |
| Ontology labels and definitions | Developers, an ontology reviewer, an explorer's reader | `Terms.vocab.ts`, 116 terms, one English `prefLabel`, `definition`, 16 `altLabels`; `const language = "en"` (01 section 4, 06 section 3) | A command exports labels to JSON, `gt translate` or `translateMany` fills them, a command writes them back; definitions seed a GT glossary (03) | The same export through the chosen engine; Paraglide plays no part | A sidecar `es` file typed by the term keys; the projector writes one literal per tag; the vocabulary is the glossary every engine receives, and the glossary check is a law |
| Field labels and column headers | The person | `fieldInfo` writes `label` and `word` by hand in `Field.value.ts`, apart from `Terms.vocab.ts` (01 section 1, 06 section 3.4) | `msg()` in the field registry | `m.field_*` | A field with a term pointer reads its term's label for the locale; a field without one keeps its words in the UI catalog (decision 12) |
| Schema descriptions and OpenAPI | Developers, API consumers | About 3,850 or 6,885 descriptions; 78 `OpenApi` annotations; `Document.rules.ts` already transforms the document (01 section 3, 02 section 2) | Exported as JSON or YAML, translated by the CLI, put back by a document pass (03) | Not Paraglide's surface; the same export as G | English (recommended, decision 13); if ever needed, extraction keyed by `$I` identifier and slot, with a document pass per locale (02, Shape C) |
| Model prompts and model output | The model; the person | English prompts; the assistant's `cannot` sentence and suggested names in whatever language the model picks; `basis` stored (01, section 8) | The same in all three: prompts stay English; a person-facing sentence asks for the reader's language by name; a suggested value stays in the file's language | As G | As G, with the reader's language taken from `ReaderLocale` |
| Emails | The recipient | None today (01, section 6) | `gt-node` on the Worker | A server `Words` layer built from the recipient's setting | As P; each shipped locale checked to resolve in workerd (07) |
| Page shell | The browser, a screen reader | `lang="en"` fixed; Latin-subset fonts; about 247 physical classes (01, section 10) | `lang` and `dir` from GT's hooks | `lang` from the locale | `lang` follows `ReaderLocale` (WCAG 3.1.1, 07 section 6); the fonts already hold Spanish; a law ratchets physical classes |
| CLI output and docs | Developers, agents | About 918 tooling literals; about 1,150 Markdown files (01, section 9) | GT's CLI translates Markdown if wanted | English | English; `CliOutput.Formatter` is the seam if ever wanted (02) |
| Tests | A machine | About 260 assertions on English, one journey regex, SQL selecting by English (01, section 11) | Tests pin `en` | Tests pin `en` | Tests pin `en`; SQL selects by code once stored text is codes; the `en-XA` walk is the leak test |

## 3. Three whole designs

Each design is written schema first, then the service contract, then the pipeline, as the repository builds
(`docs/standards/schema-first.md`; `CLAUDE.md`, "Design before code"). The sketches use names that do not exist yet
and are for discussion, not a proposal of record.

### Design G: General Translation, end to end

**Schema.** None of the repository's own. GT's model is "the source text is the key" (03, "How strings are
authored"). The catalogs are GTJSON files, one a locale, sorted by key (03, "Where translations are stored"). Failures
keep their English sentence fields, or carry GT message ids written with `msg()`.

**Service contract.** GT's runtime: `initializeGTSPA()` before the app's entry in the browser; `gt-node`'s `getGT()`
on the Worker, holding the request's locale in `AsyncLocalStorage` (`nodejs_compat` provides it; Workers support is
not documented, 03). The repository's locale service would be a bridge that sets GT's locale, not the source of it.

**Pipeline.** A developer writes English in place; an `effect/cli` command wraps `gt translate` (the commands-only law,
`docs/standards/commands-only.md`); the CLI sends new and changed strings to GT's API and writes `es.json`; the agent
commits it (the answered git decision rules out the CDN); the pull request diff is the review, with "Auto approve
translations" turned off in the dashboard (03, question 3). Schema text, OpenAPI and ontology labels reach GT only
after a command of ours writes them out as JSON (03, "Which of the owner's surfaces it covers").

**What the developer writes.**

```tsx
// A screen
<T context="the Confirm button of an import">Import <Num>{count}</Num> items</T>
// A word table
const importWords = { imported: msg("Imported"), already: msg("Already there") }
```

**What the type-check and `bun run check` could refuse.** The type-check: nothing about words; GT documents no typed
keys (03). `bun run check`: `gt validate` wrapped in a command (syntax only, and one open issue reports success on a
skipped file); our own laws for raw `Intl`, physical classes and stored sentences would still have to be written.

**What leaves the machine.** Every extracted string, its `context`, optionally source snippets (03 recommends none),
the glossary and custom prompts, to GT's US-hosted API and onward to AI vendors the privacy policy does not name. In
development, a runtime key sits in the browser for hot reload (03).

**Cost.** Starter plan $0 with 5M platform credits ($5) every 30 days, then $0.50 per 1,000 input tokens plus a
context surcharge (03, "Pricing"). A few hundred strings in one locale likely sits inside the free allowance
(inference; no catalog exists to count). Benjamin already has an account and 1Password references (CAPTURE).

**Lock-in.** Low at the data layer (MIT libraries, JSON in git); high at the authoring layer (`<T>`, `<Var>`,
`<Branch>`, `msg()`, source text as key are GT's own forms, 03 "Lock-in and the exit path"). Release cadence is very
high: 50 versions of `gt-react` and 82 of the CLI in three months (03).

**What it does for each surface.** Strong on UI words and formatting in the browser; partial on failures; nothing on
stored text, the file's locale, the shared pure review, schema text or the ontology without the repository's own
commands (table above).

**Load-bearing risk.** Its authoring model runs against the repository's. Words would scatter from the `.data.ts`
tables back into components and the shared pure review would need GT's runtime inside a domain package, while the
surfaces that matter most here (stored text, reasons from the shared review, the ontology) are left to the app's own
code anyway. GT's own report recommends engine-only use for this reason (03, question 1).

### Design P: a compiled typed catalog (Paraglide 3) with a git-native pipeline

**Schema.** Paraglide's message files (inlang's message format, MF2-shaped variants; ICU by plugin) are the schema:
each key and its parameters compile to one typed ESM function (04). Codes with parameters for failures, reasons and
stored text are the repository's own schemas, since Paraglide words them but does not model them.

**Service contract.** A `Locale` `Context.Service` in the Effect code, bridged into Paraglide: per call if 3.x message
functions accept a locale (Not verified, 04's first gap), otherwise through `paraglideMiddleware` and
`AsyncLocalStorage`, which holds the locale beside Effect's context rather than in it (04, question 3).

**Pipeline.** A developer adds a key to `messages/en.json` and calls `m.key(params)`; Paraglide's Vite plugin
compiles; an engine (the self-built command, or GT, which the unreleased 3.3.0 would offer from `init`) writes
`messages/es.json`; a hash or lock law and the pseudo-locale catch drift; review in the pull request.

**What the developer writes.**

```ts
// messages/en.json: { "reasonMissing": "{field} is empty." }
import { m } from "@/paraglide/messages"
const said = m.reasonMissing({ field: words.field })
```

**What the type-check and `bun run check` could refuse.** The type-check: an unknown key, a missing or misspelled
parameter ("Typos become compile errors", 04). `bun run check`: missing keys per locale through `@inlang/cli`
wrapped in a command; the repository's own laws for raw `Intl`, stored sentences and prose literals.

**What leaves the machine.** Whatever the chosen engine sends; Paraglide itself sends nothing.

**Cost.** Free library; the engine's tokens.

**Lock-in.** Medium: every call site is `m.key()`, catalogs are inlang's format (exportable to XLIFF or i18next JSON,
04), and ownership may now be GT's (Not verified).

**What it does for each surface.** Strong on UI words, sentences and failures said in the browser; nothing on number
formatting outside messages, the file's locale, schema text or the ontology (table above).

**Load-bearing risk.** The server's locale. If 3.x has no per-call locale, the Worker's words depend on an
`AsyncLocalStorage` store that Effect does not see, so a forgotten provision says the default language silently, the
failure 02 warns of for a `Context.Reference`. A one-day spike settles it before anything else is built.

### Design W: words are Effect Schema data

This is 02's Shape A, widened to every person-facing surface, with 04's MF2 as the message text, 06's sidecar as the
ontology's home, and three of 08's ideas: two locale services at the boundaries, the coverage ledger, and the starred
commit-time translation command.

**Schema.** In a foundation package (where, below):

```ts
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** The locales the app ships; es-MX is written only where it differs from es (06, section 2.2). */
export const LocaleTag = LiteralKit(["en", "es", "es-MX"])

/** One entry of a catalog: MF2 text, where it came from, and the English it was made from. */
export class Entry extends S.Class<Entry>("Entry")({
  text: MessageText,            // MF2 source, parsed by `messageformat` on decode
  sourceHash: SourceHash,       // of the NFC English text (08, focus 3)
  made: Provenance,             // LiteralKit: "written" | "model" | "service", with the model and date
  reviewed: S.Boolean,          // false until a named reviewer says so (the answered term decision, widened)
}) {}
```

In each context's contract, its cases: the codes with typed parameters for everything that is said about its data.

```ts
const Missing = S.TaggedStruct("missing", { field: Field })
const NotOneOf = S.TaggedStruct("notOneOf", { field: Field, value: S.String, count: S.Int })
export const Reason = S.Union([Missing, NotOneOf /* , ... */]).pipe(S.toTaggedUnion("_tag"))
```

`Reason`, the Activity line's cases and the failures' cases are what the wire carries and what D1 stores; their
English lives in a catalog beside them, typed by the cases:

```ts
export const reasonWords = {
  missing: "{$field} is empty.",
  notOneOf: `.input {$count :integer}
.match $count
one {{{$field} "{$value}" is not the one choice.}}
*   {{{$field} "{$value}" is not one of the {$count} choices.}}`,
} satisfies Catalog<typeof Reason>   // one MF2 text for each _tag; a missing or extra case does not compile
```

The ontology's other languages sit in a sidecar a language, typed by the term keys of `Terms.vocab.ts` (06, section
4.1, B); a term's `es` entry holds `prefLabel`, `altLabels`, `hiddenLabels`, an optional `definition`, and the
`made` and `reviewed` marks.

**Service contract.**

```ts
import * as Context from "effect/Context"

/** How to say things to the person reading: a Service, so wording without one does not compile (02, question 3). */
export class ReaderLocale extends Context.Service<ReaderLocale, Formatters>()($I`ReaderLocale`) {}
/** How the file being read wrote its cells; never the reader's (08, focus 1). */
export class FileLocale extends Context.Service<FileLocale, CellConventions>()($I`FileLocale`) {}
/** A case in the reader's language. */
export class Words extends Context.Service<Words, {
  readonly say: (said: Said) => string
}>()($I`Words`) {}
```

`Formatters` is a plain value (count, money, day, moment, list, plural category, collator), memoised by tag and
options in a `MutableHashMap`. Pure rules take it as the first argument of their `dual` functions, React reads it
from one atom, and the Effect edges provide the services: an HttpApi middleware from the member's setting, the
organization's default, then `Accept-Language` (the answered decision); the mailer from the recipient; the CLI from
`--lang`; the projector by looping over the tags. Form issues are worded by a Standard Schema formatter built per
locale from a `LeafHook` and a `CheckHook` that map each issue's tag and `representation.id` to a case (02, section
1); HttpApi decode failures go through `layerSchemaErrorTransform`, so they leave as cases, not as Effect's English.

**Pipeline.**

1. A developer adds a case to a context's union and its English text to the catalog beside it; the type-check
   refuses the commit until both exist.
2. `bun run beep i18n fill --locale es` (an `effect/cli` command in a new `I18n/` group of the repository CLI) finds
   entries missing or stale against the English hash and asks the OpenRouter model service, already in the repository
   (`packages/drivers/openrouter/src/OpenRouter.service.ts`), for a decoded `{ key, text }[]` per batch, with each
   key's description, the screen it sits on and the ontology's `es` labels as a fixed term list (05, pipeline A).
3. The command checks the answer before writing: each MF2 text parses, its variables match the English, and every
   term in the English came out as its approved Spanish label. A failure is a tagged error said by the command, never
   a silent write. Entries are written `reviewed: false` with the model and date (08, starred idea).
4. The agent commits the `es` files; `bun run beep i18n coverage` (the ledger, 08 focus 3) byte-compares a generated
   ledger of present, stale and missing per surface and locale, and fails only for locales marked shipped.
5. The pull request diff is the review. A reviewer named later flips `reviewed`. The same rows can be sent once to
   GT's CLI as a second engine, to compare on equal ground (08's reason for the starred idea).
6. At run time the browser renders everything from cases and the reader's `Formatters`; the Worker formats only for
   emails, each shipped locale checked to resolve in workerd (07, question 2).

**What the developer writes.** A case in a union, its English text in the catalog, and
`words.say(Reason.cases.missing.make({ field }))` or a table value in a component, never a sentence in a template
literal.

**What the type-check could refuse.** A catalog that lacks a case or has an extra one; a `say` of a value that is no
case; a stored column written with a string where the schema says `Said`; wording on the server without `ReaderLocale`
in `R`; a field of a case read under the wrong name in code. It cannot see inside an MF2 string.

**What `bun run check` could refuse.** An MF2 text that does not parse, or whose variables differ from the case's
fields (a law using `messageformat`'s `parseMessage` and `visit`, 04); a missing or stale entry in a shipped locale
(the ledger); a glossary term not rendered as its approved label; `new Intl.*`, `toLocaleString` or a locale literal
outside the locale package (08, focus 1); a `message` annotation (02, question 4); a two-form plural helper (07,
question 8); a physical direction class beyond its ledger (01, question 6); prose literals in `.tsx` beyond a ledger
that only shrinks. Each law starts in report mode and becomes a refusal once its worklist is empty (08, focus 1, first
step).

**What leaves the machine.** English catalog text, each key's description and the term list, to the OpenRouter
model's provider, only when `beep i18n fill` runs. Customer values (item names in a file) never enter a translation
request (05, "Data handling").

**Cost.** Model tokens only (05). The cost is engineering: the most code of the three, in the foundation package, the
laws and the commands.

**Lock-in.** None to a vendor: the catalogs are files typed by our schemas, and MF2 is the Unicode standard that
`Intl.MessageFormat` is expected to take (04). The lock-in is to the repository's own code, which it then maintains.

**What it does for each surface.** Every row of the table, the developer surfaces left English by choice.

**Load-bearing risk.** Two, both from 08. First, the sync boundary: most person-facing formatting runs outside Effect,
in pure rules, React render and module constants such as `Dates.rules.ts`'s `Intl.DateTimeFormat(undefined, ...)`. If
agents meet a service they can only yield, they will make the pure review effectful or route around the law. The
`Formatters` value as a plain first argument is the answer, and it must land with the law. Second, false completeness:
a ledger that knows only the words its extractors find can say 100% while English sits inline. The pseudo-locale walk
is what makes the ledger honest, and it must land in the same goal. A third, smaller one: MF2 stabilised only
`:string`, `:number` and `:integer` at CLDR 47, so dates and money are formatted by `Formatters` before they enter a
message, until their MF2 functions are confirmed stable (04).

**Where the parts go**, by the ideal-architecture decisions:

- Not the kernel: it holds shared business language only, and a locale technique reads the same in another product
  ([the kernel holds shared language only](../../ideal-architecture/decisions/2026-12-01-the-kernel-holds-shared-language-only.md)).
- `LocaleTag`, `Entry`, `Formatters`, `ReaderLocale`, `FileLocale` and `Words` in one foundation package made with
  `bun run beep create-package` (`docs/standards/new-packages.md`). The architecture's table puts "a technical
  capability that has behavior at run time" in `packages/foundation/capability/`, with `@beep/same-origin` as its first
  package ([decision](../../ideal-architecture/decisions/2026-12-01-the-first-capability-package-is-beep-same-origin.md)),
  but `create-package` offers only the kinds `browser`, `modeling`, `primitive`, `testing` and `typing` today, and
  `@beep/observability`, which also installs a runtime layer, is `primitive`. Which it is: decision 20.
- Each context's cases and English catalog in its contract (the cases are what the wire and D1 carry), and its `es`
  catalog beside them. A catalog file is a new kind, so the kinds registry
  (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`) gains a row that names the laws that hold it
  ([each kind lists the laws that hold it](../../ideal-architecture/decisions/2026-12-03-each-kind-lists-the-laws-that-hold-it.md)).
- The ontology's sidecars beside `Terms.vocab.ts` in the kernel, which holds the ERP terms; the projector in
  `packages/ontology`. Changing decision 11 is a new file in the erp-ontology packet's `decisions/` folder, since its
  `DECISIONS.md` is frozen (`explorations/README.md`).
- `fill` and `coverage` as an `I18n/` group of `@beep/repo-cli`, the one door to every CLI
  ([beep is the one door](../../ideal-architecture/decisions/2026-12-03-beep-is-the-one-door-to-every-cli.md)).
- The Field registry already holds each field's label and word in one place
  ([decision](../../ideal-architecture/decisions/2026-12-01-the-field-registry-holds-label-word-and-required.md)),
  which is where a term pointer would take over (decision 12).

## 4. Recommendation

**Build Design W.** Words are Effect Schema data: cases with typed parameters in each context's contract, their
English and Spanish as MF2 text in typed catalogs, `ReaderLocale` and `FileLocale` at the boundaries with `Formatters`
as a plain value inside pure code, the ontology's `es` labels in a typed sidecar that is also the term base, and
translations produced by a `beep i18n fill` command over the existing model service, checked before writing,
committed with provenance, and held by a coverage ledger and an `en-XA` walk.

The reasons:

1. **It is where the reports already agree.** Keyed tables (agreement 2), codes with parameters on the wire and in D1
   (agreement 1), a locale provided per boundary (3), files in git (4), the ontology as term base with our own check
   after translation (6), hash and pseudo-locale (7), the file's locale apart (8) are each W's native shape and each
   bolted on in G and P.
2. **It covers the surfaces that are hardest to retrofit.** 01 ranks stored text, server sentences and input-side
   English first; neither GT nor Paraglide has anything to say about them, so G and P would build them anyway, in a
   second model of the same words.
3. **The laws can see everything.** A missing case is a type error; a stale or missing translation, an unparsable
   message, a glossary miss and a raw `Intl` call are `bun run check` failures. That is the repository's way of
   holding agents to a rule (`docs/laws.md`).
4. **No vendor between the app and its words**, which the answered git decision already asks for; GT remains usable
   as an engine on the same files, and is benchmarked on the same rows before any money is spent.

**What would change it.**

- If the Paraglide spike shows a per-call locale and typed MF2 parameters, and its message files can be generated from
  the cases' catalogs, Paraglide could become W's runtime under the same schema, trading the repository's own MF2
  service for a maintained compiler (a hybrid of P and W).
- If the self-built command's Spanish is clearly worse than GT's on the benchmark rows, GT's CLI becomes the engine
  (decision 7, option b); nothing else in W changes.
- If Benjamin wants human translators editing in a web interface soon, a git-backed TMS (Weblate) goes in front of
  the same files (05, pipeline C).
- If the appetite is small (decision 5), W's first goal shrinks to the locale package, `Formatters` with its law, the
  stored-text codes and the pseudo-locale: the parts that get dearer with time, leaving the catalogs and the engine
  for a second goal.

## 5. Decisions to ask Benjamin

Most consequential first. "Needs" names the decisions that must be settled before this one; a decision with none can
be asked at any time. At most four go in one round; a suggested grouping follows the list.

### Already answered (2026-12-03), for completeness

These are not asked again; each states its recorded answer.

- **A1. Source language and first target locales.** Answered: English is the source; the first goal ships `es`, with
  `es-MX` as its regional form; more languages are added as catalogs later
  ([decision](../decisions/2026-12-03-spanish-is-the-first-language.md)). Rejected: es, fr-CA and pt-BR together; a
  pseudo-locale alone; ten or more by machine. Reverse: add a catalog for another language.
- **A2. Who picks the language.** Answered: the person's setting, then the organization's default, then the browser's
  `Accept-Language`; an email in its recipient's language
  ([decision](../decisions/2026-12-03-person-then-organization-then-browser.md)). Where the setting is stored is
  clarified in decision 15. Reverse: keep the organization's setting alone.
- **A3. Translations live in git.** Answered: every translation is a file here; a service may produce the files
  ([decision](../decisions/2026-12-03-translations-live-in-git.md)). Reverse: a decision naming a class of text that
  may be fetched.
- **A4. Who ratifies a translated ontology term.** Answered: a model drafts label and definition with the English
  definition as context; the draft ships marked as machine-translated; a reviewer Benjamin names may ratify it later
  ([decision](../decisions/2026-12-03-translated-terms-are-machine-drafts-until-reviewed.md)). How the mark is
  written is decision 10; whether the same rule covers screen words is decision 11. Reverse: hold every translated
  term until a named speaker ratifies it.

### Open, in order

**1. Where do the words live: inline source strings, a library's keyed catalog, or Effect Schema data?**
Needs: none.

- (a) Schema data (Design W): each thing said is a case with typed parameters in its context's contract; its words
  are MF2 text in catalogs typed by the cases; the `.data.ts` word tables become the English catalogs. (Recommended)
- (b) A library's keyed catalog (Design P): `messages/en.json` compiled to typed functions by Paraglide; codes for
  failures and stored text are our own schemas beside it.
- (c) Inline source strings (Design G): English written in place with GT's `<T>`, `msg()` and `gt()`, extracted by
  GT's CLI.

Recommended: (a). It is the shape every report's agreement points to and the only one that covers stored text, the
shared pure review and the ontology with one model of the words; the type-check and the laws can see all of it.
Reverse: the catalogs are files keyed by case; (a) to (b) is a generator from catalogs to message files; (a) to (c)
rewrites every call site.

**2. What does a failure, a row's reason or a proposal carry across the wire: a code with typed parameters, or
words?**
Needs: none (it holds under any answer to 1); best settled with 1.

- (a) A code with typed parameters, a case of the context's union; the English `reason: Sentence`, `problem` and
  `todo` fields and the review's sentences go; the browser words them. (Recommended)
- (b) Words, chosen by the server in the request's locale; the contracts stay as they are.
- (c) Both: the code, and an English sentence beside it as a fallback for old clients.

Recommended: (a). Effect's wire type carries finished words only (02), stored reasons outlive the request, and the
review's kinds already exist before its sentences do (`faults.ts`, 01). Reverse: add a `sentence` field rendered in
English by the server; the codes stay.

**3. What does D1 store for Activity lines, reasons, `how` and `basis` from now on, and what becomes of the rows
already there?**
Needs: 2.

- (a) The case and its parameters, rendered at read in the reader's language; the locale and the catalog's hash are
  recorded with each Confirm, download and email, so what was shown can be rebuilt; existing rows stay English,
  decoded as an "as written, in `en`" case. (Recommended)
- (b) The case and parameters, and the sentence as written beside them for audit.
- (c) The case and parameters, and a migration that rewrites existing rows by parsing their English, as
  `pastReasonShortened` does.
- (d) Frozen sentences as today, with the language they were written in recorded.

Recommended: (a). It stops the hardest surface growing (01, rank 1) and keeps the audit truth without storing prose
twice; (c) rests on the same English regular expressions it would retire. A take-back, a re-import and the tests that
select by English text move to codes in the same step. Reverse: add the as-written column of (b) later; rows written
under (a) can be rendered into it.

**4. What is the scope of the first goal?**
Needs: 1, 2, 3.

- (a) Every person-facing surface in `es`, step by step, the first step a thin slice through one screen (the
  locale package, `Formatters` and its law, the Review step's words, row reasons as codes, the switch in the user
  menu, the `en-XA` walk); then the other screens, failures, stored text, downloads, ontology labels and the ledger.
  Schema descriptions, OpenAPI, the CLI and docs stay English; reading Spanish files is not in it. (Recommended)
- (b) (a) plus OpenAPI in `es`.
- (c) The thin slice only; the rest a second goal.
- (d) Plumbing and the pseudo-locale only, no Spanish yet.

Recommended: (a). The answered decision chose one real second language to prove every surface end to end; (d)
contradicts it. Reverse: stop after any step; each leaves the app working in English.

**5. What is the appetite?**
Needs: 4.

- (a) One goal of about twelve to sixteen pull requests for 4(a), the laws starting in report mode. (Recommended;
  an estimate from the step list, not measured)
- (b) A small batch: about five pull requests, the parts that get dearer with time (locale package, `Formatters`,
  stored codes, pseudo-locale); catalogs and engine in a second goal.
- (c) Open-ended until every surface reads Spanish.

Recommended: (a). It is the smallest batch that keeps the promise of A1, and the brief can cut the ontology and the
ledger to a second goal if the slice runs long. Reverse: cut scope at a step boundary.

**6. Which message format and runtime?**
Needs: 1.

- (a) MessageFormat 2 through `messageformat` 4 (no dependencies, LDML 48.2) behind the repository's `Words` service.
  (Recommended under 1a)
- (b) Paraglide 3, after a one-day spike confirming a per-call locale; MF2-shaped messages. (Recommended under 1b)
- (c) FormatJS `createIntl` (or use-intl `createTranslator`) per request: ICU MessageFormat 1, the format most
  services read today.
- (d) GT's runtime (`gt-react`, `gt-node`). (Only under 1c)

Recommended: (a). MF2 is the stable Unicode standard and the likely shape of `Intl.MessageFormat`, so it needs no
migration later (04); `messageformat` is a formatter with no global, which a per-request `Layer` wants. Reverse: MF2
text is plain data; FormatJS would need the messages converted to ICU MF1 by a command.

**7. What produces the Spanish: a command of ours over the model service, or General Translation?**
Needs: A3, 6.

- (a) `bun run beep i18n fill` over the OpenRouter model service, checking parse, variables and glossary terms before
  writing, committing with model and date; GT's CLI run once on the same rows as a benchmark. (Recommended)
- (b) GT's CLI as the engine, wrapped in a command, writing committed JSON; auto-approve off; no source snippets sent.
- (c) Lingo.dev's CLI wrapped in a command, keeping its `i18n.lock`.
- (d) DeepL or Google as a raw engine with their glossaries.

Recommended: (a). Tokens only, the glossary check no vendor sells below enterprise (05), no exception to
commands-only, and the benchmark makes the GT choice on evidence. The benchmark uses the GT key from 1Password through
the `op` shim. Reverse: swap the engine behind the command; the files and the checks stay.

**8. How does the locale reach the code that formats and words things?**
Needs: 1, 6.

- (a) `ReaderLocale` and `FileLocale` as `Context.Service`s provided at each boundary; inside pure rules a
  `Formatters` value as the first argument of `dual` functions; in React one atom. (Recommended)
- (b) A `Context.Reference` that defaults to English: no change to any `R`, but a forgotten provision says English
  silently.
- (c) The library's `AsyncLocalStorage` store, bridged from the Effect service.

Recommended: (a). A handler that words something without a locale does not compile (02), and pure rules stay pure
(08, focus 1). Reverse: turn the services into references; call sites do not change.

**9. Where are the ontology's Spanish labels and definitions written?**
Needs: A4.

- (a) A sidecar TypeScript file a language beside `Terms.vocab.ts`, typed by the term keys, one `prefLabel` per tag
  by construction; erp-ontology decision 11 amended by a new decision file. (Recommended)
- (b) A map from language tag to text on each term inside `Terms.vocab.ts` (`Localized`, `en` required).
- (c) A translation service keyed by IRI, pulled into generated files.

Recommended: (a). One diff a language, the module stays readable, and decision 2 (one TypeScript home for each term
fact) holds because a stray or missing key fails to compile (06, section 4.1). Reverse: fold the sidecars into the
module by a command.

**10. How is a machine-drafted term marked in the generated ontology and on screen?**
Needs: 9, A4.

- (a) Drafts are projected as `inv:draftLabel "…"@es` (and a draft definition likewise); `skos:prefLabel@es` is
  written only once a reviewer ratifies; screens and the explorer show the draft with a "machine translation" mark.
  (Recommended)
- (b) Drafts are projected as `skos:prefLabel@es` at once, with a separate per-term-and-language mark that a consumer
  must read to know.
- (c) SKOS-XL labels as resources, each carrying who made it and whether it is ratified.

Recommended: (a). A consumer of the Turtle cannot mistake a draft for a ratified name, SKOS S14 still means "the name
to show", and the answered decision's "ships marked" holds on screen. Reverse: project drafts as `prefLabel` (b) by
changing the projector; no data moves.

**11. Do screen words and failures carry the same review state as terms, and who reviews Spanish?**
Needs: 7.

- (a) Every catalog entry records how it was made and whether it is reviewed; the pull request is read by Benjamin or
  an agent reviewer; a Spanish reviewer is named when one exists; nothing waits on one. (Recommended)
- (b) Every Spanish change needs a named Spanish reader before it merges.
- (c) No state: a merged translation is final.

Recommended: (a). It mirrors A4, keeps the record honest, and does not stop the goal for a reviewer not yet found
(05, question 4). Reverse: make `reviewed` required for shipped locales in the ledger.

**12. Do field labels and status words come from the ontology?** (erp-ontology decision 58, open, widened)
Needs: 9.

- (a) Yes for fields with a term pointer and for concept labels, through a generated labels file a language; every
  other screen word stays in the UI catalogs. (Recommended)
- (b) No: the UI catalogs own every screen word, and a check compares shared words with the prefLabels.

Recommended: (a). One translation serves the Turtle and the screen, and "Taken back" stops being spelled twice (decision
58's reason). The ADHD run's trap stands: most screen words are not terms, so the ontology is never the source of
every word (08, Traps). Reverse: copy the labels into the UI catalog and add the check of (b).

**13. Are schema descriptions and OpenAPI text translated?**
Needs: 1.

- (a) No: they stay English for developers and API consumers; only text a person sees is translated. (Recommended)
- (b) OpenAPI only, by a document pass per locale keyed by `$I` identifier and slot (02, Shape C).
- (c) Every description, through a law that requires a catalog key for each (08, shortlist).

Recommended: (a). About 3,850 to 6,885 descriptions serve developers; the person never reads them (01). (b) can be
added later without touching a schema, since every `$I`-annotated schema already has its identifier. Reverse: build
(b)'s extraction command.

**14. Is the file being imported read in its own locale, and are Spanish files read without the person?**
Needs: none.

- (a) The two locales are kept apart from the first step (`FileLocale` exists; the reader's formatting is never used
  to parse); files are read as today, every other reading a question; detecting a file reading once per file with
  counts is a later goal. (Recommended)
- (b) As (a), and the first goal also proposes Spanish headings and `sí` / `no` as readings, never silently.
- (c) The first goal detects a file reading once per file (decimal mark, date order, month names, encoding) and
  proposes it with counts (07, question 1).
- (d) The file's locale is assumed from the person's language.

Recommended: (a). A foreign file already imports with more decisions and no wrong records (07), and widening the
reading rules is product work with its own counts and examples (01, question 3). (d) breaks the rule that the person
decides where two readings exist. Reverse: (b) or (c) as their own goal; the separation makes either a local change.

**15. Is a person's language stored on their user or on their membership?** (A clarification of A2)
Needs: none.

- (a) On the Better Auth `user`, with the organization's default on `organization`: one setting follows the person
  everywhere. (Recommended)
- (b) On the `member`, as the answered decision's text says: one setting for each organization the person belongs to.

Recommended: (a). A language is the person's, not their membership's (07, section 5), and Better Auth lets a schema
add a field to `user` as this repository already does for `member`. (b) is right only if one person should read
different languages in different organizations. Reverse: move the column; the order of A2 does not change.

**16. Which law refuses a hard-coded string, and how is it enforced?**
Needs: 1, 6.

- (a) Laws in the repository's CLI, each starting in report mode over a ledger that only shrinks, becoming a refusal
  once empty: prose literals in `.tsx` and `...Sentence` functions outside the catalogs; `new Intl.*`,
  `toLocaleString` and locale literals outside the locale package; two-form plural helpers; `message` annotations.
  (Recommended)
- (b) `eslint-plugin-i18next` through oxlint's alpha `jsPlugins`, after a test.
- (c) Review only.

Recommended: (a). It is how every other law here works and needs no alpha plugin support (04). A dataflow law on
template literals reaching a word sink is left out as a trap (08). Reverse: drop a law from the list; each is
separate.

**17. Is there a pseudo-locale, and where does it run?**
Needs: 6.

- (a) `en-XA` (accented, about 30 to 40% longer, bracketed), generated from the English catalogs by a pure function,
  offered in the development language switch, and walked by the browser journeys. (Recommended)
- (b) In CI only.
- (c) None: Spanish is the test.

Recommended: (a). It finds what the ledger cannot (08, focus 3's risk) and fits the "Look at it" rule; Spanish alone
hides any string that is the same in both languages. `ar-XB` waits for right-to-left. Reverse: remove it from the
switch.

**18. Is right-to-left in scope?**
Needs: none.

- (a) Not now; a law ratchets the physical direction classes so the count only falls, and the ontology's text node
  gets a direction field when a right-to-left language is added. (Recommended)
- (b) Yes now, with `ar-XB` in CI.
- (c) No, and no law.

Recommended: (a). Cheap to hold the line, costly to convert later (01, question 6); no right-to-left language is
asked for. Reverse: drop the law, or convert and add `ar-XB`.

**19. Are docs and CLI output in scope?**
Needs: none.

- (a) No: Markdown, decisions and CLI output stay English; their readers are Benjamin, developers and agents.
  (Recommended)
- (b) CLI help through a `CliOutput.Formatter` that looks up descriptions, later.
- (c) Docs translated by an engine's Markdown support.

Recommended: (a). Decision files are in Benjamin's own voice, which argues against machine translation of them (01,
section 9). Reverse: (b) needs no change to commands, only a formatter layer.

**20. Where does the locale machinery live?**
Needs: 1, 8.

- (a) A foundation package made with `bun run beep create-package locale --family foundation --kind primitive`
  (`@beep/locale`, as `@beep/observability` holds a runtime layer as a primitive); each context's cases and catalogs
  in its contract; a catalog file as a new kind in the kinds registry. (Recommended)
- (b) The same package under a new `capability` kind, which `create-package` would first have to offer.
- (c) Inside the kernel.

Recommended: (a). It is what the command offers today, and a locale technique reads the same in another product, so
(c) fails the kernel's test. (b) is right if the capability family is to grow; it costs a change to the command first.
Reverse: move the package and rewrite its import lines before a second package imports it.

### Suggested rounds

1. Decisions 1, 2, 3 and 6: the shape of the words; everything else follows.
2. Decisions 4, 5, 7 and 8: the goal's size, the engine and the locale's path.
3. Decisions 9, 10, 11 and 12: the ontology and review.
4. Decisions 13, 14, 15 and 16: the edges and the law.
5. Decisions 17, 18, 19 and 20: the pseudo-locale, direction, docs and the package.

## 6. Deferred, with reasons

- **A second language, and fr-CA in particular.** Quebec's Bill 96 is the only legal driver found (07, section 6); it
  waits for a customer in Quebec. Adding it is a catalog if the design holds (A1).
- **A file reading detected once per file**, and Spanish headings, yes/no words, month names and total rows. Product
  work with its own counts, after the first goal (decision 14).
- **The rows-not-imported download as .xlsx, or CSV with a byte order mark.** 07 recommends .xlsx; whether
  `@beep/xlsx` writes was not checked. A UTF-8 BOM on the CSV is the cheap step and may belong in the first goal once
  checked on screen in Excel. Not verified.
- **Human translators in a web editor** (Weblate or Tolgee in front of the same files): only once a translator exists
  (05, pipeline C).
- **Definitions as help text.** Definitions are written for an ontologist; a screen's help line wants a shorter
  `skos:scopeNote`, which the vocabulary model has no field for yet (06, section 3.4).
- **Inflection of terms** (OntoLex-Lemon) and **SKOS-XL provenance**: heavy for a vocabulary of 116 terms (06,
  sections 2.4 and 4.2).
- **Unit names from CLDR or QUDT.** KG, M and L have CLDR names in every locale; Each and Box do not (06, question 6).
  Spanish needs only a handful; settle with the units' labels.
- **Search that ignores accents in D1.** `COLLATE NOCASE` and `LIKE` fold only ASCII (01 section 5, 07 section 5);
  matters once Spanish item names are common.
- **Per-organization vocabulary** (an organization that calls an item an "article"): a layer above the shipped
  catalogs (07, section 5).
- **Time zone** stored apart from the language: Activity times are formatted in the browser's zone today; it matters
  once server-side times reach an email (07, section 5).
- **Server formatting in workerd.** A test that each shipped locale resolves in workerd lands with the first email,
  since the browser renders everything else (07, question 2).
- **The model's output language.** Prompts stay English; a person-facing model sentence names the reader's language;
  suggested values stay in the file's language. Settle in the step that touches the assistant.
- **Upstream notes on Effect's SCHEMA.md** (hook precedence, function messages, `meta._tag`): no design depends on
  them; recommended as an issue with 02's probe output, at any time.
- **Old rows rewritten into codes** (decision 3, option c): only if reading old Activity in Spanish is asked for.
