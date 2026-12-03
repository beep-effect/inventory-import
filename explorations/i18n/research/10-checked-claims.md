---
type: Research
title: "Internationalization: the synthesis's load-bearing claims, checked"
description: "Checks the claims that report 09's recommendation and decision options rest on against the Effect source, this repository, workerd, npm packages and vendor documentation, names the wrong ones with what is true instead and the options they change, and lists what the reports left out."
from: explorations/i18n
---

# The synthesis's load-bearing claims, checked

Checked on 2026-12-03. Effect: `~/YeeBois/references/effect/effect` at `07c9262e7` (`packages/effect` 4.2.0), paths
below relative to `packages/effect/`. Repository: this worktree at `942b3b18a`. Web: npm registry, the Paraglide 3.2.2
package tarball and `main` changelog, General Translation's `llms-full.txt` (45,806 lines) and its `.md` pages,
`FOLIO.owl` from `main` (18,335,854 bytes), the LDML MessageFormat text (tr35-79), the `messageformat` 4.1.0 tarball and
Better Auth's database page. One probe was run: a throwaway Worker on the repository's own `workerd 2026-11-29` binary,
compatibility date 2026-11-01, kept in the scratchpad and never committed.

## The claims

| # | Claim | Where it is made | Verdict | Source checked |
| --- | --- | --- | --- | --- |
| 1 | A custom formatter hook overrides `message` and `messageMissingKey` annotations; `SCHEMA.md` says the opposite | 09 §1 "only one report"; 02 §1 | Confirmed | `findMessage` is called only from `defaultLeafHook` and `defaultCheckHook` (`src/SchemaIssue.ts:1185`, `:1252`, `:1461-1478`); the walker calls the given hook (`:1332-1375`); `SCHEMA.md:6655` says the annotation takes precedence |
| 2 | A function passed as `message` is ignored | 09 §1; 02 §1 | Confirmed | All three typed `string \| undefined` (`src/Schema.ts:18834`, `:18857`, `:18861`, `:19023`); `typeof message === "string"` in `findMessage`; `SCHEMA.md:6772` still says functions work |
| 3 | `meta._tag` is gone; checks carry `representation: { id: "effect/schema/<name>", payload }` | 09 §1, Design W; 02 §1 | Confirmed | `isMinLength` at `src/Schema.ts:8494-8497`; `RepresentationAnnotation` in `src/SchemaRepresentation.ts`; no `meta` in `Schema.ts` or `SchemaAST.ts`; `SCHEMA.md:6743` still switches on `meta._tag` |
| 4 | A hook does not see the path; the wire type carries finished words only; `SchemaError.message` and `ProblemDetails` take no hooks; `layerSchemaErrorTransform` can replace the HttpApi side | 09 §1, decision 2 | Confirmed | `toDefaultIssues` adds `path` around the hook's return (`src/SchemaIssue.ts:1341-1375`); `StandardSchemaV1FailureResult` is `{ message, path? }` (`src/Schema.ts:10515-10540`); `SchemaError.message` uses `defaultFormatter` (`:1232`); `ProblemDetails` builds one module-level formatter with no hooks (`src/http-api/HttpApiMiddleware.ts:558`); `layerSchemaErrorTransform` at `:494` |
| 5 | Effect has no locale service | 09 agreement 3 | Confirmed | No `Locale` service in `src`; `effect/ui`'s kit components (`Calendar`, `Menu`, `Autocomplete`) take a plain `locale` prop each |
| 6 | Whether Paraglide 3.x message functions take a per-call locale is not verified, and is Design P's load-bearing risk, settled by a one-day spike | 09 Design P, decisions 6(b) and 8(c), "What would change it"; 04 | **Wrong** | The 3.2.2 compiler emits `experimentalStaticLocale ?? options.locale ?? getLocale()` in every message function (`dist/compiler/compile-bundle.js:343-344` in the npm tarball) |
| 7 | Paraglide's unreleased 3.3.0 relicenses under "copyright General Translation, Inc." and `init` offers GT | 09 disagreement 1; 04 | Confirmed (unreleased) | `CHANGELOG.md` on `main`: 3.3.0 entries `bdb4f36` and `2447045` (`inlang machine translate --provider gt`); npm `latest` is still 3.2.2, MIT |
| 8 | GT auto-approves by default, and the G pipeline and decision 7(b) turn "Auto approve translations" off | 09 §1, Design G, decision 7(b); 03 | **Wrong** in part | The default is confirmed, but the same page says "Translation approval requires an Enterprise plan", for approving and for changing review settings (`docs/platform/dashboard/guides/reviewing-translations.md`, lines 21, 24, 60) |
| 9 | GT documents no Workers support; `gt-i18n` has no user documentation | 09 §1, Design G; 03 | Confirmed | No "Cloudflare", "Workers" or "workerd" in `llms-full.txt`, and no `gt-i18n` page |
| 10 | GT fits the Vite SPA through `initializeGTSPA()` | 09 Design G; 03 | Confirmed | `llms-full.txt` lines 220, 3961, 13904. That a locale switch reloads the page was not re-read: not confirmed |
| 11 | GT pricing: Starter $0, 5M credits ($5) every rolling 30 days, $0.50 per 1,000 input tokens, plus $0.20 per 1,000 for each 1,000 context tokens | 09 Design G; 03 | Confirmed | `pricing.md`, `pricing/usage.md`, `managing-billing.md` line 21. That page adds that a payment method switches the organization to usage-based billing |
| 12 | GT can be the engine on W's catalogs: "nothing else in W changes", and a one-off benchmark on "the same rows" | 09 §4, decision 7 | Not confirmed; the docs point the other way | GT's CLI keeps message syntax only for `next-intl`, and for `i18next` with `i18next-icu`: "Other libraries are translated as plain strings, so custom syntax may be less accurate" (`llms-full.txt` line 16839). No page mentions MessageFormat 2. W's catalogs are MF2 text in `.ts` files |
| 13 | MF2 made only `:string`, `:number` and `:integer` stable, so dates and money are formatted outside the message until their functions are confirmed stable | 09 Design W, third risk; 04 | **Wrong** (out of date) | `messageformat` 4.1.0 (LDML 48.2) ships `currency`, `integer`, `number`, `offset`, `percent` and `string` as `DefaultFunctions`, with only `date`, `datetime`, `time` and `unit` as `DraftFunctions` (`lib/functions/index.js`). The current LDML text (CLDR 49, tr35-79, 2026-10-21) marks only `:unit` Draft |
| 14 | `messageformat` 4 has no runtime dependencies and follows LDML 48.2 | 09 decision 6(a); 04 | Confirmed | npm 4.1.0 lists no `dependencies`, README line 7; its licence is Apache-2.0 |
| 15 | workerd carries a pruned ICU: Icelandic falls back to `en-US`; whether it carries `es` and `es-MX` is not verified | 09 §1, Design W pipeline step 6; 07 | Confirmed, and the gap is now closed | Probe: `is` resolves to `en-US`; `es` and `es-MX` resolve to themselves for `NumberFormat`, `DateTimeFormat`, `PluralRules`, `ListFormat` and `Collator` ("5 de enero de 2026", "a, b y c"); `supportedLocalesOf(["es","es-MX","is"])` gives `["es","es-MX"]` |
| 16 | FOLIO stores translations as region-tagged `skos:altLabel`, has 75 classes with two altLabels under one tag, and "Actor Attributes" became a stage actor in German and Japanese | 09 agreement 5 and 6; 06 | Confirmed | `FOLIO.owl` parsed: 18,327 classes, 52,238 tagged altLabels, 7 tagged prefLabels, 75 classes with two or more altLabels under one tag; the class has `de-de` "Schauspielerattribute" and `ja-jp` "俳優属性" |
| 17 | The repository holds "about 50 `...Words` tables in `.data.ts` files" and 51 `...Sentence` functions in `.rules.ts` | 09 agreement 2 | **Wrong** for the tables; close for the sentences | Five top-level `...Words` tables are in `.data.ts` files (`confidenceWords`, `statusWords`, `defaultReviewWords`, `roleWords`, `roleCapabilityWords`). The rest of the roughly 50 declarations 01 counted sit outside data files (`importWords` in `catalog/web/src/internal/format.tsx`, `pageWords` in a screen, `operatorWords` in `view.ts`, `headingWords` in `Mapping.rules.ts`, among others), held by `ledgers/words.json` (`Laws/Words.check.ts` header). There are 52 top-level `...Sentence` declarations in product code, 39 of them in `.rules.ts` |
| 18 | A stored reason is parsed back by English regular expressions (`pastReasonShortened`) | 09 agreement 1, decision 3 | Confirmed | `packages/catalog/host/src/internal/importRows.ts:244-254`, `:317-318` (`pastSentences`, `labelBefore`, `everyQuotePlaced`) |
| 19 | The left-out CSV has no byte order mark; whether `@beep/xlsx` writes was not checked | 09 §1, §6 deferred | **Wrong** | `notImportedCsv` writes with `CsvWriteOptions.make({ bom: true, formulaGuard: "none" })` (`packages/catalog/domain/src/Review/NotImported.rules.ts:26`), and so does the review region's download (commit `9cb29971f`, 2026-11-29). `@beep/xlsx` writes: `Xlsx.stringify` returns .xlsx bytes (`packages/foundation/modeling/xlsx/src/Xlsx.ts:610`) |
| 20 | Spanish needs no font work: both faces load `U+0000-00FF` | 09 §1 | Confirmed | `packages/foundation/ui-system/ui/src/theme.css` lines 22-24 and 33-35; á, é, í, ó, ú, ñ, ü, ¿ and ¡ are all in Latin-1 |
| 21 | `create-package` offers only the kinds `browser`, `modeling`, `primitive`, `testing` and `typing`, and `@beep/observability` is a `primitive` | 09 decision 20 | Confirmed | `CreatePackage.schema.ts:50`; `packages/foundation/primitive/observability/package.json:35`; no `packages/foundation/capability/` folder |
| 22 | Better Auth lets a schema add a field to `user`, as the repository does for `member`; the answered decision says "stored on the member" | 09 decision 15 | Confirmed | Better Auth database docs (`user.additionalFields`, with a `lang` example); `packages/access/host/src/AuthOptions.config.ts:378`; `decisions/2026-12-03-person-then-organization-then-browser.md` line 11 |
| 23 | `Terms.vocab.ts` holds 116 terms with English labels in 1,113 lines; `const language = "en"`; `Label` is "A name for people, in English" | 09 table, decision 9 | Confirmed | `packages/kernel/src/Terms.vocab.ts` (1,113 lines, 116 `prefLabel`, 16 `altLabels`); `packages/ontology/src/Project.rules.ts:128`; `packages/foundation/modeling/vocabulary/src/Model.schema.ts:159-161` |
| 24 | "No vendor below enterprise tier guarantees that a glossary term comes out as its approved translation" | 09 agreement 6, decision 7 | Not confirmed (overstated) | 05 says only that no vendor page it read describes a check after translation. DeepL's and Google's glossaries are offered below enterprise (05's own table), and how strictly they apply was not read. DeepL's glossary page says only that "the appropriate dictionary is automatically applied" |
| 25 | The cited ideal-architecture decisions and `Identity` providing `CurrentActor` exist as described | 09 §3 "Where the parts go", agreement 3 | Confirmed | All five decision files exist; `packages/kernel/src/Identity.middleware.ts:23-26` |

## What is true instead, and which options change

**6. Paraglide takes a per-call locale.** Every compiled message reads `options.locale` before the global
`getLocale()`, so `m.key(params, { locale })` works without `AsyncLocalStorage`. Design P's stated load-bearing risk goes
away, and so does the reason for its one-day spike. That changes:

- Decision 6(b) does not need a spike first. What is left to check is the other half of "What would change it": whether
  Paraglide's message files can be generated from W's case catalogs.
- Decision 8(c) ("the library's `AsyncLocalStorage` store") is no longer the only way Paraglide can take a locale. A
  Service-provided locale passed per call works with Paraglide as well, so 8(a) does not depend on 1(a).
- The comparison in §3 makes P look riskier than it is. P's real gaps stay: the catalog is not typed by the cases'
  schemas, there is no formatting outside messages, and the stored text, the file's locale and the ontology are not
  covered.

**8. GT's review switch is Enterprise only.** On the Starter plan every completed translation is approved, and there is
no setting to stop that. Under A3 this matters less, because the committed file and its pull request are the review. But
decision 7(b)'s wording "auto-approve off" describes something the Starter plan cannot do, and so does Design G's
pipeline step. 7(b) should say that the pull request is the only review on Starter.

**13. Money can be formatted inside a message today; dates cannot yet.** `:currency`, `:percent` and `:offset` are stable
in LDML 48.2 and are in `messageformat` 4.1's default functions. `:date`, `:time` and `:datetime` are stable in CLDR 49
but still `DraftFunctions` in `messageformat` 4.1. This changes Design W's third risk, and the reason given under
decision 6(a): money in a sentence ("value {$total :currency currency=MXN}") can live in the message, and only dates
need `Formatters` until `messageformat` follows LDML 49.

**17. Most of the screen words are not in tables yet.** Only five tables sit in `.data.ts` files. About 45 other `...Words`
declarations are in screens, `format.tsx`, `view.ts` and rules files under the words ledger, and about 1,000 prose
literals are not in tables at all. Decision 1(a)'s "the `.data.ts` word tables become the English catalogs" therefore
covers a small part of the words. Moving the ledgered tables and extracting the literals is the bulk of the work, and
decision 5's twelve to sixteen pull requests should be re-estimated from that.

**19. The BOM is already there.** Both left-out downloads have carried a UTF-8 byte order mark since 2026-11-29, and
`@beep/xlsx` can write .xlsx. Two passages should go: the "only one report found" bullet in §1, and the deferred item
"rows-not-imported download as .xlsx, or CSV with a byte order mark". An .xlsx download is now a product choice, not a
capability gap. What the download still lacks for Spanish is a translated header row (`Row`, `Why it was not
imported`) and reasons rendered from codes (decision 3).

**12 and 24 (not confirmed, but they bear on decision 7).** GT's benchmark in 7(a), and its role as engine in 7(b), need
W's MF2 catalogs exported to a form GT reads with its syntax intact. Two forms qualify: ICU JSON under `i18next-icu`, or
Paraglide/inlang files through `inlang machine translate --provider gt`. "Nothing else in W changes" holds only after
that export exists, and the export has to convert MF2 to ICU and back. The glossary claim should say that the check
after translation is ours, not that no vendor offers a binding glossary.

## What is missing

- **Numbers and dates the person types into the app.** A Spanish reader typing "8,5" in Quantity, or a price in the item
  editor, is a third reading of text, apart from `FileLocale` (the file) and `ReaderLocale` (display). No report and no
  row of §2's table covers parsing what the person types in their own locale.
- **Region matters to formatting, not only to words.** In workerd, `es` formats 1234.5 MXN as "1234,50 MXN" with no
  group separator (CLDR's minimum grouping digits) and `es-MX` formats it as "$1,234.50". A1's "es-MX written only where
  it differs" is a rule for catalog text; `Formatters` must still be built from the person's full tag. Totals compared
  with a source file, and tests, will see different strings for `es` and `es-MX`. The ontology's `TextNode` also lowers
  tags (`es-mx`, `packages/ontology/src/Graph.schema.ts:84-86`), while Design W's `LocaleTag` writes `es-MX`, so the
  projector must map one to the other.
- **An option nobody listed: Paraglide with GT through inlang.** Paraglide's 3.3.0 `init` wires
  `inlang machine translate --provider gt`, and GT's CLI reads Paraglide message files with source context. That makes
  "P plus GT as engine" a ready pipeline. Decision 7 lists GT's own CLI, Lingo.dev, DeepL and Google, not this route.
- **The cost of parsing MF2 in the browser.** Design W ships `messageformat` and parses MF2 at run time unless a command
  precompiles it. Paraglide compiles its messages away. Neither bundle was measured (04 says so), yet decision 6 weighs
  the two without it.
- **Sources nobody read.** Paraglide's compiled message signature, which settles claim 6. GT's JSON-format note on
  "plain strings" (claim 12). GT's Enterprise line on approval (claim 8). The current LDML text and `messageformat`'s
  function registries (claim 13). Cloudflare's own documentation on Intl in Workers, since 07 relied on a workerd pull
  request, an issue and a probe. DeepL's and Google's glossary enforcement (claim 24). Better Auth's server-side refusal
  text: 01 left open whether any of it reaches a screen past `sayError`, though `packages/access/web/src/Access/AuthWords.data.ts`
  already maps Better Auth's codes to English sentences, which makes it one more catalog to move.
- **Contradictions carried forward.** 01 counted "about 50 `...Words` declarations", and the synthesis turned that into
  "about 50 tables in `.data.ts` files" (claim 17). 07's "no byte order mark" contradicts code merged on 2026-11-29,
  four days before the reports were written (claim 19). 04's and 09's "Not verified" on Paraglide's per-call locale
  could have been settled from the package itself (claim 6).
- **Effect's `ui` kit takes a locale per component.** `Calendar`, `Menu` and `Autocomplete` in `effect/ui` take a
  `locale` prop. If the app adopts any of them, `ReaderLocale` must reach those props as well. No report names this
  seam.
