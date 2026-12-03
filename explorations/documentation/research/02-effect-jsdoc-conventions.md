---
type: Research
title: How Effect writes JSDoc, measured over effect/src
description: A census of Effect v4 main's public JSDoc in packages/effect/src (categories, section headers, dual overloads, @see and links, tags, examples, module blocks), the written standard and checker that enforce it, and the 2026 campaign that produced it.
tags: [documentation, jsdoc, effect, research]
---

# How Effect writes JSDoc, measured over effect/src

Checkout: `/home/elpresidank/YeeBois/references/effect/effect` at `07c9262e73` (2026-12-03), `effect` version 4.2.0
(`packages/effect/package.json:4`). Below, `E` is that checkout and `S` is `E/packages/effect/src`.

Scope of the counts: `S` holds 897 `.ts` files. 587 of them sit outside an `internal/` directory
(`find . -name '*.ts' -not -path '*/internal/*' | wc -l`). Every count below covers those 587 files only. In ripgrep
that is `-g '!**/internal/**'`. Those files hold 17,543 JSDoc blocks (an awk count of lines that open with `/**`).

## The short answer

Effect has a written JSDoc standard. A checker enforces it in CI, and agents get it as a skill. The standard is
stricter than what Benjamin asked for in two places, and it disagrees with him in one:

- **The standard is written down.** It is the agent skill `E/.agents/skills/jsdocs/` (`SKILL.md`, `declarations.md`,
  `categories.md`, `examples.md`; 194 lines in all). The checker is `@effect/jsdocs`
  (`E/packages/tools/jsdocs/src/Jsdocs.ts`, 3,598 lines), run as `pnpm jsdocs --check` in CI
  (`E/.github/workflows/check.yml:29`).
- **`@param`, `@returns`, `@typeParam` and `@example` are forbidden.** A root declaration may carry only `@deprecated`,
  `@see`, `@stability`, `@category` and `@since` (`Jsdocs.ts:1486`). Any other tag is a `forbidden-tag` error
  (`Jsdocs.ts:1505-1511`). `@example` gets its own error: "@example is not allowed; use a canonical **Example**
  (Title) section" (`Jsdocs.ts:1501`). The census agrees: `@param` 0, `@returns` 0, `@typeParam` 0, `@template` 0,
  `@example` 0. This is the opposite of Benjamin's "consistent @returns, @param, @typeParam" ask.
- **A `dual` is documented once in source.** At publish time a codemod copies the export's JSDoc onto every overload
  signature (`E/scripts/codemods/jsdoc.ts:19-54`). Each overload does not get its own text.

## (a) `@category`

### The census

The 587 files carry 11,590 `@category` tags with 195 distinct values. Command:
`rg -o --no-filename '^\s*\* @category (.*)$' -r '$1' -g '!**/internal/**' . | sort | uniq -c`.

The top 20 values account for 8,920 tags (77%; checker's correction, was "9,301 (80%)": append
`| sort -rn | head -20 | awk '{s+=$1}END{print s}'` to the command above):

| Count | Category | Count | Category |
| ---: | --- | ---: | --- |
| 2,749 | models | 198 | predicates |
| 1,413 | constructors | 176 | transforming |
| 799 | schemas | 176 | converting |
| 624 | utility types | 146 | mutations |
| 473 | combinators | 139 | type IDs |
| 354 | guards | 134 | filtering |
| 310 | services | 124 | decoding |
| 264 | errors | 119 | validation |
| 263 | layers | 117 | encoding |
| 229 | getters | 113 | descriptor.proto |

The tail is long. 66 values are used 1 to 3 times (23 of them once; checker's correction, was 88:
`... | uniq -c | awk '$1<=3' | wc -l`), for example `aliasing`, `compensation`, `dehydration`, `placing`,
`hydration` and `painting`.

### Case variants and near-synonyms (counts from the same census)

| Group | Values and counts | Where the minority form lives |
| --- | --- | --- |
| Case variants | `type IDs` 139, `type ids` 33, `Type ID` 4 | `type ids` is in `ui/Component.ts` 16, `ui/Command.ts` 6, `ui/Mount.ts` 4 and 4 other files. `Type ID` is in `sql/Statement.ts` 4. |
| Capitalised | `Wire` 13 | `ui/MessageLog.ts` |
| Vague fallbacks | `utils` 16, `utilities` 6, `helpers` 1 | `utils` is mostly in `ui/*` and `protobuf/ProtobufReader.ts`; `utilities` in `http/Mime.ts`, `http/MultipartParser.ts`, `ai/AiError.ts`; `helpers` in `ui/kit/Field.ts` |
| Spelling of one domain | `crypto` 28, `cryptography` 12 | `crypto` is all in `Schema.ts`; `cryptography` is in `jose/*` |
| Singular and plural | `vocabulary` 11, `vocabularies` 3; `conversions` 3 next to `converting` 176 | `ui/html/*`, `ui/View.ts`; `net/*`, `ai/Skill.ts` |
| Overlapping meaning | `options` 68 and `configuration` 57; `mutations` 146 and `setters` 12; `services` 310 and `providing services` 36; `transforming` 176, `mapping` 104 and `converting` 176 | spread across modules |
| Not a category | `descriptor.proto` 113 | all in `protobuf/ProtobufDescriptorProto.ts` |

### How each module chooses

Per-file tallies (`rg -o '@category (.*)' -r '$1' <file> | sort | uniq -c`):

- `Schema.ts` (19,209 lines): models 261, schemas 184, validation 65, utility types 64, constructors 44, crypto 28,
  decoding 24, plus 14 more values.
- `Array.ts` (5,177 lines): 25 values; getters 20, transforming 13, constructors 12, splitting 10, folding 9.
- `Effect.ts` (17,287 lines): 30 values; error handling 39, constructors 28, utility types 19, tracing 17, resource
  management 15, running 14.
- `Option.ts` (2,562 lines): 19 values; converting 11, constructors 8, sequencing 7.
- `HashMap.ts` (1,235 lines): 16 values; getters 8, transforming 7, predicates 6.

The same operation gets the same category across modules, with one exception:

| Operation | Array | Option | HashMap | Effect |
| --- | --- | --- | --- | --- |
| `map` | mapping (`Array.ts:3718`) | mapping (`Option.ts:1121`) | mapping (`HashMap.ts:1006`) | mapping (`Effect.ts:2578`) |
| `flatMap` | sequencing (`Array.ts:3753`) | sequencing (`Option.ts:1253`) | sequencing (`HashMap.ts:1037`) | sequencing (`Effect.ts:2161`) |
| `filter` | filtering (`Array.ts:3981`) | filtering (`Option.ts:1950`) | filtering (`HashMap.ts:1108`) | **collecting** (`Effect.ts:5440`) |
| `fromIterable` | constructors (`Array.ts:313`) | constructors (`Option.ts:501`) | constructors (`HashMap.ts:288`) | — |
| `match` | pattern matching (`Array.ts:437`) | pattern matching (`Option.ts:415`) | — | pattern matching (`Effect.ts:5842`) |

The categories describe the shape of the operation (mapping, sequencing, getters). They do not describe the domain.
The domain is the module. `Option.getOrElse` is filed under `getters` (`Option.ts:599`), not `destructors`.

### Written rules for categories

- `E/.agents/skills/jsdocs/categories.md:3-4`: "Root declarations require one non-empty `@category`. Reuse nearby
  categories; prefer lowercase plurals and gerunds while preserving canonical domain casing."
- `categories.md:8-18` lists 50 common categories in four groups: Shapes 15, Effect 8, Operations 12, Shared 15
  (checker's correction, was 54: `sed -n 8,18p categories.md | grep -o '\`[^\`]*\`' | wc -l`). Those 50 values cover
  9,943 of the 11,590 tags (85.8%); 49 of the 50 are in use, and the other 146 values in use are off the list. The old `.patterns/jsdoc.md:10` named
  `type IDs` as the canonical casing, so `type ids` and `Type ID` are drift, not a rival convention.
- No `CONTRIBUTING` file exists in `E` (`ls E/CONTRIBUTING*` finds nothing); the skill and `AGENTS.md` are the only
  written rules.
- `categories.md:20-24` draws five boundaries. For example: "services are contracts, tags identify services, and
  layers provide them; getters retrieve values while accessors read context; ... guards narrow while predicates
  return booleans."
- An earlier, longer rule (`.patterns/jsdoc.md`, 136 lines) was deleted in `5adc4699d1` (2026-08-26). It said: "Do
  not use `utils`, `common`, or `misc`" and "Replace vague fallback categories such as `utils`, `common`, `misc`, or
  `helpers`" (from `git show 5adc4699d1^:.patterns/jsdoc.md`, lines 12 and 38-39). The current skill does not say this.
  Today 22 tags use `utils` (16) or `utilities` (6), and 1 uses `helpers` (checker's correction, was 23; the census
  table above gives 16 + 6).
- The checker does not enforce a vocabulary. It checks only that a category is present and not empty
  (`Jsdocs.ts:1574-1575`). That explains the drift above. Nearly all of it is in newer modules (`ui/*`, `chat/*`,
  `jose/*`).
- One campaign rewrote them all: "Standardize JSDoc categories (#6835)", `0a0f2f0fb9`, 2026-08-01, 268 files,
  +2,191/−2,191.

## (b) Bold section headers

The four standard headers, with how often each appears
(`rg -o --no-filename '^\s*\* (\*\*[^*]+\*\*)' -r '$1' -g '!**/internal/**' .`):

| Header | Count |
| --- | ---: |
| `**Details**` | 4,855 |
| `**Example**` (Title) | 3,958 (every one has a title; 0 without) |
| `**When to use**` | 2,766 |
| `**Gotchas**` | 981 |

- **`**Syntax**` and `**Options**`**: 0 of each.
- **Other headers**: 78 other distinct headers appear, 254 uses, 230 of them in `ui/kit/*` (checker's correction, was
  "about 30": the census command above `| sort -u | wc -l` gives 82 values, 4 standard).
  `**Data attributes**` 42, `**Anatomy**` 42, `**Keyboard**` 41, `**Limits**` 13, `**Usage**` 9. `**Mental model**`
  appears 4 times, all at line 5 or 6 of the `protobuf/Protobuf{Writer,Reader,Message,Descriptor}.ts` module blocks.
- **Declarations allow only three**: `standardHeadings = ["**When to use**", "**Details**", "**Gotchas**"]`
  (`Jsdocs.ts:1106`). Any other heading is `unknown-heading` (`Jsdocs.ts:1208`), and a Markdown `#` heading is
  `invalid-heading` (`Jsdocs.ts:1135`). Module prose "does not use the declaration template" (`declarations.md:98`).
  That is why the UI headers exist only in module blocks.
- **Order is enforced** (`section-out-of-order`, `Jsdocs.ts:1189`): When to use, then Details, then Gotchas, then
  examples, then tags. Each section may appear at most once (`Jsdocs.ts:1193`). A section after an example is an
  error (`Jsdocs.ts:1185`).
- **Observed order**: an awk pass over the header sequence of every block (W, D, G, E) found 7,255 blocks with at least
  one section. The commonest sequences are D 2,037; E 1,227; WDE 892; DE 833; W 452; WE 432; WD 400; WDG 223; WDGE 221.
  Exactly 1 block is out of order: ED, in the module block of `chat/ChatInteraction.ts:1`.
- **`**When to use**` must open with a fixed verb**: `whenToUsePrefixes = ["Use to", "Use when", "Use as", "Use
  with"]` (`Jsdocs.ts:1110`). All 2,766 comply: Use when 1,435, Use to 1,253, Use as 62, Use with 16.
- **The short description**: must be one paragraph (`multiple-description-paragraphs`, `Jsdocs.ts:1147`). A function
  starts with a present-tense verb, "Creates, Returns, Converts" (`declarations.md:34-37`). Text outside a standard
  section is `invalid-description` (`Jsdocs.ts:1218`).
- **The Schema.ts excerpts Benjamin cited are typical**. `DateFromString` (`Schema.ts:9718-9744` (block 9718-9743, export 9744)) has a description,
  When to use, Details, three `@see`, then `@stability`, `@category` and `@since`. Its Details text uses plain
  "Decoding:" / "Encoding:" lines rather than more headers.

## (c) How `dual` APIs are documented

**Once, in source, on the export.**

- 1,197 `dual(` calls in the 587 files, plus 84 generic `dual<...>(` calls (`rg -c '\bdual<'`); 16 exports are
  `export const x = dual<...>(...)` with no type literal, which is the codemod's second path below. 1,621 exports are typed with an overload literal (`^export const \w+: \{$`).
- An awk pass over those 1,621 literals counted JSDoc blocks inside the braces. 1,620 have none. 1 has some:
  `ui/testing/Scene.ts:461` `make` (3 signatures, 2 docs).

Three examples:

1. `Array.map`: one block at `Array.ts:3695-3720`, with When to use, Details, one example and `@see {@link flatMap}`.
   Then `export const map: { <data-last>; <data-first> } = dual(2, ...)` at `Array.ts:3721-3726`. Neither overload has
   its own comment.
2. `Option.map`: one block at `Option.ts:1094-1123`, then two bare overloads at `Option.ts:1124-1127`.
3. `HashMap.get`: one block at `HashMap.ts:314-335`, then two bare overloads at `HashMap.ts:336-339`. That
   implementation is `internal.get`, not a `dual(` call in this file. The pattern is the same.

The copying happens at publish time. `E/scripts/codemods/jsdoc.ts` copies the export's leading comment:

- onto every call signature of an explicit type literal that has no comment of its own (`jsdoc.ts:26-35`);
- onto the type arguments of a bare `dual<...>(...)` call (`jsdoc.ts:38-52`).

It runs through `pnpm codemod` (`E/scripts/codemod.mjs`) before `changeset-publish` (`E/package.json:42`) and in the
snapshot workflow (`E/.github/workflows/snapshot.yml:39-40`). A recent change narrowed it: "Restrict dual JSDoc
propagation to public export types (#9382)", `d7987c78d5`, 2026-10-17. Editor hovers in the published package
therefore show the same text on both forms. No prose is written per overload.

The JSON model keeps one signature per shape. `representativeSignatures` (`Jsdocs.ts:2995`) deduplicates overloads by
a key built from four things: rest versus fixed parameters, the kind of the first parameter, the kind of the tail, and
whether the return is curried or direct (`signatureShapeKey`, `Jsdocs.ts:2979-2993`). The extracted model therefore
records data-first and data-last as separate signatures without separate prose.

## (d) `@see` and `{@link}`

- **Totals**: 3,796 `@see` lines in 2,216 blocks. Of the 11,590 blocks with a category, 2,181 (18.8%) carry `@see`.
- **Form**: 3,743 of them are `@see {@link X} ...`. Of the other 53, 20 use backticks instead of a link, for example
  `` @see `isTupleOf` – check for an exact length ``, and 33 name a bare identifier (`@see map`, `@see encodeSchema`)
  (checker's correction, was "53 use backticks": `rg '^\s*\* @see `' | wc -l` gives 20). None of the 53 is resolved.
- **Phrasing**: the word after the link is `for` in 2,493 tags, an em dash in 402, `to` in 232, an en dash in 125,
  `when` in 46, `if` in 12. 412 tags have nothing after the link. So "`@see {@link X} for <what X does differently>`"
  is the house form (67%), but it is not enforced.
- **Examples**: `Schema.ts:9736` reads `@see {@link DateFromMillis} for decoding epoch milliseconds into Date
  instances`. `Array.ts:3715` reads `@see {@link flatMap} — map and flatten`. `Option.ts` uses "when `f` returns an
  `Option`" and "to replace the value with a constant".
- **Inline links**: 5,359 `{@link}` in all. 3,756 of them are on `@see` lines, so 1,603 sit in prose. 340 are
  qualified (`{@link Module.member}`). 24 have a space-separated label, nearly all for reserved-word exports such as
  `{@link catch_ catch}` (checker's correction, was 180: `rg -U -o '\{@link\s+[^}\s]+\s+[^}]*\}' | wc -l`), and 1 a
  `|` label. There are 0 URL links and 0
  `{@linkcode}`/`{@linkplain}`.
- **Rules**: `@see` is only for "a verified related public API: a close alternative, inverse, complement, level
  variant, or closely returned, consumed, or configured type. Explain non-obvious relationships. Exclude
  implementation dependencies, broad concepts, example-only helpers, private APIs, and merely lexical matches"
  (`declarations.md:107-111`). An inline link must resolve to a TypeScript symbol; URLs use Markdown links
  (`declarations.md:103-105`).
- **What the checker enforces**: a link that does not resolve (`unresolved-link`, `Jsdocs.ts:2742`); a link to a URL
  (`url-link`, `Jsdocs.ts:2737`); a target without public JSDoc (`undocumented-see-target`, `Jsdocs.ts:2755`); a
  target that is ambiguous or not public (`public-see-target`, `Jsdocs.ts:2397-2404`).

## (e) Tags

Counts of `^\s*(/\*\*|\*) @<tag>\b` in the 587 files:

| Tag | Count | Note |
| --- | ---: | --- |
| `@since` | 13,340 | required on roots and modules; stable semver only (`Jsdocs.ts:1566-1569`) |
| `@stability` | 12,890 | unstable 7,841; stable 4,298; experimental 751; required on roots and modules since #8770 |
| `@category` | 11,590 | required on roots, forbidden on members (`declarations.md:64-65`) |
| `@see` | 3,796 | repeatable |
| `@internal` | 476 | excludes the declaration from checking (`Jsdocs.ts:965`) |
| `@default` | 38 | members only |
| `@deprecated` | 2 | |
| `@param`, `@returns`, `@return`, `@typeParam`, `@template`, `@example`, `@throws`, `@remarks`, `@experimental`, `@module`, `@packageDocumentation` | 0 each | forbidden or unused |

- **Tag order is fixed and checked**: `@deprecated`, `@default`, `@see`, `@stability`, `@category`, `@since`
  (`Jsdocs.ts:480-487`; `tag-out-of-order`, `Jsdocs.ts:1516`).
- **`@since` values**: the most common are 4.0.0 (7,383), 4.2.0 (1,976), 2.0.0 (1,964), 4.1.5 (530), 4.0.6 (265).
- **The skill forbids guessing a version**: "Do not copy versions from nearby declarations ... the checker validates
  semver syntax, not whether an API existed in the specified release" (`declarations.md:69-76`).
- **The `@stability` history**:
  - "Migrate unstable JSDoc tags to stability annotations (#8406)", `32baabcf80`, 2026-09-23.
  - "Require explicit @stability on every module and importable export (#8770)", `540ecd1a94`, 2026-10-07.
  - The rule that an API exposing a third-party type is `unstable` is at `declarations.md:83-89`.
- **Undocumented public declarations are errors**: a public declaration without JSDoc is `missing-jsdoc`
  (`Jsdocs.ts:2788`).

## (f) Examples

- **Fences**: 3,958 `ts` fences, one per `**Example** (Title)`.
  - 3,838 are `ts import.meta.vitest`, run by `@effect/doctest` (`E/vitest.docs.ts`; CI job at
    `E/.github/workflows/check.yml:309-320`).
  - 119 are plain `ts`. 1 is `ts skip-type-checking`.
  - Other fences: 3 `text`, 1 `sh`.
- **Inline assertions**: 5,257 lines carry `// =>`. The doctest README defines it. "The expected value is a TypeScript
  expression evaluated in the same lexical scope. Values are compared with Effect's `Equal.equals` semantics"
  (`E/packages/tools/doctest/README.md:62`).
- **Little console output**: `console.log` appears 18 times inside example fences (25 in JSDoc lines, 29 in the files
  overall) and `// Output:` 0 times.
- **Titles**: every example has one. They average 4.2 words and are gerund phrases, for example "Checking the runtime
  type" (9) and "Getting the first element" (5). Titles must be unique within a block (`duplicate-example`,
  `Jsdocs.ts:1173`).
- **Fence shape**: an example must hold exactly one non-empty `ts` fence (`Jsdocs.ts:1312-1366`). A bare fence outside
  `**Example**` is `loose-ts-fence` (`Jsdocs.ts:1273`).
- **How many have one**: 3,828 blocks carry at least one example, 21.8% of all blocks. Examples are optional: "Keep or
  add one only for behavior not evident from the signature, meaningful composition, or useful inference or narrowing.
  Replace or remove examples that are trivial, misleading, contrived, or scaffolding-heavy" (`examples.md:3-6`).
- **Shape**: "setup, operation, then semantic observation"; prefer awaited `Effect.runPromise`; use
  `Ref`/`Deferred`/`Queue` rather than mutable probes (`examples.md:14-23`).
- **Imports clash with ours**: Effect's examples import by name from the barrel, `import { Array } from "effect"`
  (3,582 lines), or from a subpath (1,144). None uses `import * as`. The checker pushes toward named imports
  (`example-import-style`, `Jsdocs.ts:2613-2619`). This repository's `docs/standards/effect-imports.md`, as summarised
  in `CLAUDE.md`, requires `import * as O from "effect/Option"`. That law covers examples explicitly: "The same holds
  ... for an example in a comment or a document" (`docs/standards/effect-imports.md:31-34`), and its check "reads the
  examples in their comments" (`effect-imports.md:126-127`). An example copied from Effect would fail our check.

## (g) Module-level docs

- **Every public file has one**: all 587 files open with a module JSDoc block. 585 start at line 1; `Effect.ts` and
  `ManagedRuntime.ts` start after a `/// <reference>` line.
- **Size**: an awk pass measured an average of 28.5 lines. 144 blocks run over 20 lines (the checker's pass counting both the
`/**` and `*/` lines gives 29.5 and 149; the figures depend on what counts as a line of the block), 118 contain an example and
  106 contain a bold header.
- **Tags**: a module block takes optional `@deprecated`, repeatable `@see`, required `@stability` and required
  `@since`. It cannot take `@category` (`Jsdocs.ts:1490`; `declarations.md:96-101`).
- **No module tags**: `@packageDocumentation` and `@module` are used 0 times.
- **Form**: a one-sentence summary, then a paragraph on what the module covers. `Array.ts:1-12` opens "Works with
  JavaScript arrays, readonly arrays, and non-empty arrays." `Schema.ts:1-10` opens "Describes data shapes and how
  unknown input becomes trusted values."
- **Mental-model headers are rare**: only the 4 protobuf modules use `**Mental model**`.

## (h) The written standard and the campaign

The written standard is quoted above. Its core is `E/.agents/skills/jsdocs/SKILL.md:23-29`:

> Public declarations use a multiline block with one self-contained practical description paragraph. Start functions
> and methods with a present-tense action; match nearby noun-family phrasing for values. Optional non-empty sections
> appear once in this order: `**When to use**`, `**Details**`, `**Gotchas**`. ... `**When to use**` states a positive
> use case distinct from the description; reserve `**Gotchas**` for concrete caveats and failure modes.

`E/AGENTS.md` (a symlink to `.agents/AGENTS.md`, per `E/scripts/setup-agents.mjs:3-13`) maps change types to
validation. For "JSDoc text/category/link changes" it requires `pnpm jsdocs --check, pnpm lint`. For "JSDoc example
changes" it adds `pnpm doctest --run <files>`.

`git log --oneline -i --grep 'jsdoc\|docs'` returns 313 commits. The ones that shaped the standard:

| Commit | Date | Change |
| --- | --- | --- |
| `1bf2d38ce5` | 2026-05-21 | Add jsdocs extractor and rename JSDoc tooling (#2253). 38 commits touch `packages/tools/jsdocs` in all. |
| `5335797003` | 2026-07-31 | Overhaul example snippets (#6808): 196 files, +12,024/−13,508 |
| `c9aa7d0fa8`, `bcf2d4b10c` | 2026-07-31 | Jsdoc improvements (#6816, #6817): 33 files with net −701 lines; 15 files |
| `0a0f2f0fb9` | 2026-08-01 | Standardize JSDoc categories (#6835): 268 files |
| `f617b7f7d3` | 2026-08-07 | Remove docgen configuration and output (#7095): deletes 30+ `docgen.json` files and `docs/` |
| `5adc4699d1`, `d74dc67469` | 2026-08-26 | `.patterns/jsdoc.md` replaced by the skill |
| `32baabcf80`, `540ecd1a94` | 2026-09-23, 2026-10-07 | `@stability` introduced, then required |
| `d7987c78d5` | 2026-10-17 | dual JSDoc propagation narrowed |

After that come small fixes: link tag order (#8141), stale references (#9331, #9793), validation failures (#7549,
#8524).

What this means for beep-effect's extended docgen: Effect itself stopped running `@effect/docgen` on its own packages
on 2026-08-07 (`f617b7f7d3`). Its replacement is `@effect/jsdocs`. That tool writes a JSON model to `.data/jsdocs.json`
(`E/jsdocs.config.json`) and is also the linter. `packages/tools/docgen` still exists at 4.2.0 and was last changed in
`src` on 2026-10-28 (`3d88452eb6`). Its README lists the published API pages as `https://effect.website/docs/v4/api/...`
(`E/README.md:62-67`, the repository's root README, not the docgen package's). I found nothing in this checkout that turns `.data/jsdocs.json` into those pages. The site's
generator is not in this repository.

Schema annotations as a doc source (part of Benjamin's ask): `@effect/jsdocs` does not read them.
`rg -n -i annotat E/packages/tools/jsdocs/src/Jsdocs.ts` returns nothing, so a schema's `description` or `title`
annotation never reaches the JSON model or the checker. Effect documents a schema only through its JSDoc.

## Not read

- The 310 non-public files under `internal/` directories. Their 2 `@category` tags are excluded from every count.
- Packages other than `packages/effect`, including `ai`, `sql`, `platform` and `atom`.
- `Jsdocs.ts` beyond the parts cited: the barrel and export resolution, the model writer and `normalizeSignature` were
  not read in full.
- `E/packages/tools/docgen/src`, `E/ai-docs` and `E/LLMS.md`. Also beep-effect's extended docgen and this
  repository's own JSDoc. Those belong to the other research reports.
- Whether the published `.d.ts` really carries the copied comments. The local `dist/` was not built through
  `pnpm codemod`, so I did not check it.
- How effect.website renders `@category`, `@see` or `@stability`.

## Questions for Benjamin

1. **`@param`, `@returns` and `@typeParam`: require them, or ban them as Effect does?** Effect forbids all three
   (`Jsdocs.ts:1486`, 0 uses in 11,590 categorised blocks) and puts the meaning in the description and `**Details**`.
   - (a) Ban them like Effect: the types carry names and shapes, and the prose carries meaning.
   - (b) Require them on every function.
   - (c) Allow them only where a parameter's meaning is not clear from its type and name.

   I recommend (c). A required `@param` restates the type and goes stale. Effect's 0 shows the API stays readable
   without them. An optional one lets a units or ownership note sit beside the parameter it concerns.
2. **Overload docs for `dual`: written once and copied, or written per overload?** Effect writes once and copies at
   publish (`scripts/codemods/jsdoc.ts`). 1,620 of 1,621 overload literals have no inner docs.
   - (a) Write once on the export, and have our docgen or a codemod copy it to each signature.
   - (b) Write a short separate line per overload (data-first and data-last), plus the shared block on the export.
   - (c) Write once, and let the site render both signatures from the type.

   I recommend (b), and only if the per-overload line is checked to exist and to differ. Your ask was overloads
   "documented separately", and the hover in an editor is per signature. Note that (a) also gives every signature a
   hover, but with identical text, so (a) meets "separately" only in placement, not in content. Without a check, (b)
   becomes duplicated text.
3. **Category vocabulary: a closed, checked list, or Effect's open list?** Effect's open list drifted to 195 values,
   with `type IDs`/`type ids`/`Type ID` and 22 `utils`/`utilities` tags. Its checker tests only that the tag is not
   empty.
   - (a) A closed list in a schema (a `LiteralKit`), each value with a one-line definition, enforced by our check.
   - (b) Effect's open list with the lowercase-plural guidance.
   - (c) A closed list for shape categories, plus free domain categories under a prefix.

   I recommend (a). The drift happened exactly where nothing checked it. A literal schema gives the site its index and
   the agent loop something to test. Effect's own 50-value list in `categories.md` already covers 85.8% of its tags,
   so it is a measured seed for that list.

A fourth question, whether examples follow Effect's barrel imports or our namespace-import law, was dropped by the
checker: the law already answers it. `docs/standards/effect-imports.md:31-34` applies the rule "for an example in a
comment or a document", and `bun run imports:check` reads those examples (`effect-imports.md:126-127`). Examples follow
our law; Effect's `example-import-style` rule is not ours to port.
