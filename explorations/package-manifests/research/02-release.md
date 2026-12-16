---
type: Research
title: One writer for each version
description: How app releases, internal packages, vendor updates and a future Changesets rollout fit together.
---

# One writer for each version

[Releasing](../../../docs/releasing.md) and the [versioning packet](../../versioning/README.md) distinguish
shipped build identity from compatibility. A package bump cannot authorize a breaking MCP, HTTP or CLI change.

| Manifest at `14416cbc45` | Writer | Proposed gate |
| --- | --- | --- |
| 80 private workspaces at `0.0.0` | Creator initializes, sync checks | Reject a version change outside an approved ownership transition. |
| `@inventory/app` at `0.6.1` on main | [Release command](../../../packages/tooling/tool/cli/src/commands/Release/Release.task.ts) | Compare the release branch, tag, app and lockfile on the tagged commit. Never stamp main with the latest tag. |
| Schema `0.1.2`, utils `0.0.2`, types `0.0.1` | Vendor refresh | Compare to upstream provenance when available. Report mismatches separately and never reset them. |

[Version rules](../../../packages/tooling/tool/cli/src/commands/Release/ReleaseVersion.rules.ts) already support
the app workflow. Major and minor cuts calculate from the highest known version, patches follow a release line.
Keep the changelog on that line and keep production approval. A manifest repair must leave all three release
artifacts alone except for independently authorized metadata work.

## When a package first ships independently

Effect's [configuration](https://github.com/Effect-TS/effect/blob/1d63cd583b/.changeset/config.json) lists 43
names in a fixed group and excludes private versioning. Its [workflow](https://github.com/Effect-TS/effect/blob/1d63cd583b/.github/workflows/release.yml)
uses separate version and publication scripts. The [version script](https://github.com/Effect-TS/effect/blob/1d63cd583b/scripts/version.mjs)
also writes the runtime version. A single published library here has no reason to start a fixed group.

Proposed initial settings, held until publication is approved. See [Changesets configuration](https://changesets.dev/guide/config).

```json
{
  "baseBranch": "main",
  "commit": false,
  "privatePackages": false,
  "fixed": [],
  "linked": [],
  "updateInternalDependencies": "patch"
}
```

1. Register the publishable package explicitly. Verify its dependency closure can ship, including catalog and
   workspace ranges in the packed manifest. Decide registry access, initial version and artifact contents then.
2. Require a reviewed change note for affected published APIs. Validate the release plan against the allowlist.
   Exercise patch, minor, major, unchanged private packages and a dependent in a disposable workspace.
3. Let the release PR run Changesets versioning once, regenerate the Bun lockfile and inspect the diff.
   Refuse app version changes, unrelated private bumps and vendor edits. Check source and packed import parity,
   declaration resolution, internal denials and changelogs before publishing.
4. Keep package publication and package-scoped tags separate from app `v*` tags and production deployment.
   Use a fixed group only after establishing that multiple artifacts must ship together.

No Changesets installation, tag, publication or release cut belongs in this exploration.
