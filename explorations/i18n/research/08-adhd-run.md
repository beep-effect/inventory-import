---
type: Research
title: "An ADHD run on internationalization: thirty ideas under five frames, scored and three deepened"
description: "Thirty ideas for making the app and repository speak more than English, produced in isolated branches under five frames, clustered and scored, with a shortlist, the traps and three deepened branches."
from: explorations/i18n
---

# An ADHD run on internationalization

## Brief

How should this repository say everything it says (screens, failures, schema descriptions, OpenAPI, ontology labels,
emails, stored activity) in more than one language, in a way its laws can check and its agents cannot quietly break?

Five frames, each run as its own isolated branch on `claude-opus-5-5`: regulator, inversion, remove the load-bearing
assumption, 3am on-call, and biology. Each branch saw only the brief and its frame, never another branch's ideas.

## Wide set

Thirty ideas, grouped by the angle they share. Chips are novelty, viability and fit, each out of ten. An idea marked
(trap) is listed under Converge with its reason.

### One Locale service at every boundary (numbers, dates, money, formatters)

- regulator: One locale-aware boundary parses and formats numbers, dates and money; raw Intl is banned elsewhere.
  [N5 V8 F8]
- inversion: One Locale `Context.Service` supplies locale and formatters; a law refuses locale literals and bare Intl.
  [N4 V9 F8]
- remove-assumption: One Locale service formats every value, and status words become icons plus ontology labels.
  [N6 V7 F6] (trap)
- 3am-on-call: Dates cross layers only as CalendarDay; parsing "03/04" needs a recorded column format decision.
  [N4 V9 F6]
- biology: Locale as a signal provided once per boundary (HTTP, CLI, email, Turtle); every formatter reads it.
  [N5 V9 F9]

### Message identity carried by the schema and type system

- regulator: A law refuses a schema, TaggedError, term or endpoint whose label lacks a key in the source catalog.
  [N5 V8 F9]
- inversion: TaggedErrors and annotations hold only a message key plus a translator note, enforced by type.
  [N6 V6 F8]
- remove-assumption: No message ids; each annotation slot holds a per-locale record, so a schema carries its words.
  [N7 V5 F7] (trap)
- remove-assumption: No `t()`; words are a branded Phrase type, and React, CLI and OpenAPI text accept only Phrase.
  [N8 V5 F8]
- 3am-on-call: A Message class with every locale a required field, so a missing locale is a build error.
  [N6 V4 F6] (trap)
- biology: Gene expression; a branded MessageId on each error, field and term, and the locale picks the variant.
  [N5 V7 F8]

### Store meaning, not prose (history that can be re-said and proven)

- regulator: Activity and error rows keep a key plus typed arguments, so they can be re-said in a later language.
  [N5 V7 F8]
- regulator: Record the locale and catalog hash on every Confirm, download and email, to rebuild the words seen.
  [N7 V7 F6]
- inversion: No finished English in D1 rows or downloads; an event tag plus parameters, rendered when read.
  [N4 V7 F8]
- remove-assumption: Store meaning, never sentences; tagged events with typed fields, rendered in the reader's locale.
  [N5 V7 F8]
- 3am-on-call: Activity text, emails and downloads stored as message id plus arguments, rendered at read time.
  [N4 V7 F8]
- biology: Epigenetic marking; rows store id plus arguments, so old history is re-expressed in today's language.
  [N4 V7 F8]

### Checks that make leaks and drift visible

- regulator: A generated coverage ledger per surface and language (present, stale, missing) fails CI when stale.
  [N6 V8 F8]
- inversion: A law refuses concatenation or a template literal reaching a word sink; whole messages with slots.
  [N6 V5 F8] (trap)
- inversion: A pseudo-locale by default in dev and tests, so plain text on screen or in OpenAPI is a visible leak.
  [N6 V8 F8]
- 3am-on-call: A source hash beside each translation; a moved hash marks it stale and flags the English fallback.
  [N6 V8 F8]
- 3am-on-call: A pseudo-locale (accented, 40% longer, bracketed) in every test and Playwright walk.
  [N5 V8 F8]
- 3am-on-call: Catalogs versioned like migrations; a failed back-translation round trip blocks that locale only.
  [N7 V5 F5] (trap)
- biology: Immune screening; a law fails an untagged literal at a render, sayError or label site, codes allowed.
  [N6 V6 F8]

### Translation supply and the multilingual ontology

- regulator: An unreviewed machine translation is shown as such and refused on confirm, take-back and reasons.
  [N7 V6 F6]
- inversion: An ontology label is a map from BCP 47 tag to text, en required, projected to prefLabel@tag, gated.
  [N5 V9 F9]
- remove-assumption: English stops being the source; SKOS labels hold every word and the UI is projected from them.
  [N9 V3 F5] (trap)
- remove-assumption: The model service writes each locale at commit time by command, with model and date recorded.
  [N7 V7 F8]
- biology: Hebbian growth; a missing translation falls back and is logged, and the most-read paths go first.
  [N7 V6 F6]
- biology: Gut flora; one versioned package per locale, declaring which MessageIds it covers.
  [N5 V6 F6] (trap)

## Converge

### Top three by score

1. Locale as one Effect `Context.Service` provided at each boundary (Accept-Language on HTTP, `--lang` on the CLI, the
   recipient's profile for email, the per-tag loop of the Turtle projection), every formatter reading it, and a law
   refusing a locale literal or a bare Intl constructor elsewhere. Why: the top score (7.6). It is the Effect-native
   mechanism the other ideas assume, it turns the 16 files holding "en-US" into one mechanical, law-checked edit, and
   it is the cheapest early win, since numbers and dates are most of what a person reads in a dense table. Deepening
   it should keep the file's locale (for parsing) apart from the reader's locale (for formatting).
2. Ontology labels as a map from BCP 47 tag to text, en required, projected to `skos:prefLabel@tag` (replacing
   `const language = "en"` in `Project.rules.ts`), with a coverage gate listing the missing (term, tag) pairs. Why:
   tied for the top score (7.6). It is what Benjamin asked for directly (FOLIO-style labels per tag), a small change
   to one module whose Turtle is already generated and byte-compared, and it tests the coverage-report format the
   other surfaces can reuse.
3. A generated locale-coverage ledger (per surface, per language: present, stale against a hash of the source text,
   missing) that CI fails on for shipped locales; a stale translation is shown with a visible flag rather than
   shipping the old meaning. Why: score 7.3, two ideas merged. It makes drift a fact that can fail, which is what
   "checkable by the repository's laws" needs, it is an `effect/cli` command under commands-only, and it is the
   shared backbone for UI words, OpenAPI, sayError and ontology labels.

### Shortlist

- A pseudo-locale in every test and Playwright walk (accented, 40% longer, bracketed), so plain English on screen or
  in OpenAPI is a visible leak. Why: it costs nothing in translation, works before any real locale exists and fits
  the "Look at it" rule; an agent's screenshot notes now show leaks and layout breaks, and it finds the surfaces
  nobody listed without a full inventory.
- ★ The model service translates at commit time through an `effect/cli` command, writing each locale with model and
  date as provenance, byte-compared in check like the Turtle; the person can flag a phrase in the app to be redone.
  Why: the non-obvious pick that is still viable. It reuses the existing AI feature, the commands-only rule and the
  pattern of generated, byte-compared files, so agents never hand-write translations, and it gives a fair benchmark
  to judge General Translation against before committing to a vendor.
- Activity rows, error records and downloads store a message key plus typed arguments, never rendered prose, and
  render at read time in the reader's locale. Why: the one choice that gets dearer the longer it waits, since every
  English sentence written into D1 today needs a migration later. Five ideas reached it independently, and it fits
  the tagged-failure shape sayError already uses.
- A law refuses any schema, TaggedError, ontology term or HttpApi endpoint whose title, description or label lacks a
  message key present in the source catalog. Why: it covers schema descriptions and OpenAPI annotations across all
  84 `*.schema.ts` files through one check point, and it works with Effect v4's annotation and formatter hooks (the
  message annotations in SCHEMA.md) rather than against them.

### Traps

- Status as icons: breaks the house rule that status is words plus colour through StatusPill; keep the Locale half.
- Per-locale records in every annotation: each new locale edits all 84 schema files, ships every language to the
  client and keeps translators and General Translation out of the code.
- Every locale a required field: a locale can never be added piece by piece; the build breaks until every string is
  translated, so agents get stuck and locales never ship.
- A law on template literals reaching a word sink: a custom dataflow linter full of false positives; enforcing ICU
  messages at the catalog gets the same result.
- Back-translation gate: noisy and non-deterministic, a flaky, model-billed CI check that people learn to bypass.
- Ontology as the source of every word: most UI and error sentences are not domain concepts, and every copy change
  would wait on an ontology release and its curation gates.
- A package per locale: a locale is data, not a package; one package per language multiplies create-package, version
  and CI overhead for what is a catalog file.

## Focus

### 1. ReaderLocale and FileLocale as Effect services at each boundary

The idea: two distinct tags, ReaderLocale (how we format for the person reading) and FileLocale (how we parse the
file). Every formatter reads one of them, and a law refuses a locale literal or a bare Intl constructor anywhere else.

**Sketch.** Schema first. A new foundation package (made with `bun run beep create-package`) declares `LocaleTag` as a
LiteralKit of the supported BCP 47 tags (en and es-MX first, per
`explorations/i18n/decisions/2026-12-03-spanish-is-the-first-language.md`), and a `Formatters` value: number, money,
date, list, plural and collator, memoised Intl instances keyed by tag and options in a MutableHashMap. Two
`Context.Service` tags of the same shape follow, `ReaderLocale` and `FileLocale`. They stay separate on purpose, so a
parsing rule such as `SheetLayout.rules.ts:77` (`new Intl.NumberFormat("en-US", {useGrouping:false})`) cannot quietly
use the reader's locale. Each boundary provides one Layer: the HttpApi middleware resolves member setting, then
organization default, then Accept-Language (the answered decision 2026-12-03-person-then-organization-then-browser);
the CLI's `--lang` falls back to LANG; the mailer builds its Layer from the recipient's member row; and
`packages/ontology/src/Project.rules.ts:128` replaces `const language = "en"` with a loop over the tags that provides
ReaderLocale per tag, so the Turtle gets one `rdfs:label`/`skos:prefLabel` per language, as FOLIO shows. Most
formatting runs in pure `*.rules.ts` files and React render, outside Effect, so there the service is not yielded: its
`Formatters` value becomes the first argument of the existing `dual` functions (`data-table/format.ts`
`formatDate(fmt, date, opts)`), and React reads it from one `readerLocaleAtom` fed by the runtime. That keeps the
shared server and preview review function pure, and makes the roughly 23 files with "en-US" or `new Intl.` a
mechanical edit. A new `Laws/Locales.check.ts`, beside `EffectImports.check.ts`, refuses a BCP 47 literal, `new
Intl.*`, `toLocaleString` and `Intl.*(undefined, ...)` outside the locale package and prints the line to write. Stored
or canonical text goes through a locale-free `Canonical.number/date`, so the law needs no exemption list.

**Load-bearing risk.** The sync boundary together with text frozen when written. Most reader-facing formatting runs
outside Effect: pure rules, React render and module-level constants. `Dates.rules.ts` builds `new
Intl.DateTimeFormat(undefined, ...)` at module load, which on Workers means the runtime default, not the reader's
locale. If the service can only be yielded, agents will either make the pure review function effectful, breaking the
rule that the server runs the same pure function as the preview, or keep the module constants and route around the
law. Activity text, reason cells and downloads have the same problem: formatted with ReaderLocale when written, they
freeze in the writer's language, so they must be stored as structured data (a key and its arguments, cents, ISO
dates) and formatted when read. Neither problem shows until a second locale is on, so the law and a locale-matrix
test must land with the service.

**First concrete step.** Create the foundation locale package with `bun run beep create-package` (family from
`docs/standards/new-packages.md`). Write `Locale.schema.ts` (the LocaleTag LiteralKit and the Formatters shape) and
the ReaderLocale and FileLocale contracts with an `en` default Layer. Convert one file end to end,
`packages/foundation/ui-system/ui/src/components/data-table/format.ts` `formatDate`, to take `Formatters` as dual's
first argument. Add `Laws/Locales.check.ts` in report mode so it lists today's hits as the worklist, and make it a
refusal once the list is empty.

**Child ideas.**

- FileLocale as a column-level proposal in the import: detect a decimal comma, the date order and thousands
  separators from counts in the file and propose them once with evidence ("31 of 33 cells read as day-first"), under
  the one-decision-settles-a-column rule, apart from ReaderLocale, with the unexplained rows listed for a look.
- Messages as data, formatted at read time: activity entries, left-out reasons and sayError store `{key, args}`
  (cents, ISO dates, item keys). SayError becomes a function of ReaderLocale plus a Messages catalog in git, so one
  stored row reads in Spanish for one member and English for another, and the left-out download uses the
  downloader's locale.
- Bind the Effect Schema issue formatter to ReaderLocale: a LeafHook or CheckHook (SCHEMA.md lines 6590 to 6850) reads
  per-locale message annotations, so HttpApi decode failures, form errors and CLI flag errors come out in the reader's
  language, and title and description annotations give a localized OpenAPI document (`/openapi.json?lang=es-MX`).
- Locale-matrix and pseudo-locale gates: property tests run every `*.rules.ts` formatter and the totals panel under
  en, es-MX, de-DE (decimal comma) and en-XA, asserting the totals still match the source; Playwright screenshots in
  en-XA show untranslated strings and truncated columns before a translator sees them.
- One provider for every projection: once Turtle labels, OpenAPI and docs all render by looping over LocaleTag, a
  General Translation (or other) machine-draft step plugs in as one Layer that fills missing keys, each marked as a
  machine draft until reviewed, and the ontology's SKOS labels can carry that review state.

### 2. Ontology labels per language tag

The idea: a label becomes a map from BCP 47 tag to text, `en` required. The projector writes one `skos:prefLabel`,
`skos:altLabel` and `skos:definition` literal per tag, replacing `const language = "en"` in
`packages/ontology/src/Project.rules.ts`, and a coverage gate lists every missing (term, property, tag) triple against
a declared set of target tags.

**Sketch.** In `packages/foundation/modeling/vocabulary/src/Model.schema.ts`, `Label` (line 159, "A name for people,
in English") and `Definition` stay one string each. A new `LanguageTag` brand (BCP 47, lower-cased as FOLIO shows
it: en, en-gb, es-mx, pt-br) and a `Localized<A>` record schema, `{ en: A } & Partial<Record<LanguageTag, A>>`, carry
them, and the term shapes near lines 561 to 568 take `prefLabel: Localized(Label)`, `altLabels:
Localized(S.Array(Label))` and `definition: Localized(Definition)`. A decoding transform still accepts a bare string
as `{ en: s }`, so the 116 prefLabel entries in `packages/kernel/src/Terms.vocab.ts` decode unchanged on day one. In
`Project.rules.ts`, `Described` takes the localized shape and `wordsOf` writes one triple per entry, sorted by tag so
`generated/inventory.skos.ttl` and `inventory.owl.ttl` stay deterministic; English-only output is identical, so the
first PR's byte comparison proves nothing else moved. `retirementOf`'s historyNote ("Deprecated in X.") stays a fixed
template per tag in a small table of words, outside the vocabulary. The vocabulary module declares
`targetLanguages`, and a new `coverage` command in `packages/ontology/src/commands`, mounted on `bin.main.ts`, prints
the missing (term key, property, tag) triples as counts per tag then the list: a gate for tags marked `required`, a
report for the rest. That row (surface, key, tag, missing) becomes the shared coverage row the other surfaces reuse.

**Load-bearing risk.** It overturns a binding architecture decision, not just a constant. erp-ontology decision 11
(`DECISIONS.md` line 350) chose prefLabel and definition "in English" for gist 14.1.0 parity, and the reasoner, SHACL
and the competency-question SPARQL suite read exactly one prefLabel per term. SKOS allows several prefLabels only with
distinct language tags, and any query or check that assumes one, or matches `"Organization"@en` against an untagged
literal, breaks silently and returns the wrong number of rows. A machine-translated label for a term like Tenant or
Member can also drift from the definition Benjamin ratified. Who ratifies a non-English label (Benjamin, a translator,
or General Translation output marked unreviewed) is his decision, recorded as a new file in
`explorations/erp-ontology/decisions/` before any non-`en` label lands.

**First concrete step.** Add `LanguageTag` and `Localized` to `Model.schema.ts` with the bare-string-to-`{ en }`
transform, change `wordsOf` to iterate the tagged entries in sorted order, run `bun run ontology:write` and confirm
the generated Turtle is byte-identical. Draft the decision-11 amendment as an open decision file
(`<date>-labels-per-language-tag.md`, state `open`) naming the target tags and asking who ratifies them.

**Child ideas.**

- Label status as data: each localized label carries ratified, machine or reviewed; only ratified ones project to
  `skos:prefLabel`, machine ones to `inv:draftLabel` or `skos:hiddenLabel`, so General Translation output can enter
  without becoming authoritative, and the report counts each status.
- One key space from ontology terms: the term key (an IRI local name) becomes the message key for field labels,
  column headers and match-step suggestions, so the Items "Unit of measure" header and the UnitOfMeasure prefLabel are
  one localized record, read from the generated vocabulary module.
- A shared coverage-row schema (`CoverageGap { surface, key, property, tag }`) in a small foundation package, emitted
  first by the ontology command, then by laws over the word tables, sayError and the OpenAPI annotation walker, merged
  by one `bun run beep i18n coverage` with per-surface gates.
- Locale-aware SHACL and competency questions: `sh:uniqueLang true` on `skos:prefLabel` and a CQ asking that every
  live term has exactly one prefLabel per required tag, so the reasoner gate itself enforces the multilingual invariant.
- A FOLIO-style explorer view of the generated SKOS, each term's labels per tag side by side, where Benjamin reviews
  and ratifies translations by tag and General Translation proposals are accepted or rejected.

### 3. A generated locale-coverage ledger

The idea: for each surface and language, every message is present, stale or missing, stale meaning the hash of its
English source changed since it was translated. `bun run check` fails only for locales marked shipped, and a stale
translation is shown with a visible flag, never shipping the old meaning silently.

**Sketch.** Schemas first, in a new command group `packages/tooling/tool/cli/src/commands/I18n/`: `LocaleTag` (a
LiteralKit, each tag marked shipped or draft in a `Locales.data.ts`), `Surface` (ui-words, say-error,
schema-annotation, openapi, ontology-label, ontology-definition, email, activity), `CatalogEntry { key, text,
sourceHash, reviewed }` and `CoverageRow { surface, locale, present, stale, missing, keys }`. One extractor per
surface emits `(surface, key, englishText)`: the `.data.ts` word tables and the defaults in `ReviewWords.value.ts`
(reusing the source walk in `Laws/internal/wordsCode.ts`), the sayError table in `packages/client/src/SayError.*`,
title and description annotations read off the SchemaAST of every exported schema (keys from existing identities such
as `$ReviewId.create("ReviewRegion")` plus field and annotation, so nobody names keys by hand), and ontology labels
and definitions from the vocabulary module. Each English text is hashed (sha256 of the NFC-normalised text, 12 hex
characters); translations live in `locales/<tag>/<surface>.json`, each entry recording the `sourceHash` it was
translated from. `bun run beep i18n coverage --write` regenerates `ledgers/i18n.coverage.json`; without `--write` it
is the law, byte-comparing the ledger as `Docs/CommandsPage.check.ts` does for `docs/commands.md`, failing on any
stale or missing key in a shipped locale and, for draft locales, only ratcheting through `internal/ledger.ts`
against main. At runtime every projection reads the same catalog: the words lookup shows English with a "translation
out of date" flag, the Turtle writer leaves out a stale `@es-mx` label, and the OpenAPI generator marks the field
`x-translation-stale`, so a stale translation reaches none of them unmarked.

**Load-bearing risk.** False completeness. The ledger knows only the words its extractors find, so it can report 100%
while English sits inline in JSX, in `...Sentence` functions in `.rules.ts` that build text with template literals
(plurals and word order baked into TypeScript), in the roughly twenty hard-coded `Intl.NumberFormat("en-US")` sites,
and in text already stored in D1. A green check that lies about coverage is worse than none. It becomes true only once
sentences move to ICU-style templates with named parameters, a law refuses user-facing literals outside the extracted
sources, and a check proves nothing was missed (the pseudo-locale child below). A smaller risk is hash churn: a
whitespace or typo fix in English marks every locale stale, so the normalisation rule, and perhaps an explicit "no
change in meaning" acknowledgement, must be designed in.

**First concrete step.** Write `Coverage.schema.ts` with the four schemas under SF-1 to SF-10. Add `Coverage.check.ts`
with one extractor, ontology labels and definitions: pure data, stable IRIs as keys, and the clearest consumer, the
`@lang` labels in Turtle. Wire `bun run beep i18n coverage [--write]`, add an empty `locales/es-mx/ontology.json`,
mark no locale shipped so the check stays green and only writes the ledger (every ontology key missing for es-mx),
and add a test that editing one English label turns an existing es-mx entry stale.

**Child ideas.**

- Pseudo-locale en-XA as the ledger's honesty check: generate it fully from the extracted catalog (accented, padded
  about 30%, bracketed) and turn it on in dev and the Playwright journeys; any plain ASCII left on screen was missed
  by the extractors, which closes the false-completeness risk and shows where longer text breaks dense tables.
- Keys from schema identity: the existing `$I` identities plus field and annotation names key schema descriptions,
  OpenAPI and the ReviewWords defaults, so agents never invent or rename keys, and the ledger can tell a renamed key
  from deleted English by matching hashes.
- `beep i18n fill --locale <tag> --surface <s>`: send only missing and stale rows to a provider (General Translation
  or a model route), with each key's description annotation as translator context, written as `reviewed: false`
  drafts; a fourth state, machine draft, lets the CI gate decide when a human must review and compares providers on
  the same rows.
- Stored text as keys: activity entries, emails and downloaded reasons are stored as a key plus typed parameters,
  and a law refuses a rendered sentence written into an activity column, so the ledger covers stored history and old
  rows render in the reader's language.
- Locale-sensitive formatting as a ratcheted law: a sibling law counts hard-coded `Intl.*("en-US")` sites and inline
  JSX literals in a per-package ledger that may only fall, with a formatting service supplying the locale from the
  request or the person's setting, so numbers, money and dates are in the coverage story too.

## Provocation

The person reading and the file being imported may not share a language: a pt-BR admin can import an en-US supplier
sheet whose units, decimal commas and headers ("Qty", "Unidad") are in a third convention. Should the file's language
be its own first-class import decision, proposed once per column with counts like a date format, and kept apart from
the reader's locale and from the language the model writes in?
