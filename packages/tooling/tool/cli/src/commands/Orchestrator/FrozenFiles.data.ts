/**
 * The files no pull request may change until a named time, each group with its reason and the goal it serves.
 *
 * **Details**
 *
 * `orchestrator ready` blocks a pull request that changes one of them, and says of an entry whose time has ended that
 * it can be removed. A frozen file is one whose change would start a running measurement again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import { FrozenFiles } from "./Ready.schema.ts"

const commands = "packages/tooling/tool/cli/src/commands"

/**
 * Every freeze, the ended ones until someone removes them.
 *
 * @category constants
 */
export const frozenFiles: ReadonlyArray<FrozenFiles> = [
  FrozenFiles.make({
    // `hookDigestOf` names the same files, inside a file this entry freezes.
    paths: A.map(
      [
        "Hook/EditOnce.task.ts",
        "Check/TypeSocket.task.ts",
        "Check/TypeServer.command.ts",
        "Hook/EditHook.task.ts",
        "Hook/DocumentationEdit.task.ts",
        "Hook/EditStage.data.ts",
        "Laws/internal/listed.ts",
        "Laws/internal/ledger.ts",
        "Laws/LoopLaws.check.ts",
        "Laws/Shapes.check.ts",
        "Laws/UnrunExamples.check.ts"
      ],
      (file) => `${commands}/${file}`
    ),
    until: DateTime.makeUnsafe("2027-01-09T00:00:00Z"),
    reason: "a change to one of them starts the two measured weeks of the edit hook again",
    goal: "goals/back-pressure"
  }),
  FrozenFiles.make({
    paths: [".github/workflows/fleet-ci.yml", `${commands}/Check/CiPartitions.data.ts`],
    until: DateTime.makeUnsafe("2027-01-01T15:49:37Z"),
    reason: "a change to one of them starts the measured week of CI again",
    goal: "goals/five-minute-jobs"
  })
]
