---
type: Research
title: Effect UI and the reference site
description: What "effect ui" is on 2026-12-03 (Effect's own Elm-architecture UI library, moved into effect 4.2.0 as effect/ui, not a React or shadcn kit), how effect.website builds its API reference (TypeDoc JSON into Astro, not docgen), what this repository would host a docs app on, and the options for the pipeline from a doc model to markdown and HTML.
tags: [documentation, publishing, effect-ui, research]
---

# Effect UI and the reference site

Read on 2026-12-03. Web pages were fetched with the firecrawl CLI and `curl`; GitHub with `gh` until its API rate
limit ran out, then with a shallow `git clone`. Local paths are in the worktree
`.claude/worktrees/documentation` (branch `documentation/exploration`, at `79d29c24`) unless they start with
`/home/elpresidank/YeeBois/references/` (the Effect checkout at `07c9262e`, 2026-12-03). Clones and scrapes are in
the session scratchpad and are not kept.

The short version: "effect ui" is not a styled component kit for React. It is Effect's own frontend framework
(Elm architecture, its own renderer, 57 headless kit modules). Since effect 4.2.0 (published 2026-12-02) it ships
inside the `effect` package that this repository already pins. Our design system is shadcn on Radix and React. The two
do not overlap in code. They meet in two places: the token names in the CSS, and Tailwind v4.

## Part A: what Effect UI is today

### Who, what, how mature

- **Publisher and history.** It was announced on 2026-11-26 as "a frontend library built on Effect and the Elm
  Architecture", in "public preview" (`https://ui.effect.website/article.md`, lines 3, 5, 7). It came from Foldkit:
  "Foldkit 0.x will keep getting critical bug fixes until Effect UI ships with an upgrade guide" (article.md:684).
- **The repository moved.** `Effect-TS/ui` (MIT, created 2026-11-15, 505 stars) is now **archived**
  (`gh repo view Effect-TS/ui --json isArchived` returned `true`; its last commit is 2026-11-30). The code was moved
  into the Effect monorepo on 2026-12-01 by PR #11180, "Move Effect UI into the effect monorepo as effect/ui"
  (`git log --reverse -- packages/ui` in the Effect checkout). The changelog entry reads: "Add `effect/ui` … Its API
  is unstable and may change in minor releases" (`packages/effect/CHANGELOG.md:137`).
- **Version.** `effect@4.2.0` was published 2026-12-02T04:38Z (`npm view effect time`). Its `exports` has 7 public
  `./ui` entries (source `packages/effect/package.json:70-80`): `effect/ui`, `effect/ui/html`, `effect/ui/kit`,
  `effect/ui/testing`, `effect/ui/html/testing`, and two type-only entries (`MarkdownContent`,
  `HtmlServerViteDocument`); three more (`./ui/internal/*`, `./ui/html/internal/*`, `./ui/kit/internal/*`, lines
  97-99) are `null`, i.e. blocked. [Checker: the report said "10 entries"; 10 counts the three blocked ones.] The
  DevTools, terminal and native hosts are separate packages at 4.2.0 (`packages/ui/{devtools,opentui,native}/package.json`).
  Every module is tagged `@stability unstable` (`packages/effect/src/ui/index.ts:2`). The article's install line
  (pkg.pr.new snapshots, "Effect UI isn't on npm yet", article.md:665) is already out of date.
- **This repository already has it.** The root catalog pins `"effect": "4.2.0"` (`package.json:200`), so
  `effect/ui` costs no new dependency. The agent skill's module index already lists `effect/ui/*` with the note "the
  app renders with React and @effect/atom-react" (`.agents/skills/effect-first-development/references/module-index/README.md:48-57`).
  I could not confirm the installed copy: the worktree has no `node_modules`, and I was told not to run `bun install`.

### What it is built on

- **Not React, not a shadcn registry, not Base UI.** A Component is "a mini Elm Architecture program" with its own
  Model, Messages, `update` and `view` (article.md:17). Views are built with an `h` builder
  (`h.div.class("counter").children(...)`, article.md:100). "Effect UI and Effect UI Kit have zero third-party runtime
  dependencies" (article.md:13). It renders through hosts: a browser host, a server host for HTML and a test host
  (article.md:614). There is also a React Native host that draws through Fabric "without React" (article.md:616).
- **Base UI is the reference for coverage, not a dependency.** "The kit covers every component in Base UI, plus
  Calendar, RangeCalendar, DateField, …" (article.md:417).
- **The kit is headless.** "Each handles keyboard, focus and ARIA while you write the markup and styles"
  (article.md:415). There is no stylesheet, no token set and no Tailwind in `effect/ui`.
- **Tailwind lives in the examples.** The launch page (`examples/ui/launch/package.json`) uses `tailwindcss ^4.3.5`,
  `@tailwindcss/vite`, `shiki ^4.6.0` (build time only), `lucide` and Inter and JetBrains Mono fonts. It deploys to
  Cloudflare as static assets (`examples/ui/launch/wrangler.json`: `"assets": {"directory": "./dist"}` and the custom
  domain `ui.effect.website`).
- **The styled layer is a separate, very new repository.** `Effect-TS/effectcn` (created 2026-12-02, 3 stars, no
  licence file per `gh repo view`) describes itself as "Every `@effect/ui-kit` component as a styled file you copy into
  your project. Each component is one Tailwind CSS file" (effectcn `README.md:3-5`). It *is* a shadcn registry: its
  components are installed with "the shadcn CLI … `shadcn add @effectcn/<name>`" (effectcn `AGENTS.md:5,147`). It has
  47 files in `src/ui/` (`gh api …/contents/src/ui --jq length`). It still depends on the archived repository's
  snapshots `@effect/ui@…@9a74c827` and `effect: 4.1.6` (effectcn `package.json`), so it predates the move.

### Installing components

- **The kit.** `import { Button } from "effect/ui/kit"` (in 4.2.0; the article's form is `@effect/ui-kit`,
  article.md:31). Nothing is copied.
- **Styled components.** `shadcn add @effectcn/<name>` copies a Tailwind-styled file into the project (effectcn
  `AGENTS.md:147`). Its tokens use the shadcn names: `bg-background`, `bg-popover`, and also `--brand`,
  `--brand-soft` and `--brand-wash` (effectcn `src/styles/tokens.css`, header comment and `:root`). There are 16
  themes, light and dark (effectcn `README.md:18`). Dark mode is a `dark` class on the root (tokens.css header).

### What a reference site needs, and whether Effect UI has it

The 57 kit modules are from `ls packages/effect/src/ui/kit/*.ts | grep -v index.ts | wc -l`. The article says 55
(article.md:415), and `Sortable` and `SortableGroup` were added since.

| Need | In effect/ui 4.2.0 | Where |
| --- | --- | --- |
| Markdown to view | **Yes**: a typed document tree (CommonMark without raw HTML, GFM tables, strikethrough, task lists, "island" directives that render your own views), and a Vite plugin that compiles `.md` to JSON at build time with frontmatter checked by a Schema per path glob | `packages/effect/src/ui/html/Markdown.ts:1-28` (1,041 lines), `MarkdownVite.ts:52-86` |
| Static prerender and SSR | **Yes**: `HtmlServerVite.plugin` prerenders listed routes in `vite build` | article.md:660; `examples/ui/launch/src/entry.server.ts:25` (`export const prerender = ["/"]`) |
| Head tags (title, meta) | Yes: `Head`, `HtmlHead` | `packages/effect/src/ui/Head.ts`, `html/HtmlHead.ts` |
| Typed routing | Yes: `Route`, `Router`, `BrowserRouter` | article.md:656 |
| Sidebar navigation | Partial: `NavigationLinks`, `NavigationMenu`, `ScrollArea` (headless) | kit listing |
| Search or command palette | Parts only: `Autocomplete`, `Combobox`, `Dialog`. No search index | kit listing |
| Code block with highlighting | **No.** The launch page tokenises with `shiki`'s `codeToTokens` inside its own `vite.config.ts` | `examples/ui/launch/vite.config.ts:7` |
| Tabs | Yes (headless) | `kit/Tabs.ts` |
| Table of contents | No module. Can be derived from the Markdown document's `Heading` nodes. The launch page draws its own TOC rail (`href="#anatomy-of-a-component"` … in the served HTML, `curl -s https://ui.effect.website/ \| grep -o 'href="#[^"]*"'`), so the pattern exists in example code | `html/Markdown.ts:251` |
| Callouts, cards, breadcrumbs, typography/prose | **No.** The Markdown example renders with `.class("prose")`, which is Tailwind typography and has to be supplied | `html/Markdown.ts:24` |
| Dark mode and tokens | No. effectcn supplies them | effectcn `src/styles/tokens.css` |
| A docs template | **No.** Its 16 examples are apps: auth, routing, snake, domains, launch, … (`ls examples/ui`). The launch page is one long article, not a docs layout. effectcn's showcase is the nearest thing: a page per component, prerendered, plus `llms.txt` | effectcn `README.md:22-37` |

**Prior art for LLM output.** effectcn's build writes "a Markdown twin of every component and docs page
(`/components/select.md`), `llms.txt` and `llms-full.txt`", along with `sitemap.xml` and per-route static HTML
(effectcn `README.md:22-33`). The launch page serves `/article.md` beside its HTML (`curl` gave 200 and 31,150 bytes;
built in `examples/ui/launch/vite.config.ts:178-201`). `https://ui.effect.website/llms.txt` returned 404 with an
empty body.

**Hosting it with Alchemy.** Our vendored Alchemy (`2.0.0-beta.88`) already has `Cloudflare.Website.EffectUI`. It
handles browser-only, server-rendered and prerendered apps. "Without `serverOutDir`, the build keeps only the
prerendered pages and the site deploys as assets, with no Worker code" (`package/lib/Website/EffectUI.d.ts:94-96` in
`vendor/alchemy/alchemy.run-cloudflare-3b8fa1b.tgz`). It "Requires `@alchemy.run/frontend-frameworks`"
(EffectUI.d.ts:35), and that package is in neither `vendor/alchemy/` nor any `package.json` here (`grep` found 0
hits). `Cloudflare.Website.StaticSite` (StaticSite.d.ts:241) does not need it. The same tarball also has `Astro`,
`Vocs` and `Vite` website resources (`tar -tzf … | grep Website`).

## Part B: how Effect publishes its API reference, and three other generators

### effect.website (Effect-TS/website, cloned at `59f6ca5c`, 2026-12-03)

- **The site** is Astro 7 with React 19, Tailwind 4, `@base-ui/react`, Expressive Code and Shiki
  (`apps/web/package.json` dependencies). It does not use Starlight: no `starlight` in `apps/web/package.json`. It
  does not use effect/ui either.
- **The API reference comes from TypeDoc, not docgen.** `packages/api-reference` depends on `typedoc 0.28.20`
  (`packages/api-reference/package.json`). `Generate.ts` runs TypeDoc per package export and writes one JSON per
  module plus a `manifest.json` per package and per channel, into `apps/web/.data/api-reference/<v3|v4>`
  (`Generate.ts:98-100, 200, 213, 296`). It works around two mismatches: "Effect uses TypeScript 7, while TypeDoc
  currently requires TypeScript 6" (Generate.ts:251), and "Effect uses untagged leading JSDoc for module docs, while
  TypeDoc requires an explicit file tag" (Generate.ts:317). The JSON is decoded with a Schema of TypeDoc's project
  reflection (`src/Reflection.ts:8,32`).
- **Effect's section headers become page headings.** `comment-sections.ts` turns each bold-only paragraph
  (`**When to use**`, `**Details**`, …) into an `<h4>` styled as a section heading
  (`apps/web/src/features/api-reference/comment-sections.ts:4-20`). The layout Benjamin wants is therefore already
  rendered this way on effect.website.
- **Pages** are `src/pages/docs/[version]/api/[package]/[...module].astro`, with 16 files in
  `src/features/api-reference/`, 8 of them Astro components (sidebar, mobile nav, stability badge, code example,
  declaration, section heading, badge) and 8 TypeScript modules (`ls apps/web/src/features/api-reference`).
- **Versioning** is per major channel. `--version must be a major-version channel such as v3 or v4`
  (Generate.ts:89-91). A snapshot is keyed by the full v3 and v4 commit SHAs (`cli.ts:24-29`), stored as a tagged
  snapshot and restored in CI (`.github/workflows/preview.yml:142-149`, `deploy.yml:10-11`).
- **Search** is a hosted vector store. `@mixedbread/sdk` is called from `src/features/search/service.ts:2,31` behind
  an `HttpRouter` route (`src/pages/api/search.ts`), and the store id is a deploy secret `MXBAI_VECTOR_STORE_ID`
  (`alchemy.run.ts:14`). That is a paid external service.
- **Deploy** is Alchemy: `Cloudflare.Website.Astro("WebsiteWorker", …)` with a D1 database (`alchemy.run.ts:30`).
  That is the same tool and the same cloud as this repository.
- **Markdown for LLMs.** Guide pages get a prerendered `.md` route (`src/pages/docs/[version]/[...markdown].ts:1-16`),
  for v4 only (`src/features/docs/markdown.ts:31`). I found no such route for API pages. On the live site,
  `https://effect.website/llms.txt` returns 404. The guide twins are deployed: `…/docs/v4/getting-started.md` and
  `…/docs/v4/onboarding.md` return 200 (`curl -s -o /dev/null -w '%{http_code}'`). [Checker: the report probed
  `…/docs/v4/getting-started/introduction.md`, a page that does not exist in v4 (it redirects to
  `/docs/v4/getting-started`; the v4 content is `apps/web/src/content/docs/v4/getting-started.mdx`), and left this
  unresolved.]

### Effect's own tools (Effect checkout, `packages/tools/`)

- **`@effect/docgen` 4.2.0** prints Markdown with Jekyll front matter (`nav_order`, `parent: Modules`,
  `docgen/src/Printer.ts:356-360`) into `outDir` (default `docs`, README.md:138). This is the GitHub-Pages style.
  effect.website does not consume it.
- **`@effect/jsdocs`** is private and not on npm (`npm view @effect/jsdocs` printed nothing). It writes a JSON
  **model** of every public API (`Jsdocs.ts`, 3,598 lines). Effect UI used it with `"output": ".data/jsdocs.json"`
  (`Effect-TS/ui/jsdocs.config.json`). Each record (`JSDocApi`, Jsdocs.ts:380-404) has the signature, source range,
  `importGuidance`, and `see` links resolved to API ids (`Resolved` or `Unresolved` with `not-found`/`ambiguous`,
  Jsdocs.ts:327-337). Its `description` is already split into `short`, `whenToUse`, `details` and `gotchas`
  (Jsdocs.ts:96-101), and its examples into `{title, body, code}` (Jsdocs.ts:109-113). This is the closest
  existing thing to the "docgen model" a site would read. The Effect monorepo runs it on itself too: its root
  `jsdocs.config.json` writes `.data/jsdocs.json` over `packages/**/src`, and CI runs `pnpm jsdocs --check`
  (`.github/workflows/check.yml:29`). No workflow there runs `docgen` (`grep -n docgen .github/workflows/*.yml` finds
  only `ai-docgen`, which builds the hand-written `LLMS.md` from `ai-docs/src`, root `package.json:37`).
- **Effect's layout rules forbid some of the tags Benjamin asked for.** The checker allows only `deprecated`, `see`,
  `stability`, `category` and `since` on a declaration (Jsdocs.ts:1485-1486). On a member it adds `default` and drops
  `category`; on a module it drops `category` (Jsdocs.ts:1487-1490). `@example` is refused: "use a canonical **Example** (Title) section" (Jsdocs.ts:1501). Any other
  tag is refused as `forbidden-tag` (Jsdocs.ts:1505-1511). `**When to use**` must start with "Use to", "Use when",
  "Use as" or "Use with" (Jsdocs.ts:1108, 1228). So Effect's checker refuses `@param`, `@returns` and `@typeParam`.
  Benjamin wants all three.
- beep-effect's extension is `@beep/repo-docgen` 0.0.2 (`/home/elpresidank/YeeBois/projects/beep-effect/packages/tooling/tool/docgen/package.json`)
  and adds `ProofManifest.ts` and `Version.ts` to the upstream file set. I did not read it: the sibling report
  `01-effect-docgen.md` covers docgen.

### Comparable generators (for reference only)

| Generator | Version (npm, 2026-12-03) | What it gives |
| --- | --- | --- |
| TypeDoc + typedoc-plugin-markdown | 0.28.20 / 4.14.1 | Markdown output "CommonMark, GFM, and MDX-compatible", with companion themes for Docusaurus, VitePress and wikis (`typedoc-plugin-markdown.org/docs`, Features). TypeDoc's JSON is what effect.website reads. It needs TypeScript 6 (effect.website Generate.ts:251), and this repository is on `typescript ~7.0.2` (`package.json` catalog) |
| API Extractor + api-documenter | 7.60.2 / 7.30.21 | Three outputs: an API report for review, `.d.ts` rollups, and a "doc model" JSON per project that api-documenter turns into a site "or … inputs for a custom documentation pipeline" (`api-extractor.com/pages/overview/intro/`). Uses TSDoc tags |
| Starlight + starlight-typedoc | 0.43.2 / 0.23.3 | An Astro docs theme. The plugin uses "TypeDoc and typedoc-plugin-markdown to generate documentation from TypeScript code" into Starlight's content collections (`starlight-typedoc.vercel.app/getting-started/`). Search via Pagefind (1.6.0), static |
| Fumadocs (core + typescript) | 16.19.9 / 5.6.3 | "The React.js library for building a documentation website" (npm description). `fumadocs-typescript` is not an API-reference generator: it gives an `AutoTypeTable` MDX component that "generates a table for your docs based on TypeScript definitions", server-component only or through a build-time MDX integration (`https://fumadocs.dev/docs/ui/components/auto-type-table.md`, found through `https://fumadocs.dev/llms.txt`; the TypeScript integration URLs the report tried all 404). Fumadocs itself serves `llms.txt` and a `.md` twin per page |

## Part C: what this repository would host a docs app on

### The stack today

- **The app** is one Vite build of a Worker and a React SPA (`docs/architecture.md:315`). It deploys as
  `Cloudflare.Website.Vite("Website", { rootDir: app, main: "src/server/worker.main.ts", assets: { notFoundHandling:
  "single-page-application", runWorkerFirst: ["/api/*"] } … })` (`packages/infra/src/Inventory.stack.ts:267-274`).
  The stage plan decides what each stage gets (`docs/architecture.md:392-399`). A pull request gets a preview
  `pr-<n>`, `main` gets staging, and a tagged release branch gets production (`docs/releasing.md:14-18`). No agent
  deploys (`docs/architecture.md:400-403`).
- **The workspace already globs `apps/*`** (`package.json:7`), so an `apps/docs` folder would be a workspace with no
  edit to that list.
- **No package is published.** "The packages are Turborepo's Internal Packages: none is published, so none has a
  version of its own" (`docs/releasing.md:22-24`). So API versions can only be app releases (`v<major>.<minor>.<patch>`
  tags) or commits.

### @inventory/ui against Effect UI

- **@inventory/ui** is "the vendored shadcn, Dice UI and tablecn components" (`packages/foundation/ui-system/ui/package.json`,
  `description`). It has 67 component files in `src/components/`. 42 of them import `radix-ui`/`@radix-ui` and 1
  imports `@base-ui/react` (`combobox.tsx`) (`grep -l` counts). `components.json` uses style `new-york` and Tailwind
  CSS variables (`apps/inventory/components.json`). React `^19.3.1`, Tailwind `^4.3.5`, `radix-ui ^1.8.1`,
  `@base-ui/react ^1.9.0` and `cmdk ^1.1.1` are in the catalog (`package.json:172,196,210,217`).
- **It already has most of a docs chrome**: `sidebar`, `breadcrumb`, `command` (cmdk), `tabs`, `card`,
  `scroll-area`, `navigation-menu`, and `alert` and `kbd` for callouts and key hints
  (`packages/foundation/ui-system/ui/package.json:23,28,33,39,54,61,67,71,81`). It has no
  code-highlighting block: `Code.component.tsx` is a `font-mono` span for SKUs (lines 17-19). It has no Markdown
  renderer.
- **Overlap: none in code, some in CSS.**
  - Primitives: Radix and React on our side, Effect's own kit and its own renderer on theirs. No component can be
    shared. An Effect UI view cannot render a React component. The reverse is possible only by mounting it into a DOM
    node or as a custom element (article.md:661).
  - State: ours is atoms with `@effect/atom-react`, and `useState` and the other hooks are refused (`docs/ui.md:77-84`).
    Theirs is Model/update in each Component. Our state laws do not read an Elm-style `update`.
  - Tokens: **the same names.** Ours are `--background`, `--foreground`, `--popover`, `--primary`, `--muted`,
    `--sidebar` and `--brand` (`packages/foundation/ui-system/ui/src/theme.css:58-110`), all through `@theme inline`
    (theme.css:181). effectcn uses `--background`, `--foreground`, `--card`, `--popover` and also `--brand`. Both are
    Tailwind v4 with a `dark` class (theme.css `@custom-variant dark`). So `theme.css` could style effect/ui markup with
    the same class names, `bg-background text-muted-foreground`, without effectcn's tokens.
  - Fonts: ours are IBM Plex Sans and JetBrains Mono (theme.css:9-33). The launch page uses Inter and JetBrains Mono.
- **A rule stands in the way.** `docs/ui.md:16`: "Compose them. Do not add another UI library." It is written for the
  app's screens, but it names no exception for a second app. Using effect/ui for `apps/docs` is Benjamin's call.

### What `apps/docs` would physically need

- **No command makes it.** `create-package` offers context, drivers, foundation, tooling and ui-system. "an app is a
  design of its own, and the command makes none" (`docs/standards/new-packages.md:22-34`). "A package of a family
  the command does not offer is a design question for Benjamin, not a copy" (new-packages.md:74-75).
- **Files, if built on effect/ui with static output:**
  - `apps/docs/package.json` and its tsconfigs.
  - `vite.config.ts` with `effect/ui/html/HtmlServerVite` and `effect/ui/html/MarkdownVite`, the pattern of
    `examples/ui/launch/vite.config.ts:3-4,219-222`.
  - `src/entry.server.ts` exporting `prerender`.
  - A stylesheet importing `@inventory/ui`'s `theme.css` or its own tokens.
  - A highlighter at build time (Shiki, a new dev dependency).
  - A generated data folder of the model's JSON.
  - A stack entry in `packages/infra/src/Inventory.stack.ts`: either `Cloudflare.Website.EffectUI`, which needs
    `@alchemy.run/frontend-frameworks` vendored like the other Alchemy tarballs, or `Cloudflare.Website.StaticSite`,
    which does not.
- **Files, if built on React:** the same Vite app shape as `apps/inventory` (`components.json`, `@source` lines,
  `screenPackages`, new-packages.md:61-62), plus a prerender step that Vite does not give on its own.
- **Laws it would meet.** The repository's checks (`atoms`, `block-files`, `effect-imports`, `scripts:check`) run on
  every workspace. An effect/ui app would hit the atoms law's spirit and the "no `.mjs`/script" rule (CLAUDE.md,
  "Commands only"): any generator step must be an `effect/cli` command. I did not run `bun run check` on a trial
  app.

## Part D: designs for model → markdown → HTML

All three below assume one **JSON model** per package, shaped like `JSDocApi` (Jsdocs.ts:380-404) and extended with
`params`, `returns` and `typeParams` and with schema and Alchemy annotations. The markdown and the HTML are both
renderings of that model, never sources.

| | A. Static prerender (effect/ui `HtmlServerVite`, no Worker) | B. Vite SPA reading the JSON | C. MDX in a docs framework (Astro/Starlight or Fumadocs) |
| --- | --- | --- | --- |
| Input | model JSON imported at build | model JSON fetched at run time | markdown/MDX written per module by a generator (typedoc-plugin-markdown style) |
| Output | one HTML file per module page, plus `.md` twins | one `index.html`, every page drawn in the browser | HTML per page from the framework |
| Works with JS off, and for crawlers and agents reading HTML | yes | no | yes |
| New dependency | none for the framework (effect 4.2.0 is pinned); Shiki; Alchemy `frontend-frameworks` or `StaticSite` | none (React and @inventory/ui exist) | Astro or Next and its stack, a third UI toolchain |
| Fits "commands only" | generator as an `effect/cli` command, site build as `vite build` | same | the framework's own build plus a generator command |
| Hosting | `Website.EffectUI` or `Website.StaticSite`, assets only (EffectUI.d.ts:94-96) | `Website.Vite` with SPA fallback, like the app (Inventory.stack.ts:267-273) | `Website.Astro` exists in the vendored Alchemy |
| Risk | effect/ui is `@stability unstable` (index.ts:2) and moved repository last week; no code block, TOC, callout or prose components | SEO and `.md` twins need a separate build step anyway | effect.website's own route; drifts from the model and from Effect-native code |

**Search.** A prerendered site can ship a static index: Pagefind (1.6.0) over the HTML, or our own JSON index from
the model fed to the kit's `Autocomplete`/`Combobox` or to `cmdk`. effect.website's Mixedbread store is a paid hosted
service (alchemy.run.ts:14). Under the global rule against new paid endpoints, that is not an option without
Benjamin.

**Versioning.** No package has a version here (releasing.md:22-24). Two shapes:

- One site per stage. The preview, staging and production of the docs follow the app's stages, so "the reference at
  v0.7.0" is the production deploy of that tag.
- Channel folders. One folder per release, frozen, like effect.website's per-major snapshot keyed by commit
  (cli.ts:24-29).

The first costs nothing extra. The second needs snapshot storage.

**What falls out for free from a model-first pipeline (A or B):**

- `/<package>/<module>.md` per module, printed from the same model as the HTML.
- `llms.txt` as an index of those files, and `llms-full.txt` as their concatenation. effectcn's build writes all
  three (README.md:28-30).
- A per-API JSON for agents, the model itself.
- `@see` links that fail the build when `Unresolved` (Jsdocs.ts:327-337).

The `.md` twins are also what agents in this repository would read instead of the source. C gets the markdown but not
the resolved links or the JSON.

## What I did not read

- The rest of `ui.effect.website`: the site has one page, the article, and I read it whole. The archived repository's
  `LLMS.md`, `ai-docs/`, `packages/ui-kit/README.md` and every example but `launch`: GitHub's API rate limit
  ran out mid-session.
- effectcn's `prerender/plugin.ts`, `prerender/registry.ts`, `docs/adr/` and its showcase source. I read only its
  README, its AGENTS.md (searched), its package.json and the top of `tokens.css`.
- effect.website's `ApiReference.ts` (986 lines), `Snapshot.ts`, the Astro page components, `DESIGN.md` and the full
  workflows. Fumadocs beyond its `AutoTypeTable` page (checker filled that row). Vocs (its npm description is empty).
- `docs/architecture.md` lines 1-224 and 425-628, `goals/ui-packages`, `goals/ui-grammar` and `goals/infra` beyond
  their headers and a search for "effect ui", "base ui", "radix" and "docs app" (no hits about a docs app). I did not
  read `docs/kit.md`, `docs/index.md` or `explorations/ideal-architecture/BRIEF-ui-packages.md`, beyond line 129 found
  by search.
- beep-effect's docgen source (sibling report 01 covers it). The installed `node_modules/effect` (absent in the
  worktree).
- I ran no build, no trial app and no check.

## Questions for Benjamin

1. **What should the reference site be built on?**
   - **(Recommended) effect/ui, as its own app `apps/docs`, prerendered to static HTML, styled with
     `@inventory/ui`'s `theme.css` token names.** It is what you named. It is already in the pinned `effect@4.2.0`.
     It gives Markdown-to-JSON at build, prerender and typed routes, and it deploys as assets through Alchemy's `Website.StaticSite` (or `Website.EffectUI` once
     `@alchemy.run/frontend-frameworks` is vendored). Its gaps
     (code block, TOC, callouts, prose) are small for a static site. It needs a written exception to `docs/ui.md:16`
     for this app only, and its API may change in a minor release.
   - React with `@inventory/ui`: the sidebar, breadcrumb, command and tabs already exist, and no new framework is
     needed. But there is no prerender or Markdown pipeline, so both would have to be built.
   - Astro, as effect.website does: a proven docs route, but a third UI toolchain beside React and effect/ui.
2. **What is the source the site reads?**
   - **(Recommended) A JSON model per package in the `JSDocApi` shape (sections already split, `@see` resolved),
     printed by our docgen and extended with params, returns, type params and annotations.** HTML, `.md` twins and
     `llms.txt` all come from it, and an unresolved link fails the build.
   - docgen's Markdown files as the source (Jekyll front matter, `Printer.ts:356`): simplest, but the site would have
     to parse back what docgen flattened.
   - TypeDoc JSON as effect.website uses: rich types, but it needs TypeScript 6 (Generate.ts:251), and this
     repository is on 7.
3. **Effect's checker refuses `@param`, `@returns` and `@typeParam` (Jsdocs.ts:1485-1511). Do we follow Effect or
   your list?**
   - **(Recommended) Allow them and render them as their own sections.** You asked for them, and a `dual`
     function's two overloads differ exactly in parameters and returns. It means our checker diverges from Effect's
     on these three tags, and that is a rule to write down.
   - Follow Effect: describe parameters in prose under **Details** and keep the upstream checker unchanged.
   - Allow them only on overloads and generic functions.
4. **Who may read it, and which versions?** Only the app's previews are behind Cloudflare Access; staging and
   production are open to anyone, with sign-in as the lock (`packages/infra/src/Inventory.stack.ts:161-162, 285-291,
   333`). A static reference site has no sign-in, so on staging and production it would be public.
   - **(Recommended) The app's stages, one reference per deploy, no version folders: previews behind Access, staging
     and production public.** No package is published (releasing.md:22-24), and this costs no snapshot store or new
     Access application.
   - The app's stages, with every docs stage behind Access (a new Access application for staging and production).
   - Public, with a frozen folder per release tag, as effect.website keeps per-major snapshots.
