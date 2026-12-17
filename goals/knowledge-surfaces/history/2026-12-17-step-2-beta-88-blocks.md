---
type: History
title: Step 2 passed on npm 2.0.0-beta.88
description: toCli, toMcp and ExternalSystem are declared in npm @alchemy.run/domain 2.0.0-beta.88, identically to the repository's pin.
---

# Step 2 passed on npm 2.0.0-beta.88

On 2026-12-17 the npm release `@alchemy.run/domain@2.0.0-beta.88` (integrity
`sha512-Eixc81Fgq90qwa0DNntjSL3u2hAKr5dSZZTcEFvl9mX58PqcR5uYUOwhz2lspUCgO4PTUIxS5DO3hU4lOIEUrg==`) was unpacked beside
the vendored build the repository installs, `vendor/alchemy/alchemy.run-domain-6f7c0aa.tgz` (the brief names the
earlier `bd9d55b`; the pin moved to `6f7c0aa` since).

| Block | Declaration | Import path |
| --- | --- | --- |
| `toCli` | `lib/Cli.d.ts:135`, `export declare const toCli` | `@alchemy.run/domain/Cli` |
| `toMcp` | `lib/Ai.d.ts:126`, `export declare const toMcp` | `@alchemy.run/domain/Ai` |
| `ExternalSystem` | `lib/ExternalSystem.d.ts`, and `lib/index.d.ts:274` on the root | `@alchemy.run/domain` |

`Cli.d.ts`, `Ai.d.ts` and `ExternalSystem.d.ts` are byte-identical in the two builds. The three paths resolve through
the package's `./*` export in both; `toCli` and `toMcp` are not re-exported from the root, so the host imports them
by subpath. The two builds' `index.d.ts` differ only in blocks this goal does not use (`DestroyedKey`,
`SubjectShredded`, `ShredOptions` and the `RequestContext` signature), and the pin's export map adds `./Workerd` and
`./internal/*`.

Once the host imports these blocks, `bun run beep vendor alchemy ceiling` checks them against npm with every other
imported block, as it did for [alchemy-off-the-pin's step 1](../../alchemy-off-the-pin/history/2026-12-05-step-1-npm-ceiling.md).
