/**
 * The models of `@beep/git` each carry their identifier under the package's own name, from the one module that
 * declares them.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as S from "effect/Schema"

import {
  BranchEntry,
  CommitInfo,
  CommitLogEntry,
  ConfigListEntry,
  GitOptions,
  LsFilesEntry,
  LsRemoteEntry,
  LsTreeEntry,
  NameStatusEntry,
  RefEntry,
  StashEntry,
  StatusEntry,
  StatusRenderOptions,
  SubmoduleStatusEntry,
  WorktreeEntry
} from "@beep/git/GitModels"

/** Each model of the package, with the name its identifier carries. */
const models: ReadonlyArray<{ readonly name: string; readonly schema: S.Constraint }> = A.make(
  { name: "LsTreeEntry", schema: LsTreeEntry },
  { name: "NameStatusEntry", schema: NameStatusEntry },
  { name: "CommitInfo", schema: CommitInfo },
  { name: "CommitLogEntry", schema: CommitLogEntry },
  { name: "StatusRenderOptions", schema: StatusRenderOptions },
  { name: "StatusEntry", schema: StatusEntry },
  { name: "SubmoduleStatusEntry", schema: SubmoduleStatusEntry },
  { name: "LsRemoteEntry", schema: LsRemoteEntry },
  { name: "StashEntry", schema: StashEntry },
  { name: "BranchEntry", schema: BranchEntry },
  { name: "RefEntry", schema: RefEntry },
  { name: "ConfigListEntry", schema: ConfigListEntry },
  { name: "WorktreeEntry", schema: WorktreeEntry },
  { name: "LsFilesEntry", schema: LsFilesEntry },
  { name: "GitOptions", schema: GitOptions }
)

describe("models under the package's name", () => {
  it.each(models)("$name is declared once, as @beep/git/$name", ({ name, schema }) => {
    strictEqual(S.resolveAnnotations(schema)?.identifier, `@beep/git/${name}`)
  })
})
