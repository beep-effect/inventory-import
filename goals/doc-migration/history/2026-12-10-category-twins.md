---
type: History
title: The last category-fixer twin blocks
description: Nine duplicate schema blocks folded in three packages, and what the fixer previews left for later pulls.
---

# The last category-fixer twin blocks

Measured on `778ae54691`, the same commit as `main` when this branch started. The [first sweep](2026-12-04-first-sweep.md) is the earlier pass of this step. `doc-loop` step 3 had already landed in pull request 1620. Step 1 of this goal is the first step nothing else blocks. The plan's status cell links this note only: a status cell carries one link. The blockers line stays as `main` wrote it. This branch also changes source, and on such a branch a plan may change only in its status cells and in rows added to its tables.

`bun run beep docs fix leads` reported 0 places in every package. `bun run beep docs fix categories` reported twin blocks in three packages and nowhere else: `@inventory/model-app` 1, `@inventory/access-domain` 7, `@beep/infra` 1. `--write` on those three removed the nine blocks. The pull request is [#1638](https://github.com/beep-effect/inventory-import/pull/1638). A second look at the value declarations shows the same sentences still sitting on the schema value, which is where DOC-1 keeps them. The `Encoded` members inside the namespaces kept their own blocks. They are not copies of the value.

| Package | File | Twin removed |
| --- | --- | --- |
| `@inventory/model-app` | `apps/model/src/internal/rehearsalEnvelope.ts` | `RehearsalModel` type |
| `@inventory/access-domain` | `packages/access/domain/src/Session/SignInCodeDelivery.port.ts` | `SignInCodeUndelivered` namespace |
| `@inventory/access-domain` | `packages/access/domain/src/Session/values/InvitationMessage.value.ts` | `InvitationMessage` namespace |
| `@inventory/access-domain` | `packages/access/domain/src/Session/values/SignInCode.value.ts` | `SignInCodeDigits` type and namespace, `SignInCode` type and namespace, `SignInCodeMessage` namespace |
| `@beep/infra` | `packages/infra/src/Stage.schema.ts` | `AuthAccessPlan` namespace |

`bun run beep docs fix tags` reported 3 places in `@inventory/app` and 2 in `@beep/repo-cli`. Writing them cut ordinary sentences. TypeScript reads a mid-sentence `@scope/name` as a tag, and the fixer deletes from that `@` through the rest of the tag text. The five places are `Document.rules.ts` (`@inventory/kernel/SameOrigin`), `App.layer.ts` (`@inventory/access-host/AuthReference`), `BrandMark.component.tsx` (`@beep/brand`) and two lines in `identityCode.ts` (`@alchemy.run/domain`). Those edits were reverted and are not in this pull request. The tag fixer has no safe write left on this base.

## Still open, each its own pull request

- Step 2. Provenance and comment-path rows remain in `packages/tooling/tool/cli/ledgers/provenance.json` and `packages/tooling/tool/cli/ledgers/comment-paths.json`. The root ledgers are empty objects.
- Step 3. Four one-line `@example` tags the tag fixer does not attach, all in `@beep/repo-cli`: `CheckTier.schema.ts`, `SchemaIdiomHints.schema.ts`, `Laws/internal/budget.ts`, `EffectIdioms.schema.ts`. `HelpTree.schema.ts` `gapSentence` still has `@param`, `@returns` and `@category rules`. The fixer preview for `@beep/cli-help` reported 0. `Try.test.ts`, `Throw.test.ts` and `Comments.test.ts` keep refused tags as fixtures.
- Step 4. Overload blocks were not remeasured. The documentation laws keep no ledgers, and this lane does not run them.
- Step 5. These packages have no `ledgers/docs-categories-reviewed.json`. `@beep/types` is vendored and stays out. The 2026-12-04 review had already marked `@beep/infra` and `@inventory/ui` Failed and `@inventory/catalog-web` Pending on the written-category pass. Next small slices: `@beep/infra`, `@beep/quickbooks-online`, `@beep/redaction`, `@beep/system-chrome`, `@beep/app-map`, `@inventory/data-table`. Leave `@inventory/app`, the catalog packages, `@inventory/review`, `@inventory/ui` and `@beep/repo-cli` for their own pulls.
  - `apps/inventory`
  - `packages/catalog/contract`, `packages/catalog/domain`, `packages/catalog/host`, `packages/catalog/web`
  - `packages/client`
  - `packages/drivers/quickbooks-online`
  - `packages/foundation/modeling/github-commands`, `github-references`, `github-reporting`, `glob`, `iri`, `jsonc`, `jsonl`, `lockfiles`, `managed-section`, `markdown`, `npm-spec`, `package-json`, `rdf`, `sbom`, `semver`, `spdx`, `table-schema`, `text`, `toml`, `tsconfig`, `yaml`
  - `packages/foundation/primitive/redaction`, `packages/foundation/primitive/system-chrome`
  - `packages/foundation/ui-system/data-table`, `packages/foundation/ui-system/ui`
  - `packages/infra`, `packages/patches`, `packages/review`
  - `packages/tooling/tool/app-map`, `packages/tooling/tool/cli`
- Step 6 waits on steps 2, 3, 4 and 5.

No workstation test, type check, law, lint, fallow or turbo run was made for this slice. Formatting of the five source files was allowed and is the only local rewrite besides the fixer.
