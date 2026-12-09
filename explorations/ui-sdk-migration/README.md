---
type: Exploration
title: ui-sdk migration
description: How every shadcn component in this repository moves to ui-sdk (`@ui-sdk/react` on `@ui-sdk/core`) in one large pull request, fast; the documentation, migration strategies and articles that help, a census of the repository, and the lanes the work splits into.
status: graduated
stage: graduated
next: "the goal ui-sdk-migration is seeded, not yet started; its first step is the spike."
---

# ui-sdk migration

Benjamin decided to move the whole design system off shadcn (Radix, Base UI, cmdk, vaul, sonner and the other
libraries under it) onto ui-sdk, Vercel Labs' library of headless behaviours and unstyled components. This packet
does not weigh the move. It gathers what makes it quick and right, and shapes one goal that lands it in one pull
request. His words are in [CAPTURE.md](CAPTURE.md).

## What is here

- [Report 01](research/01-docs-strategies-and-articles.md): what the web says. ui-sdk's own documentation, shadcn's
  Radix-to-Base-UI migration skill as the nearest prior art, articles, and ui-sdk's open issues; a `/deep-research`
  run, 20 sources, 25 claims voted on by three sceptics, 9 findings kept.
- [Report 02](research/02-ui-sdk-api-and-component-map.md): ui-sdk's React API in one page, the find-and-replace rules
  from Radix to ui-sdk, and a map from each of our 67 component files (and the data-table and data-grid folders) to
  its ui-sdk part, from the local clone at `~/YeeBois/references/ui-inspiration/ui-sdk` (HEAD c0159a7b).
- [Report 03](research/03-repository-census.md): where shadcn lives in this repository (imports, laws, configs,
  tests, docs and the agent kit), every consumer, and a cut of the work into lanes that own disjoint files.
- [decisions/](decisions/): twelve decisions Benjamin answered on 2026-12-09 (`bun run beep decisions list
  explorations/ui-sdk-migration`).
- [BRIEF.md](BRIEF.md): the problem, appetite, sketch, rabbit holes, no-gos and the map to the goal
  [ui-sdk-migration](../../goals/ui-sdk-migration/SPEC.md).

`bun run beep docs links explorations/ui-sdk-migration` lists the packet's goals and where each stands.

## Next

Benjamin confirmed the brief matches
([decision](decisions/2026-12-09-the-brief-matches-and-the-goal-is-seeded.md)); the exploration graduated to the goal
[ui-sdk-migration](../../goals/ui-sdk-migration/SPEC.md), which starts at its step 0, the spike, when launched.

## Trail

- 2026-12-09. Opened from Benjamin's `/deep-research` request; reports 01 to 03 written; eight decisions answered by
  dialog (native select, unused components, sortable, sheet, consumer shapes, selector rewrite, shadcn CLI, toasts);
  brief and goal drafted.
- 2026-12-09. Four more answered (the brief matches, file names follow ui-sdk, `@shadcn/lint` stays, the kit keeps
  its exemption); graduated to `ui-sdk-migration`.
