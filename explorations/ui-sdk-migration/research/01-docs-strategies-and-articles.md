---
type: Research
title: What the web says about moving from shadcn to ui-sdk
description: "A /deep-research run on 2026-12-09: ui-sdk's own documentation, the migration strategies it borrows from (shadcn's Radix to Base UI move), articles and its open issues; 100 claims drawn from 20 sources, 25 put to three sceptics each, 20 kept and merged into 9 findings."
---

# What the web says about moving from shadcn to ui-sdk

Run on 2026-12-09 with the `deep-research` workflow: five search angles (ui-sdk's primary documentation, a
shadcn-to-ui-sdk path, analogous migrations from Radix to Base UI or React Aria, agent-driven bulk migration, and the
risks of a beta), 20 sources fetched, 100 claims drawn from them, 25 voted on by three sceptics each, two refutations
of three killing a claim. A path under `~/` is the local clone at HEAD c0159a7b (2026-12-08).

## Summary

ui-sdk (vercel-labs/ui, @ui-sdk/react plus @ui-sdk/core) is a headless behavior layer, not a styled kit. Keyboard, focus, selection, dismissal, popups and ARIA live in a framework-free core, and a React adapter ships more than 50 ready-made, unstyled component parts. A shadcn-to-ui-sdk migration is therefore the same kind of job as shadcn's own Radix-to-Base-UI migration. Keep each wrapper's Tailwind and theme styling, swap the primitive underneath, and rewrite the state selectors: Radix's `data-[state=open]` becomes ui-sdk's `data-open`/`data-slot`, and `@ui-sdk/core/layer.css` is imported above Tailwind. The best prior art for running the migration is shadcn's official `migrate-radix-to-base` agent skill. Its ideas carry over by analogy only, since the skill targets Base UI and not ui-sdk. They are: sort each wrapper as pristine or customized against its stock registry file; migrate in dependency order with leaf wrappers (button, label) first; let old and new libraries coexist until the last wrapper is done; after the wrappers, sweep every call site for broken props; grep for leftover imports even after a clean merge; remove the old dependencies and run a full build last. For one fast, large PR, the goal packet should do these in order: install React 19 (if needed), the two packages and the version-matched agent skill and docs that ship inside the packages; split the work into parallel lanes of dependency-ordered wrapper groups that each finish independently; build `definePrimitive` + `createParts` versions of any shadcn component ui-sdk lacks; end with a call-site sweep and a focus and ARIA check of each component. ui-sdk is a six-week-old beta (0.1.0-beta.24) with 166 open issues and focus bugs still open, so the plan should pin an exact version and re-check known issues right before the migration.

## Findings

### 1. ui-sdk is a headless behavior layer that sits beneath a UI library. More than 50 behaviors (keyboard navigation, focus, selection, dismissal, popups, drag and drop, and the ARIA they need) live in the framework-free @ui-sdk/core. Adapters render them in React, Vue, Svelte, Solid, Web Components and Angular. For this Vite and React app, the React adapter is the surface to target.

Confidence: high. Vote: 3-0 (x4 merged).

Evidence: Verbatim from llms.txt: 'The layer underneath a UI library: how interfaces behave, written once in a framework-free TypeScript core and rendered in React, Vue, Svelte, Solid, web components and Angular.' The README says behaviors 'live in @ui-sdk/core, with adapters for...'. The packages/ folder holds angular, core, react, solid, svelte, vue and web. InfoQ (2026-11-18) and apps/docs/components/home-behaviors.tsx ('We built 50+ behaviors') back the count. Merges claims 0, 1, 6 and 19, all voted 3-0.

Sources: <https://ui-sdk.dev/llms.txt>, <https://ui-sdk.dev/docs>, <https://github.com/vercel-labs/ui>, <https://www.infoq.com/news/2026/11/vercel-ui-sdk/>, `~/YeeBois/references/ui-inspiration/ui-sdk/README.md (HEAD c0159a7b, 2026-12-08)`

### 2. The React adapter is not only raw behaviors. It ships a ready-made, unstyled component library of about 56 component docs a framework, with compound parts. The demos include Accordion, Tabs, Switch, Slider, Command, Calendar, Resizable, OTP Input, Tree, Toolbar, Segmented Control, Number Input, Color Picker, Rating and Token Input, and the source also has Select, Dialog, Combobox, Date Picker and Field. Most shadcn components that wrap Radix can therefore move to an existing ui-sdk component rather than be rebuilt from behaviors.

Confidence: high. Vote: 3-0.

Evidence: Homepage: 'Every component is made from the same behaviors and works in React, Vue, Svelte, Solid, Web Components and Angular.' The changelog line says 'more than 50 ready-made components, from a Select to a Date Picker... You bring the styles.' Each framework folder under apps/docs/content/docs/*/components holds 56 component docs. A related claim that components must be recomposed from behaviors (Select from createPopup and others) was refuted 0-3. Angular has behaviors only, with no ready-made library. Merges claim 5 with the verifier corrections on claim 1.

Sources: <https://ui-sdk.dev/>, <https://ui-sdk.dev/docs>, <https://ui-sdk.dev/docs/react/components>, `apps/docs/content/docs/core/changelog/introducing-ui-sdk.mdx (local clone)`, `packages/react/src (local clone)`

### 3. The components are unstyled. Parts render with no styles and expose state through `data-slot` and state attributes such as `data-open`, `data-pressed` and `data-disabled`, plus CSS variables. So the migration keeps each shadcn wrapper's Tailwind and theme classes but has to rewrite selectors keyed on Radix attributes (`data-[state=open]:...` becomes `data-open:...`). A required `@ui-sdk/core/layer.css` cascade layer, which keeps closed popups hidden among other things, must be imported above Tailwind. The optional `@ui-sdk/core/web.css` default theme is aimed at web components and should not be used here.

Confidence: medium. Vote: 2-1 (claim 18), supported by 3-0 claim 6.

Evidence: Frontmatter: 'Unstyled React components, with behavior guides and examples you can build on.' The React index says 'They handle interactions, focus, and ARIA attributes. You choose their markup and styles.' styling-and-animation.mdx shows Tailwind `data-pressed:bg-neutral-100`. The verifier on claim 6 noted the layer.css requirement. The vote on claim 18 split 2-1. The selector-rewrite step is an inference, but the documented attribute names support it.

Sources: <https://ui-sdk.dev/docs/react/components>, `apps/docs/content/docs/react/index.mdx`, `apps/docs/content/docs/react/styling-and-animation.mdx`, `apps/docs/content/docs/react/installation.mdx`, `packages/core/src/web.css (local clone)`

### 4. Setup: React 19 and React DOM 19 or newer, @types/react >=19.2.10 for TypeScript, and two packages, `@ui-sdk/react` and `@ui-sdk/core` (core is a peer dependency). An app on React 18 needs an upgrade step before anything else.

Confidence: high. Vote: 3-0 (x2 merged).

Evidence: Setup prompt: 'It needs React 19 or newer. 1. Install @ui-sdk/react and @ui-sdk/core'. packages/react/package.json peerDependencies: @ui-sdk/core workspace:^, react >=19, react-dom >=19, @types/react >=19.2.10 (optional). Merges claims 2 and 7.

Sources: <https://ui-sdk.dev/docs>, <https://github.com/vercel-labs/ui>, `apps/docs/content/shared/setup-prompt/react.mdx`, `apps/docs/content/docs/react/installation.mdx`, `packages/react/package.json (0.1.0-beta.24)`

### 5. Agent context ships inside the packages, which makes fast agent-driven migration lanes practical. (1) `node_modules/@ui-sdk/react/docs/` holds llms.txt, core.md and rendering.md, and the official setup prompt adds an AGENTS.md note: read llms.txt before using ui-sdk, and search core.md by heading and read rendering.md before building a new component. (2) The `ui-sdk` skill installs with `npx skills@latest add vercel-labs/ui --skill ui-sdk`, and a copy matched to the installed version sits at `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`, with references on create-component, patterns, styles, testing and more. The packet should point lane agents at the in-package copies so docs and code always match the pinned version.

Confidence: high. Vote: 3-0 (x4 merged).

Evidence: Skills page: 'The skill also ships inside @ui-sdk/core, at node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md. That copy always matches the version you installed.' packages/react/package.json files: [dist, docs]. The core tarball contains skills/ui-sdk/SKILL.md and references/*.md. Caveat: the skill covers building and composing ui-sdk components, not migrating from shadcn. The docs folder is generated at build time, so the verifier could not open its contents. Merges claims 3, 7, 12 and 13.

Sources: <https://ui-sdk.dev/docs>, <https://ui-sdk.dev/docs/agents/skills>, <https://github.com/vercel-labs/ui>, `packages/core/skills/ui-sdk/SKILL.md (local clone)`, `npm pack @ui-sdk/core --dry-run (verifier)`

### 6. Any shadcn component without a ui-sdk counterpart is built with the documented primitive pattern. Declare it once with `definePrimitive({ name, state, api, slots })` from @ui-sdk/core, composing behaviors inside `api`. Render it in React with `createParts(primitive, {...})` from `@ui-sdk/react/primitive`. That returns `Root` plus one PascalCase component for each tagged slot, which can be re-exported under shadcn-style compound names (for example `Root: UserPicker`, `Trigger: UserPickerTrigger`). The existing @inventory/ui export names can stay stable this way, keeping call-site churn small.

Confidence: high. Vote: 3-0 (x3 merged).

Evidence: README: 'Every component in UI SDK is built from behaviors. You start by creating the primitive with behaviors. ... Then render it in your framework with createParts. The parts are the same in every one.' 46 files under packages/react/src use createParts. Keeping the names stable is the synthesis's own inference from the re-export pattern. Merges claims 4, 8 and 19.

Sources: <https://ui-sdk.dev/>, <https://github.com/vercel-labs/ui>, <https://www.infoq.com/news/2026/11/vercel-ui-sdk/>, `packages/core/src/foundation/kernel/primitive.ts`, `packages/react/src/use-primitive.ts:1395`

### 7. Prior art for the migration method: shadcn's official `migrate-radix-to-base` agent skill (shadcn-ui/ui main, commit f3e7de1, 2026-07-03) uses a 'golden pair first, transformation engine second' strategy. First compare each ui wrapper with its stock registry file. A pristine wrapper is regenerated one component at a time, never with a bulk `--all --overwrite`, to avoid registry version drift. A customized wrapper is replayed with a three-way merge, `git merge-file user.tsx radix-golden.tsx base-golden.tsx`, with the stock file as ancestor. Every file then gets a mandatory grep sweep for leftover old imports, because reordered registry functions can produce a 'clean' merge that still has stale hunks. For ui-sdk, the same sort applies: diff the repo's wrappers against shadcn's stock registry files to see which are pristine (a straight swap) and which carry custom changes that must be carried across.

Confidence: high. Vote: 3-0 (x3 merged).

Evidence: SKILL.md: 'PRISTINE wrappers, whole-project mode: shadcn add <component> --overwrite ... Never bulk --all --overwrite; go component by component'. Also: 'git merge-file user.tsx radix-golden.tsx base-golden.tsx (three-way merge, radix golden as ancestor) auto-resolves most files... A clean merge is NOT proof of a clean file.' Limits: the skill targets @base-ui/react, and ui-sdk publishes no golden registry files, so the CLI and three-way-merge mechanics do not carry over directly. Only the classification and sweep discipline do. A claim that customized wrappers can be migrated 'mechanically at scale' was refuted 1-2. Merges claims 9, 10 and 14.

Sources: <https://github.com/shadcn-ui/ui/blob/main/skills/migrate-radix-to-base/SKILL.md>, <https://deska.dev/skills/shadcn-ui/ui/migrate-radix-to-base>

### 8. Ordering for the whole-project migration, taken from the same skill: migrate wrappers in dependency order with leaf and shared wrappers first (button, label; label becomes a native `<label>`). Stop any wrapper that imports another wrapper not yet migrated (select needs button first). The old and new libraries coexist until the last wrapper is migrated. After the wrappers, sweep all app call sites, because the prop-break surface is much larger than asChild. Remove the Radix dependencies, reinstall and run a full build last. In a single-PR plan, these become the packet's phase gates: a dependency-graph wave plan for parallel lanes, a call-site sweep phase, then a final dependency-removal and build phase.

Confidence: high. Vote: 3-0 (x2 merged).

Evidence: SKILL.md lines 99-102: 'Whole project (only when explicitly asked): same per-component work in dependency order (leaf/shared wrappers like button and label first). After wrappers, sweep ALL app code against consumer-props.md — the call-site break surface is much larger than asChild. Then remove radix deps, install, full build.' Preflight: 'Radix packages are removed only after the LAST component is migrated (both coexist fine).' The ui-sdk checkout itself depends on @base-ui/react, which makes the Radix-to-Base-UI ordering a close analogy. Merges claims 11 and 15.

Sources: <https://github.com/shadcn-ui/ui/blob/main/skills/migrate-radix-to-base/SKILL.md>, <https://deska.dev/skills/shadcn-ui/ui/migrate-radix-to-base>

### 9. ui-sdk is an immature, fast-moving beta: 0.1.0-beta.24, repository created 2026-10-26, 166 open and 685 closed issues on 2026-12-09, 7 to 20 new issues a day, and a red nightly suite. Open issues touch focus and ARIA directly: #2131 (React SelectContent drops initialFocus and finalFocus), #2106 (keyboard focus never opens a Tooltip whose trigger is inside a shadow root) and #1988 (no way to skip one toast's screen-reader announcement; a feature request). The packet should pin an exact version, re-check open issues against the component list just before the PR, and include a focus and ARIA check of each component in its definition of done.

Confidence: high. Vote: 3-0 (x2 merged).

Evidence: GitHub search counts match the quote 'Open 166 ... Closed 685'. Issues #2131, #2106 and #1988 were all open with no comments on 2026-12-09. Related focus fixes closed the same week (#2017, #1987, #1990, #2020), so the list changes quickly. Merges claims 16 and 17.

Sources: <https://github.com/vercel-labs/ui/issues>, `gh repo view / gh issue view -R vercel-labs/ui (verifier, 2026-12-09)`

## Refuted

Each claim below lost its vote and must not be relied on.

- React has a single agent-oriented file at /docs/react/llms.txt. It holds the Rendering page followed by the reference for every component, which makes it the main mapping source for moving each shadcn component. (vote 0-3; <https://ui-sdk.dev/llms.txt>)
- For each component, the framework docs list its parts, props, state and styling hooks. These are the units a migration from shadcn to ui-sdk must map: shadcn's subcomponents to ui-sdk's parts, and its Tailwind classes to ui-sdk's styling hooks. (vote 0-3; <https://ui-sdk.dev/llms.txt>)
- ui-sdk breaks components down into reusable behaviors, not finished components. A Select, for example, is built from createPopup, createSelection and createTypeahead, so migrating a shadcn component means recomposing it from behaviors rather than swapping one component for another. (vote 0-3; <https://ui-sdk.dev/>)
- Customized shadcn wrappers can be migrated mechanically at scale with a three-way merge (user file, radix golden as ancestor, base golden). A clean merge still needs a grep sweep for leftover radix imports, because registry function reordering can hide stale hunks. (vote 1-2; <https://deska.dev/skills/shadcn-ui/ui/migrate-radix-to-base>)
- The official React catalog lists 55 components, from Accordion to Waterfall. It has no entries for shadcn staples such as Table, Card, Badge, Skeleton, Breadcrumb, Sheet or Sidebar. Those would need hand-built equivalents or would stay as plain markup. (vote 1-2; <https://ui-sdk.dev/docs/react/components>)

## Caveats

Time-sensitivity is high. ui-sdk is a pre-1.0 beta (0.1.0-beta.24), about six weeks old, with daily releases-worth of issue churn. APIs, paths (node_modules/@ui-sdk/react/docs, skills/ui-sdk/SKILL.md) and the specific bugs cited may change before the migration runs, so pin and re-verify. The strongest migration-method evidence (the golden-pair, three-way-merge and dependency-order material) comes from shadcn's Radix-to-Base-UI skill, not from any ui-sdk migration guide. It applies by analogy only, and ui-sdk publishes no golden registry files or codemods, so the three-way-merge mechanics do not carry over directly. No ui-sdk-specific migration article, codemod or shadcn compatibility layer turned up. The only mention of shadcn in the ui-sdk source is a thank-you line in the changelog. The claim that the unstyled components force a rewrite of Tailwind selectors passed only 2-1, although the documented data-attribute names support it. A claim about which shadcn staples (Table, Card, Badge, Skeleton, Breadcrumb, Sheet, Sidebar) lack ui-sdk equivalents was refuted 1-2, so the component mapping still has to be built from the local clone. Many of those shadcn components are plain styled markup with no Radix underneath and may need no migration at all (an inference, not verified). Claims about a single React llms.txt as the mapping source and about per-component parts/props/styling-hook tables were refuted 0-3. Nothing here has been checked against this repository's actual @inventory/ui component list, React version or components.json.

## Open questions the run left

- Which of this repo's @inventory/ui shadcn components map one-to-one onto ui-sdk's ~56 React components, which need a custom definePrimitive + createParts build, and which are plain markup (Card, Badge, Table, Skeleton) that need only selector changes? That census, taken from the local clone and the repo, decides how the lanes are split.
- Is the app already on React 19 / React DOM 19 / @types/react >=19.2.10, or does the single PR also carry a React upgrade?
- Does the migration keep shadcn's components.json and registry workflow (for example for blocks or future additions), or does removing Radix also retire the shadcn CLI from the repo? That is an architecture decision for Benjamin.
- What proves visual and behavioral parity in one large PR: screenshot comparison of each screen, Playwright keyboard and focus scripts for each component, or both? And how are the known open ui-sdk focus bugs (Select initialFocus/finalFocus, for example) handled if they are still open at migration time?

Reports [02](02-ui-sdk-api-and-component-map.md) and [03](03-repository-census.md) answer the first; the [brief](../BRIEF.md) carries the rest.

## Sources

- <https://ui-sdk.dev/llms.txt> (primary; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://ui-sdk.dev/docs> (primary; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://ui-sdk.dev/> (primary; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://github.com/vercel-labs/ui> (primary; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://www.infoq.com/news/2026/11/vercel-ui-sdk/> (secondary; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://explainx.ai/blog/vercel-labs-ui-sdk-behaviors-for-agents-react-vue-svelte-beta-2026> (blog; Primary docs: ui-sdk (Vercel Labs) behaviors and React adapter)
- <https://keyframery.com/blog/ui-sdk-with-shadcn> (blog; Migration path: shadcn/Radix to ui-sdk)
- <https://github.com/shadcn-ui/ui/blob/main/skills/migrate-radix-to-base/SKILL.md> (primary; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://www.shadcndeck.com/blog/radix-vs-base-ui> (blog; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://www.neobrutalism.dev/docs/migrating-to-base-ui> (blog; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://blog.thilina.dev/blog/shadcn-base-ui> (blog; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://www.shadcn.io/prompts/base-ui> (blog; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://github.com/shadcn-ui/ui/issues/1622> (forum; Analog migrations: Radix to Base UI / React Aria swaps in shadcn)
- <https://ui-sdk.dev/docs/agents/skills> (primary; Agent-driven bulk migration workflow)
- <https://github.com/vercel-labs/ui/issues/574> (forum; Agent-driven bulk migration workflow)
- <https://deska.dev/skills/shadcn-ui/ui/migrate-radix-to-base> (primary; Agent-driven bulk migration workflow)
- <https://github.com/vercel-labs/ui/issues> (primary; Risks and gaps: beta status, accessibility, styling parity)
- <https://hextaui.com/blog/ui-sdk-vs-base-ui-vs-radix> (blog; Risks and gaps: beta status, accessibility, styling parity)
- <https://hextaui.com/blog/style-vercel-ui-sdk-tailwind> (blog; Risks and gaps: beta status, accessibility, styling parity)
- <https://ui-sdk.dev/docs/react/components> (primary; Risks and gaps: beta status, accessibility, styling parity)
