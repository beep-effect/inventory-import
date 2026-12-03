---
type: Research
title: "Locale beyond words: numbers, dates, money, units, plurals, direction, and whose language it is"
description: "Reads the import's cell readers, proposals, CSV reader and download, stored text columns and Intl call sites, probes Intl in bun 1.4.4, node 22 and workerd 2026-11-29, and reports what locale means beyond string translation for this app, with the choices it leaves Benjamin."
from: explorations/i18n
---

# Locale beyond words

Translating strings is the smaller half of internationalizing an app whose job is to read spreadsheets. The larger
half is reading a German cost of "1.234,50", writing a count as "1 234" to a person in Montréal, choosing between
"1 row" and "2 rows" in Polish, laying a screen out right to left, and knowing whose language an email goes out in.
This report covers those parts. It reads the code in this worktree first, then the platform, then the product rules.

How it was checked: the repository files named below were read in this worktree. A short Intl probe ran in bun 1.4.4,
node v22.23.4, and the `workerd` binary the repository installs (`workerd 2026-11-29`, compatibility date
2026-11-01 as in `apps/inventory/wrangler.jsonc`). Web sources were read on 2026-12-03 unless a claim is marked
"Not verified", which means the claim comes from the source named but the page was not re-read this session.

## 1. Locale on input: what the file's own locale does to a cell

### What the code reads today, and where it is English or US-bound

| Reading | What it does today | Where it is bound to English or the US | File |
| --- | --- | --- | --- |
| Cost | Plain digits with a point and up to 4 decimals; anything else goes to the review | Point is the only decimal mark that reads silently; "$" is the only currency sign stripped | `packages/catalog/domain/src/Review/CellReading.rules.ts` (`readDecimal`, `readUnitCost`); `packages/catalog/contract/src/Item/values/UnitCost.value.ts` ("A cost in US dollars") |
| Cost with a comma | "35,82" is proposed as 35.82 (decimal comma), "1,250" as 1250 (thousands), "1,250" with one comma and no point is asked both ways | The proposal's evidence counts points in the file, so a file that is wholly decimal-comma still meets one question per shape, not one column decision | `packages/catalog/domain/src/Review/internal/proposals.ts` (`costProposal`, lines 217-268); `CellReading.rules.ts` (`thousandsComma`, `decimalComma`) |
| Count | Only `^\d{1,12}$`; "1,200" is proposed as 1200 since a count is whole | "1.200" (German thousands) and "1 200" (French, with U+202F) are not proposed at all | `CellReading.rules.ts` (`readCount`); `proposals.ts` (`countProposal`) |
| Date | ISO reads; "03/04/2026" has two readings and is asked; "4 Mar 2026" and "Jun 19, 2024" read one way | Month names are the English three-letter prefixes `jan`..`dec`; "4 mars 2026", "4. März 2026", "2026年3月4日" read as no date | `CellReading.rules.ts` (`monthNames`, `dateReadings`) |
| Two-digit year | Never proposed | Not locale-bound | `CellReading.rules.ts` (`twoDigitYear`); `packages/catalog/domain/src/Review/CellRules.rules.ts` (`dateForm`) |
| True or false | `true yes y 1 t` / `false no n 0 f` | English words only: "oui", "ja", "sí", "非" read as nothing | `CellReading.rules.ts` (`trueWords`, `falseWords`) |
| Unit of measure | `EA BX KG M L`, a case change proposed | The codes are English abbreviations; "Stk", "pza", "unidad", "個" are not matched | `packages/catalog/contract/src/Item/values/Uom.value.ts`; `CellRules.rules.ts` (`uom`) |
| Category | Lower-cased, hyphened, plural "s" dropped | The plural rule is English ("Finished Goods" to "finished-good") | `CellReading.rules.ts` (`categoryKey`, `categoryStem`) |
| Total row | `^(grand\s+)?totals?:?$` | English words; "Gesamt", "Total général", "合計" are not seen as a total row | `CellRules.rules.ts` (`isTotalCell`, line 84) |
| Sentences about a cell | Built with template literals and `Intl.NumberFormat("en-US")` | Every `bad(...)` and `basis` is English prose with numbers formatted en-US | `CellReading.rules.ts` (`wholeNumber`, `readDimensions`, `readVendors`); `proposals.ts` |
| CSV encoding | UTF-8, or Windows-1252 when the bytes are not valid UTF-8, with a Note asking to check accents | Shift-JIS, GB18030, Windows-1251/1250, ISO-8859-x and UTF-16 are not candidates | `packages/catalog/domain/src/Reading/values/CsvFormat.value.ts` (`CatalogCsvEncoding = ["utf-8","windows-1252"]`); `packages/catalog/web/src/Reading/Csv.rules.ts` lines 70-98 |
| CSV delimiter | `,` `;` tab `|` detected | Not English-bound: the semicolon that Excel writes in decimal-comma locales is already read | `packages/catalog/domain/src/Reading/SheetLayout.rules.ts` (line 594); `packages/catalog/domain/src/Reading/values/NoteKind.value.ts` |
| .xlsx numbers | Read from the stored value, a cell that shows "$3.65" but stores 3.6549 is held | Mostly locale-free, since .xlsx stores numbers and dates as numbers; the shown format is what the person saw | `CellRules.rules.ts` (line 94); `packages/catalog/domain/src/Reading/SheetLayout.rules.ts` (`plainNumber`, line 77, en-US without grouping) |

The good news in this table is structural. The readers never decode a localized value silently: anything that is not
ISO, plain digits or a listed code already falls through to a proposal or a question. So a German file does not
corrupt data today; it produces many questions. The cost of a locale-blind reader here is effort for the person, not
wrong records.

### The shapes a foreign file brings

| Shape | Examples | Source |
| --- | --- | --- |
| Decimal and group separators | de-DE "1.234,5"; fr-CA "1 234,5" with U+202F narrow no-break space as the group; de-CH "1’234.5"; en-IN "1,23,456" | Probe output below; CLDR number symbols, [TR35 Part 3 Numbers](https://www.unicode.org/reports/tr35/tr35-numbers.html) (Not verified this session) |
| Currency placement | de-DE "1.234,50 €" (after, with a space); fr-CA "1 234,50 $"; en-US "$1,234.50" | Probe output below |
| Non-Latin digits | ar-EG "١٬٢٣٤٫٥" (Arabic-Indic digits, Arabic group and decimal marks U+066C, U+066B) | Probe output below |
| Full-width forms | "１２３" (U+FF11..), "，" from Japanese and Chinese input methods; NFKC maps them to ASCII | [UAX #15 Normalization Forms](https://www.unicode.org/reports/tr15/) (Not verified this session) |
| Dates | day-month-year (most of the world), month-day-year (US), year-month-day (CJK, ISO); "4. März 2026"; "2026年3月4日" | [TR35 Part 4 Dates](https://www.unicode.org/reports/tr35/tr35-dates.html) (Not verified this session) |
| Units | "Stk" (Stück), "pza"/"pz", "unid.", "個", "шт" for "each"; "kg" is shared | No single standard list found; UN/ECE Recommendation 20 codes (`C62` for "one", `KGM`, `LTR`, `MTR`) are language-neutral (Not verified this session) |

### Excel's CSV is locale-dependent

Excel takes the CSV delimiter from the Windows list separator, which regional settings set; in European locales the
comma is the decimal symbol and the list separator is a semicolon
([Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/11242502);
[Tech Community](https://techcommunity.microsoft.com/discussions/excelgeneral/regional-csv-issue/4415982)). These are
community and Q&A answers, not a Microsoft support article; the official page was not found. "CSV UTF-8 (Comma
delimited)" writes a UTF-8 BOM
([Tech Community](https://techcommunity.microsoft.com/discussions/excelgeneral/save-as-csv-file/4330118)); the plain
"CSV (Comma delimited)" writes the system ANSI code page, which is Windows-1252 in Western Europe and the Americas and
Shift-JIS (code page 932) on Japanese Windows (Not verified this session). The repository's reader already names
Windows-1252 as "the encoding Excel uses for 'CSV (Comma delimited)'" (`packages/catalog/web/src/Reading/Csv.rules.ts`,
line 98): that holds only for Western Windows.

`TextDecoder` in browsers and in workerd supports the WHATWG encodings, which include Shift_JIS, EUC-KR, GB18030,
Big5 and windows-125x ([WHATWG Encoding](https://encoding.spec.whatwg.org/#names-and-labels), Not verified this
session). Detecting which one a file is in is a guess; the app's own rule makes that guess a proposal.

### Extending "the person decides; one decision where one settles a column" to a file locale

The repository's rule is that one reading that explains a whole column is proposed once with counts as evidence
(`CLAUDE.md`, "One decision where one settles a column"). A file's locale is the same kind of reading one level up: it
explains several columns at once (cost, counts, dates, maybe the booleans and the total row). A natural extension:

1. **Detect a file reading, do not assume it from the person's UI locale.** A person working in English may load a
   file a German supplier exported. The evidence is the file's own: which cells parse under "comma decimal, point
   group" versus "point decimal, comma group"; how many numeric dates have a first part over 12 (forcing day first);
   whether month words match a locale's CLDR month names; the delimiter (`;` hints at a decimal-comma locale); the
   encoding.
2. **Propose it once, with counts.** "This file writes numbers the German way: 1.234,50. 412 of 418 costs read that
   way; 6 read either way (list). Read the file as German numbers?" The 6 ambiguous ones (for example "1.250", which is
   1250 or 1.25) are settled by the file reading once chosen, and listed for a look as the rule demands for rows the
   proposal does not explain.
3. **Keep the file reading separate from the UI locale and from the organization's default.** The UI locale says how
   the app talks back; the file reading says how this file wrote its cells. An organization default ("our suppliers
   are German") can preselect nothing (the rule forbids preselection where two readings exist), but it can be the
   suggestion said in words.
4. **Record it with the import**, so the review, the Confirm and a re-import of the same file read cells the same way.

CLDR already holds what the parser needs per locale: the decimal and group symbols, the native digits, month and
weekday names in several widths, and the date patterns ([TR35](https://www.unicode.org/reports/tr35/)). In
JavaScript, `Intl.NumberFormat(locale).formatToParts()` exposes the decimal and group symbols, and
`Intl.DateTimeFormat(locale, { month: "long" | "short" })` yields the month names, so a parser can be built from Intl
without bundling CLDR (probe below: de-DE gives `group:"."`, `decimal:","`). There is no `Intl` parse API; parsing is
the app's own code (Not verified this session: no TC39 parse proposal was checked).

## 2. Locale on output

### What the platform has

| API | Use here | Support | Source |
| --- | --- | --- | --- |
| `Intl.NumberFormat` | Counts, costs with `style: "currency"`, units with `style: "unit"`, percent | All three runtimes | Probe; [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat) |
| `Intl.DateTimeFormat` | Activity times, import dates | All three | Probe; MDN |
| `Intl.PluralRules` | "1 row" versus "5 rows"; Polish one/few/many/other | All three | Probe; [CLDR plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html) |
| `Intl.ListFormat` | "SKU, Name and Cost are missing" | All three | Probe (es: "a, b y c") |
| `Intl.RelativeTimeFormat` | "imported 3 hours ago" | All three (Not probed) | [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/RelativeTimeFormat) |
| `Intl.Collator` | Sorting names and SKUs in the person's order; search that ignores case and accents | All three; Swedish "azäö" ordered in all three | Probe |
| `Intl.Segmenter` | Cutting a long value at a grapheme, not a UTF-16 unit | All three; already used in the tooling | `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts` line 34 |
| `Intl.DisplayNames` | A language picker that names each language in the reader's language | All three (fr: "allemand") | Probe |
| `Intl.DurationFormat` | "2 min 5 s" for a long import | bun 1.4.4 and workerd: yes; node 22: no. Baseline "Newly available" since March 2025 | Probe; [web.dev](https://web.dev/blog/intl-durationformat-baseline) |
| `Temporal` | Plain dates (an item's received-on day has no time zone) | bun 1.4.4: yes; node 22: no; workerd 2026-11-29 at compat date 2026-11-01: no. MDN: "Limited availability", not Baseline | Probe; [MDN Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) |

### The probe

The same script ran in each runtime (`intl-probe.js` in the session scratchpad, not committed):

| Check | bun 1.4.4 | node v22.23.4 | workerd 2026-11-29 |
| --- | --- | --- | --- |
| de-DE EUR 1234.5 | `1.234,50 €` | same | same |
| fr-CA CAD 1234.5 | `1 234,50 $` | same | same |
| ar-EG 1234.5 | `١٬٢٣٤٫٥` | same | same |
| `Intl.DateTimeFormat("is")` resolves to | `is` | `is` | **`en-US`** |
| Polish plural of 1, 2, 5, 22, 25 | one, few, many, few, many | same | same |
| `Intl.DurationFormat` | function | undefined | function |
| `Temporal` | object | undefined | undefined |

### Workers carry a pruned ICU

workerd builds V8 with Chromium's ICU. A November 2026 V8 update in workerd says "ICU stays at 78.2 with tzdb 2026f
and a pruned data bundle" ([workerd PR #8900](https://github.com/cloudflare/workerd/pull/8900), merged 2026-11-26).
An open issue reports that Chromium's filtered data drops many languages, Icelandic among them, and that `Collator` is
the part userland cannot fix ([workerd issue #64](https://github.com/cloudflare/workerd/issues/64)). The probe
confirms it for Icelandic: workerd resolves `is` to `en-US` with no error. The exact list of locales workerd carries
was not found: Not verified. Cloudflare's local development docs say workerd runs with `TZ=UTC`, matching production
([Cloudflare docs](https://developers.cloudflare.com/workers/local-development/)).

Consequences for this app:

- Anything formatted on the server (an email, a CSV download made by the Worker, a stored sentence) may silently fall
  back to en-US for a locale outside Chromium's set. Formatting in the browser uses the browser's ICU, which for
  Chrome is the same pruned set, and for Firefox and Safari is fuller (Not verified).
- A shipped locale list should be checked against workerd with `Intl.*.supportedLocalesOf` in a test that runs in
  workerd (the repository has a stack that runs workerd; the test is not written).
- Tests in bun see full ICU, so a test can pass in bun for a locale the Worker cannot format. Determinism needs the
  test to run where the code runs, or to pin locales both support.

### Hard-coded en-US today

`Intl.NumberFormat("en-US")` or `toLocaleString("en-US")` appears in at least these production files:
`packages/catalog/domain/src/Review/CellReading.rules.ts:207`, `packages/catalog/domain/src/Reading/SheetLayout.rules.ts:77`,
`packages/catalog/web/src/ReviewStep.screen.tsx:118`, `packages/catalog/web/src/PastImports.screen.tsx:34`,
`packages/catalog/web/src/ItemEdit.form.ts:37`, `packages/catalog/web/src/internal/WhyFlagged.tsx:65`,
`packages/review/src/Region/ReviewRegion.component.tsx:120`, `packages/review/src/Region/WorkList.component.tsx:26`,
`packages/review/src/Row/EditForm.component.tsx:59`, `packages/foundation/ui-system/ui/src/components/data-table/format.ts:20`,
`apps/inventory/src/web/pages/gallery/JobsReview.screen.tsx:53`. Others pass `undefined` (the runtime's default
locale): `packages/catalog/web/src/UploadStep.screen.tsx:82`, `packages/catalog/web/src/ItemsPage.screen.tsx:120`,
`packages/catalog/web/src/internal/format.tsx:45`, `packages/foundation/ui-system/ui/src/Dates.rules.ts:11-41`, and
several `toLocaleString()` calls in the data table and grid. So the app is already mixed: some numbers follow the
browser and some are pinned, which means a person in Germany sees "1.234" in one table and "1,234" in the next.
`SheetLayout.rules.ts:77` is a different case: it turns a stored .xlsx number into plain digits for the reader, and
must stay locale-free (it should not move to the person's locale).

### A formatter service in Effect terms

Constructing an `Intl.*` object is costly relative to calling `format`; MDN advises reusing one object for many
values (Not verified this session). The repository already caches number formats by options in
`packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts` (lines 207-222, a `WeakMap` keyed by
the options object). A shape that fits the repository's schema then service then implementation order:

- **Schema**: a `Locale` value (a BCP 47 tag, validated with `Intl.getCanonicalLocales`), a `FormatStyle` per kind
  (count, cost with currency, date, date and time, duration, list), and a `TimeZone` (an IANA name).
- **Service**: a `Formatting` `Context.Service` whose methods take values, not options: `count(n)`,
  `money(amount, currency)`, `day(isoDate)`, `moment(instant)`, `list(parts, "and")`, `plural(n, forms)`. Its layer is
  made per request (server) or per session (browser) from the negotiated locale and time zone, and caches its
  `Intl.*` instances inside, keyed by kind (a `MutableHashMap`, per the repository's rule against `Map`).
- **Test layer**: a fixed locale and time zone, so a snapshot does not depend on the machine.

Money is the one place where the type matters: the repository stores cost as a decimal string read from digits
(`UnitCost.value.ts`), and `Intl.NumberFormat.format` accepts a decimal string without passing through a float in
engines that implement Intl.NumberFormat v3 (Not verified this session; the probe passed numbers).

### Downloads: which locale does a CSV for Excel use?

The left-out rows download is written as `text/csv;charset=utf-8` with no BOM
(`packages/foundation/ui-system/ui/src/SaveFile.browser.ts`, line 28). Excel on Windows opens a UTF-8 CSV without a
BOM in the ANSI code page, so accented names show as mojibake; with a BOM it reads UTF-8 (Not verified this session;
widely reported, and consistent with Excel writing a BOM itself for "CSV UTF-8"). In a semicolon locale Excel also
splits on `;`, so a comma file opens as one column (sources in section 1). The options are a UTF-8 BOM with commas
and point decimals (machine-readable, wrong-looking in Germany), a file in the person's locale (semicolons and
decimal commas: opens right in their Excel, harder to re-import elsewhere), a `sep=;` first line (an Excel-only hint;
Not verified), or an .xlsx download, which carries numbers as numbers and has no delimiter or encoding question. The
repository already has an .xlsx library (`@beep/xlsx`, used in `packages/catalog/web/src/Reading/Xlsx.rules.ts`);
whether it writes as well as reads was not checked.

## 3. Plurals and grammar

CLDR defines six plural categories, `zero one two few many other`; English uses two, Polish and Russian four, Arabic
all six ([CLDR plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html), Not
verified this session; the probe confirms Polish one/few/many). The repository's own `plural(n, "row says", "rows
say")` (`packages/catalog/domain/src/Review/internal/proposals.ts`, line 211) takes exactly two forms, which is the
English assumption. ICU MessageFormat expresses plural and select inside a message so a translator can reorder the
sentence: `{count, plural, one {# row} other {# rows}}`, `{gender, select, female {...} other {...}}`
([ICU User Guide, Formatting Messages](https://unicode-org.github.io/icu/userguide/format_parse/messages/), Not
verified this session). MessageFormat 2 is the successor syntax, final in CLDR 46 (Not verified this session).

Why concatenation breaks, with this repository's own sentences:

| Pattern in the code | Why it fails in another language | Example |
| --- | --- | --- |
| A sentence built from fragments | Word order differs; the fragments cannot be reordered by a translator | `` `Dimensions has no ${A.join(missing, " and no ")}.` `` (`CellReading.rules.ts`, line 273) |
| A field name spliced into a sentence | Case, gender and article change with the noun in German, Russian, French | `` `${place} (${named(name)}) has no unit cost.` `` (`CellReading.rules.ts`, line 304) |
| Two-form plural helper | Polish, Russian and Arabic need more forms | `plural(n, "row says", "rows say")` (`proposals.ts`, line 211) |
| A number formatted before the sentence | The number's format and the sentence's language can disagree | `` ` (${wholeNumber.format(value.length)} characters)` `` (`CellReading.rules.ts`, line 224) |
| Hand-made list joining | "and" and the comma rule vary; Spanish uses "y" with no serial comma | `A.join(missing, " and no ")` (`CellReading.rules.ts`, line 273) |
| Curly quotes hard-coded | German uses „…", French « … » | `compared` (`CellReading.rules.ts`, line 248) |

Laws a check could enforce (the repository's `bun run check` already refuses raw buttons and hex colours, per
`CLAUDE.md`, "UI, in short"): no template literal with an interpolation in a message that reaches a person; no `+`
between strings in such a message; no `plural(n, a, b)` with two English forms; no `Intl.*("en-US")` outside a
named formatter; no quote characters in code, only a formatter for "a value said back". Which of these is
mechanically checkable was not tested.

## 4. Direction and layout

- **RTL.** Tailwind has logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`) and `rtl:`/`ltr:`
  variants ([Tailwind docs, padding](https://tailwindcss.com/docs/padding), Not verified this session). A rough count
  in `.tsx` files here finds about 120 physical margin, padding and inset classes (`ml-`, `pl-`, `left-`, ...) against
  14 logical ones (a `rg` count across `packages` and `apps`, which overcounts generated components and was not
  read file by file). The UI kit is built on `@base-ui/react` (`packages/foundation/ui-system/ui/package.json`); one
  component, the tour, already uses Radix's `Direction` primitive
  (`packages/foundation/ui-system/ui/src/components/tour.tsx`, line 49). Base UI documents a `DirectionProvider`
  ([Base UI](https://base-ui.com/react/utils/direction-provider), Not verified this session) and Radix a
  `DirectionProvider` ([Radix](https://www.radix-ui.com/primitives/docs/utilities/direction-provider), Not verified
  this session); both only tell components the direction: the `dir` attribute on `<html>` still has to be set.
  `apps/inventory/index.html` sets `lang="en"` and no `dir`.
- **Text expansion.** German and French text runs longer than English; IBM's guideline (around 30 percent for medium
  strings, more for short ones) is the commonly cited source (Not verified this session). Dense tables with fixed
  column widths and one-word buttons are where it breaks first.
- **CJK.** Chinese and Japanese break lines between most characters without spaces; CSS `word-break: keep-all` and
  `line-break: strict` change that, and Japanese has kinsoku rules for punctuation
  ([W3C JLREQ](https://www.w3.org/TR/jlreq/), Not verified this session). Fonts need CJK coverage or a system
  fallback.
- **Tabular numerals.** `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) is used in 22 `.tsx` files
  here (`rg` count). It applies to Arabic-Indic digits only if the font has tabular forms for them (Not verified).
- **Bidi and data.** A Hebrew item name beside a SKU in a table cell can reorder visually; wrapping user values in
  `<bdi>` or `dir="auto"` isolates them ([W3C i18n, inline markup and bidi](https://www.w3.org/International/articles/inline-bidi-markup/),
  Not verified this session).

## 5. Whose language

### Negotiation order

A common order, and the one the sources support: the person's stored preference, then the organization's default,
then the browser's `Accept-Language`, then the product default. Matching a requested tag to an available one uses
RFC 4647 lookup, which truncates `es-MX` to `es` before falling back
([RFC 4647, section 3.4](https://www.rfc-editor.org/rfc/rfc4647#section-3.4), Not verified this session). CLDR adds
parent locales that RFC truncation does not know, for example `es-MX` to `es-419` to `es`, and `en-GB` to `en-001`
([TR35 parentLocales](https://www.unicode.org/reports/tr35/#Parent_Locales), Not verified this session).
`Intl.*.supportedLocalesOf` and `resolvedOptions().locale` give the runtime's own answer, which on workerd can be
`en-US` for a locale it lacks (probe above).

### Where it is stored

- **Signed in.** Better Auth lets a schema add fields to `user` with `additionalFields`
  ([Better Auth database docs](https://www.better-auth.com/docs/concepts/database#extending-core-schema), Not verified
  this session). The repository already adds a field to `member` this way
  (`packages/access/host/src/AuthOptions.config.ts`, line 378). A language is the person's, not their membership's, so
  `user` fits; a per-organization default fits `organization`.
- **Signed out** (sign-in, invitation acceptance): a cookie set when the person picks a language, else
  `Accept-Language`. An invitation can carry the inviter's choice of the invitee's language.
- **Time zone is separate from locale.** A person reading en-GB may sit in Singapore. `Intl.DateTimeFormat` takes
  `timeZone` independently; the Worker runs in UTC (Cloudflare docs above), so server-formatted times need the
  person's IANA zone stored or sent. `packages/foundation/ui-system/ui/src/Dates.rules.ts` formats with the browser's
  zone today.

### Messages to another person

An email or notification goes out in the recipient's language, not the sender's: an admin in Montréal inviting a
colleague in Lyon. This needs the recipient's preference at send time, which a not-yet-registered invitee does not
have (fall back to the organization default or the inviter's pick).

### Stored text: code and parameters, or frozen sentences

The database stores sentences today:

| Table and column | What it holds | File |
| --- | --- | --- |
| `activity.detail` | The Activity entry's text | `apps/inventory/migrations/20261118191225_0001_init/migration.sql`, line 92 |
| `importOutcome.reason` | Why a row was not imported | same file, line 367; again in `20261201022556_0014_import_batch_rows/migration.sql`, line 56 |
| a proposal's `basis` | Why the app proposes a fix | same `0001_init` file, lines 216 and 391; `packages/catalog/domain/src/Review/values/Proposal.value.ts` line 27 |

A stored English sentence cannot be shown in French later. The alternative stores a message code and its parameters
(`{ code: "cost.decimalComma", value: "35,82", pointCosts: 6, filled: 418 }`) and renders at read time in the
reader's locale. Two readers of one Activity log then see it each in their own language. The cost: a schema per
message, a migration of stored rows (or keeping old rows frozen with their language recorded), and the CSV of
left-out reasons rendered at download time. A third option stores both: code plus parameters for rendering, and the
sentence as written for audit, since what a person was shown at the time is itself a record. Text a person typed
(an item name, a comment) is never translated and stays as written; at most its language is recorded.

### Search and per-tenant vocabulary

Search that matches "Mueller" and "Müller", or "cafe" and "café", needs accent-insensitive matching:
`Intl.Collator(locale, { sensitivity: "base" })` in memory (already used in
`packages/review/src/Region/ReviewRegion.runtime.ts`, line 321), and in D1 a normalized search column, since SQLite's
`LIKE` folds only ASCII case (Not verified this session). Search across languages (a French person finding an item
named in English) is translation, not collation, and out of this report's scope. Per-tenant vocabulary (an
organization that calls an item an "article", or names its own units) is a layer above the shipped messages: a
tenant override table consulted before the shipped catalogue.

## 6. Legal and market

- **Quebec.** The Charter of the French Language, as amended by Law 14 (Bill 96), puts in force on 1 June 2025 new
  rules on product inscriptions; software may be offered only in another language when no French version exists
  anywhere, and once a French version exists a non-French one may be sold in Québec only if a functionally equivalent
  French version is available; products made before that date may be sold until 1 June 2027
  ([DLA Piper, June 2025](https://www.dlapiper.com/en/insights/publications/2025/06/quebecs-language-laws-changed-this-week);
  [McCarthy Tétrault](https://www.mccarthy.ca/en/insights/blogs/consumer-markets-perspectives/french-language-requirements-bill-96-and-june-1-2025-common-misconceptions)).
  These are law-firm summaries, not the regulation text. Employers in Québec must also make work tools, software
  included, available in French (McCarthy employer note,
  [link](https://www.mccarthy.ca/en/insights/blogs/canadian-employer-advisor/employer-obligations-under-charter-french-language-coming-force-june-1-2025),
  Not verified in detail). A Québec customer can therefore require French (fr-CA) of a tool its staff must use.
  Not legal advice.
- **EU.** No EU-wide rule requiring B2B software in the buyer's language was found in this session: Not verified.
  Member-state rules exist (France's Toubon law for documents given to employees, Not verified). The European
  Accessibility Act applies from 28 June 2025 to listed consumer products and services, which a B2B inventory tool
  likely is not (Not verified).
- **Which locales first.** No primary source for "which locales a US B2B tool ships first" was found; that is an
  industry habit, not a fact this report can cite. What this report can say: fr-CA is the one with a legal driver for
  a North American seller; es-MX and es-US serve US warehouses and Mexican suppliers; the input side (decimal comma,
  day-first dates) matters for European and Latin American suppliers' files even with an English UI.
- **Accessibility.** WCAG 2.2 Success Criterion 3.1.1 Language of Page (level A) requires the page's default human
  language to be programmatically determinable (`<html lang>`), and 3.1.2 Language of Parts (level AA) requires the
  same for passages in another language ([WCAG 2.2](https://www.w3.org/TR/WCAG22/#language-of-page), Not verified this
  session). The app sets `lang="en"` statically (`apps/inventory/index.html`, line 2); once the UI language changes,
  `lang` must follow it, and a cell value known to be in another language (a German item name in an English screen)
  would carry its own `lang` only if the import records it.

## 7. Testing

- **Pseudo-locales.** Android ships `en-XA` (accented, lengthened English, bracketed) and `ar-XB` (mirrored, RTL
  English) ([Android developers, pseudolocales](https://developer.android.com/guide/topics/resources/pseudolocales),
  Not verified this session). The same two, generated from the source catalogue at build time, find a hard-coded
  string (it stays plain), a truncation (the lengthened text overflows) and a physical CSS property (the mirrored
  layout breaks). They are private-use tags (BCP 47 reserves `XA`..`XZ` region subtags for private use, Not verified)
  so `Intl` formats them as their base language.
- **A test locale.** One real second locale with different number, date and plural rules than English (de-DE or
  pl-PL covers comma decimals, day-first dates and, for Polish, four plural forms) makes the format paths visible.
- **Determinism.** Pin locale and time zone in the formatter's test layer; never let a test read the machine's
  default. Run format snapshots in workerd as well as bun when server-side formatting matters, given the ICU
  difference shown above. Snapshots of formatted output must expect U+202F and U+00A0 in French and other locales, not
  a plain space (probe: fr-CA output).
- **Input side.** Property tests for the file-reading parsers: for a locale L and a value v, format v with
  `Intl.NumberFormat(L)` and assert the parser under file reading L gives v back. The repository already draws costs
  for tests from parts (`UnitCost.value.ts`, `CostParts`), which fits this.

## What this leaves for Benjamin to decide

1. **Does a file's locale become a reading the person settles once per file?**
   - (a) Yes: detect a file reading (decimal mark, date order, month-name language, encoding) with counts, propose it
     once, record it with the import. Recommended: it is the repository's own "one decision where one settles a
     column" rule applied one level up, and it turns hundreds of per-cell questions from a German file into one.
   - (b) Per column only, as today, with locale-aware proposals.
   - (c) Assume the file's locale from the person's UI locale.
2. **Where is text formatted, and in which locale, for the server's output (emails, CSV downloads, stored text)?**
   - (a) Render at read time in the browser from codes and parameters; the server formats only for emails, checked
     against workerd's locale list. Recommended: the browser has the person's locale, and Chrome's set is at least
     workerd's.
   - (b) Format on the server and accept workerd's pruned ICU, with a test that asserts each shipped locale resolves.
   - (c) Ship a full ICU data or a formatting library in the Worker (cost: size and startup; not measured).
3. **Stored sentences (`activity.detail`, `importOutcome.reason`, proposal `basis`): what becomes of them?**
   - (a) Store a code and parameters, render at read time; keep the as-written sentence alongside for audit.
     Recommended: readers in two languages see one log, and the audit record of what was shown survives.
   - (b) Code and parameters only, migrate old rows.
   - (c) Keep frozen sentences, record the language they were written in.
4. **What does the left-out rows download look like for a person outside the US?**
   - (a) .xlsx, so numbers, dates and text travel without delimiter or encoding questions; CSV stays with a UTF-8 BOM
     for machines. Recommended, if `@beep/xlsx` can write; not checked.
   - (b) CSV in the person's locale (semicolons, decimal commas).
   - (c) CSV with UTF-8 BOM, commas and points for everyone.
5. **Where does a person's language live, and in what order is it chosen?**
   - (a) A `language` field on Better Auth's `user`, an organization default, then `Accept-Language`, then English;
     a cookie for signed-out screens; time zone stored separately. Recommended: it follows the person across
     organizations and keeps the order explicit.
   - (b) On `member`, so one person can work in French for one organization and English for another.
   - (c) Browser only, nothing stored (emails then cannot follow the recipient).
6. **Which locales first?**
   - (a) en plus fr-CA, with de-DE (or pl-PL) as the internal test locale and en-XA/ar-XB pseudo-locales in CI.
     Recommended: fr-CA has the only legal driver found; the test locale and pseudo-locales find the bugs before a
     paying locale exists.
   - (b) en plus es (es-MX or es-419) first, for US warehouses and Mexican suppliers.
   - (c) Wait for a customer to ask; build only the plumbing and pseudo-locales now.
7. **Is right-to-left in scope now?**
   - (a) Not now, but a law that refuses new physical CSS utilities, so it stays cheap later. Recommended: about 120
     physical classes today is a small debt; the law stops it growing.
   - (b) Yes, with ar-XB in CI from the start.
   - (c) No, and no law.
8. **Which sentence-building patterns become laws in `bun run check`?**
   - (a) Refuse interpolated template literals and string `+` in person-facing messages, `Intl.*("en-US")` outside the
     formatter, and two-form plural helpers. Recommended: each is the cause of a known translation failure, and the
     repository already enforces UI rules this way.
   - (b) Only the `Intl.*("en-US")` law now.
   - (c) No laws; review by hand.
