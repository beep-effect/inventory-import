---
type: Brief
title: Brief
description: Internationalization begun with the parts that get dearer every week (a locale package and its laws, codes on the wire and in D1, a language setting, a pseudo-locale) and the Review step in Spanish as the proof, with the other surfaces named as later goals.
---

# Brief

## Problem

Nothing here can be said in a second language, and the cost of changing that rises with every import. The census
([research 01](research/01-where-the-words-are.md)) found the hard part is not the screens:

- D1 stores English sentences: Activity lines, row reasons, `how` and `basis`. Their language is fixed per row, and
  stored reasons are read back by English regular expressions (`pastReasonShortened`,
  `packages/catalog/host/src/internal/importRows.ts`).
- About 35 of 120 failure classes, and every row reason, cross the wire as English sentences.
- `Intl.NumberFormat("en-US")` is written in eleven places beside about twelve formatters on the browser's default.
- The ontology's 116 terms are fixed to `"en"` (`packages/ontology/src/Project.rules.ts`).
- About 1,000 prose literals sit in screens; five word tables are in `.data.ts` files, about 45 more are held by the
  words ledger ([research 10](research/10-checked-claims.md), claim 17).

Effect gives the hooks to word a schema issue per request but no locale service, and its `SCHEMA.md` is out of date
on three points that matter here ([research 02](research/02-effect-and-localized-words.md)). General Translation and
Paraglide each cover screen text and leave stored text, the wire and the ontology to be built beside them
([research 03](research/03-general-translation.md), [research 04](research/04-libraries.md)).

## Appetite

About eight pull requests for the first goal; at twelve the agent stops and asks
(`decisions/2026-12-03-first-goal-appetite.md`). The later goals are sized when the first has shown what one screen
costs.

## Sketch

The design is W of [research 09](research/09-synthesis.md), as corrected by
[research 10](research/10-checked-claims.md): words are Effect Schema data
(`decisions/2026-12-03-words-are-schema-data.md`). The first goal, `locale-foundations`, in order:

1. **`@beep/locale`**, a foundation package made with `bun run beep create-package`
   (`decisions/2026-12-03-locale-machinery-is-beep-locale.md`). Schema first: `LocaleTag` (`en`, `es`, `es-MX` and
   the pseudo-locale `en-XA`), a catalog `Entry` (MessageFormat 2 text, the hash of the English it was made from, how
   it was made, whether a person reviewed it), and `Catalog<Cases>`, which a missing or extra case fails to satisfy.
   Then the services: `ReaderLocale` and `FileLocale`, required, and `Words`
   (`decisions/2026-12-03-locale-is-a-required-service-and-a-plain-value.md`). `Formatters` is a plain value (count,
   money, day, moment, list, plural category, collator) built from the person's full tag, since `es` and `es-MX`
   format money differently (research 10, "What is missing"). Message text is formatted by `messageformat` 4
   (`decisions/2026-12-03-catalogs-are-messageformat-2.md`); a date is formatted by `Formatters` before it enters a
   message.
2. **The formatting law.** `new Intl.*`, `toLocaleString` and a locale literal outside `@beep/locale` are refused,
   over a ledger of today's uses that only shrinks; the same for hand-written plural helpers, `message` annotations
   and physical direction classes (`decisions/2026-12-03-laws-over-ledgers-that-only-shrink.md`,
   `decisions/2026-12-03-right-to-left-not-now-line-held.md`). The existing formatters move to `Formatters` as the
   ledger is worked down.
3. **Codes on the wire.** A row's reason, a proposal and the failures the Review step can show become cases with
   typed parameters in the catalog contract, with their English in a catalog beside them; the sentence fields go
   (`decisions/2026-12-03-the-wire-carries-a-code-with-parameters.md`). The shared pure review returns cases. Form
   issues are worded by a formatter built per locale from a `LeafHook` and a `CheckHook` that read each check's
   `representation.id`; HttpApi decode failures leave as cases through `layerSchemaErrorTransform`.
4. **Codes in D1.** New rows of `importOutcome.reason`, `importChange.how`, `basis` and Activity store the case and
   its parameters and are worded at read. Each Confirm and download records the locale and the catalog's hash. Rows
   already stored stay as written and decode as an "as written, in English" case
   (`decisions/2026-12-03-stored-text-is-a-case-worded-at-read.md`). `pastReasonShortened` then reads only old rows.
   Take-back, the second import and the tests that select by English text move to codes in the same step.
5. **The language setting.** A field on the sign-in library's `user` and a default on `organization`; an HttpApi
   middleware provides `ReaderLocale` from the person's, then the organization's, then `Accept-Language`, as
   `Identity` provides `CurrentActor`; a switch in the user menu; `html lang` follows it
   (`decisions/2026-12-03-person-then-organization-then-browser.md`,
   `decisions/2026-12-03-a-persons-language-is-on-the-user.md`).
6. **`bun run beep i18n fill --locale es`**, an `effect/cli` command over the OpenRouter model service. It finds
   entries missing or stale against the English hash, asks for a batch, and checks each answer before writing: the
   text parses, its variables match the English, a listed term came out as its approved Spanish. It writes entries
   marked as made by the model, unreviewed (`decisions/2026-12-03-our-command-fills-spanish-gt-benchmarked.md`,
   `decisions/2026-12-03-every-entry-records-how-it-was-made.md`). The same rows are sent once to General
   Translation, through a small export to a format it keeps the syntax of, and the two Spanish texts are set side by
   side in a report for Benjamin.
7. **The Review step in Spanish, and `en-XA`.** Every word of the Review step, its row reasons, its numbers and its
   left-out download's header row come from catalogs and `Formatters`. `en-XA` is generated from the English by a
   pure function and offered in the development switch. The proof is seen on screen: the sample file imported with
   the language set to Spanish, then to `en-XA`, any English left on the Review step listed.
8. **The close.** `docs/standards/` gains the standard (how a word is added, the laws, what stays English) and
   `docs/laws.md` its rows.

Later goals, in the Map below: the other screens with the coverage ledger, the ontology in Spanish, and reading a
file in its own locale.

## Rabbit holes

- **Making the pure review effectful.** Most wording runs in pure rules and React render. `Formatters` as a plain
  argument is the answer; a service that can only be yielded would push agents to route around the law
  ([research 08](research/08-adhd-run.md), focus 1).
- **A ledger that says 100 % while English sits inline.** Only words in catalogs are counted, so the `en-XA` walk is
  what finds the rest; it lands in the same goal.
- **What the person types.** "8,5" typed in Quantity by a Spanish reader is a third reading, neither the file's nor
  the display's (research 10, "What is missing"). The first goal keeps inputs reading as today and names it for
  Benjamin when the item editor is reached.
- **MessageFormat 2 parsed in the browser.** Its bundle cost is not measured. Step 1 measures it; if it is large, a
  command precompiles the catalogs, or Paraglide becomes the runtime under the same cases (research 10, claim 6).
- **General Translation and MessageFormat 2.** Its CLI keeps message syntax only for two older formats, so the
  comparison in step 6 needs an export and is a one-off, not a pipeline.
- **Tests that assert English.** About 1,930 English sentences are in tests. A test of a rule asserts the case; only
  a catalog's own test asserts words.

## No-gos

- A translation fetched at run time, or any translation not a file in git
  (`decisions/2026-12-03-translations-live-in-git.md`).
- A language beside Spanish (`decisions/2026-12-03-spanish-is-the-first-language.md`).
- Translated schema descriptions, OpenAPI text, docs, decision files or CLI output
  (`decisions/2026-12-03-schema-descriptions-stay-english.md`, `decisions/2026-12-03-docs-and-cli-stay-english.md`).
- Rewriting rows already stored.
- Reading a file by the reader's language, Spanish headings or `sí` / `no` as readings, or detecting a file's
  conventions (`decisions/2026-12-03-file-locale-kept-apart-read-as-today.md`).
- Right-to-left work beyond the law that holds the line.
- The ontology's labels, in the first goal.
- A hosted translation editor.

## Map

| Goal | First slice | What exists | NET-NEW |
| --- | --- | --- | --- |
| `locale-foundations` (now) | `@beep/locale` with `Formatters`, and the Review step's counts formatted through it in `es-MX` | The words law and its ledger (`Laws/Words.check.ts`, `ledgers/words.json`); `ReviewWords` with overridable defaults; `sayError` (`packages/client/src/SayError.rules.ts`); `Identity.middleware.ts`; added fields in `packages/access/host/src/AuthOptions.config.ts`; the OpenRouter service (`packages/drivers/openrouter`); the review's kinds before its sentences (`faults.ts`) | `@beep/locale`; the catalog kind; cases for reasons and Activity; the D1 columns; the four laws; `beep i18n fill`; `en-XA`; the language switch |
| `words-everywhere` (later, when `locale-foundations` is closed and has shown what one screen costs) | The Upload step | The same seams, and the ledgers the first goal leaves | Catalogs for every other screen, failure, email and download; `beep i18n coverage`, a generated ledger of present, stale and missing per surface (research 08, focus 3) |
| `ontology-in-spanish` (later, when `words-everywhere` has a glossary to check against, or sooner if Benjamin asks) | `Terms.es.ts` for the Party slice's terms, projected | `packages/kernel/src/Terms.vocab.ts`; the projector, whose Turtle writer already takes any language tag; the validator's label gates | The sidecar per language; the draft predicate; a generated labels file that fields with a term read (`decisions/2026-12-03-term-labels-in-a-sidecar-per-language.md`, `decisions/2026-12-03-a-draft-term-has-its-own-predicate.md`, `decisions/2026-12-03-fields-with-a-term-take-its-label.md`); a decision in the erp-ontology packet amending its decision 11 |
| `file-locale` (later, when a customer's files are written the Spanish way) | Decimal mark proposed once per file with counts | `CellReading.rules.ts`; the date question per column | Detection per file; Spanish headings and yes/no words as proposals |

## Deferred, each with its reason

- **A second language**: a catalog once the design holds; French for Quebec waits for a customer there
  ([research 07](research/07-locale-beyond-words.md)).
- **OpenAPI in Spanish**: extractable by identifier later without touching a schema.
- **A web editor for human translators**: once a translator exists ([research 05](research/05-translation-services.md)).
- **Search that ignores accents in D1**: once Spanish item names are common.
- **An organization's own vocabulary**: a layer above the shipped catalogs.
- **Reporting the three stale `SCHEMA.md` passages to Effect**: Benjamin's to send, if he wishes.
