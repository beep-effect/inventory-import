---
type: Decision
title: "commands only: `beep vendor alchemy repin` deflates with pako, so its tarballs equal `repin.py`'s"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Alchemy/Deflate.service.ts
---

Step 7 of `goals/commands-only` ports `vendor/alchemy/repin.py` to `beep vendor alchemy repin`. The port writes the
same tar as the script for each of the 17 packages it rewrites, but the gzip around it differed: Python's `GzipFile`
frames zlib's deflate at level 6, and bun's `CompressionStream("deflate-raw")` gave files up to 2.8 % larger, so every
hash in `sources.json` and `bun.lock` changed on a repin to the same commit. pako 2.1.0 (`deflateRaw`, level 6,
memLevel 8, windowBits 15) in the gzip frame Python writes gave the 17 files byte for byte. One question. I chose; the
agent recommended the same.

- How does the command compress, so `repin.py` can be deleted? Options: "Add pako (Recommended)"; "Ship bun's gzip";
  "Keep repin.py for now". Answer: pako 2.1.0 is an exact-pinned dependency of the repository's CLI
  (`packages/tooling/tool/cli`), `@types/pako` 2.0.4 a dev dependency, and `Deflate` runs pako's `deflateRaw` and,
  for the registry's files, its `ungzip`. It is a dependency, not a dev dependency, because `boundaries:check` refuses
  a package `src` imports that is declared only for tests. A repin to the present commit changes no file, and the
  bytes do not depend on the zlib inside the bun that runs the command. `repin.py` and its ledger line go.

Rejected:

- Bun's gzip, with no new dependency: the next repin would rewrite all 17 tarballs and their hashes even to the same
  commit, and could again after a bun upgrade, so "a repin to the same commit changes nothing" would stop being a
  check.
- Keeping `repin.py`: one ledger line stays and `goals/commands-only` cannot close.

Reverse: take pako and `@types/pako` out of `packages/tooling/tool/cli/package.json`, put
`CompressionStream("deflate-raw")` and `DecompressionStream("gzip")` back in the `Deflate` service, and run
`bun run alchemy:repin -- <the pinned commit>` once to rewrite the tarballs and their hashes.
