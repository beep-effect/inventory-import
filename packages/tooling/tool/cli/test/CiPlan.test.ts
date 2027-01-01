/**
 * The partition table and the plan read from it: a pull request, merge group, and queue push allocate what their
 * change reaches by the profile rules and declared task inputs, a non-queue push and nightly run allocate everything,
 * a plan with a partition or task removed fails the check a job runs on it, packing by weight keeps a partition that
 * runs alone apart, and the law refuses a table that leaves a package out or names one twice. Every fixture is in
 * memory: no git, no process.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { expectTypeOf } from "vitest"

import { ChangeRead, ProfilePackage, TaskRead } from "../src/commands/Check/CheckProfile.schema.ts"
import type { PartitionExtra, PartitionId, PlanEvent } from "../src/commands/Check/CiPartition.schema.ts"
import {
  Allocation,
  CiPlan,
  LawSelection,
  LeftOutReason,
  MatrixJob,
  PackageSelection,
  Partition,
  PartitionWork,
  PlanGap
} from "../src/commands/Check/CiPartition.schema.ts"
import { packingCeilings, partitions } from "../src/commands/Check/CiPartitions.data.ts"
import {
  MAIN_BASE,
  firstStage,
  isPlanMarkLabel,
  jobOf,
  jobsFor,
  lawPartFlags,
  lawPhases,
  lawWidth,
  lawsHeldBy,
  leftOut,
  markLabelDiff,
  matrixFor,
  packByWeight,
  packageFilters,
  partitionExtrasFor,
  planBase,
  planFor,
  planLines,
  planMarks,
  planSummaryMarkdown,
  runsLawsInPlan,
  skippedFor,
  startedFor,
  startedOf,
  verificationSelection
} from "../src/commands/Check/CiPlan.rules.ts"
import { TaskDep, TaskInputRule, TaskSpec } from "../src/commands/Check/TaskInputs.schema.ts"
import { FallowGroup } from "../src/commands/Ci/FallowGroup.schema.ts"
import { CiPartitionsFinding, groupFindings, partitionFindings } from "../src/commands/Laws/CiPartitions.check.ts"

const pkg = (input: {
  readonly name: string
  readonly dir: string
  readonly scripts: ReadonlyArray<string>
  readonly dependencies: ReadonlyArray<string>
}) => ProfilePackage.make(input)

const checks = ["check", "lint", "test"]

// A small repository with every workspace a partition or a profile rule names.
const packages: ReadonlyArray<ProfilePackage> = [
  pkg({
    name: "@beep/schema",
    dir: "packages/foundation/modeling/schema",
    scripts: ["check", "test"],
    dependencies: []
  }),
  pkg({
    name: "@beep/repo-cli",
    dir: "packages/tooling/tool/cli",
    scripts: [...checks, "test:second", "test:third", "test:slow"],
    dependencies: ["@beep/schema"]
  }),
  pkg({ name: "@inventory/docs", dir: "apps/docs", scripts: [...checks, "build"], dependencies: [] }),
  pkg({ name: "@inventory/ontology", dir: "packages/ontology", scripts: [...checks, "reason"], dependencies: [] }),
  pkg({
    name: "@inventory/catalog-contract",
    dir: "packages/catalog/contract",
    scripts: [...checks, "mutants:sample"],
    dependencies: ["@beep/schema"]
  }),
  pkg({
    name: "@inventory/catalog-domain",
    dir: "packages/catalog/domain",
    scripts: [...checks, "prove", "verify", "mutants:sample"],
    dependencies: ["@inventory/catalog-contract"]
  }),
  pkg({
    name: "@inventory/catalog-host",
    dir: "packages/catalog/host",
    scripts: [...checks, "test:slow"],
    dependencies: ["@inventory/catalog-domain"]
  }),
  pkg({
    name: "@inventory/catalog-web",
    dir: "packages/catalog/web",
    scripts: [...checks, "fold", "fold:second"],
    dependencies: ["@inventory/catalog-domain"]
  }),
  pkg({ name: "@inventory/access-contract", dir: "packages/access/contract", scripts: checks, dependencies: [] }),
  pkg({ name: "@inventory/access-domain", dir: "packages/access/domain", scripts: checks, dependencies: [] }),
  pkg({ name: "@inventory/access-host", dir: "packages/access/host", scripts: checks, dependencies: [] }),
  pkg({ name: "@inventory/access-web", dir: "packages/access/web", scripts: checks, dependencies: [] }),
  pkg({ name: "@inventory/review", dir: "packages/review", scripts: [...checks, "mutants:sample"], dependencies: [] }),
  pkg({ name: "@inventory/model-app", dir: "apps/model", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/agent-record", dir: "packages/tooling/tool/agent-record", scripts: checks, dependencies: [] }),
  pkg({
    name: "@beep/app-map",
    dir: "packages/tooling/tool/app-map",
    scripts: [...checks, "test:slow", "test:slow:second"],
    dependencies: []
  }),
  pkg({ name: "@inventory/patches", dir: "packages/patches", scripts: checks, dependencies: [] }),
  pkg({ name: "@inventory/client", dir: "packages/client", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/vocabulary", dir: "packages/foundation/modeling/vocabulary", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/github", dir: "packages/drivers/github", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/github-actions", dir: "packages/drivers/github-actions", scripts: checks, dependencies: [] }),
  pkg({
    name: "@inventory/data-table",
    dir: "packages/foundation/ui-system/data-table",
    scripts: checks,
    dependencies: []
  }),
  pkg({
    name: "@beep/config-file",
    dir: "packages/foundation/capability/config-file",
    scripts: checks,
    dependencies: []
  }),
  pkg({
    name: "@beep/nlp-processing",
    dir: "packages/foundation/capability/nlp-processing",
    scripts: checks,
    dependencies: []
  }),
  pkg({
    name: "@beep/file-processing",
    dir: "packages/foundation/capability/file-processing",
    scripts: checks,
    dependencies: []
  }),
  pkg({
    name: "@beep/langextract",
    dir: "packages/foundation/capability/langextract",
    scripts: checks,
    dependencies: []
  }),
  pkg({
    name: "@beep/mcp-kit",
    dir: "packages/foundation/capability/mcp-kit",
    scripts: checks,
    dependencies: []
  }),
  pkg({ name: "@beep/yaml", dir: "packages/foundation/modeling/yaml", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/markdown", dir: "packages/foundation/modeling/markdown", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/glob", dir: "packages/foundation/modeling/glob", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/annotation", dir: "packages/foundation/modeling/annotation", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/rdf", dir: "packages/foundation/modeling/rdf", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/lockfiles", dir: "packages/foundation/modeling/lockfiles", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/toml", dir: "packages/foundation/modeling/toml", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/epistemics", dir: "packages/foundation/modeling/epistemics", scripts: checks, dependencies: [] }),
  pkg({ name: "@beep/infra", dir: "packages/infra", scripts: checks, dependencies: [] }),
  pkg({
    name: "@inventory/app",
    dir: "apps/inventory",
    scripts: [...checks, "build", "test:slow", "test:live"],
    dependencies: ["@inventory/catalog-web", "@inventory/catalog-host", "@inventory/review"]
  }),
  pkg({ name: "@inventory/scratchpad", dir: "scratchpad", scripts: [], dependencies: [] })
]

// The laws turbo runs for the check, as `lawTasks` reads them: one root task, every law a partition names, one law no
// partition names, and the documentation ledgers.
const namedByTable = A.flatMap(partitions, (partition) =>
  PartitionWork.guards.Laws(partition.work) && LawSelection.guards.Named(partition.work.laws)
    ? partition.work.laws.laws
    : A.empty<string>()
)
const unnamed = ["//#format:check", "@beep/repo-cli#words:check"]
const documentationLaw = "@beep/repo-cli#doc-ledgers:check"
const laws: ReadonlyArray<string> = [...unnamed, ...namedByTable, documentationLaw]
const journeys: ReadonlyArray<string> = [
  "TwoReviewers",
  "BrowserAccounts",
  "Username",
  "BrowserHandoff",
  "ImportSeries",
  "GridKeys",
  "UiVerification"
]

const changeOf = (changedFiles: ReadonlyArray<string>) =>
  ChangeRead.cases.Read.make({ base: "0123456789abcdef", packages, taskReads: [], changedFiles })

const ids = (plan: CiPlan): ReadonlyArray<PartitionId> => A.map(plan.allocated, (entry) => entry.partition)
const leftIds = (plan: CiPlan): ReadonlyArray<PartitionId> => A.map(plan.leftOut, (entry) => entry.partition)
const everyId = A.map(partitions, (partition) => partition.id)
const startedIds: ReadonlyArray<PartitionId> = ["preview", "fallow-audit", "similar-code-review"]
const matrixIds = A.filter(everyId, (id) => !A.contains(startedIds, id))
const pullRequestIds: ReadonlyArray<PartitionId> = ["preview", "fallow-audit"]
const nights: ReadonlyArray<PlanEvent> = ["schedule", "workflow_dispatch"]
const jobs = MatrixJob.literals

describe("domain verification", () => {
  const decide = ({ event, change }: { readonly event: PlanEvent; readonly change: ChangeRead }) =>
    verificationSelection({ plan: planFor({ event, change, table: partitions }), change })

  const documentsAlone = changeOf(["docs/ci.md", "goals/x/PLAN.md"])
  const unread = ChangeRead.cases.Unread.make({ why: "no base" })

  it("keeps the caller suites on a group and on an uncertain or app-reaching pull request", () => {
    const full = { inline: false, savedCallers: true }
    for (const file of ["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts", ".oxlintrc.json", "turbo.json"]) {
      expect(decide({ event: "merge_group", change: changeOf(["docs/ci.md", file]) }), file).toEqual(full)
    }
    expect(decide({ event: "merge_group", change: unread })).toEqual(full)
    expect(decide({ event: "pull_request", change: unread })).toEqual(full)
    for (const file of ["apps/inventory/src/main.ts", "packages/review/src/x.ts", ".unknown", "turbo.json"]) {
      expect(decide({ event: "pull_request", change: changeOf([file]) }), file).toEqual(full)
    }
    expect(decide({ event: "pull_request", change: changeOf(["docs/ci.md"]) })).toEqual({
      inline: true,
      savedCallers: false
    })
    expect(decide({ event: "pull_request", change: changeOf([".oxlintrc.json"]) })).toEqual({
      inline: false,
      savedCallers: false
    })
  })

  it("starts neither the callers nor the verification job for a group or a queue push of documents alone", () => {
    const settled = { inline: true, savedCallers: false }
    expect(decide({ event: "merge_group", change: documentsAlone })).toEqual(settled)
    const push = (input: { readonly change: ChangeRead; readonly selectPush: boolean }) =>
      verificationSelection({
        plan: planFor({ event: "push", change: input.change, table: partitions, selectPush: input.selectPush }),
        change: input.change
      })
    expect(push({ change: documentsAlone, selectPush: true })).toEqual(settled)
    const job = { inline: false, savedCallers: false }
    expect(push({ change: documentsAlone, selectPush: false })).toEqual(job)
    expect(push({ change: unread, selectPush: true })).toEqual(job)
    const withCode = changeOf(["docs/ci.md", "packages/review/src/x.ts"])
    expect(push({ change: withCode, selectPush: true })).toEqual(job)
    for (const event of nights) expect(decide({ event, change: unread }), event).toEqual(job)
  })

  it("gives the CLI, catalog domain, the later test sets, app and catalog web three test workers, and mutants two", () => {
    for (const id of [
      "rest-longest",
      "rest-catalog-domain",
      "cli-tests-second",
      "cli-tests-third",
      "rest-app",
      "app-tests-second",
      "web"
    ]) {
      expect(
        A.findFirst(partitions, (part) => part.id === id).pipe(O.flatMap((part) => part.runner.vitestWorkers)),
        id
      ).toEqual(O.some(3))
    }
    for (const id of ["mutants", "mutants-catalog"]) {
      expect(
        A.findFirst(partitions, (part) => part.id === id).pipe(O.flatMap((part) => part.runner.vitestWorkers)),
        id
      ).toEqual(O.some(2))
    }
  })
})

describe("the partition table", () => {
  it("holds the 43 parts of the check and the 3 started jobs, each id once", () => {
    expect(everyId).toHaveLength(46)
    expect(A.dedupe(everyId)).toHaveLength(46)
    expect(A.flatMap(partitions, (partition) => startedOf(partition).pipe(O.as(partition.id), O.toArray))).toEqual(
      startedIds
    )
  })

  it("holds each unit of work of the fixture repository once", () => {
    const findings = partitionFindings({ packages, laws, journeys, table: partitions })
    expect(findings).toHaveLength(1)
    expect(A.every(findings, CiPartitionsFinding.guards.Held)).toBe(true)
  })

  it("refuses a table with a package's partition removed, naming its tasks", () => {
    const table = A.filter(partitions, (partition) => partition.id !== "web")
    const findings = partitionFindings({ packages, laws, journeys, table })
    expect(A.head(findings).pipe(O.exists(CiPartitionsFinding.guards.Refused))).toBe(true)
    const missing = A.filter(findings, CiPartitionsFinding.guards.Missing)
    expect(A.map(missing, (finding) => finding.unit)).toEqual([
      "@inventory/catalog-web#check",
      "@inventory/catalog-web#lint",
      "@inventory/catalog-web#test"
    ])
  })

  it("refuses a table that names a package twice", () => {
    const table = A.map(partitions, (partition) =>
      partition.id === "rest-longest"
        ? Partition.make(
            Struct.assign(partition, {
              work: PartitionWork.cases.Packages.make({
                selection: PackageSelection.cases.Named.make({
                  packages: ["@beep/repo-cli", "@inventory/catalog-web"]
                }),
                extras: []
              })
            })
          )
        : partition
    )
    const twice = A.filter(partitionFindings({ packages, laws, journeys, table }), CiPartitionsFinding.guards.Twice)
    expect(A.map(twice, (finding) => finding.unit)).toEqual([
      "@inventory/catalog-web#check",
      "@inventory/catalog-web#lint",
      "@inventory/catalog-web#test"
    ])
    expect(A.flatMap(twice, (finding) => finding.held)).toContain("rest-longest")
  })

  it("refuses a set of the app's slow tests left out, and a name no workspace has", () => {
    const table = A.filter(partitions, (partition) => partition.id !== "slow-app-first")
    const missing = A.filter(partitionFindings({ packages, laws, journeys, table }), CiPartitionsFinding.guards.Missing)
    expect(missing).toEqual([
      CiPartitionsFinding.cases.Missing.make({
        unit: "@inventory/app#test:slow",
        held: ["slow-others", "slow-app-third", "slow-app-fourth"]
      })
    ])
    const unknown = A.filter(
      partitionFindings({
        packages: A.filter(packages, (one) => one.name !== "@inventory/ontology"),
        laws,
        journeys,
        table: partitions
      }),
      CiPartitionsFinding.guards.UnknownName
    )
    expect(unknown).toEqual([
      CiPartitionsFinding.cases.UnknownName.make({ partition: "rest-modeling-heavy", name: "@inventory/ontology" }),
      CiPartitionsFinding.cases.UnknownName.make({ partition: "rest-others", name: "@inventory/ontology" }),
      CiPartitionsFinding.cases.UnknownName.make({ partition: "reason", name: "@inventory/ontology" })
    ])
  })

  it("refuses a browser journey held by no partition, held by two, or absent from disk, and ignores local-only ones", () => {
    const withLocalOnly = partitionFindings({
      packages,
      laws,
      journeys: [...journeys, "ImportSample"],
      table: partitions
    })
    expect(withLocalOnly).toHaveLength(1)
    expect(A.every(withLocalOnly, CiPartitionsFinding.guards.Held)).toBe(true)

    const unassigned = A.filter(
      partitionFindings({ packages, laws, journeys: [...journeys, "UnheldJourney"], table: partitions }),
      CiPartitionsFinding.guards.Missing
    )
    expect(unassigned).toEqual([CiPartitionsFinding.cases.Missing.make({ unit: "journey:UnheldJourney", held: [] })])

    const droppedTable = A.map(partitions, (partition) =>
      partition.id === "two-reviewers"
        ? Partition.make(
            Struct.assign(partition, {
              work: PartitionWork.cases.Journeys.make({ journeys: ["TwoReviewers"], extras: [] })
            })
          )
        : partition
    )
    const dropped = A.filter(
      partitionFindings({ packages, laws, journeys, table: droppedTable }),
      CiPartitionsFinding.guards.Missing
    )
    expect(dropped).toEqual([CiPartitionsFinding.cases.Missing.make({ unit: "journey:Username", held: [] })])

    const duplicatedTable = A.map(partitions, (partition) =>
      partition.id === "journeys-second"
        ? Partition.make(
            Struct.assign(partition, {
              work: PartitionWork.cases.Journeys.make({
                journeys: ["ImportSeries", "Username"],
                extras: []
              })
            })
          )
        : partition
    )
    const duplicated = A.filter(
      partitionFindings({ packages, laws, journeys, table: duplicatedTable }),
      CiPartitionsFinding.guards.Twice
    )
    expect(duplicated).toEqual([
      CiPartitionsFinding.cases.Twice.make({
        unit: "journey:Username",
        held: ["two-reviewers", "journeys-second"]
      })
    ])

    const doubleGridTable = A.map(partitions, (partition) =>
      partition.id === "journeys-third" && PartitionWork.guards.Journeys(partition.work)
        ? Partition.make(
            Struct.assign(partition, {
              work: PartitionWork.cases.Journeys.make(Struct.assign(partition.work, { extras: ["DataGrid"] as const }))
            })
          )
        : partition
    )
    const doubleGrid = A.filter(
      partitionFindings({ packages, laws, journeys, table: doubleGridTable }),
      CiPartitionsFinding.guards.Twice
    )
    expect(doubleGrid).toEqual([
      CiPartitionsFinding.cases.Twice.make({
        unit: "journey:GridKeys",
        held: ["rest-app", "journeys-third"]
      })
    ])

    const missingOnDisk = A.filter(
      partitionFindings({
        packages,
        laws,
        journeys: A.filter(journeys, (name) => name !== "Username"),
        table: partitions
      }),
      CiPartitionsFinding.guards.UnknownName
    )
    expect(missingOnDisk).toEqual([
      CiPartitionsFinding.cases.UnknownName.make({ partition: "two-reviewers", name: "Username" })
    ])
  })
})

describe("the groups the nightly mutates", () => {
  const groups = [
    FallowGroup.make({ id: "first", root: "packages/one", files: ["src/A.ts", "src/B.ts"] }),
    FallowGroup.make({ id: "second", root: "packages/two", files: ["src/A.ts"] })
  ]
  const sources = ["packages/one/src/A.ts", "packages/one/src/B.ts", "packages/two/src/A.ts"]

  it("holds each source file once", () => {
    expect(groupFindings({ groups, sources })).toEqual([
      CiPartitionsFinding.cases.Grouped.make({ groups: 2, files: 3 })
    ])
  })

  it("refuses a source file in no group", () => {
    expect(groupFindings({ groups, sources: [...sources, "packages/two/src/New.ts"] })).toEqual([
      CiPartitionsFinding.cases.Ungrouped.make({ file: "packages/two/src/New.ts" })
    ])
  })

  it("refuses a source file in two groups, or twice in one", () => {
    const again = FallowGroup.make({ id: "third", root: "packages/one", files: ["src/B.ts"] })
    const doubled = FallowGroup.make({ id: "fourth", root: "packages/two", files: ["src/A.ts"] })
    expect(groupFindings({ groups: [...groups, again, doubled, doubled], sources })).toEqual([
      CiPartitionsFinding.cases.GroupedTwice.make({ file: "packages/one/src/B.ts", held: ["first", "third"] }),
      CiPartitionsFinding.cases.GroupedTwice.make({
        file: "packages/two/src/A.ts",
        held: ["second", "fourth", "fourth"]
      })
    ])
  })

  it("refuses a group that names a file that is gone", () => {
    expect(groupFindings({ groups, sources: A.take(sources, 2) })).toEqual([
      CiPartitionsFinding.cases.GroupedGone.make({ file: "packages/two/src/A.ts", group: "second" })
    ])
  })
})

describe("the root laws' partitions", () => {
  const heldBy = (id: PartitionId) =>
    A.findFirst(partitions, (partition) => partition.id === id).pipe(
      O.map((partition) => lawsHeldBy({ table: partitions, laws, partition }))
    )

  it("gives each root law to one partition: a named law to the partition naming it, every other to the rest", () => {
    expect(heldBy("laws-promises")).toEqual(O.some(["@beep/repo-cli#promises:check"]))
    expect(heldBy("laws-ledgers")).toEqual(O.some(["@beep/repo-cli#ledger-laws:check"]))
    expect(heldBy("laws-scratch")).toEqual(
      O.some(expect.arrayContaining(["@beep/repo-cli#shared-laws:check", "@beep/repo-cli#configs-tests:check"]))
    )
    expect(heldBy("laws-root")).toEqual(O.some(unnamed))
    expect(heldBy("laws-documentation")).toEqual(O.some([documentationLaw]))
    expect(heldBy("web")).toEqual(O.some([]))
  })

  it("keeps schema-operations on a runner of its own even when all the root laws would fit", () => {
    const plan = planFor({
      event: "merge_group",
      change: ChangeRead.cases.Unread.make({ why: "no base" }),
      table: partitions
    })
    const rows = matrixFor({ plan, table: partitions, job: "laws", ceiling: 2000 })
    const byRunner = A.map(rows, (row) => A.flatMap(row.partitions, (id) => O.getOrElse(heldBy(id), A.empty<string>)))
    expect(A.sort(A.flatten(byRunner), Str.Order)).toEqual(A.sort(laws, Str.Order))
    const schema = "@beep/repo-cli#schema-operations:check"
    expect(heldBy("laws-operations")).toEqual(O.some([schema]))
    expect(byRunner).toContainEqual([schema])
    expect(byRunner).toContainEqual([documentationLaw])
    expect(byRunner).toContainEqual(["@beep/repo-cli#companion-links:check"])
    // The two halves of the configs never compete for one runner, whatever the weights say of the rest.
    const halves = ["@beep/repo-cli#configs:check", "@beep/repo-cli#configs-tests:check"]
    const cut = matrixFor({ plan, table: partitions, job: "laws", ceiling: packingCeilings.laws })
    for (const row of cut) {
      const held = A.flatMap(row.partitions, (id) => O.getOrElse(heldBy(id), A.empty<string>))
      expect(A.intersection(held, halves).length, row.name).toBeLessThan(2)
    }
  })

  it("caps each turbo run by the tightest partition that actually supplies a law to it", () => {
    const parts = ["laws-operations", "laws-root", "laws-companions"] as const
    const width = (group: ReadonlyArray<string>) => lawWidth({ table: partitions, parts, laws: group })
    expect(width([...unnamed, "@beep/repo-cli#schema-operations:check"])).toEqual(O.some(1))
    expect(width(["@beep/repo-cli#companion-links:check"])).toEqual(O.some(10))
    expect(width(unnamed)).toEqual(O.some(4))
    expect(lawWidth({ table: partitions, parts: [], laws })).toEqual(O.none())
  })

  it("runs schema-operations alone on its matrix runner and in the combined first stage", () => {
    const configs = "@beep/repo-cli#configs:check"
    const schema = "@beep/repo-cli#schema-operations:check"
    expect(lawPhases([schema, ...unnamed, configs])).toEqual([[...unnamed, configs], [schema]])
    expect(lawPhases([schema, ...unnamed])).toEqual([unnamed, [schema]])
    expect(lawPhases([schema])).toEqual([[schema]])
    expect(lawPhases([configs, ...unnamed])).toEqual([[configs, ...unnamed]])
  })

  it("selects the typed Record count law for scratchpad and tooling changes", () => {
    expect(heldBy("laws-heavy")).toEqual(O.some(expect.arrayContaining(["@beep/repo-cli#record-counts:check"])))
    for (const file of [
      "scratchpad/experiments/count/Count.ts",
      "packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts"
    ]) {
      const plan = planFor({ event: "pull_request", change: changeOf([file]), table: partitions })
      expect(firstStage({ plan, table: partitions, shard: "Root" })).toContain("laws-heavy")
    }
  })

  it("refuses a law named by two partitions, a law no partition takes, and a name that is no law", () => {
    const named = (input: { readonly id: PartitionId; readonly names: ReadonlyArray<string> }) =>
      A.map(partitions, (partition) =>
        partition.id === input.id
          ? Partition.make(
              Struct.assign(partition, {
                work: PartitionWork.cases.Laws.make({
                  shard: "Root",
                  laws: LawSelection.cases.Named.make({ laws: input.names })
                })
              })
            )
          : partition
      )
    const twice = A.filter(
      partitionFindings({
        packages,
        laws,
        journeys,
        table: named({
          id: "laws-heavy",
          names: [
            "@beep/repo-cli#record-counts:check",
            "@beep/repo-cli#model-inputs:check",
            "@beep/repo-cli#collections:check",
            "@beep/repo-cli#deprecated:check",
            "@beep/repo-cli#literal-case:check",
            "@beep/repo-cli#scratch:check"
          ]
        })
      }),
      CiPartitionsFinding.guards.Twice
    )
    expect(twice).toEqual([
      CiPartitionsFinding.cases.Twice.make({
        unit: "@beep/repo-cli#scratch:check",
        held: ["laws-scratch", "laws-heavy"]
      })
    ])
    const withoutRest = A.filter(partitions, (partition) => partition.id !== "laws-root")
    const missing = A.filter(
      partitionFindings({ packages, laws, journeys, table: withoutRest }),
      CiPartitionsFinding.guards.Missing
    )
    expect(A.map(missing, (finding) => finding.unit)).toEqual(unnamed)
    const gone = named({ id: "laws-ledgers", names: ["@beep/repo-cli#ledger-laws:check", "@beep/repo-cli#gone:check"] })
    const unknown = A.filter(
      partitionFindings({ packages, laws, journeys, table: gone }),
      CiPartitionsFinding.guards.UnknownName
    )
    expect(unknown).toEqual([
      CiPartitionsFinding.cases.UnknownName.make({ partition: "laws-ledgers", name: "@beep/repo-cli#gone:check" })
    ])
  })
})

describe("the plan of a run", () => {
  it("a documents-only pull request allocates `laws-root` alone, the rest left out as documents", () => {
    const plan = planFor({
      event: "pull_request",
      change: changeOf(["docs/ci.md", "goals/x/PLAN.md"]),
      table: partitions
    })
    expect(ids(plan)).toEqual(["laws-root"])
    const others = A.filter(plan.leftOut, (entry) => entry.partition !== "similar-code-review")
    expect(A.every(others, (entry) => LeftOutReason.guards.DocumentsOnly(entry.reason))).toBe(true)
    expect(A.appendAll(ids(plan), leftIds(plan))).toHaveLength(46)
    expect(startedFor({ plan, table: partitions })).toEqual([])
  })

  it("a pull request changing one package allocates only what that package reaches", () => {
    const plan = planFor({
      event: "pull_request",
      change: changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"]),
      table: partitions
    })
    expect(ids(plan)).toEqual([
      "rest-longest",
      "rest-catalog-domain",
      "cli-tests-second",
      "cli-tests-third",
      "rest-drivers",
      "rest-modeling-heavy",
      "rest-modeling",
      "rest-others",
      "rest-short",
      "rest-docs",
      "rest-app",
      "app-tests-second",
      "rest-app-companions",
      "rest-agent-record",
      "laws-promises",
      "laws-ledgers",
      "laws-scratch",
      "laws-code",
      "laws-heavy",
      "laws-operations",
      "laws-configs",
      "laws-companions",
      "laws-root",
      "laws-documentation",
      "slow-grid",
      "slow-cli-access",
      "slow-app-map-attack",
      "slow-others",
      "slow-app-first",
      "slow-app-third",
      "slow-app-fourth",
      "fallow-audit"
    ])
    expect(leftIds(plan)).toEqual([
      "web",
      "two-reviewers",
      "journeys-second",
      "journeys-third",
      "prove",
      "verify",
      "verify-access",
      "fold",
      "fold-second",
      "mutants",
      "mutants-catalog",
      "reason",
      "preview",
      "similar-code-review"
    ])
    const others = A.filter(plan.leftOut, (entry) => entry.partition !== "similar-code-review")
    expect(A.every(others, (entry) => LeftOutReason.guards.NotReached(entry.reason))).toBe(true)
    expect(startedFor({ plan, table: partitions })).toEqual(["audit"])
  })

  it("a pull request changing the app starts the preview, and one changing code starts the Fallow audit", () => {
    const app = planFor({
      event: "pull_request",
      change: changeOf(["apps/inventory/src/web/main.tsx"]),
      table: partitions
    })
    expect(startedFor({ plan: app, table: partitions })).toEqual(["preview", "audit"])
  })

  it("the nightly run, scheduled or asked for again, allocates every partition but the pull request's own jobs, whatever the change, and a push the same but the night's scan", () => {
    for (const event of nights) {
      const plan = planFor({ event, change: changeOf(["docs/ci.md"]), table: partitions })
      expect(ids(plan), event).toEqual(A.filter(everyId, (id) => !A.contains(pullRequestIds, id)))
      expect(leftIds(plan), event).toEqual(pullRequestIds)
      expect(
        A.every(plan.leftOut, (entry) => LeftOutReason.guards.PullRequestsOnly(entry.reason)),
        event
      ).toBe(true)
      expect(startedFor({ plan, table: partitions }), event).toEqual(["similar-code-review"])
    }
    const pushed = planFor({ event: "push", change: changeOf(["docs/ci.md"]), table: partitions })
    expect(ids(pushed)).toEqual(matrixIds)
    expect(startedFor({ plan: pushed, table: partitions })).toEqual([])
  })

  it("starts the scan for similar functions at night alone, whatever a pull request, a merge group or a push changed", () => {
    const changes = [
      changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"]),
      changeOf([".fallowrc.jsonc"]),
      ChangeRead.cases.Unread.make({ why: "no base" })
    ]
    for (const event of ["pull_request", "merge_group", "push"] as const)
      for (const change of changes) {
        const plan = planFor({ event, change, table: partitions })
        const scan = A.findFirst(plan.leftOut, (entry) => entry.partition === "similar-code-review")
        expect(
          O.map(scan, ({ reason }) => LeftOutReason.leftOutSentence(reason)),
          event
        ).toEqual(O.some("skips: it starts at night alone."))
      }
  })

  it("a queue-pushed main run (`selectPush: true`) selects by change, and runs documents alone in the plan", () => {
    const docsChange = changeOf(["docs/ci.md", "goals/x/PLAN.md"])
    const docsQueue = planFor({ event: "push", change: docsChange, table: partitions, selectPush: true })
    expect(ids(docsQueue)).toEqual(["laws-root"])
    expect(runsLawsInPlan({ plan: docsQueue, change: docsChange })).toBe(true)
    expect(jobsFor({ plan: docsQueue, table: partitions, lawsInPlan: true })).toEqual([])
    expect(startedFor({ plan: docsQueue, table: partitions })).toEqual([])

    const docsManual = planFor({ event: "push", change: docsChange, table: partitions, selectPush: false })
    expect(ids(docsManual)).toEqual(matrixIds)
    expect(runsLawsInPlan({ plan: docsManual, change: docsChange })).toBe(false)

    const codeChange = changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"])
    const codeQueue = planFor({ event: "push", change: codeChange, table: partitions, selectPush: true })
    expect(ids(codeQueue)).toContain("rest-longest")
    expect(leftIds(codeQueue)).toContain("preview")
    expect(leftIds(codeQueue)).toContain("web")
    expect(runsLawsInPlan({ plan: codeQueue, change: codeChange })).toBe(false)

    const rootPkgChange = changeOf(["package.json"])
    const rootPkgQueue = planFor({ event: "push", change: rootPkgChange, table: partitions, selectPush: true })
    expect(ids(rootPkgQueue)).toEqual(matrixIds)
    expect(runsLawsInPlan({ plan: rootPkgQueue, change: rootPkgChange })).toBe(false)
  })

  it("a documents-only merge group selects `laws-root` alone and runs it in the plan, with no other job", () => {
    const change = changeOf(["docs/ci.md", "goals/x/PLAN.md"])
    const plan = planFor({
      event: "merge_group",
      change,
      table: partitions
    })
    expect(ids(plan)).toEqual(["laws-root"])
    expect(leftIds(plan)).toEqual(A.filter(everyId, (id) => id !== "laws-root"))
    const packed = A.findFirst(plan.leftOut, (entry) => entry.partition === "rest-longest").pipe(O.getOrThrow)
    expect(LeftOutReason.leftOutSentence(packed.reason)).toBe(
      "documents only (2 changed files), which reach no package task"
    )
    const preview = A.findFirst(plan.leftOut, (entry) => entry.partition === "preview").pipe(O.getOrThrow)
    expect(LeftOutReason.guards.PullRequestsOnly(preview.reason)).toBe(true)
    expect(startedFor({ plan, table: partitions })).toEqual([])
    expect(runsLawsInPlan({ plan, change })).toBe(true)
    expect(jobsFor({ plan, table: partitions, lawsInPlan: true })).toEqual([])
    const law = firstStage({ plan, table: partitions, shard: "Root" })
    expect(lawPartFlags(law)).toBe("--part laws-root")
  })

  it("a merge group of one documents change and one code change allocates the partitions it reaches", () => {
    const change = changeOf(["docs/ci.md", "packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"])
    const plan = planFor({ event: "merge_group", change, table: partitions })
    expect(runsLawsInPlan({ plan, change })).toBe(false)
    expect(jobsFor({ plan, table: partitions, lawsInPlan: false })).toContain("laws")
    expect(startedFor({ plan, table: partitions })).toEqual([])
    expect(ids(plan)).toContain("rest-longest")
    expect(leftIds(plan)).toContain("web")
    expect(leftIds(plan)).toContain("preview")
    expect(leftIds(plan)).toContain("fallow-audit")
  })

  it("a merge group that names no base plans against main, and an unread one runs everything", () => {
    expect(planBase({ event: "merge_group", given: "HEAD^1" })).toBe(MAIN_BASE)
    expect(MAIN_BASE).toBe("origin/main")
    expect(planBase({ event: "pull_request", given: "HEAD^1" })).toBe("HEAD^1")
    const stackedDocs = planFor({ event: "merge_group", change: changeOf(["docs/ci.md"]), table: partitions })
    expect(ids(stackedDocs)).toEqual(["laws-root"])
    const stackedUnread = planFor({
      event: "merge_group",
      change: ChangeRead.cases.Unread.make({ why: "no base" }),
      table: partitions
    })
    expect(ids(stackedUnread)).toEqual(matrixIds)
  })

  it("prints one line a partition under a heading, and every partition a matrix holds in one job's matrix", () => {
    const plan = planFor({
      event: "merge_group",
      change: ChangeRead.cases.Unread.make({ why: "no base" }),
      table: partitions
    })
    const lines = planLines({ plan, table: partitions })
    expect(A.head(lines)).toEqual(O.some("ci plan (merge_group): 43 of 46 partitions allocated"))
    expect(lines).toHaveLength(47)
    expect(lines).toContain(
      "  left out  Preview [preview]: a merge_group event does not start it: it starts on a pull request alone"
    )
    const rows = A.flatMap(jobs, (job) => matrixFor({ plan, table: partitions, job, ceiling: packingCeilings[job] }))
    expect(
      A.sort(
        A.flatMap(rows, (row) => row.partitions),
        Str.Order
      )
    ).toEqual(A.sort(matrixIds, Str.Order))
  })
})

describe("the first stage of a plan", () => {
  const rootLaws = [
    "laws-promises",
    "laws-ledgers",
    "laws-scratch",
    "laws-code",
    "laws-heavy",
    "laws-operations",
    "laws-configs",
    "laws-companions",
    "laws-root"
  ]

  it("is `laws-root` alone for a documents-only pull request, and every law partition for a code pull request", () => {
    const docsPlan = planFor({ event: "pull_request", change: changeOf(["docs/ci.md"]), table: partitions })
    expect(firstStage({ plan: docsPlan, table: partitions, shard: "Root" })).toEqual(["laws-root"])
    expect(firstStage({ plan: docsPlan, table: partitions, shard: "Documentation" })).toEqual([])

    const codePlan = planFor({
      event: "pull_request",
      change: changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"]),
      table: partitions
    })
    expect(firstStage({ plan: codePlan, table: partitions, shard: "Root" })).toEqual(rootLaws)
    expect(firstStage({ plan: codePlan, table: partitions, shard: "Documentation" })).toEqual(["laws-documentation"])
  })

  it("leaves out a law partition the plan does not allocate, and holds no other partition", () => {
    const whole = planFor({ event: "schedule", change: changeOf(["docs/ci.md"]), table: partitions })
    const plan = CiPlan.make({
      event: whole.event,
      allocated: A.filter(whole.allocated, (entry) => entry.partition !== "laws-scratch"),
      leftOut: whole.leftOut
    })
    expect(firstStage({ plan, table: partitions, shard: "Root" })).toEqual(
      A.filter(rootLaws, (id) => id !== "laws-scratch")
    )
  })
})

describe("the encoded sides", () => {
  it("writes out what MatrixJob encodes as", () => {
    expectTypeOf<MatrixJob.Encoded>().toEqualTypeOf<typeof MatrixJob.Encoded>()
  })
})

describe("the jobs of the workflow", () => {
  const all = planFor({ event: "schedule", change: changeOf(["docs/ci.md"]), table: partitions })
  const rowsOf = (input: { readonly plan: CiPlan; readonly job: MatrixJob }) =>
    matrixFor({ plan: input.plan, table: partitions, job: input.job, ceiling: packingCeilings[input.job] })

  it("gives the laws' halves to `laws`, and every other partition to the job of its required name", () => {
    const byJob = A.map(jobs, (job) => [
      job,
      A.map(
        A.filter(partitions, (partition) => O.contains(jobOf(partition), job)),
        (partition) => partition.id
      )
    ])
    expect(byJob).toEqual([
      [
        "laws",
        [
          "laws-promises",
          "laws-ledgers",
          "laws-scratch",
          "laws-code",
          "laws-heavy",
          "laws-operations",
          "laws-configs",
          "laws-companions",
          "laws-root",
          "laws-documentation"
        ]
      ],
      [
        "parts",
        [
          "rest-longest",
          "rest-catalog-domain",
          "cli-tests-second",
          "cli-tests-third",
          "rest-drivers",
          "rest-modeling-heavy",
          "rest-modeling",
          "rest-others",
          "rest-short",
          "rest-docs",
          "rest-app",
          "app-tests-second",
          "rest-app-companions",
          "rest-agent-record",
          "web",
          "slow-grid",
          "slow-cli-access",
          "slow-app-map-attack",
          "slow-others",
          "slow-app-first",
          "slow-app-third",
          "slow-app-fourth",
          "two-reviewers",
          "journeys-second",
          "journeys-third"
        ]
      ],
      ["model", ["prove", "verify", "verify-access", "fold", "fold-second", "mutants", "mutants-catalog"]],
      ["reason", ["reason"]]
    ])
  })

  it("packs within a job by weight, heaviest first: at the table's weights only short root laws, short package checks, the attack tests, the CLI's third set, the app's page tests, the agent record, the browser accounts and the shorter model checks share a runner", () => {
    expect(A.map(rowsOf({ plan: all, job: "parts" }), (row) => row.partitions)).toEqual([
      ["journeys-second"],
      ["slow-cli-access"],
      ["rest-longest"],
      ["cli-tests-second"],
      ["rest-app"],
      ["two-reviewers"],
      ["rest-docs"],
      ["rest-others"],
      ["rest-app-companions"],
      ["slow-grid"],
      ["journeys-third", "cli-tests-third"],
      ["rest-agent-record", "rest-short"],
      ["slow-app-map-attack", "app-tests-second"],
      ["rest-catalog-domain", "web"],
      ["rest-drivers"],
      ["rest-modeling-heavy"],
      ["rest-modeling"],
      ["slow-others"],
      ["slow-app-first"],
      ["slow-app-third"],
      ["slow-app-fourth"]
    ])
    expect(A.map(rowsOf({ plan: all, job: "model" }), (row) => row.partitions)).toEqual([
      ["verify-access"],
      ["mutants-catalog", "prove"],
      ["verify"],
      ["fold"],
      ["fold-second"],
      ["mutants"]
    ])
    // The rows that run alone come last. The others share a runner where their work fits one job.
    expect(A.map(rowsOf({ plan: all, job: "laws" }), (row) => row.partitions)).toEqual([
      ["laws-scratch"],
      ["laws-root"],
      ["laws-promises"],
      ["laws-heavy"],
      ["laws-configs"],
      ["laws-ledgers", "laws-code"],
      ["laws-operations"],
      ["laws-companions"],
      ["laws-documentation"]
    ])
    const runners = A.flatMap(jobs, (job) => rowsOf({ plan: all, job: job }))
    // Thirty-seven runners for forty-three partitions. A merge group adds four jobs outside the matrices: the plan, the
    // domain verification and the two required names.
    expect(runners).toHaveLength(37)
  })

  it("keeps a lone partition's name, timeout and artifact, and names, adds and joins a packed row's", () => {
    const root = rowsOf({ plan: all, job: "laws" })
    expect(A.findFirst(root, (row) => A.contains(row.partitions, "laws-code"))).toEqual(
      O.some(
        expect.objectContaining({
          name: "The root laws, the ledgers + The root laws, the code",
          timeoutMinutes: 30,
          times: "turbo-runs-laws-ledgers-laws-code"
        })
      )
    )
    expect(A.findFirst(root, (row) => A.contains(row.partitions, "laws-configs"))).toEqual(
      O.some(
        expect.objectContaining({
          name: "The root laws, the configs",
          timeoutMinutes: 15,
          times: "turbo-runs-laws-configs"
        })
      )
    )
    // Documents alone reach the root laws and nothing else, so the row is that partition's own.
    const documents = planFor({ event: "merge_group", change: changeOf(["docs/ci.md"]), table: partitions })
    expect(A.head(rowsOf({ plan: documents, job: "laws" }))).toEqual(
      O.some(expect.objectContaining({ name: "The root laws", timeoutMinutes: 15, times: "turbo-runs-laws" }))
    )
    // A ceiling with room for the screens and the two reviewers, 78 s and 170 s, packs them.
    const roomy = matrixFor({
      plan: all,
      table: A.filter(partitions, (p) => p.id === "web" || p.id === "two-reviewers"),
      job: "parts",
      ceiling: 248
    })
    const packed = A.findFirst(roomy, (row) => row.partitions.length > 1)
    expect(packed).toEqual(
      O.some(
        expect.objectContaining({
          name: "Two reviewers on one draft + Check and test the catalog's screens",
          timeoutMinutes: 45,
          // Only the screens keep turbo's times, so the row keeps their artifact.
          times: "turbo-runs-web"
        })
      )
    )
    // The search of the catalog's and the smaller models runs alone, even under a ceiling with room for every check of the models.
    const model = matrixFor({ plan: all, table: partitions, job: "model", ceiling: 1034 })
    expect(A.map(model, (row) => row.partitions)).toEqual([
      ["verify-access", "mutants-catalog", "prove"],
      ["verify"],
      ["fold"],
      ["fold-second"],
      ["mutants"]
    ])
    expect(A.findFirst(model, (row) => A.contains(row.partitions, "verify"))).toEqual(
      O.some(
        expect.objectContaining({
          name: "The search of the catalog's and the smaller models",
          timeoutMinutes: 60,
          times: "turbo-runs-verify"
        })
      )
    )
  })

  it("names each row's journeys, and whether it runs laws of the root half, for the steps the workflow turns on", () => {
    const rows = A.flatMap(jobs, (job) => rowsOf({ plan: all, job }))
    const withJourneys = A.filter(rows, (row) => A.isReadonlyArrayNonEmpty(row.journeys))
    expect(A.map(withJourneys, (row) => [row.partitions, row.journeys])).toEqual([
      [["journeys-second"], ["ImportSeries"]],
      [["two-reviewers"], ["TwoReviewers", "Username"]],
      [
        ["journeys-third", "cli-tests-third"],
        ["BrowserAccounts", "BrowserHandoff"]
      ]
    ])
    const root = A.flatMap(rows, (row) => (row.rootLaws ? row.partitions : []))
    expect(A.sort(root, Str.Order)).toEqual(
      A.sort(
        A.filter(matrixIds, (id) => Str.startsWith("laws-")(id) && id !== "laws-documentation"),
        Str.Order
      )
    )
  })

  it("runs a documents-only pull request's laws in `plan` (no matrix jobs) and says what it left out of each required name", () => {
    const change = changeOf(["docs/ci.md"])
    const plan = planFor({ event: "pull_request", change, table: partitions })
    const lawsInPlan = runsLawsInPlan({ plan, change })
    expect(lawsInPlan).toBe(true)
    expect(jobsFor({ plan, table: partitions, lawsInPlan })).toEqual([])
    expect(rowsOf({ plan: plan, job: "parts" })).toEqual([])
    expect(skippedFor({ plan, table: partitions, required: "Proofs" })).toContain("The model's proofs (documents only")
    expect(skippedFor({ plan: all, table: partitions, required: "Check" })).toBe("nothing")
  })

  it("keeps the 5-runner `laws` matrix for code pull requests and merge groups", () => {
    const appChange = changeOf(["apps/inventory/src/web/main.tsx"])
    const appPlan = planFor({ event: "pull_request", change: appChange, table: partitions })
    expect(runsLawsInPlan({ plan: appPlan, change: appChange })).toBe(false)
    expect(jobsFor({ plan: appPlan, table: partitions, lawsInPlan: false })).toContain("laws")

    const cliChange = changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"])
    const cliPlan = planFor({ event: "pull_request", change: cliChange, table: partitions })
    expect(runsLawsInPlan({ plan: cliPlan, change: cliChange })).toBe(false)
    expect(jobsFor({ plan: cliPlan, table: partitions, lawsInPlan: false })).toEqual(["laws", "parts"])
  })

  it("gives a scheduled run and an unread merge group work in every job", () => {
    expect(jobsFor({ plan: all, table: partitions, lawsInPlan: false })).toEqual(["laws", "parts", "model", "reason"])
    const unreadGroup = planFor({
      event: "merge_group",
      change: ChangeRead.cases.Unread.make({ why: "no base" }),
      table: partitions
    })
    expect(jobsFor({ plan: unreadGroup, table: partitions, lawsInPlan: false })).toEqual([
      "laws",
      "parts",
      "model",
      "reason"
    ])
  })

  it("writes a selection as turbo's filters", () => {
    expect(packageFilters(PackageSelection.cases.All.make({}))).toEqual([])
    expect(packageFilters(PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }))).toEqual([
      "--filter=@inventory/app"
    ])
    expect(
      packageFilters(
        PackageSelection.cases.Under.make({
          folders: ["packages/foundation/modeling"],
          except: ["@beep/vocabulary"],
          packages: ["@beep/app-map"]
        })
      )
    ).toEqual(["--filter=./packages/foundation/modeling/**", "--filter=!@beep/vocabulary", "--filter=@beep/app-map"])
    expect(packageFilters(PackageSelection.cases.AllBut.make({ packages: ["@beep/repo-cli"], folders: [] }))).toEqual([
      "--filter=!@beep/repo-cli"
    ])
    expect(
      packageFilters(
        PackageSelection.cases.AllBut.make({ packages: ["@beep/repo-cli"], folders: ["packages/drivers"] })
      )
    ).toEqual(["--filter=!@beep/repo-cli", "--filter=!./packages/drivers/**"])
  })
})

describe("the check an allocated job runs on its plan", () => {
  const change = changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"])

  it("passes the plan it was given, derived again from the same event and change", () => {
    const plan = planFor({ event: "pull_request", change, table: partitions })
    expect(
      leftOut({
        plan,
        derived: planFor({ event: "pull_request", change, table: partitions }),
        partition: "rest-longest",
        table: partitions
      })
    ).toEqual([])
  })

  it("fails a plan with a partition removed, naming it", () => {
    const plan = planFor({ event: "pull_request", change, table: partitions })
    const removed = CiPlan.make(
      Struct.assign(plan, {
        allocated: A.filter(plan.allocated, (entry) => entry.partition !== "slow-app-first")
      })
    )
    const gaps = leftOut({ plan: removed, derived: plan, partition: "rest-longest", table: partitions })
    expect(A.map(gaps, (gap) => `${gap._tag} ${gap.partition}`)).toEqual(["LeftOutWithWork slow-app-first"])
  })

  it("fails a job whose partition the plan does not hold", () => {
    const plan = planFor({ event: "pull_request", change, table: partitions })
    const gaps = leftOut({ plan, derived: plan, partition: "web", table: partitions })
    expect(A.map(gaps, (gap) => `${gap._tag} ${gap.partition}`)).toEqual(["NotHeld web"])
  })

  it("narrows root-setting changes by task kind and explicit reader task, and catches a dropped task", () => {
    const lintPlan = planFor({ event: "pull_request", change: changeOf([".oxlintrc.json"]), table: partitions })
    expect(ids(lintPlan)).toEqual([
      "rest-longest",
      "rest-catalog-domain",
      "rest-drivers",
      "rest-modeling-heavy",
      "rest-modeling",
      "rest-others",
      "rest-short",
      "rest-docs",
      "rest-app",
      "rest-app-companions",
      "rest-agent-record",
      "laws-promises",
      "laws-ledgers",
      "laws-scratch",
      "laws-code",
      "laws-heavy",
      "laws-operations",
      "laws-configs",
      "laws-root",
      "web"
    ])
    for (const partition of [
      "rest-longest",
      "rest-catalog-domain",
      "rest-drivers",
      "rest-modeling-heavy",
      "rest-modeling",
      "rest-others",
      "rest-short",
      "rest-docs",
      "rest-app",
      "rest-app-companions",
      "rest-agent-record",
      "web"
    ] as const) {
      const entry = A.findFirst(lintPlan.allocated, (one) => one.partition === partition)
      expect(
        O.flatMap(entry, (one) => one.tasks),
        partition
      ).toEqual(O.some(["lint"]))
    }
    const partsRows = matrixFor({ plan: lintPlan, table: partitions, job: "parts", ceiling: packingCeilings.parts })
    for (const row of partsRows) {
      expect(row.extras, row.name).toEqual([])
      expect(row.webTasks, row.name).toBe("lint")
    }
    const droppedTask = CiPlan.make(
      Struct.assign(lintPlan, {
        allocated: A.map(lintPlan.allocated, (entry) =>
          entry.partition === "rest-longest"
            ? Allocation.make(Struct.assign(entry, { tasks: O.some(["check"]) }))
            : entry
        )
      })
    )
    expect(
      A.map(
        leftOut({
          plan: droppedTask,
          derived: lintPlan,
          partition: "rest-longest",
          table: partitions
        }),
        PlanGap.match({
          NotHeld: ({ partition }) => `NotHeld ${partition}`,
          LeftOutWithWork: ({ partition }) => `LeftOutWithWork ${partition}`,
          LeftOutTask: ({ partition, task }) => `LeftOutTask ${partition}:${task}`,
          LeftOutWorkspace: ({ partition }) => `LeftOutWorkspace ${partition}`
        })
      )
    ).toEqual(["LeftOutTask rest-longest:lint"])

    const mcpChange = ChangeRead.cases.Read.make({
      base: "0123456789abcdef",
      packages,
      taskReads: [
        TaskRead.cases.One.make({ reader: "@beep/repo-cli", glob: ".mcp.json", task: O.some("test") }),
        TaskRead.cases.One.make({ reader: "@beep/repo-cli", glob: ".mcp.json", task: O.some("test:second") }),
        TaskRead.cases.One.make({ reader: "@beep/repo-cli", glob: ".mcp.json", task: O.some("test:third") })
      ],
      changedFiles: [".mcp.json"]
    })
    const mcpPlan = planFor({ event: "pull_request", change: mcpChange, table: partitions })
    expect(ids(mcpPlan)).toEqual([
      "rest-longest",
      "cli-tests-second",
      "cli-tests-third",
      "laws-promises",
      "laws-ledgers",
      "laws-scratch",
      "laws-code",
      "laws-heavy",
      "laws-operations",
      "laws-configs",
      "laws-root"
    ])
    expect(
      O.flatMap(
        A.findFirst(mcpPlan.allocated, (entry) => entry.partition === "rest-longest"),
        (entry) => entry.tasks
      )
    ).toEqual(O.some(["test"]))
  })

  it("narrows code partitions and extras by declared turbo task specs while keeping root-setting monotonicity", () => {
    const rule = (input: {
      readonly mode: "Include" | "Exclude"
      readonly scope: "Default" | "Package" | "Root"
      readonly glob: string
    }) => TaskInputRule.make(input)
    const baseSpecs: ReadonlyArray<TaskSpec> = [
      TaskSpec.make({
        owner: O.none(),
        task: "transit",
        extendsParent: false,
        hasExplicitInputs: true,
        inputs: [
          rule({ mode: "Include", scope: "Default", glob: "" }),
          rule({ mode: "Exclude", scope: "Package", glob: "**/*.md" }),
          rule({ mode: "Exclude", scope: "Package", glob: "test/**" })
        ],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Dependencies.make({ task: "transit" })]
      }),
      TaskSpec.make({
        owner: O.none(),
        task: "check",
        extendsParent: false,
        hasExplicitInputs: false,
        inputs: [],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Local.make({ task: "transit" })]
      }),
      TaskSpec.make({
        owner: O.none(),
        task: "lint",
        extendsParent: false,
        hasExplicitInputs: false,
        inputs: [],
        hasExplicitDeps: true,
        dependsOn: []
      }),
      TaskSpec.make({
        owner: O.none(),
        task: "test",
        extendsParent: false,
        hasExplicitInputs: false,
        inputs: [],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Local.make({ task: "transit" })]
      }),
      TaskSpec.make({
        owner: O.none(),
        task: "prove",
        extendsParent: false,
        hasExplicitInputs: false,
        inputs: [],
        hasExplicitDeps: false,
        dependsOn: []
      }),
      TaskSpec.make({
        owner: O.some("@inventory/catalog-domain"),
        task: "prove",
        extendsParent: false,
        hasExplicitInputs: true,
        inputs: [rule({ mode: "Include", scope: "Package", glob: "src/**/*.aggregate.ts" })],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Package.make({ workspace: "@beep/schema", task: "transit" })]
      }),
      TaskSpec.make({
        owner: O.some("@inventory/docs"),
        task: "build",
        extendsParent: false,
        hasExplicitInputs: true,
        inputs: [
          rule({ mode: "Include", scope: "Default", glob: "" }),
          rule({ mode: "Exclude", scope: "Package", glob: "test/**" })
        ],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Local.make({ task: "transit" })]
      }),
      TaskSpec.make({
        owner: O.some("@inventory/docs"),
        task: "test:reference",
        extendsParent: false,
        hasExplicitInputs: true,
        inputs: [rule({ mode: "Include", scope: "Package", glob: "test/Reference.hosted.test.ts" })],
        hasExplicitDeps: true,
        dependsOn: [TaskDep.cases.Local.make({ task: "build" })]
      })
    ]

    const schemaTestPlan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        taskSpecs: baseSpecs,
        changedFiles: ["packages/foundation/modeling/schema/test/Schema.test.ts"]
      }),
      table: partitions
    })
    const restModeling = A.findFirst(schemaTestPlan.allocated, (entry) => entry.partition === "rest-modeling")
    expect(O.flatMap(restModeling, (entry) => entry.tasks)).toEqual(O.some(["check", "test"]))
    expect(leftIds(schemaTestPlan)).toContain("prove")

    const docsUnitPlan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        taskSpecs: baseSpecs,
        changedFiles: ["apps/docs/test/Reference.test.ts"]
      }),
      table: partitions
    })
    const docsUnitAlloc = A.findFirst(docsUnitPlan.allocated, (entry) => entry.partition === "rest-docs").pipe(
      O.getOrThrow
    )
    expect(docsUnitAlloc.tasks).toEqual(O.some(["check", "lint", "test"]))
    const restDocsPartition = A.findFirst(partitions, (p) => p.id === "rest-docs").pipe(O.getOrThrow)
    expect(partitionExtrasFor({ partition: restDocsPartition, tasks: docsUnitAlloc.tasks })).toEqual([])

    const docsHostedPlan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        taskSpecs: baseSpecs,
        changedFiles: ["apps/docs/test/Reference.hosted.test.ts"]
      }),
      table: partitions
    })
    const docsHostedAlloc = A.findFirst(docsHostedPlan.allocated, (entry) => entry.partition === "rest-docs").pipe(
      O.getOrThrow
    )
    expect(docsHostedAlloc.tasks).toEqual(O.none())
    expect(partitionExtrasFor({ partition: restDocsPartition, tasks: docsHostedAlloc.tasks })).toEqual([
      "StaticReference" satisfies PartitionExtra
    ])

    const appTransitPlan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        taskSpecs: baseSpecs,
        changedFiles: ["packages/review/src/Grid.ts"]
      }),
      table: partitions
    })
    const appAlloc = A.findFirst(appTransitPlan.allocated, (entry) => entry.partition === "rest-app").pipe(O.getOrThrow)
    const appPartition = A.findFirst(partitions, (p) => p.id === "rest-app").pipe(O.getOrThrow)
    expect(partitionExtrasFor({ partition: appPartition, tasks: appAlloc.tasks })).toContain("DataGrid")

    const uiPackages = [
      ...packages,
      pkg({ name: "@inventory/ui", dir: "packages/foundation/ui-system/ui", scripts: checks, dependencies: [] })
    ]
    const withSlowAccess = A.map(uiPackages, (entry) =>
      entry.name === "@inventory/access-host"
        ? pkg(Struct.assign(entry, { scripts: [...entry.scripts, "test:slow"] }))
        : entry
    )
    const withKit = A.map(withSlowAccess, (entry) =>
      entry.name === "@inventory/app"
        ? pkg(Struct.assign(entry, { dependencies: [...entry.dependencies, "@inventory/ui"] }))
        : entry
    )
    const extrasForChange = (event: PlanEvent) => (file: string) => {
      const plan = planFor({
        event,
        change: ChangeRead.cases.Read.make({
          base: "0123456789abcdef",
          packages: withKit,
          taskReads: [],
          taskSpecs: baseSpecs,
          changedFiles: [file]
        }),
        table: partitions
      })
      return A.flatMap(
        matrixFor({ plan, table: partitions, job: "parts", ceiling: packingCeilings.parts }),
        (row) => row.extras
      )
    }
    for (const file of [
      "packages/foundation/ui-system/ui/src/components/button.tsx",
      "packages/catalog/web/src/Result/ResultTakeBack.component.tsx",
      "apps/inventory/src/web/Shell/AgentBridge.browser.ts",
      "apps/inventory/cli/src/commands/Journey/UiVerification.command.ts",
      "apps/inventory/cli/test/UiVerification.test.ts",
      "packages/foundation/ui-system/ui/package.json",
      "package.json",
      "bun.lock"
    ]) {
      expect(extrasForChange("pull_request")(file), file).toContain("UiVerification")
      expect(extrasForChange("pull_request")(file), file).toContain("DataGrid")
    }
    expect(extrasForChange("pull_request")("docs/qa/QA.md")).not.toContain("UiVerification")
    expect(extrasForChange("merge_group")("package.json")).toContain("UiVerification")
    expect(extrasForChange("pull_request")("apps/inventory/test/AgentBridge.test.ts")).toContain("UiVerification")
    expect(extrasForChange("pull_request")("docs/qa/QA.md")).not.toContain("DataGrid")
    expect(extrasForChange("pull_request")("vitest.shared.ts")).toContain("DataGrid")
    expect(extrasForChange("pull_request")("apps/inventory/src/router.tsx")).toContain("DataGrid")
    expect(extrasForChange("merge_group")("vitest.shared.ts")).toContain("DataGrid")
    // The workspaces whose tests run on another partition than the extra they reach.
    for (const file of [
      "packages/tooling/tool/agent-record/test/Capture.test.ts",
      "apps/model/test/AccessApi.test.ts",
      "packages/patches/test/miniflare/Wrapper.test.ts",
      "packages/review/test/Draft/CountStart.property.test.ts",
      "packages/client/test/Answer.atoms.test.ts",
      "packages/foundation/modeling/vocabulary/test/Model.property.test.ts",
      "packages/catalog/contract/test/AiUnavailable.test.ts"
    ]) {
      expect(extrasForChange("pull_request")(file), file).toContain("UiVerification")
      expect(extrasForChange("merge_group")(file), file).toContain("UiVerification")
    }
    expect(
      extrasForChange("pull_request")("packages/drivers/github-actions/test/Action.coverage.test.ts")
    ).not.toContain("UiVerification")
    // The grid reads the app and what the app depends on: neither the repository's CLI nor another package's tests.
    for (const file of [
      "packages/tooling/tool/cli/src/Cli.errors.ts",
      "packages/tooling/tool/cli/test/CiPlan.test.ts",
      "packages/access/host/test/AccessD1.slow.test.ts"
    ]) {
      expect(extrasForChange("pull_request")(file), file).not.toContain("DataGrid")
      expect(extrasForChange("merge_group")(file), file).not.toContain("DataGrid")
    }

    const monotonePlan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        taskSpecs: baseSpecs,
        changedFiles: [".oxlintrc.json", "packages/foundation/modeling/schema/test/Schema.test.ts"]
      }),
      table: partitions
    })
    const longestEntry = A.findFirst(monotonePlan.allocated, (entry) => entry.partition === "rest-longest")
    expect(O.flatMap(longestEntry, (entry) => entry.tasks)).toEqual(O.some(["lint"]))
  })
})

describe("packing by weight", () => {
  it("bins heaviest first under the ceiling and keeps a partition with a reason to run alone apart", () => {
    const bins = packByWeight({ partitions, ceiling: 480 })
    expect(A.every(bins, (bin) => bin.weight <= 480 || bin.partitions.length === 1)).toBe(true)
    const alone = A.filter(partitions, (partition) => O.isSome(partition.alone))
    for (const partition of alone) {
      expect(
        A.filter(bins, (bin) => A.contains(bin.partitions, partition.id)),
        partition.id
      ).toEqual([expect.objectContaining({ partitions: [partition.id] })])
    }
    expect(A.flatMap(bins, (bin) => bin.partitions)).toHaveLength(46)
  })

  it("packs short work together up to the ceiling, and apart past it", () => {
    const short = A.filter(partitions, (partition) => A.contains(["web", "two-reviewers"], partition.id))
    const together = packByWeight({ partitions: short, ceiling: 248 })
    expect(A.map(together, (bin) => bin.partitions)).toEqual([["two-reviewers", "web"]])
    expect(A.map(together, (bin) => bin.weight)).toEqual([248])
    const apart = packByWeight({ partitions: short, ceiling: 170 })
    expect(A.map(apart, (bin) => bin.partitions)).toEqual([["two-reviewers"], ["web"]])
  })

  it("puts each into the lightest bin with room, so no runner fills up while another stands short", () => {
    const weighed = ({ id, weight }: { readonly id: PartitionId; readonly weight: number }) =>
      A.flatMap(partitions, (partition) =>
        partition.id === id ? [Partition.make(Struct.assign(partition, { weight, alone: O.none() }))] : []
      )
    const bins = packByWeight({
      partitions: A.flatten([
        weighed({ id: "laws-root", weight: 100 }),
        weighed({ id: "laws-ledgers", weight: 90 }),
        weighed({ id: "laws-configs", weight: 60 })
      ]),
      ceiling: 170
    })
    // Sixty fits beside either. The first bin would then hold 160 seconds and the second 90.
    expect(A.map(bins, (bin) => bin.weight)).toEqual([100, 150])
  })
})

describe("pull request marks and summary from the plan", () => {
  it("formats first-stage law partition ids as --part flags", () => {
    expect(lawPartFlags(["laws-ledgers", "laws-root"])).toBe("--part laws-ledgers --part laws-root")
    expect(lawPartFlags([])).toBe("")
  })

  it("computes lane:documents and every skipped:* mark for a documents-only pull request", () => {
    const plan = planFor({ event: "pull_request", change: changeOf(["goals/x/PLAN.md"]), table: partitions })
    expect(planMarks({ plan, table: partitions })).toEqual([
      "lane:documents",
      "skipped:parts",
      "skipped:model",
      "skipped:reason",
      "skipped:preview",
      "skipped:fallow"
    ])
  })

  it("computes lane:selected and only the unallocated skipped:* groups for a scoped code pull request", () => {
    const plan = planFor({
      event: "pull_request",
      change: changeOf(["packages/tooling/tool/cli/src/commands/Ci/Census.task.ts"]),
      table: partitions
    })
    expect(planMarks({ plan, table: partitions })).toEqual([
      "lane:selected",
      "skipped:model",
      "skipped:reason",
      "skipped:preview"
    ])
  })

  it("diffs managed marks without touching human workflow labels", () => {
    expect(isPlanMarkLabel("lane:documents")).toBe(true)
    expect(isPlanMarkLabel("skipped:model")).toBe(true)
    expect(isPlanMarkLabel("hold")).toBe(false)
    expect(
      markLabelDiff({
        current: ["hold", "lane:documents", "skipped:parts", "skipped:model"],
        desired: ["lane:selected", "skipped:model", "skipped:preview"]
      })
    ).toEqual({
      toAdd: ["lane:selected", "skipped:preview"],
      toRemove: ["lane:documents", "skipped:parts"]
    })
  })

  it("renders a Markdown summary naming marks, plan first-stage laws, and left-out partitions", () => {
    const plan = planFor({ event: "pull_request", change: changeOf(["goals/x/PLAN.md"]), table: partitions })
    const markdown = planSummaryMarkdown({ plan, table: partitions, lawsInPlan: true })
    expect(markdown).toContain("## CI Plan (`pull_request`): 1 of 46 partitions allocated")
    expect(markdown).toContain("Marks: `lane:documents`")
    expect(markdown).toContain("| The root laws (`laws-root`) | plan (first stage) |")
    expect(markdown).toContain("### Left out")
  })
})
