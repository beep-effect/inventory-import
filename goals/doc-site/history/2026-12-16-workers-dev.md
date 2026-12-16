---
type: History
title: The API reference on isolated staging
description: Hosted workspace checks and the live workers.dev reference after the automatic deployment of 62ea4683f7.
---

# The API reference on isolated staging

## Step 2

The [documentation job on main](https://github.com/beep-effect/inventory-import/actions/runs/49728909250/job/153190456977)
checked, tested and built `apps/docs`, read the static reference and loaded its graphs. The app was unchanged
between that commit (`66e9657798`) and the deployed commit. The [push checks](https://github.com/beep-effect/inventory-import/actions/runs/49733568022)
passed on the deployed commit. CI ran the workspace checks in parts. No local full suite ran for this receipt.

The documentation decisions cover [effect/ui](../../../explorations/documentation/decisions/2026-12-03-the-site-is-its-own-app-on-effect-ui.md),
[component records](../../../explorations/documentation/decisions/2026-12-03-doc-site-component-records.md),
[h-first helpers](../../../explorations/documentation/decisions/2026-12-03-doc-site-h-first-helpers.md)
and [build-time Shiki](../../../explorations/documentation/decisions/2026-12-03-doc-site-build-time-shiki.md).

## Step 6

[PR #1946](https://github.com/beep-effect/inventory-import/pull/1946) added the staging Worker under the
[workers.dev decision](../../../decisions/2026-12-15-queue-repository-acceptance-step-7-and-doc-site-step-6-on-workers-dev.md).
After [PR #1985](https://github.com/beep-effect/inventory-import/pull/1985) merged to `main`, the
[reference point](https://github.com/beep-effect/inventory-import/actions/runs/49734690651) and
[automatic staging deployment](https://github.com/beep-effect/inventory-import/actions/runs/49734690719/job/153208832670)
passed. The deployment checked out `62ea4683f7a73ec608a21adafcc0447dff9f255d` and reported
`https://inventory-docs-staging.inventory-import-staging.workers.dev` as its docs URL.

At 06:34 UTC on December 16, 2026, all six resources below returned HTTP 200. The three paths containing
`@inventory` first returned HTTP 307 to the same host with `@` encoded as `%40`. The links below use the final paths.

| Resource | Observed content |
| --- | --- |
| [Homepage](https://inventory-docs-staging.inventory-import-staging.workers.dev/) | HTML headed Inventory API reference |
| [Root index](https://inventory-docs-staging.inventory-import-staging.workers.dev/llms.txt) | Link to the kernel package index |
| [Kernel index](https://inventory-docs-staging.inventory-import-staging.workers.dev/reference/%40inventory/kernel/llms.txt) | Link to the Role Markdown file |
| [Role module](https://inventory-docs-staging.inventory-import-staging.workers.dev/reference/%40inventory/kernel/modules/Role/) | `@inventory/kernel/Role`, `hasRole` and a link to the Markdown twin |
| [Markdown twin](https://inventory-docs-staging.inventory-import-staging.workers.dev/reference/%40inventory/kernel/modules/Role/index.md) | `text/markdown` with the heading `## hasRole` |
| [Stylesheet](https://inventory-docs-staging.inventory-import-staging.workers.dev/assets/site.css) | CSS served as `text/css` |

The Role page's only script contained JSON-LD. Its parsed graph had 15 entries, each with a nonblank
identifier. The page identifier and both index links used the isolated staging host. No response contained
the build placeholder `docs.example.invalid`.

Verification used only GET requests on this Worker. It required no manual deploy, custom hostname or DNS write.
