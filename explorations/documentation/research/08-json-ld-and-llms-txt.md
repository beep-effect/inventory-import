---
type: Research
title: "JSON-LD and llms.txt for the published reference"
description: "The llms.txt format as it stands at v2.1 (2026-11-28), how effectcn, effect.website, Effect UI's launch page and Effect's ai-docgen publish for agents, which schema.org types fit a package, a module, an export, a category and an example, with a filled JSON-LD shape for `@inventory/kernel/Role`, what JSON-LD buys from search engines, agents and an internal graph, whether the ontology's projector should write it, and which fields the jsdocs JSON model has and lacks for both outputs."
from: explorations/documentation
---

# JSON-LD and llms.txt for the published reference

Benjamin asked that the published reference carry JSON-LD and an `llms.txt` ([CAPTURE.md](../CAPTURE.md), last
lines). Four answered decisions bind this report: the tool is our port of Effect's jsdocs checker and everything reads
its JSON model; `@param`, `@returns` and `@typeParam` are forbidden; a dual has one shared block plus a short block per
overload; the site is its own app on `effect/ui` ([decisions/](../decisions/)).

Sources, all read on 2026-12-03:

- Web: `https://llmstxt.org/llms.txt`, `/index.md` and `/changes.md` (fetched with `curl`); the schema.org vocabulary
  file `https://schema.org/version/latest/schemaorg-current-https.jsonld` (1,521,575 bytes, queried with Python;
  it holds 1,009 nodes typed only `rdfs:Class`, 1,016 with the 7 data types that are also classes, and 1,694
  `rdf:Property` nodes; checker's correction, was "1,009 `rdfs:Class`"); Google Search Central's search gallery, Article,
  Software app, Breadcrumb and AI features pages and its 2024-10-21 sitelinks search box post (read through WebFetch,
  which summarises: quotes below are as WebFetch returned them); `effectcn.com` and `effect.website` with `curl`.
- Effect at `~/YeeBois/references/effect/effect`, commit `07c9262e73` (2026-12-03), written `E/` below.
- This repository at the worktree's `HEAD` `79d29c24`; the identity decisions read-only from the primary clone's
  branch `identity/exploration` at `f9724cf2`.

## Findings in brief

1. **The `Optional` section is gone from the spec.** llms.txt v2.1 (dated 2026-11-28) "dropped" the `Optional`
   convention "from the specification and examples" (`changes.md:12`); v2 had already removed its mechanical meaning
   along with `llms_txt2ctx` (`changes.md:22`). Only the H1 is required (`index.md:53`).
2. **`llms-full.txt` is not in the spec**: 0 mentions in `index.md` and `changes.md` (`grep -c -i llms-full`). It is a
   convention; effectcn ships one of 1,153,264 bytes, linked from its own `## Optional` section.
3. **v2 adds discovery by link relations**: `rel="alternate" type="text/markdown"` to a page's `.md` twin and
   `rel="describedby"` to the `llms.txt` that covers it, as `<link>` or HTTP `Link:` (`index.md:30-34`). A file covers
   the pages under its path and the most specific one applies (`index.md:50`), so one `llms.txt` per package works.
4. **effect/ui already writes both head entries.** `HtmlHead.jsonLd` renders `<script type="application/ld+json">` in a
   canonical form with keys sorted and `<` escaped (`E/packages/effect/src/ui/html/HtmlHead.ts:159-176, 366-378`), and
   Effect UI's own launch page links its Markdown twin with `rel="alternate" type="text/markdown"`
   (`E/examples/ui/launch/index.html:29-34`).
5. **Google reads less than schema.org offers.** Its gallery lists 25 features; Article accepts `Article`,
   `NewsArticle` and `BlogPosting` and does not list `TechArticle` or `APIReference`; Software app requires `name`,
   `offers.price` and a rating or review (checker's correction: `offers.price` was missing); the sitelinks search box was removed from 2024-11-21. Its AI features page says structured data "isn't
   required for generative AI search" and that "Google Search ignores" llms.txt files. Breadcrumb is the one rich
   result a reference site can earn.
6. **No schema.org property means "see also" on a creative work.** `relatedLink` and `significantLink` have domain
   `WebPage` only, `isRelatedTo` has `Product` and `Service` only (vocabulary query below). `rdfs:seeAlso` fills it.
7. **The ontology's machinery fits poorly as the writer.** `@inventory/ontology` is "Run, never imported" and exports
   only `./package.json` (`packages/ontology/package.json:5-10`); its `Graph` refuses blank nodes
   (`packages/ontology/src/Graph.schema.ts:1-9`); every term in `@beep/vocabulary` carries a ratification, and every
   class one identity-bearing parent (a gist class, a class of the vocabulary, or none with the reason) and an identity
   criterion (`Model.schema.ts:383, 570, 606-630`; checker's correction, was "a gist parent"). The reference needs schema.org terms only, so no term would enter the module.
8. **One piece of the machinery is worth reusing: the graph check.** Oxigraph 0.5.13, already a devDependency of
   `@inventory/ontology`, parsed a page's JSON-LD into 5 triples when the context was inline, and refused
   `"@context": "https://schema.org"` with "No LoadDocumentCallback has been set to load remote contexts" (probe below).
9. **The model has no record for a module, no per-overload block, no export shape, no annotation, no URL and no
   date.** `JSDocApiKind` has four kinds, none `module` (`Jsdocs.ts:296`); the module block is kept raw
   (`Jsdocs.ts:121-124`); the signatures of an export are joined into one `signature` string
   (`Jsdocs.ts:3015-3030`, `representativeSignatures` at `:2995`).
10. **The repository's own numbers set the file sizes**: 35 workspace packages, each with a `description` and each
    `private`; 404 export keys besides `./package.json`, of which 308 are explicit subpaths and 96 are wildcard patterns
    (`./*.value` to `./src/*.value.ts`) that match about 980 public module files in all (`internal/` left out; Python
    over the 35 `package.json` files and `git ls-files`; checker's correction, was "308 export subpaths", which counted
    the explicit ones only); 8,794 exported declarations (research 04, line 67). One `llms.txt` line per export would
    be 8,794 lines; one per module about 980; one per package 35.

## Part A: llms.txt

### The format, v2.1

`index.md` front matter: title "The /llms.txt file, v2.1", `date-modified: 2026-11-28` (`index.md:2-4`). The file is
`llms.txt` at the root or at any path, covering the URLs under that path (`index.md:24, 50`). Its sections, in order
(`index.md:52-59`):

| Part | Rule |
| --- | --- |
| BOM | optional |
| H1 | the project or site name; **the only required section** |
| Blockquote | a short summary "containing key information necessary for understanding the rest of the file" |
| `Base URL: https://.../` | optional, standalone line in the top section (new in v2.1); relative links resolve against it, else against the file's own URL |
| Detail blocks | zero or more paragraphs, lists, code, or H3 and deeper headings; H1 and H2 are reserved |
| H2 sections | zero or more; an optional summary paragraph (new in v2.1), then a list of `[name](url)` with optional `: notes` |

- **`.md` twins**: "a clean markdown version of those pages at the same URL as the original page", with `.md`
  appended or replacing the extension; a URL with no file name appends `index.md` (`index.md:28`).
- **Link relations**: `Link: </docs/page.md>; rel="alternate"; type="text/markdown", </docs/llms.txt>; rel="describedby"`
  (`index.md:33`), in a header or as `<link>` elements.
- **The `Optional` section**: dropped in v2.1 (`changes.md:12`). v2 says optional sections "are still allowed, and
  remain a useful convention for secondary links, but they no longer carry mechanical semantics" (`changes.md:22`).
  The task's mention of an "Optional" section describes v1.
- **`llms-full.txt`**: absent from the spec (0 matches in either file). v1's context expansion (`llms_txt2ctx`) is
  "no longer part of the proposal" (`changes.md:22`).
- **Use**: agents "view or search `llms.txt` to find the information they need, then follow the relevant links"; the
  file "stays small enough to fit in context" (`index.md:38`).

### How others do it

| Site or tool | `llms.txt` | `.md` twins | JSON-LD | Evidence |
| --- | --- | --- | --- | --- |
| effectcn.com | 200, 12,155 bytes: H1, blockquote, 6-line "Things to know" list, H2 `Docs` (3 links), `Components` (47), `Optional` (3: `llms-full.txt`, the component index, `sitemap.xml`); 53 links, all absolute, each with a one-line description | `/components/select.md` 200, 40,468 bytes, served as `application/octet-stream`; the page links it with `rel="alternate" type="text/markdown"`; no `rel="describedby"` link in the page | 1 block per page: `@graph` of `TechArticle` (with `about` a `SoftwareSourceCode`, `programmingLanguage` "TypeScript", `codeSampleType` "full solution"), `WebSite`, `Organization`, `BreadcrumbList`, each with a fragment `@id` (`#article`, `#website`, `#organization`, `#breadcrumb`) | `curl` of `/llms.txt`, `/components/select`, `/components/select.md`, `/llms-full.txt` |
| effect.website | 404 | guide pages only, v4 only (research 06, Part B); the guide page links its twin with `rel="alternate" type="text/markdown"` | 0 blocks on `/docs/v4/getting-started` | `curl` |
| ui.effect.website | 404, empty body | `/article.md`, served `text/markdown; charset=utf-8` (`E/examples/ui/launch/vite.config.ts:178-201`) | not checked | `index.html:29-34` |
| Effect `LLMS.md` | not an `llms.txt`: H1 "Effect library documentation", no blockquote (`E/LLMS.md:1-3`); 457 lines, 52 `- **[...]**` links | n/a | n/a | `wc -l`, `grep -c` |

**Effect's `@effect/ai-docgen`** (`E/packages/tools/ai-docgen/src/main.ts`, 235 lines; root script
`"ai-docgen": "effect-ai-docgen ai-docs/src -o LLMS.md"`, `E/package.json:37`) walks a folder of hand-written guides:
each folder's `index.md` body comes first (`main.ts:121, 181`); a `.ts` file whose name starts with `0` is inlined under
a heading with its first JSDoc as the description (`:151-159`); other `.ts` files become a link line (`:162-169`); a
subfolder whose `index.md` has `title` and `description` front matter becomes its own `LLMS.md` and a link
(`:136-142`; 12 such files, `find ai-docs -name LLMS.md`). It reads no API model. It is the hand-written "how to write
Effect" layer, not a reference, and has no counterpart here yet.

### A shape for this repository

The reference has three sizes of thing: 35 packages, about 980 public modules (308 explicit subpaths plus what 96
wildcard patterns match), 8,794 exports. v2's path rule makes a
tree of files natural:

```markdown
# inventory-import API reference

> The packages of inventory-import, an app that imports inventory items from a .csv or .xlsx through a review. Each
> page here has a Markdown twin at the same address with `.md` added. Each package has its own llms.txt.

Base URL: https://<site>/

- An Effect module is imported whole from its own path (`import * as O from "effect/Option"`); a module of these
  packages by name from its subpath (`import { Role, hasRole } from "@inventory/kernel/Role"`).
- Every export's block has the same sections: a lead, **When to use**, **Details**, **Gotchas**, **Example** (Title).

## Packages

Each line is the package's own `description` from its package.json.

- [@inventory/kernel](kernel/llms.txt): The language every part of the inventory app shares: ids, roles, the member, ...
- ...

## Categories

- [Categories](categories.md): what each `@category` value means, with the exports under it.
```

- `/<package>/llms.txt`: the package's H1 and its description, then one line per module, linking `<module>.md` with the
  module block's lead. About 980 lines across all packages: none for `@inventory/app`, `@inventory/ontology` and
  `@inventory/patches`, which export no module, and 241 for `@inventory/catalog-domain`, the largest.
- `/<package>/<module>.md`: the module page's twin: per export, the signature, the sections and the examples.
- `llms-full.txt`: the twins concatenated. Size not measured; effectcn's is 1,153,264 bytes for 47 components and 3
  docs. With 8,794 exports, one file for the whole repository would likely exceed a context window, so per-package
  `llms-full.txt` is the better unit if one is kept. Not measured.
- Every HTML page carries `rel="alternate" type="text/markdown"` and `rel="describedby"` to its package's `llms.txt`,
  through `HtmlHead.link` (`HtmlHead.ts:309`).

Checker's correction to the draft's import line: it said every module is imported whole (`import * as Role from
"@inventory/kernel/Role"`). That is the Effect rule only (`docs/standards/effect-imports.md`); this repository imports
its own modules by name (`docs/standards/imports.md`, IM-1's example `import { Member } from
"@inventory/kernel/Member"`; `git grep` finds 25 `import { Role }` and 8 `import { hasRole }` from
`@inventory/kernel/Role`, and no namespace import of it). A rule written wrong here is the rule an agent follows.

The first two lines under the H1 are the place for the repository-wide rules an agent would otherwise get wrong,
as effectcn's "Things to know" does. Which rules belong there is a writing choice, not a format question.

## Part B: which schema.org types fit

Each type below was checked in the vocabulary file. "Own properties" are those whose `domainIncludes` names the type.

| Type | Parent | Own properties | Fit here |
| --- | --- | --- | --- |
| `TechArticle` | `Article` | `dependencies`, `proficiencyLevel` | a page about code |
| `APIReference` | `TechArticle` | `assembly` (superseded by `executableLibraryName`), `assemblyVersion`, `executableLibraryName`, `programmingModel`, `targetPlatform` | a package or module page; its own properties are .NET-shaped ("mscorlib.dll", "managed or unmanaged") and none fit |
| `SoftwareSourceCode` | `CreativeWork` | `codeRepository`, `codeSampleType`, `programmingLanguage`, `runtime`, `runtimePlatform`, `sampleType` (superseded by `codeSampleType`), `targetProduct` | a package, a module, an export, an example |
| `SoftwareApplication` | `CreativeWork` | 25, from `applicationCategory` to `supportingData` | no: these are private libraries, and Google's Software app result needs a rating or review |
| `DefinedTerm` | `Intangible` | `about`, `inDefinedTermSet`, `termCode` | one `@category` value |
| `DefinedTermSet` | `CreativeWork` | `about`, `hasDefinedTerm` | the category taxonomy |
| `BreadcrumbList` | `ItemList` | none | site > package > module |
| `WebSite` | `CreativeWork` | `issn` | the site |
| `SearchAction` | `Action` | `query` | only if the site has a search URL; Google no longer shows the box |
| `Code` | `CreativeWork` | none; `supersededBy` `SoftwareSourceCode` | no |

Properties used below, with their domains as the vocabulary states them: `keywords` (CreativeWork; range includes
`DefinedTerm`), `creativeWorkStatus` (CreativeWork; `DefinedTerm` or Text), `version` (CreativeWork), `identifier`
(Thing), `text` (CreativeWork), `workExample` (CreativeWork), `hasPart` and `isPartOf`, `about` (Thing),
`codeRepository` (SoftwareSourceCode; URL). No see-also: `relatedLink` and `significantLink` are `WebPage` only,
`isRelatedTo` is `Product` and `Service` only, and `citation` means a cited work. `rdfs:seeAlso`, written with its full
IRI, carries the `@see` edges.

### One shape per page kind

| Page kind | Page node | What it is about | Edges |
| --- | --- | --- | --- |
| Site root | `WebSite` | n/a | `hasPart` the packages' pages |
| Package | `APIReference` | a `SoftwareSourceCode` named `@inventory/kernel`, with `codeRepository`, `programmingLanguage` | `hasPart` its modules |
| Module | `APIReference` | a `SoftwareSourceCode` per module, `isPartOf` the package | `hasPart` its exports; `BreadcrumbList` |
| Export | no page of its own; a node on the module page, `@id` `<module page>#<name>` | `SoftwareSourceCode` | `keywords` its category term; `workExample` its examples; `rdfs:seeAlso` its resolved `@see`; `hasPart` its overloads |
| Overload of a dual | node `<module page>#<name>-data-first` | `SoftwareSourceCode` | its own `workExample` (decision on duals) |
| Category | `DefinedTermSet` on `/categories`; each value a `DefinedTerm` `<site>/categories#<value>` | n/a | `hasDefinedTerm` |
| Example | node `<module page>#<name>-example-<n>` | `SoftwareSourceCode`, `codeSampleType` "code snippet" | `exampleOfWork` back to the export |

Every node carries an `@id`, the `ListItem`s of a breadcrumb included. effectcn leaves its `ListItem`s blank; giving
them ids costs nothing and keeps the graph loadable by a checker that refuses blank nodes (Part D).

### Filled example: the module page of `@inventory/kernel/Role`

Source: `packages/kernel/src/Role.schema.ts`. The module block is line 2; `Role` is a schema at lines 18-30 whose
annotation carries `aboutScheme("inv:MemberRoleScheme")` (line 28); `hasRole` is a dual at lines 51-73 with one
example titled "Compare roles" and `@category predicates`. The package is `@inventory/kernel`
(`packages/kernel/package.json:2`), exported at `./Role` (`:12`). The site host is unknown, so `https://<site>/`
stands for it. The repository is public (`gh repo view kriegcloud/inventory-import --json visibility` printed
`PUBLIC`).

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@id": "https://<site>/kernel/Role#page",
      "@type": "APIReference",
      "headline": "@inventory/kernel/Role",
      "description": "What a member may do, and the one comparison of roles the server decides with.",
      "url": "https://<site>/kernel/Role",
      "inLanguage": "en",
      "isPartOf": { "@id": "https://<site>/#website" },
      "about": { "@id": "https://<site>/kernel/Role#module" },
      "encoding": { "@type": "MediaObject", "@id": "https://<site>/kernel/Role.md", "encodingFormat": "text/markdown" }
    },
    {
      "@id": "https://<site>/kernel/Role#module",
      "@type": "SoftwareSourceCode",
      "name": "@inventory/kernel/Role",
      "programmingLanguage": "TypeScript",
      "codeRepository": "https://github.com/kriegcloud/inventory-import",
      "isPartOf": { "@id": "https://<site>/kernel#package" },
      "hasPart": [
        { "@id": "https://<site>/kernel/Role#Role" },
        { "@id": "https://<site>/kernel/Role#hasRole" }
      ]
    },
    {
      "@id": "https://<site>/kernel/Role#Role",
      "@type": "SoftwareSourceCode",
      "name": "Role",
      "identifier": "@inventory/kernel/Role.Role",
      "description": "What a member may do: a viewer reads, an editor also writes, an admin also manages people.",
      "keywords": { "@id": "https://<site>/categories#schemas" },
      "about": { "@id": "https://example.org/inventory-import/ontology/MemberRoleScheme" }
    },
    {
      "@id": "https://<site>/kernel/Role#hasRole",
      "@type": "SoftwareSourceCode",
      "name": "hasRole",
      "identifier": "@inventory/kernel/Role.hasRole",
      "description": "True when `role` is at least `minimum`.",
      "keywords": { "@id": "https://<site>/categories#predicates" },
      "hasPart": [
        { "@id": "https://<site>/kernel/Role#hasRole-data-last", "@type": "SoftwareSourceCode",
          "name": "hasRole (data-last)", "text": "(minimum: Role): (role: Role) => boolean" },
        { "@id": "https://<site>/kernel/Role#hasRole-data-first", "@type": "SoftwareSourceCode",
          "name": "hasRole (data-first)", "text": "(role: Role, minimum: Role): boolean" }
      ],
      "workExample": {
        "@id": "https://<site>/kernel/Role#hasRole-example-1",
        "@type": "SoftwareSourceCode",
        "name": "Compare roles",
        "codeSampleType": "code snippet",
        "programmingLanguage": "TypeScript",
        "text": "import { hasRole } from \"@inventory/kernel/Role\"\n..."
      }
    },
    {
      "@id": "https://<site>/kernel/Role#breadcrumb",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@id": "https://<site>/kernel/Role#breadcrumb-1", "@type": "ListItem", "position": 1,
          "name": "Reference", "item": "https://<site>/" },
        { "@id": "https://<site>/kernel/Role#breadcrumb-2", "@type": "ListItem", "position": 2,
          "name": "@inventory/kernel", "item": "https://<site>/kernel" },
        { "@id": "https://<site>/kernel/Role#breadcrumb-3", "@type": "ListItem", "position": 3,
          "name": "Role" }
      ]
    }
  ]
}
```

What the example shows and leaves out:

- Checker's corrections to the example. (1) The page node carried `"breadcrumb"`, whose domain is `WebPage` only;
  `APIReference` descends from `Article`, not `WebPage` (vocabulary query), so the property is removed and the
  `BreadcrumbList` stands alone in the `@graph`, as effectcn's does (its `TechArticle` has no `breadcrumb` key).
  (2) `Role`'s `description` was its JSDoc lead (lines 19-20); under the decision "the annotation is the summary of a
  schema or block" the source is the annotation's `description` (line 26), so the example now carries that. The two
  texts differ today, which is the drift that decision's law will refuse. (3) Loaded into oxigraph 0.5.13 with an
  inline `@vocab` context, the example as corrected gives 57 triples and no blank node.

- `hasRole`'s lead "True when `role` is at least `minimum`." is the first sentence of its block (line 52). Its
  overloads have no blocks today; under the dual decision each would gain one line naming its form and one example,
  and those fill the two `hasPart` nodes.
- `about` on `Role` points at the ontology's scheme IRI, built from the vocabulary's base
  (`packages/kernel/src/Terms.vocab.ts:29, 42`), which is a placeholder until something is published (erp-ontology
  decision 7, `explorations/erp-ontology/DECISIONS.md:134-142`). Publishing it on a public page publishes a placeholder.
  20 `about*("inv:...")` pointers in 7 `src` files would produce such edges (`git grep -c 'about[A-Za-z]*("inv:'`;
  checker's correction, was "23 in 10": 23 in 8 counts the three `@example` lines of `Terms.rules.ts`).
- No `dateModified`, `version` or `creativeWorkStatus`: the model holds no date, and the decision "`@since` and
  `@stability` wait for a versioned package" has the checker refuse both tags until a package is published
  (checker's correction, was "this repository writes `@since` on model blocks only": that is research 07's rule, line
  45, while its census counts 1,494 `@since` lines in 229 files, line 139).
- No `license`: 35 of 35 packages are `private` and their `license` field is `MIT` or absent (Python count over the
  35 `package.json` files).
- The category page holds `{"@type": "DefinedTermSet", "hasDefinedTerm": [{"@id": ".../categories#predicates",
  "@type": "DefinedTerm", "name": "predicates", "description": "..."}]}`; the descriptions do not exist yet (Part E).

## Part C: what JSON-LD buys, and what it does not

**Search engines.** From Google's pages, as WebFetch returned them:

- The gallery has 25 features (Article, Breadcrumb, ..., Software app, ..., Video). Neither "TechArticle" nor
  "APIReference" is a feature name.
- Article: "Article objects must be based on one of the following schema.org types": `Article`, `NewsArticle`,
  `BlogPosting`; "There are no required properties". Whether Google treats `TechArticle` as an `Article` was not
  tested; the page does not list it.
- Software app: `SoftwareApplication`, `MobileApplication`, `WebApplication`, with `name` and `offers.price` required
  and "one of" `aggregateRating` or `review` (checker, from the page's raw HTML: `offers.price` was missing here). A private library has neither; marking it up would invite a result with invented
  data.
- Breadcrumb: `itemListElement` of at least two `ListItem`s with `item`, `name`, `position`; "available on desktop".
- Sitelinks search box: removed "starting on November 21, 2024"; leftover markup causes no errors.
- AI features: "Structured data isn't required for generative AI search, and there's no special schema.org markup
  you need to add"; "You don't need to create new machine readable files, AI text files, markup, or Markdown to appear
  in Google Search"; llms.txt "will neither harm nor help".

So from Google the markup earns breadcrumbs, and only if the site is public and indexed. Research 06's question 4
(who may read the site) decides whether search engines see it at all.

**Agents.** Agents follow `llms.txt` and `.md` links (`index.md:38`). JSON-LD inside a `<script>` reaches an agent only
if it fetches the HTML and parses the block; the `.md` twin is what it reads. Nothing found says an agent harness reads
schema.org markup by preference. For agents, the twins and `llms.txt` carry the value; JSON-LD adds little.

**An internal graph.** The JSON-LD of every page, loaded into one store, is a graph of the reference: packages,
modules, exports, categories, examples, see-also edges, and `about` edges into the ontology. Two things follow:

- Most questions about the reference alone ("which exports in `predicates` have no example") the JSON model answers
  with a filter, with no RDF.
- The graph earns its keep where it meets the ontology: an export whose `about` names `inv:MemberRoleScheme` can be
  joined with the scheme's concepts in the generated SKOS (`packages/ontology/generated/inventory.skos.ttl:36, 183-191`).
  That join is the only thing here that neither the JSON model nor the Turtle answers alone.

**What it does not buy.** No ranking, no AI Overview placement (Google's own words above), and no check of the docs'
truth: a wrong description is equally wrong in JSON-LD.

## Part D: the repository's ontology machinery

**What exists.** The erp-ontology exploration graduated into `goals/erp-vocabulary` (status `done`) and
`goals/party-slice` (`explorations/erp-ontology/README.md:1-10`). Its decisions put every term fact in one TypeScript
module and generate all Turtle (decisions 2 and 5, `DECISIONS.md:106-121`), in three homes (decision 9,
`DECISIONS.md:240-251`):

| Piece | Path | Lines |
| --- | --- | --- |
| Metamodel and rules | `packages/foundation/modeling/vocabulary/src/` (`Model.schema.ts`, `Rules.rules.ts`, `Pointer.ts`, `Rdf.vocab.ts`) | 999 + 1,045 + 802 + 149 |
| The terms | `packages/kernel/src/Terms.vocab.ts`, `Terms.rules.ts` | 1,113 + 55 |
| Projector, writer, lift, reasoner gate | `packages/ontology/src/` (`Project.rules.ts` 532, `Write.rules.ts` 306, `Graph.schema.ts` 232, `Turtle.rules.ts` 213, `Lift.rules.ts` 639, ...) | 5,102 in the 17 top-level files `wc -l src/*.ts` counts (checker's correction, was 5,082 in 16); `commands/` and `internal/` not counted |
| Generated files | `packages/ontology/generated/inventory.owl.ttl`, `inventory.skos.ttl` | 588 + 254 |

The writer is the package's own, "so that the bytes are its to fix; no library serializer writes a file"
(`Write.rules.ts:1-14`); `n3` only reads (`Turtle.rules.ts:1-9`). The W3C registry it may name holds `rdf`, `rdfs`,
`owl`, `skos`, an `xsd` with three datatypes and a `dcterms` with two terms (`Rdf.vocab.ts:128-139`); schema.org is not
in it, though decision 30 fixed its namespace as `https://schema.org/` for alignment rows (`DECISIONS.md:968-974`).

**Should the reference's JSON-LD come out of it?** The evidence says no, with one reuse:

- The JSON-LD is page metadata built from the doc model; it states schema.org facts about code, not ontology terms.
  Nothing in it enters `Terms.vocab.ts`, so the vocabulary's ratification, identity-bearing parent and identity
  criterion (`Model.schema.ts:383, 570, 606-630`) have nothing to govern.
- `@inventory/ontology` exports only `./package.json` and is "Run, never imported"
  (`packages/ontology/package.json:5-10`). The docs app would have to import it or shell to it.
- Its `Graph` has no blank nodes and treats a file holding one as refused (`Graph.schema.ts:1-9`); JSON-LD's nested
  objects become blank nodes unless each has an `@id` (probe below). That rule is a good one for the reference too.
- **Reuse**: a test in the docs tool that loads every page's JSON-LD with oxigraph and asks a few SPARQL questions
  (every `hasPart` and `rdfs:seeAlso` target exists; no blank node; every `about` into `inv:` names a term the
  generated Turtle states). Oxigraph is already a devDependency (`packages/ontology/package.json`, devDependencies).

The oxigraph probe (a CommonJS file in the scratchpad, run with `node`, requiring the primary clone's
`node_modules/oxigraph`, version 0.5.13):

- `{"@context": "https://schema.org", ...}`: error "No LoadDocumentCallback has been set to load remote contexts".
- `{"@context": {"@vocab": "https://schema.org/"}, "@id": ..., "@type": "TechArticle", "name": "A", "about": {...}}`:
  5 triples, two of them on a blank node for the nested `about`.

So the published pages keep `"@context": "https://schema.org"` (what Google and effectcn write), and the checker
swaps in an inline context before parsing, or registers a loader that returns a pinned copy of the schema.org context.

**Does the code's documentation model deserve its own vocabulary?** Two options:

- *schema.org plus `rdfs:seeAlso`*: covers package, module, export, example and category with the table in Part B.
  Missing: an overload as a kind of its own (modelled as `hasPart`), stability (`creativeWorkStatus` takes a
  `DefinedTerm` or text), the export's shape (function, schema, service, layer: `additionalType` could carry it).
- *A small code ontology* (module, export, category, example, see-also, overload, form): exact, queryable without
  guessing. Cost: it would live in the vocabulary module's metamodel, which asks each class for a ratification and a
  gist parent; or in a second, lighter module, which is a second ontology source. Its IRIs must be minted and kept.

**What the identity decision implies.** On `identity/exploration`, "the RDF half of the identity package is dropped"
(answered 2026-12-03): `Term`, `Iri`, `PnLocal`, `IdentityRegistry` and the registry data, 8,206 of 11,942 source
lines with no importer, go; "code identity (which moves with the code) and term identity (versioned,
deprecate-only) are two things" (`explorations/identity/decisions/2026-12-03-the-rdf-half-is-dropped.md`). Its sibling
decisions make an identifier `<npm name>/<Name>`, e.g. `@inventory/kernel/Role`, with nothing between
(`2026-12-03-an-identifier-is-the-package-and-a-name.md`, `2026-12-03-an-identifier-starts-with-the-packages-npm-name.md`).
Three consequences:

1. Nothing in the repository mints an IRI for a piece of code any more. The reference's page URLs become the only
   IRIs code has, and they move when a module is renamed. That is the right kind of identity for documentation (it
   moves with the code) and the wrong kind for a code ontology's terms, which would want stable, versioned IRIs.
2. A code ontology would reintroduce, in a new place, the half that was just dropped for having no reader.
3. The identifier string the identity design settles fits schema.org's `identifier` directly (Part B example uses the
   jsdocs `apiFqn` form `@inventory/kernel/Role.hasRole`; the identity form is `@inventory/kernel/Role` for the
   schema's own annotation). Which separator the reference prints is a small open point. Checker's addition: it is
   not only a separator. `@inventory/kernel/Role` is also the module's import path, so under the identity form one
   string names both the module and the `Role` schema; jsdocs' `apiFqn` (`${module}.${apiName}`, `Jsdocs.ts:2102`)
   keeps them apart as `@inventory/kernel/Role` and `@inventory/kernel/Role.Role`. And `Role` is three exports (the
   schema value, the type, the `Role` namespace), which jsdocs records as separate APIs by `kind` and `bucket`
   (`apiId`, `:2043-2045`); the example's one `#Role` node stands for all three.

## Part E: what the jsdocs model gives each output

The model is `JSDocModel` (`Jsdocs.ts:1888-1895`): `version: 3`, `generatedBy`, `generatedAt`, `inputHash`, `files`,
`apis`. Each file (`JSDocModelFile`, `:1875-1880`) has `file`, `hash`, `diagnostics`, `imports` and the parsed
`moduleJSDoc` (raw text and range, `:121-124`). Each API (`JSDocApi`, `:380-404`) has 19 fields: `id`
(`<kind>:<bucket>:<apiFqn>`, `:2043-2045`), `kind`, `moduleName`, `apiName`, `localName`, `signature`,
`parentApiName`, `apiFqn`, `hasFqnCollision`, `bucket` (`value` or `type`, `:14`), `importable`, `namespacePath`,
`memberPath`, `source` (file, path, range), `description` (`short`, `whenToUse`, `details`, `gotchas`, `:96-101`),
`examples` (`title`, `body`, `code`, `:109-113`), `tags` (`category`, `since`, `stability`, `deprecated`, `default`,
`:366-372`), `see` (each link `Resolved` to an `apiId` or `Unresolved`, `:327-337`), `importGuidance`.

| Output field | Model field | State |
| --- | --- | --- |
| Export name, identifier | `apiName`, `apiFqn` | present |
| Lead, `description` | `description.short` | present |
| Twin's sections | `whenToUse`, `details`, `gotchas` | present |
| Examples (`workExample`, twin code blocks) | `examples[].title/body/code` | present |
| Category (`keywords`) | `tags.category` | present as a free string; no definition |
| `rdfs:seeAlso` | `see[].links[].resolution.apiId` | present; the URL is derived from the target's module and name |
| Import line in the twin | `importGuidance.importDeclaration` | present for value root declarations only (`:2047-2052`) |
| Stability, deprecation | `tags.stability`, `tags.deprecated` | `deprecated` present. `stability` is typed non-null (`"stable" \| "unstable" \| "experimental"`, `Jsdocs.ts:132`) while the `@since`/`@stability` decision refuses the tag here, so the port must make it optional or drop it (checker's addition) |
| Source link | `source.file`, `source.range` | present; a range in characters, not lines, and no commit |
| Package name | `moduleName` up to its subpath | derivable |
| Module page's lead and description | `files[].moduleJSDoc.raw` | **raw only**: no `JSDocApi` of kind module (`:296`), sections not split |
| Package description (`llms.txt` line) | none | **missing**; `package.json` `description` has it, 35 of 35 |
| Per-overload block (dual decision) | none | **missing**; overloads are deduplicated by shape (`:2995`) and joined into one `signature` string (`:3015-3030`) |
| Export shape (function, schema, class, service, layer) | `bucket` and the `signature` text | **missing** as data |
| Schema annotations (`description`, `identifier`, `examples`, `about*` pointer) | `description.short`, for the description only | the `description` arrives as the JSDoc lead once the fixer of the decision "the annotation is the summary" runs; `identifier`, `examples` and the `about*` pointer are **missing**; research 02 notes an annotation "never reaches the JSON model" (line 326) |
| Page URL, `@id` | none | **missing**; a rule from package, module and name |
| `dateModified`, version | `generatedAt` per run, file `hash` | **missing** per export; a commit or a hash change date would serve |
| Category definitions (`DefinedTerm.description`) | none | **missing**; Effect's skill lists 50 categories by group with boundary sentences, no definition each (`E/.agents/skills/jsdocs/categories.md:8-24`) |

So the port needs, beyond Effect's model: a module record with its parsed sections, an `overloads` list with each
form's own lead and example, the export's shape, the schema annotations including the ontology pointer, a page path,
and a category file. `llms.txt` needs the package descriptions read from `package.json`.

## What I did not read or run

- Google's pages were read through WebFetch's summary, not raw; none showed a last-updated date. I did not run the Rich
  Results Test on a `TechArticle` or `APIReference` page.
- Other code ontologies (for example SEON or CodeOntology): not searched.
- `https://llmstxt.org/intro.md` and `ed.md`; the Mintlify and Lighthouse pages the spec links.
- effectcn's source (`prerender/`), and its HTTP headers beyond one `curl -sI`, which printed no `Link` or
  `Content-Type` line.
- `Jsdocs.ts` beyond the model types, `apiId`, `importGuidance`, `makeApi` and the signature join; the skill's
  `declarations.md` and `examples.md`.
- `@beep/vocabulary`'s `Rules.rules.ts` and `Pointer.ts`, `Project.rules.ts` beyond its exports, `Lift.rules.ts`;
  erp-ontology decisions beyond 2, 5, 6, 7, 9 and 30; the identity exploration's research reports.
- beep-effect's `apps/oip-web` has an `llms.txt` route (`apps/oip-web/src/app/llms.txt/route.ts`) and SEO content
  (`OipSeo.ts`), found by `git grep`; not read.
- I measured no `llms-full.txt` size and built no page. No check was run.

Checker's pass (2026-12-03): re-fetched `llmstxt.org` `index.md` and `changes.md` and re-read every cited line; re-ran
the effectcn, effect.website and ui.effect.website fetches (sizes, status, content types, link relations, the
JSON-LD `@graph`; effectcn.com now redirects to www); re-queried the schema.org vocabulary for all ten types and
twenty properties; re-read Google's AI features, Article, Software app, Breadcrumb and gallery pages from raw HTML;
re-opened the `HtmlHead.ts`, launch page, `vite.config.ts`, `LLMS.md`, ai-docgen, `Jsdocs.ts` and `categories.md`
lines; re-counted packages, export keys and modules, licences, `about*` pointers, the vocabulary and ontology files;
re-read `Role.schema.ts`, the erp-ontology decisions 2, 5, 7, 9 and 30 and the identity decisions on
`identity/exploration`; re-ran the oxigraph probe and loaded the filled example. Corrected in place: findings 5, 7
and 10, the module count and the draft `llms.txt` import line in Part A, the class count, the example's `breadcrumb`
and `Role` description, the pointer count, the `@since` line, the Software app requirements, the ontology line
count, two Part E rows, identity consequence 3, and questions 1 to 3.

## Questions for Benjamin

1. **Which schema.org shape do the pages carry?**
   - **(Recommended) `APIReference` pages with `SoftwareSourceCode` nodes per module, export, overload and example,
     `DefinedTerm` categories, a standalone `BreadcrumbList` (`breadcrumb` is a `WebPage` property), and
     `rdfs:seeAlso` for `@see`; every node with an `@id`.** It is the
     effectcn shape extended to exports, it uses only defined schema.org terms, and the ids let one test load the whole
     site as a graph.
   - The same with no export nodes: page, module and breadcrumb only. Smallest, and enough for Google's breadcrumb, but
     the graph has no exports.
   - Our own small code ontology beside schema.org. Exact, but it brings back minted code IRIs the identity work just
     dropped, and it needs a home outside the ratified vocabulary.
2. **Erp-ontology decision 7 keeps the `example.org` placeholder "until something is published". Is the reference
   site that something, for the 20 `about*` pointers it would print?**
   - **(Recommended) No: the pages carry no ontology IRI; the twin names the term as text (`inv:MemberRoleScheme`).**
     Nothing placeholder goes public, and decision 7 stays as it is; the join with the SKOS file waits for the
     namespace.
   - Yes: publishing the reference starts decision 7's cutover (approve a publication base, regenerate every Turtle
     file), and the pages carry the real IRIs from the first release.
   - Print the placeholder IRIs now and regenerate the pages at the cutover: the internal graph gets its join today,
     and anyone outside who stored an IRI by then holds a dead one.
3. **How are the agent files laid out?**
   - **(Recommended) A root `llms.txt` listing the 32 packages that export modules, one `llms.txt` per package listing
     its modules (up to 241 lines), a `.md` twin per module page, `rel="alternate"` and `rel="describedby"` on every
     page, and `llms-full.txt` per package only.** v2's path rule makes the per-package file the one an agent uses; a
     whole-repository `llms-full.txt` over 8,794 exports would not fit a context (not measured).
   - One root `llms.txt` listing all of about 980 modules, plus one root `llms-full.txt`, as effectcn does at its
     smaller size (53 links).
   - Twins and `llms.txt` only, no `llms-full.txt`: the spec does not define it.
4. **Where is the JSON-LD made and checked?**
   - **(Recommended) A pure function in the docs tool from the JSON model to `HtmlHead.jsonLd`, with a test that loads
     every page's JSON-LD into oxigraph (inline context) and refuses blank nodes and dangling ids.** It reuses the
     ontology's dependency and its no-blank-node rule without importing a package that is "run, never imported".
   - Through `@inventory/ontology`: add `schema` to the RDF registry, build a `Graph` per page and add a JSON-LD writer
     beside the Turtle writer. One RDF path in the repository, at the cost of a docs dependency on the ontology package
     and a second serializer to own.
