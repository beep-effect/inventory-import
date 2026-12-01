---
type: Decision
title: "The CLI reads a tool's answer through one reader per codec"
date: 2026-12-01
state: answered
---

Schema-and-unions step 7, the CLI's lane, cluster C01: 69 places split a tool's answer on NUL or line breaks, or
trim its standard output or error, by hand. The codecs exist in `packages/tooling/tool/cli/src/Text.schema.ts`
(`NulEntries`, `ToolLines`, `ToolLine`). A caller cannot read through them at once: `S.decodeSync` is refused
(`schemaSync`), a `getOrElse` after `S.decodeOption` counts as a default, and `Effect.orDie` is banned. Asked by
dialog on 2026-12-01. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator
chose the agent's recommendation.

`Text.schema.ts` holds one reader per codec: `readEntries` (`NulEntries`), `readLines` (`ToolLines`) and `readLine`
(`ToolLine`, for one line of standard output and for the reason a tool gave on standard error alike). Each decodes
once through its codec. Those codecs read every string, so a `SchemaError` there is a broken invariant: the reader
answers it with `Effect.die` of the CLI's own named defect, `Undecodable` in `Cli.errors.ts` (the kernel's
`Invariant` is out of the tooling's reach), whose message names the codec. A caller inside an `Effect.fn` writes
`yield* readEntries(answer.stdout)`. A pure rules file that takes a text apart keeps its line, with the `schemaSync`
reason, until its effectful caller decodes first and hands it the decoded value. Behaviour is unchanged. The lines
move in parts of about 60, one pull request each, checked against the open pull requests that touch the CLI.

The other choices were run variants on the `Repo` service that decode at the process boundary (the most shared
service in the CLI, which more open pull requests touch), and keeping the plain splits and trims, moving only the
record parsers onto schemas of their own.
