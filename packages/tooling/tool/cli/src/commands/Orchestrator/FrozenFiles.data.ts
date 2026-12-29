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
    paths: [".github/workflows/fleet-ci.yml", `${commands}/Check/CiPartitions.data.ts`],
    until: DateTime.makeUnsafe("2027-01-01T15:49:37Z"),
    reason: "a change to one of them starts the measured week of CI again",
    goal: "goals/five-minute-jobs"
  })
]
