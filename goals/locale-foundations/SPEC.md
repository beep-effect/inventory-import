---
type: Goal
title: "locale-foundations"
description: The parts of internationalization that get dearer every week (a locale package and its laws, codes on the wire and in D1, a language setting, a fill command, a pseudo-locale) and the Review step in Spanish as the proof.
status: done
from: explorations/i18n
---

# `locale-foundations`

Graduated from [the i18n exploration](../../explorations/i18n/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/i18n/BRIEF.md); the design is W of
[research 09](../../explorations/i18n/research/09-synthesis.md) as corrected by
[research 10](../../explorations/i18n/research/10-checked-claims.md). Begun on 2026-12-03, when Benjamin said to carry it through.

## Objective

A person whose language is Spanish imports the sample file and reads the Review step in Spanish: its words, its row
reasons, its numbers and the header of its left-out download. Nothing new that the app stores or sends is an English
sentence, and `bun run check` refuses a raw locale format or a hard-coded word in new code.

## Non-goals

The brief's No-gos: a translation fetched at run time or kept outside git; a language beside Spanish; translated
schema descriptions, OpenAPI text, docs, decision files or CLI output; rewriting rows already stored; reading a file by
the reader's language, or detecting a file's conventions; right-to-left work beyond the law that holds the line; the
ontology's labels; a hosted translation editor. The other screens, the coverage ledger, the ontology in Spanish and
the file's locale are the later goals of the brief's Map.

## Constraints

- Schema first, then the service contract, then the implementation, in every step.
- `@beep/locale` is made with `bun run beep create-package`, never by copying a sibling.
- `ReaderLocale` and `FileLocale` are required services; a pure rule takes `Formatters` as a plain argument and stays
  pure. The shared review is not made effectful.
- `Formatters` is built from the person's full tag: `es` and `es-MX` format money differently.
- Catalog text is MessageFormat 2; a date is formatted by `Formatters` before it enters a message.
- Rows already in D1 are never rewritten.
- Each law starts over a ledger of today's breaches that only shrinks.
- The General Translation key is read through the `op` shim for the one comparison and is never printed; no source
  snippets are sent.
- About eight pull requests. At twelve the agent stops and asks Benjamin.
- Benjamin kept the existing [item-editor number rules](../../decisions/2026-12-03-spanish-item-editor-keeps-current-number-input.md). A cost takes a decimal point, and a quantity takes whole digits.

## Acceptance

- [x] `@beep/locale` exists, made by the package command, with `LocaleTag`, `Entry`, `Catalog`, `Formatters`,
      `ReaderLocale`, `FileLocale` and `Words`; a catalog missing a case, or with one extra, fails `bun run check`
      (a type test shows both).
- [x] The size `messageformat` adds to the browser bundle is written in PLAN.md, from the app's build report
      (`bun run --cwd apps/inventory build:report`).
- [x] `bun run check` refuses a new `new Intl.*`, `toLocaleString` or locale literal outside `@beep/locale`, a new
      hand-written plural helper, a new `message` annotation and a new left-to-right-only class; each law's ledger is
      committed and a test shows the refusal.
- [x] A row's reason, a proposal and each failure the Review step can show cross the wire as a case with typed
      parameters; sending the server a bad row returns a case, not a sentence (a test at the API).
- [x] After an import on a fresh database, the new rows of `importOutcome.reason`, `importChange.how`, `basis` and
      Activity hold a case and its parameters; a row stored before this goal still reads as written, in English
      (a test with both kinds of row).
- [x] Each Confirm and download records the locale and the catalog's hash.
- [x] A person's language is stored on the user, the organization's default on the organization, and the order
      person, organization, `Accept-Language` is shown by a test of the middleware; the user menu has the switch and
      `html lang` follows it.
- [x] `bun run beep i18n fill --locale es` writes missing and stale entries, refuses an answer that does not parse,
      whose variables differ from the English or that misses a listed term, and marks each entry as made by the model
      and unreviewed; run twice, the second run writes nothing.
- [x] A report in the goal's `history/` sets our Spanish and General Translation's side by side for the Review
      step's rows, for Benjamin to read.
- [x] Seen on screen, from the sample file on a fresh database: the Review step with the language set to Spanish,
      and with `en-XA`; the pull request says what was read, and lists any English left on the step.
- [x] `docs/standards/` has the standard, `docs/laws.md` the laws' rows, and `bun run beep docs check` passes.

The [closing note](history/2026-12-03-close.md) links the acceptance checks and the remaining English seen on Review.

## Decisions

Benjamin settled both implementation questions from the plan. The [inventory model fills Spanish catalogs](../../decisions/2026-12-03-the-inventory-model-fills-spanish-catalogs.md), and the [item editor keeps the existing number format](../../decisions/2026-12-03-spanish-item-editor-keeps-current-number-input.md).

All in [the exploration's `decisions/`](../../explorations/i18n/decisions/), all answered;
`bun run beep decisions list explorations/i18n` prints them. The ones this goal builds on:

- [words are Effect Schema data](../../explorations/i18n/decisions/2026-12-03-words-are-schema-data.md)
- [catalogs are MessageFormat 2](../../explorations/i18n/decisions/2026-12-03-catalogs-are-messageformat-2.md)
- [the wire carries a code with parameters](../../explorations/i18n/decisions/2026-12-03-the-wire-carries-a-code-with-parameters.md)
- [stored text is a case worded at read](../../explorations/i18n/decisions/2026-12-03-stored-text-is-a-case-worded-at-read.md)
- [the locale is a required service and a plain value](../../explorations/i18n/decisions/2026-12-03-locale-is-a-required-service-and-a-plain-value.md)
- [the machinery is `@beep/locale`](../../explorations/i18n/decisions/2026-12-03-locale-machinery-is-beep-locale.md)
- [laws over ledgers that only shrink](../../explorations/i18n/decisions/2026-12-03-laws-over-ledgers-that-only-shrink.md)
- [right-to-left not now, the line held](../../explorations/i18n/decisions/2026-12-03-right-to-left-not-now-line-held.md)
- [person, then organization, then browser](../../explorations/i18n/decisions/2026-12-03-person-then-organization-then-browser.md)
- [a person's language is on the user](../../explorations/i18n/decisions/2026-12-03-a-persons-language-is-on-the-user.md)
- [Spanish is the first language](../../explorations/i18n/decisions/2026-12-03-spanish-is-the-first-language.md)
- [translations live in git](../../explorations/i18n/decisions/2026-12-03-translations-live-in-git.md)
- [our command fills Spanish, General Translation compared](../../explorations/i18n/decisions/2026-12-03-our-command-fills-spanish-gt-benchmarked.md)
- [every entry records how it was made](../../explorations/i18n/decisions/2026-12-03-every-entry-records-how-it-was-made.md)
- [the file's locale kept apart](../../explorations/i18n/decisions/2026-12-03-file-locale-kept-apart-read-as-today.md)
- [schema descriptions stay English](../../explorations/i18n/decisions/2026-12-03-schema-descriptions-stay-english.md)
- [docs and CLI stay English](../../explorations/i18n/decisions/2026-12-03-docs-and-cli-stay-english.md)
- [the first goal is the foundations and one screen](../../explorations/i18n/decisions/2026-12-03-first-goal-is-the-foundations-and-one-screen.md)
- [the appetite](../../explorations/i18n/decisions/2026-12-03-first-goal-appetite.md)
- [the brief matches](../../explorations/i18n/decisions/2026-12-03-the-i18n-brief-matches.md)
