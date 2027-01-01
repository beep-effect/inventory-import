/**
 * The workspaces a plan gives a partition's tasks: those whose tasks read a changed file, and those that depend on
 * them, so a change to one package does not run the others that share its runner.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import {
  ChangeRead,
  LockReach,
  ProfilePackage,
  TaskRead,
  removedWorkspaces
} from "../src/commands/Check/CheckProfile.schema.ts"
import type { PartitionId } from "../src/commands/Check/CiPartition.schema.ts"
import { Allocation, CiPlan, PlanGap } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { leftOut, planFor, planLines } from "../src/commands/Check/CiPlan.rules.ts"
import { TaskDep, TaskInputRule, TaskSpec } from "../src/commands/Check/TaskInputs.schema.ts"

const pkg = (input: {
  readonly name: string
  readonly dir: string
  readonly dependencies?: ReadonlyArray<string>
  readonly scripts?: ReadonlyArray<string>
}) =>
  ProfilePackage.make({
    name: input.name,
    dir: input.dir,
    dependencies: input.dependencies ?? [],
    scripts: input.scripts ?? ["check", "lint", "test"]
  })

const modeling = "packages/foundation/modeling"
const slow = ["check", "lint", "test", "test:slow"]

/** Three modeling packages, the last on nothing of the others, and the packages the slow tests' and the app's runners test. */
const packages: ReadonlyArray<ProfilePackage> = [
  pkg({ name: "@x/base", dir: `${modeling}/base` }),
  pkg({ name: "@x/uses-base", dir: `${modeling}/uses-base`, dependencies: ["@x/base"] }),
  pkg({ name: "@x/apart", dir: `${modeling}/apart` }),
  pkg({ name: "@beep/repo-cli", dir: "packages/tooling/tool/cli", scripts: slow }),
  pkg({ name: "@beep/app-map", dir: "packages/tooling/tool/app-map", scripts: slow }),
  pkg({ name: "@inventory/catalog-host", dir: "packages/catalog/host", scripts: slow }),
  pkg({ name: "@inventory/access-host", dir: "packages/access/host", scripts: slow }),
  pkg({ name: "@inventory/docs", dir: "apps/docs", scripts: ["check", "lint", "test", "build"] }),
  pkg({ name: "@inventory/review", dir: "packages/review" }),
  pkg({ name: "@inventory/app", dir: "apps/inventory", scripts: slow })
]

const spec = (input: { readonly task: string; readonly dependsOn: ReadonlyArray<TaskDep> }) =>
  TaskSpec.make({
    owner: O.none(),
    task: input.task,
    extendsParent: false,
    hasExplicitInputs: false,
    inputs: [],
    hasExplicitDeps: true,
    dependsOn: input.dependsOn
  })

const afterTransit = [TaskDep.cases.Local.make({ task: "transit" })]
const taskSpecs: ReadonlyArray<TaskSpec> = [
  Struct.assign(spec({ task: "transit", dependsOn: [TaskDep.cases.Dependencies.make({ task: "transit" })] }), {
    hasExplicitInputs: true,
    inputs: [
      TaskInputRule.make({ mode: "Include", scope: "Default", glob: "" }),
      TaskInputRule.make({ mode: "Exclude", scope: "Package", glob: "test/**" })
    ]
  }),
  spec({ task: "check", dependsOn: afterTransit }),
  spec({ task: "lint", dependsOn: [] }),
  spec({ task: "test", dependsOn: afterTransit }),
  spec({ task: "test:slow", dependsOn: afterTransit }),
  spec({ task: "build", dependsOn: afterTransit }),
  TaskSpec.make({
    owner: O.some("@inventory/docs"),
    task: "test:reference",
    extendsParent: false,
    hasExplicitInputs: true,
    inputs: [TaskInputRule.make({ mode: "Include", scope: "Root", glob: "docs/reference.json" })],
    hasExplicitDeps: true,
    dependsOn: []
  })
]

const planOf = (given: {
  readonly changedFiles: ReadonlyArray<string>
  readonly base?: ReadonlyArray<ProfilePackage>
  readonly lock?: LockReach
}) => {
  const { changedFiles } = given
  const base = given.base ?? packages
  return planFor({
    event: "merge_group",
    change: ChangeRead.cases.Read.make({
      base: "0123456789abcdef",
      packages: base,
      // A path no workspace holds, which one task names among its inputs.
      taskReads: [
        TaskRead.cases.One.make({
          reader: "@inventory/docs",
          glob: "docs/reference.json",
          task: O.some("test:reference")
        })
      ],
      taskSpecs,
      changedFiles,
      lock: given.lock ?? LockReach.cases.NotRead.make({}),
      removed: removedWorkspaces({ head: packages, base })
    }),
    table: partitions
  })
}

const entryOf = (input: { readonly plan: CiPlan; readonly id: PartitionId }) =>
  A.findFirst(input.plan.allocated, (entry) => entry.partition === input.id)

/** The workspaces a plan names for a partition: `left out`, `each of them`, or the list. */
const workspacesIn = (input: { readonly plan: CiPlan; readonly id: PartitionId }) =>
  O.match(entryOf(input), {
    onNone: () => "left out",
    onSome: (entry) => O.getOrElse(entry.workspaces, () => "each of them")
  })

describe("the workspaces of an allocated partition", () => {
  it("are the changed one and those that depend on it, not the others on its runner", () => {
    const shared = planOf({ changedFiles: [`${modeling}/base/src/Base.ts`] })
    expect(workspacesIn({ plan: shared, id: "rest-modeling" })).toEqual(["@x/base", "@x/uses-base"])
    const alone = planOf({ changedFiles: [`${modeling}/uses-base/src/Uses.ts`] })
    expect(workspacesIn({ plan: alone, id: "rest-modeling" })).toEqual(["@x/uses-base"])
    const own = planOf({ changedFiles: [`${modeling}/base/test/Base.test.ts`] })
    expect(workspacesIn({ plan: own, id: "rest-modeling" })).toEqual(["@x/base"])
  })

  it("are those the lockfile's changed entries reach, and what depends on them", () => {
    const plan = planOf({ changedFiles: ["bun.lock"], lock: LockReach.cases.Workspaces.make({ names: ["@x/base"] }) })
    expect(workspacesIn({ plan, id: "rest-modeling" })).toEqual(["@x/base", "@x/uses-base"])
    expect(workspacesIn({ plan, id: "slow-grid" })).toBe("left out")
  })

  it("are each of them when all are reached, when a root setting reaches the task, and when everything runs", () => {
    const all = [`${modeling}/base/src/A.ts`, `${modeling}/apart/src/A.ts`, "packages/tooling/tool/app-map/src/A.ts"]
    expect(workspacesIn({ plan: planOf({ changedFiles: all }), id: "rest-modeling" })).toBe("each of them")
    const withSetting = planOf({ changedFiles: [`${modeling}/apart/src/A.ts`, "vitest.shared.ts"] })
    expect(workspacesIn({ plan: withSetting, id: "rest-modeling" })).toBe("each of them")
    expect(workspacesIn({ plan: planOf({ changedFiles: ["turbo.json"] }), id: "rest-modeling" })).toBe("each of them")
  })

  it("never name a workspace the change removed, and still name what depended on it", () => {
    const gone = pkg({ name: "@x/gone", dir: `${modeling}/gone` })
    const base = [
      ...A.map(packages, (one) =>
        one.name === "@x/apart" ? pkg(Struct.assign(one, { dependencies: ["@x/gone"] })) : one
      ),
      gone
    ]
    const plan = planOf({ changedFiles: [`${modeling}/gone/package.json`, `${modeling}/gone/src/A.ts`], base })
    expect(workspacesIn({ plan, id: "rest-modeling" })).toEqual(["@x/apart"])
  })

  it("are none when only a step beside turbo is reached, and the app's steps still run", () => {
    const plan = planOf({ changedFiles: ["packages/review/test/Draft.test.ts"] })
    expect(workspacesIn({ plan, id: "rest-app" })).toEqual([])
    expect(O.flatMap(entryOf({ plan, id: "rest-app" }), (entry) => entry.tasks)).toEqual(O.some(["test"]))
    expect(A.join(planLines({ plan, table: partitions }), "\n")).toContain("[its steps beside turbo alone]")
  })

  it("are the site's own when its reference is reached, since that step reads what the build wrote", () => {
    const base = A.map(packages, (one) =>
      one.name === "@inventory/docs" ? pkg(Struct.assign(one, { scripts: [...one.scripts, "test:reference"] })) : one
    )
    const plan = planOf({ changedFiles: ["docs/reference.json"], base })
    expect(workspacesIn({ plan, id: "rest-docs" })).toBe("each of them")
    expect(O.flatMap(entryOf({ plan, id: "rest-docs" }), (entry) => entry.tasks)).toEqual(O.some(["build"]))
  })
})

describe("a job's look at a plan that names fewer workspaces", () => {
  const derived = planOf({ changedFiles: [`${modeling}/base/src/Base.ts`] })
  const gapsOf = (workspaces: O.Option<ReadonlyArray<string>>) => {
    const plan = CiPlan.make(
      Struct.assign(derived, {
        allocated: A.map(derived.allocated, (entry) =>
          entry.partition === "rest-modeling" ? Allocation.make(Struct.assign(entry, { workspaces })) : entry
        )
      })
    )
    return A.map(leftOut({ plan, derived, partition: "rest-modeling", table: partitions }), PlanGap.gapSentence)
  }
  it("names the workspace left out, and passes a plan that names more or each of them", () => {
    expect(gapsOf(O.some(["@x/base"]))).toEqual([
      "the plan this run was given leaves out @x/uses-base of rest-modeling, which the same event and change give work: a check that would not run"
    ])
    expect(gapsOf(O.some(["@x/base", "@x/uses-base", "@x/apart"]))).toEqual([])
    expect(gapsOf(O.none())).toEqual([])
  })
  it("refuses a plan that names some where each of them has work", () => {
    const whole = planOf({ changedFiles: ["turbo.json"] })
    expect(
      A.map(
        A.filter(
          leftOut({ plan: derived, derived: whole, partition: "rest-modeling", table: partitions }),
          PlanGap.guards.LeftOutWorkspace
        ),
        (gap) => gap.partition
      )
    ).toContain("rest-modeling")
  })
})
