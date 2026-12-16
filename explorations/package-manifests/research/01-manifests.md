---
type: Research
title: What Effect shares and where our manifests differ
description: A workspace census, the public module contract and the existing writers at two pinned revisions.
---

# What Effect shares and where our manifests differ

On 2026-12-15 I expanded the `packages/` patterns in Effect's [workspace list](https://github.com/Effect-TS/effect/blob/1d63cd583b/pnpm-workspace.yaml)
and all the [local workspace globs](../../../package.json) at `14416cbc45`, deduplicated manifest paths and counted
top-level properties and export keys. This excludes both roots and Effect's examples, scripts and nested benchmark.

| Observation | Effect packages | Inventory workspaces |
| --- | ---: | ---: |
| Manifests | 53 | 84 |
| Private | 9 | 84 |
| Has exports | 51 | 84 |
| Root entry | 44 | 4 |
| Broad `./*` | 50 | 0 |
| Has a star key, including denials | 51 | 14 |
| Description / license | 51 / 50 | 84 / 80 |
| Homepage / repository | 53 / 50 | 0 / 0 |
| Side effects / peer dependencies | 49 / 44 | 81 / 8 |

## What makes Effect consistent

- [Effect core](https://github.com/Effect-TS/effect/blob/1d63cd583b/packages/effect/package.json) uses ESM,
  a package metadata key, root, named folder entry points, two type-only UI entries and a catch-all source
  pattern. Null targets close index aliases and listed internal folders. `#ui/dev` and `#ui/hot` are private
  condition switches. The JIT enable module is marked side-effectful in source and build output.
- [Platform Node](https://github.com/Effect-TS/effect/blob/1d63cd583b/packages/platform/node/package.json)
  repeats the small core shape but adds a Node engine floor and optional Redis peer. Shared homepage, Git
  repository and per-package directory coexist with tailored descriptions and keywords. `files` selects the
  payload. `publishConfig` changes targets to built files and carries publication settings.
- [Contributor instructions](https://github.com/Effect-TS/effect/blob/1d63cd583b/AGENTS.md) distinguish generated
  `@barrel` sections from manual ones. For example [http/index.ts](https://github.com/Effect-TS/effect/blob/1d63cd583b/packages/effect/src/http/index.ts)
  exports module namespaces. [CI](https://github.com/Effect-TS/effect/blob/1d63cd583b/.github/workflows/check.yml)
  checks JSDoc and [built declarations](https://github.com/Effect-TS/effect/blob/1d63cd583b/scripts/check-dist-types.mjs).
  I found no evidence that codegen regenerates every manifest.
- A concrete mismatch matters more than field order. Core denies `./chat/internal/*` in source but omits that
  key in its publication override. That is a key-set difference. Whether a packed file is reachable needs a
  tarball test. Derive any future distribution map from the same public contract and test both sides.

## What Inventory already owns

[PS-1 through PS-14](../../../docs/standards/internals.md) and [IM-9](../../../docs/standards/imports.md) settle
the direct-path strategy. The two index roots belong to vendored utils and types. The other roots point straight
to `throwInTest.ts` and `unsafeAssert.ts`. A root key alone does not prove a barrel.
[Node's pattern rules](https://nodejs.org/api/packages.html#subpath-patterns) allow nested replacements and
enumeration. Resolve the winning key for each candidate, including more specific denials.

[The creator](../../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts) starts with
`./package.json`. Its [schema](../../../packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts)
models a new shell. Decoding and re-encoding a mature workspace through that shape risks losing `bin`,
`peerDependenciesMeta` or null targets. [Config sync](../../../packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts)
already derives scripts and related configuration. Reuse those rules. Keep [existing laws](../../../docs/laws.md)
for internals, boundaries, pattern keys and vendored UI exports.

| Input | Authority and proposed check |
| --- | --- |
| Name, type, private, `beep` | Compare folder, family, layer, kind and actual module folders. Preserve app and singleton shapes. Refuse an uncertain rename. |
| License, repository | Match [MIT](../../../LICENSE) on owned workspaces. Derive `type: git`, `https://github.com/beep-effect/inventory-import.git` and the POSIX workspace path relative to root. Never copy a fork remote or its credentials. |
| Description, homepage | Reject blank or scaffold text at first public code or runnable entry. Human review checks purpose and real docs/product destination. Validate URL syntax locally. Do not invent links. |
| Scripts, dependencies, peers, bins, side effects | Reuse current script and dependency checks. Preserve intentional values including [UI CSS](../../../packages/foundation/ui-system/ui/package.json) and optional peers. Never infer purity from a filename. |
| Exports, versions | Follow the [public module decision](../decisions/2026-12-15-public-module.md) and [release rules](02-release.md). Preserve condition order. |

Four app manifests omit license today. Treat this as migration work under the new decision. The 81 `beep` blocks
and 81 `sideEffects` fields are counts, not a reason to force every app through a library schema.
