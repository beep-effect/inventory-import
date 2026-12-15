---
type: Plan
title: README standards implementation plan
description: Prove generation and validation together, protect new workspaces and migrate the existing inventory before removing the baseline.
---

# README standards implementation plan

The [specification](SPEC.md) owns acceptance. The [brief](../../explorations/readme-standards/BRIEF.md)
shows the sample output. No design blocker remains.

| # | Step | Status |
| --- | --- | --- |
| 1 | Refresh workspace discovery. Generate a foundation package with a description, validate its guide and prove an added public export invalidates smoke-test-only usage. | done |
| 2 | Cover the root, libraries, tools and apps with Markdown and manifest fixtures. Check local facts and report actionable failures without executing examples. | done |
| 3 | Extend generation to all families. Update parity fixtures, callers, standards and agent guidance. Ship steps 1–3 together under the normal check with a shrinking baseline for existing violations only. | done |
| 4 | Migrate the root and app guides. Verify launch paths, navigation and existing setup guidance. Record the reviewed paths and reduce the baseline. | done |
| 5 | Migrate remaining packages by family in reviewed batches. Preserve specialist detail, verify examples and remove resolved violations after each batch. | done |
| 6 | Remove the baseline and its handling. Rediscover all workspaces, run the acceptance checks and record final coverage and review evidence. | done |

## History

- The root workspace globs matched 84 manifests. The first strict run identified 85 affected paths,
  including 79 missing guides. The temporary list records exact path and message pairs.
- Generator and checker fixtures passed for all fourteen family variants. The smoke-only example fails
  after a public export or binary appears. A separate test checks the root outline and preview.
- Reviewed the root through GitHub’s Markdown renderer. Both preview images precede the four tasks.
  The workspace table links to nine guides. Sign-in, telemetry, architecture, project history and
  security remain accessible. Reviewed `apps/{docs,inventory,model,taxonomy}/README.md` against their
  launch scripts. The site starts the model Worker, while the reference site builds before preview.
- Reviewed the rendered guides under `packages/{access,catalog,usage}/*` and
  `packages/{client,infra,kernel,ontology,patches,review}` (16). Checked the separation between wire
  shapes, domain decisions, host wiring and screens. The ontology and patch workspaces run locally.
- Reviewed the six `packages/drivers/*` guides, four `packages/tooling/tool/*` guides and
  `packages/agent-briefings/host`. Binary examples use each manifest’s command name.
- Reviewed all 53 guides in `packages/foundation/*/*` by family (browser, capability, modeling,
  primitive, testing, typing and ui-system). Preserved identity guidance, workbook trust assumptions
  and the three vendor records. Updated the vendor writer so a sync keeps the outline.
- Each batch passed a GitHub-flavored Markdown render with the manifest title and ordered headings.
  The strict checker resolved import targets, local links and scripts. Removed the temporary findings
  and the parity exclusion together after the batches. The CLI type-check and 79 focused tests passed,
  including discovery of an untracked workspace under a new root glob.

## Closing note

The generator and the documentation check now use the same guide structure. All 80 packages and four
apps have a README, and the root has its own task outline. The inventory comes from workspace globs.
The final diff against main contains no README baseline or parity exception.

The CLI type-check, lint and 128 focused tests passed. The complete documentation check covered 3,267
corpus documents alongside the README checks. The branch audit reported no introduced dead code,
complexity findings or clone groups. The changed checks passed both groups (4 and 243 tasks).
The full `bun run check` passed all 666 tasks (505 cached, run `mxokn6g5-yog3ge`). The app-map
fixtures need temporary storage outside Git. The default temporary directory contained a Git marker,
so the successful run used a clean temporary directory with the pinned Bun and Node versions.
