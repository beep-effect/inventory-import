---
type: History
title: "Step 3: the four edit hooks before the fold"
description: The time, processor time and memory of one call of each of the four edit hooks on one file, taken on 2026-12-05 at main 8760d26aa on a loaded workstation, as the figure the folded hook is compared with.
date: 2026-12-05
---

# Step 3, the four edit hooks before the fold

Benjamin allowed this one measurement under the workstation's compute limit
([the decision](../../../explorations/codemods/decisions/2026-12-05-the-hook-timing-is-taken-on-the-workstation.md)).

## What was run

On DankStation, in the primary clone at `main` 8760d26aa, on 2026-12-05 at about 17:42 UTC. The load average was
11.78, 10.24, 8.26 when it began: other sessions were working, so these are times on a busy machine, which is the
machine an agent edits on.

Each of the four commands `.claude/settings.json` runs after `Edit|Write|MultiEdit` was run ten times, one process
at a time, in the order the settings give them: `laws format-hook`, `hook defaults`, `hook shapes`, `hook idioms`.
Each was started as the settings start it (`bun packages/tooling/tool/cli/src/bin.main.ts <command>`, the mise shims
first on `PATH`, `CLAUDE_PROJECT_DIR` set) and given this payload on standard input:

```json
{"hook_event_name":"PostToolUse","tool_name":"Edit","cwd":"<the clone>","tool_input":{"file_path":"<the clone>/packages/catalog/host/src/ImportStore.adapter.ts"}}
```

The file has 236 lines, is formatted and breaks none of the three laws, so every call exited 0 and wrote nothing.
`/usr/bin/time` gave each call's wall time, its user and system time and its largest resident set.

## The figures

| Hook | Wall, median (least to most) | Processor, median | Largest resident set, median |
| --- | --- | --- | --- |
| `laws format-hook` | 0.24 s (0.22 to 0.27) | 0.30 s | 171 MiB |
| `hook defaults` | 0.26 s (0.23 to 0.34) | 0.39 s | 86 MiB |
| `hook shapes` | 0.29 s (0.26 to 0.34) | 0.49 s | 94 MiB |
| `hook idioms` | 0.83 s (0.76 to 1.09) | 1.25 s | 138 MiB |
| The four, one after another | 1.61 s (1.52 to 1.97) | 2.41 s | |

`hook idioms` is half of the whole. A call of it with an empty payload, which reads no file, took 0.16 s; so about
0.67 s of its 0.83 s is spent on the file, where the other three spend about a tenth of a second each. The research
had estimated 1.25 s of processor time for five starts from the audit's figure for one start; the four measured here
take 2.41 s.

## That the hooks read the file

A second file was written beside the first for one call of each hook, unformatted and holding `xs.length === 0` and
`o.a ?? 0`, then deleted. `laws format-hook` formatted it, `hook defaults` refused it with exit 2 ("holds 1
fallback, and may hold 0"), `hook idioms` refused it with exit 2 (`empty-checks:check FAIL`), and `hook shapes`
exited 0. The payload above is therefore one the hooks act on.

## Not measured

- The fifth hook, `hook schema-idiom`, which stays its own command.
- Whether Claude Code runs the four at once or one after another. If at once, an agent waits for the longest
  (0.83 s), not the sum (1.61 s); the processor time is 2.41 s either way.
- A quiet machine.
- A file that breaks a law, or a larger file.

## For step 15

Run the folded hook ten times on the same file with the same payload and the same `/usr/bin/time` format
(`%e`, `%U`, `%S`, `%M`), and give the load average beside it.
