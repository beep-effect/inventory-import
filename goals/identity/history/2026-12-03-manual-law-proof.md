---
type: History
title: Manual probes for all eight identity rules
description: Handwritten kernel declarations exercise each identity refusal through the repository checker and the Turbo task.
date: 2026-12-03
---

The experiment ran in a detached checkout under `~/.cache`, with the current owned-packet source and a reflink
copy of the installed dependencies. The source snapshot was `10a6e220da5de19e966a791738dfaeeb1453fcb5` plus
the working-tree patch with SHA-256 `14c3a0a81f414642d8d8ae34736cc9f93f0eec7ce39f4fc1199554bb3a57295b`.
The untracked file archive had SHA-256 `de6e9cde676ab21afef5f9311c918f75be08b7c6dcb7c0c9c99d2801c061c260`.
The baseline checker reported zero kernel findings.

Nine handwritten probe files under the disposable checkout's `packages/kernel/src` exercised the eight rules.
The R4 probe repeats the name across two files. The R5 probe exports `UnnamedProbe = S.String` with no annotation.

```sh
bun run beep laws identity
bun x --no-install turbo run '@beep/repo-cli#identity:check' --cache=local:w --output-logs=full
bun run check --filter=@beep/repo-cli --cache=local:rw
```

`bun run beep laws identity` exited 1 and printed these kernel diagnostics.

```text
packages/kernel/src/ManualR1.schema.ts:3 R1 only src/internal/identity.ts calls Identity.make: import $I from it
packages/kernel/src/ManualR2.schema.ts:5 R2 a name is a string literal in its place, never a value or a template with a hole
packages/kernel/src/ManualR3.schema.ts:4 R3 the name "TrackingCode" is not the name of what it names, CarrierCode
packages/kernel/src/ManualR4Second.schema.ts:4 R4 the name "DispatchCode" is given already, at packages/kernel/src/ManualR4First.schema.ts:4; choose an unused PascalCase prefix for this declaration
packages/kernel/src/ManualR6.schema.ts:4 R6 class Parcel's effective description must be a nonblank string literal; put it after any spread or computed key
packages/kernel/src/ManualR7.schema.ts:6 R7 check after the composer's annotation drops the identifier or cannot be verified to preserve it; move it before the annotation
packages/kernel/src/ManualR8.schema.ts:6 R8 a middleware Service takes its own class as its first type argument
packages/kernel/src/UnnamedProbe.schema.ts:3 R5 schema-export UnnamedProbe is not named: it takes its name from the composer; it has no description to give with its name
```

The standalone Turbo task printed the same eight diagnostics and exited 1. The repository check printed all
eight under `@beep/repo-cli:identity:check` and recorded the task's exit 1. I interrupted the remaining CLI
tests after the identity task completed. The repository check exited 1 and also reported unrelated snapshot
failures, including a missing vendored manifest and missing documentation artifacts.

I removed all nine disposable files. The tracked kernel diff was byte for byte the same before and after
removal. `git ls-files --others --exclude-standard -- packages/kernel` then returned no paths.

```sh
bun run beep laws identity
bun run beep laws identity --census
```

The first command's output matched the pre-probe baseline byte for byte, with SHA-256
`af327754c13fae751b9f03827a73c90138a429cd82a949b24b62c1036fa67fc6`. The baseline had 138 findings in the held
catalog-web workspace and one in the snapshot's provisional composer source. The kernel had zero findings
before and after the probes, and its census row had five zeroes.
