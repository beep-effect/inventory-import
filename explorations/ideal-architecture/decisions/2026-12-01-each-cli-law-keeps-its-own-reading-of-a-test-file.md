---
type: Decision
title: "Each of the CLI's laws keeps its own reading of a test file; one reading for all is left for later"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/src/Text.schema.ts#TestFile
---

Schema-and-unions step 7, the CLI's lane, cluster C04. The census proposed one shared reading of a test file, used by
every law. Today three laws read it three ways:

- `idiomsCode.isTest` (and `RepoPath`'s `test`): a `test/`, `tests/` or `__tests__/` folder at any depth, or a name
  ending `.test.` or `.spec.` and a code extension.
- `Throw.check.ts`'s `isTestFile`: a path that starts with `test/`, holds `/test/`, or ends `.test.` and a code
  extension; no `tests/`, `__tests__/` or `.spec.`.
- `Defaults.check.ts`'s `isTest`: a path that holds `/test/` or `.test.` anywhere.

Asked by dialog on 2026-12-01. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the
orchestrator chose the agent's recommendation.

Each law keeps its own reading. A schema lane must not change which files a law reads. The census lines that would
have moved onto one shared reading (179, 232, and the Throw and Defaults half of 270) are kept with this reason.
`idiomsCode.isTest` itself reads through the shared `TestFile` schema, whose reading is its own.

Left for later: unifying the three readings on `TestFile`. That is a choice of what Throw and Defaults judge, and it
is made with the count of files each law's verdict changes for. For the morning list: "Three laws read a test file
three ways (Throw, Defaults, idiomsCode); unifying them changes what Throw and Defaults judge."
