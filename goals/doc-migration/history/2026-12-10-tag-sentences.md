---
type: History
title: The last five tag sentences, and what step 5 has left
description: Step 1's fixers measured over every package on main, the five sentences the tag fixer would have cut, and the packages the loop's written-category pass has not read.
---

# The last five tag sentences, and what step 5 has left

Measured on `main` at `b7243374dc`, after [the category twins](2026-12-10-category-twins.md) landed. Each fixer ran
as a preview over all 71 packages.

| Fixer | Packages with places | Places |
| --- | --- | --- |
| `bun run beep docs fix categories` | 0 | 0 |
| `bun run beep docs fix leads` | 0 | 0 |
| `bun run beep docs fix tags` | `@inventory/app` 3, `@beep/repo-cli` 2 | 5 |

The five tag places are the ones the category-twins slice found and left. Each is a sentence naming a package in the
middle of a line. TypeScript reads a `@scope/name` after a space as a tag, and the fixer deletes from that `@` to the
end of the tag text, which would have cut the sentence. This slice rewrites each sentence so that no `@` starts a
tag: a module is named by its identifier in backticks, and a package name sits inside backticks.

| Package | File | Before | After |
| --- | --- | --- | --- |
| `@inventory/app` | `Document.rules.ts` | in @inventory/kernel/SameOrigin | in the kernel's `SameOrigin` module |
| `@inventory/app` | `App.layer.ts` | in @inventory/access-host/AuthReference | in the access host's `AuthReference` module |
| `@inventory/app` | `BrandMark.component.tsx` | Geometry from @beep/brand | Geometry from the `@beep/brand` package |
| `@beep/repo-cli` | `identityCode.ts`, two blocks | A block of @alchemy.run/domain | A block of the `@alchemy.run/domain` library |

After the rewrite, `bun run beep docs fix tags` previews 0 places in every package. The search the goal's
acceptance names, `rg '@(param|returns|typeParam|example|since|stability)\b'`, still matches three kinds of text, none
of them a tag of our own: the vendored `@beep/schema`, `@beep/utils` and `@beep/types` (the goal's non-goals leave
them out), source that names a tag in backticks or a string (the laws and the fixers that read those tags, and
`DocModel.schema.ts`), and test fixtures and e-mail addresses such as `someone@example.com`. Step 1 is done when
this slice is on `main`.

## What step 5 has left

Step 5 is the loop's written-category pass: `bun run beep docs loop <package> --written-categories`. A package it
has read carries `ledgers/docs-categories-reviewed.json`. Of the 68 packages of our own (71 less the three vendored
ones), 31 carry it and 37 do not.

| Kind | Packages |
| --- | --- |
| Read by the regular pass, not by the written-category pass (10) | `@beep/infra`, `@beep/repo-cli`, `@inventory/app`, `@inventory/catalog-contract`, `@inventory/catalog-domain`, `@inventory/catalog-host`, `@inventory/catalog-web`, `@inventory/client`, `@inventory/review`, `@inventory/ui` |
| Read by neither pass (27) | `@beep/app-map`, `@beep/github-commands`, `@beep/github-references`, `@beep/github-reporting`, `@beep/glob`, `@beep/iri`, `@beep/jsonc`, `@beep/jsonl`, `@beep/lockfiles`, `@beep/managed-section`, `@beep/markdown`, `@beep/npm-spec`, `@beep/package-json`, `@beep/quickbooks-online`, `@beep/rdf`, `@beep/redaction`, `@beep/sbom`, `@beep/semver`, `@beep/spdx`, `@beep/system-chrome`, `@beep/table-schema`, `@beep/text`, `@beep/toml`, `@beep/tsconfig`, `@beep/workflow`, `@beep/yaml`, `@inventory/data-table` |

The 2026-12-04 review had marked `@beep/infra` and `@inventory/ui` Failed on the written-category pass and
`@inventory/catalog-web` Failed on the regular one. `bun run beep docs stale`, which prints the regular pass's queue,
did not finish within five minutes over every package, so the per-package queue sizes are not in this note.

Step 5 is agent work and waits on no person. It is not mechanical: each package needs a model review (the loop's
lens, verified on Claude Opus 5.5) and the loop's own publication checks before its pull request. A lane that may
run the loop and its checks, one package to a pull request, can finish it. This slice does not run it.

No workstation test, type check, law, lint, fallow or turbo run was made. The fixer previews and the formatter were
the only commands run over the source.
