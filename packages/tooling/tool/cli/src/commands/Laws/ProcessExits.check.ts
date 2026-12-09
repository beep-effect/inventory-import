/**
 * The process exits law refuses every place where first-party code ends the process itself or writes the status it
 * ends with: `process.exit` and a write to `process.exitCode`, through any binding of the process. An expected failure reaches its status through Effect: it carries
 * `[Runtime.errorExitCode]` and `runMain`'s default teardown applies it, and a custom teardown is for a status that
 * depends on the whole `Exit` (`docs/standards/no-throw.md`).
 *
 * **Details**
 *
 * It reads every code file git would commit, tests, fixtures and tooling included. It leaves out what an upstream owner
 * holds: the skill bundles copied or vendored under `.agents/skills/` (named one by one, so a first-party script beside
 * them is read), the kit files `vendor:check` holds by their hashes, and `vendor/`. How a file is read, and what that
 * reading cannot see, is in `internal/processExitsCode.ts`.
 *
 * One file holds a place for good: the guard runner, whose supervisor handles stop signals itself and so cannot run
 * through `runMain`, which installs its own.
 *
 * decision: 2026-12-05-process-exits-scope
 *
 * decision: 2026-12-09-process-exits-guard-runner
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import { processExitPlaces } from "./internal/processExitsCode.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * The skill bundles under `.agents/skills/` whose code an upstream owner holds (`.agents/skills/README.md`), each with
 * its closing slash. A bundle added with code of its own is named here, or the law reads it.
 *
 * @category constants
 */
export const upstreamSkillCode: ReadonlyArray<string> = [
  ".agents/skills/design-taste-frontend/",
  ".agents/skills/ontology-foundational-auditor/scripts/",
  ".agents/skills/shadcn/"
]

/**
 * What the process exits law is.
 *
 * @category constants
 */
export const processExitsSpec: ListedSpec = {
  check: "process-exits:check",
  rule: "every program reaches its exit status through Effect, never process.exit or a write to process.exitCode: an expected failure carries its status on the typed failure and runMain applies it",
  instead:
    "process.exit or a write to process.exitCode: fail with a typed error instead, give it [Runtime.errorExitCode] when it needs a status other than 1 and [Runtime.errorReported] = false when it must say nothing, and run the program with runMain (BunRuntime.runMain or NodeRuntime.runMain); write a custom teardown only when the status depends on the whole Exit (docs/standards/no-throw.md)",
  ledger: O.none(),
  leftOut: [...upstreamSkillCode, "vendor/"],
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => processExitPlaces(program)),
  exceptions: [
    {
      file: "packages/tooling/tool/cli/src/commands/Guard/bin.main.ts",
      places: 1,
      reason:
        "the guard runner's teardown: its supervisor handles SIGINT and SIGTERM itself, to pass them to the program it watches and hold that program's process group through the grace period, and runMain installs handlers that interrupt it first; the teardown maps the Exit to a status the Effect way and calls process.exit with it once (decision \"2026-12-09-process-exits-guard-runner\")"
    }
  ]
}

/**
 * `laws process-exits [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const processExits = (only: ReadonlyArray<string>) => listedLawOf({ spec: processExitsSpec, only })

/**
 * The lines `laws process-exits` prints.
 *
 * @category formatting
 */
export const processExitsSentence = listedSentence(processExitsSpec)
