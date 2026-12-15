/**
 * A miniature Turbo task graph with a task for every partition of the first stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { lawPackage, lawPackageDir } from "../../src/Turbo.schema.ts"
import { LawSelection, PartitionWork } from "../../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../../src/commands/Check/CiPartitions.data.ts"
import { json } from "./tree.ts"

/** The named laws that each partition needs in the fixture. */
export const namedLaws = A.flatMap(partitions, (partition) =>
  PartitionWork.guards.Laws(partition.work) && LawSelection.guards.Named(partition.work.laws)
    ? partition.work.laws.laws
    : A.empty<string>()
)
const own = A.map(namedLaws, Str.slice(`${lawPackage}#`.length))

/**
 * The package tasks and root tasks needed to dispatch every first-stage law.
 *
 * @category fixtures
 */
export const firstStageTree = {
  "package.json": json({ name: "root", workspaces: ["packages/*"] }),
  "turbo.json": json({
    tasks: { "//#defaults:check": {}, [`${lawPackage}#doc-ledgers:check`]: {}, check: {}, lint: {}, test: {} }
  }),
  [`${lawPackageDir}/turbo.json`]: json({ tasks: R.fromEntries(A.map(own, (task) => [task, {}])) })
}
