/**
 * The one always-run list and the one documents table: what each holds, that
 * `check changed` takes a change to a tool pin or a patch as a change to every package, that only markdown in the
 * documents folders or at the root is a document, and that no other file of the commands keeps a list of its own.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as TestSchema from "effect/testing/TestSchema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { profileFacts, readChange } from "../src/commands/Check/CheckProfile.command.ts"
import {
  AlwaysRunPath,
  ChangeKind,
  ChangeProfile,
  ChangeRead,
  ChangeTaskScope,
  DocumentsTable,
  JobRule,
  LockReach,
  ProfileInput,
  ProfileJob,
  ProfilePackage,
  RootSetting,
  SettingTouch,
  TaskKind,
  TaskRead,
  alwaysRun,
  alwaysRunMatch,
  askingWorkflows,
  changeProfile,
  changeTaskScope,
  documents,
  documentsOnly,
  installChanged,
  isDocument,
  isDocumentIn,
  jobs,
  lockfile,
  profileOfRead,
  rootSettings,
  unionPackages,
  unmappedRootFiles,
  unreadableProfile
} from "../src/commands/Check/CheckProfile.schema.ts"
import { LeftOutReason, MatrixJob, PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { jobOf, planFor } from "../src/commands/Check/CiPlan.rules.ts"
import {
  TaskDep,
  TaskInputRule,
  TaskSpec,
  decodeTaskDep,
  matchesInputRules,
  resolveTaskSpecs,
  workspaceTaskReached
} from "../src/commands/Check/TaskInputs.schema.ts"
import { prePushPlan } from "../src/commands/Ci/PrePushPlan.task.ts"
import { fleetRevision, uncoveredPartitions } from "../src/commands/Ci/WorkflowCoverage.rules.ts"
import { planLine } from "./support/plan.ts"
import { committed, inGitTree, inTree, json } from "./support/tree.ts"

const label = (path: string) =>
  alwaysRunMatch(path).pipe(
    O.map(AlwaysRunPath.alwaysRunLabel),
    O.getOrElse(() => "none")
  )

describe("the always-run list", () => {
  it("holds a file by its exact path and a folder by what is under it, and a workspace's manifest not at all", () => {
    expect(label("turbo.json")).toBe("turbo.json")
    expect(label("vendor/alchemy/a.tgz")).toBe("vendor/")
    expect(label("packages/catalog/domain/package.json")).toBe("none")
    expect(label(".github/workflows/fleet-ci.yml")).toBe(".github/workflows/fleet-ci.yml")
    expect(label(".github/actions/setup-fleet-tools/action.yml")).toBe(".github/actions/setup-fleet-tools/")
    expect(label(".github/workflows/fallow.yml")).toBe("none")
    expect(label("packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts")).toBe(
      "packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts"
    )
  })
  it("holds nothing that only looks alike", () => {
    for (const path of ["docs/turbo.json", "vendorish/a", "packages/a/package.json5", "goals/x/PLAN.md"]) {
      expect(label(path), path).toBe("none")
    }
  })
  it("reads the root manifest as what every install reads, and no workspace's manifest", () => {
    expect(O.map(alwaysRunMatch("package.json"), (entry) => entry.kind)).toEqual(O.some("Install"))
    expect(alwaysRunMatch("apps/inventory/package.json")).toEqual(O.none())
  })
  it("every folder entry ends with a slash, so a folder never holds a neighbour that starts alike", () => {
    for (const entry of A.filter(alwaysRun, AlwaysRunPath.guards.Folder)) {
      expect(Str.endsWith("/")(entry.path), entry.path).toBe(true)
    }
  })
})

describe("what check changed takes as a change to every package", () => {
  it("is each thing every install reads: the tool pins, bun's settings, a patch and a kept package among them", () => {
    for (const path of [
      "package.json",
      "bun.lock",
      "tsconfig.base.json",
      "turbo.json",
      ".bun-version",
      ".tool-versions",
      "bunfig.toml",
      "packages/patches/effect@4.1.7.patch",
      "vendor/alchemy/a.tgz"
    ]) {
      expect(installChanged([path]), path).toBe(true)
    }
  })
  it("is not what only decides a skip: turbo already selects a workspace by its own manifest", () => {
    expect(installChanged(["packages/review/package.json", ".github/workflows/ci.yml", "docs/ui.md"])).toBe(false)
    expect(installChanged([])).toBe(false)
  })
})

describe("what a document is", () => {
  it("is markdown under docs/, goals/, explorations/, the root's decisions/ or .agents/, or at the root", () => {
    for (const path of [
      "docs/ui.md",
      "goals/ci-speed/PLAN.md",
      "explorations/README.md",
      "CLAUDE.md",
      "README.md",
      "decisions/2026-12-09-a-choice.md",
      ".agents/skills/shadcn/SKILL.md",
      ".agents/traits/no-spread.md"
    ]) {
      expect(isDocument(path), path).toBe(true)
    }
  })
  it("is not markdown inside a package or an app, nor any other folder", () => {
    for (const path of [
      "packages/review/README.md",
      "apps/inventory/README.md",
      ".claude/agents/qa.md",
      "packages/review/decisions/a.md",
      "packages/x/.agents/a.md"
    ]) {
      expect(isDocument(path), path).toBe(false)
    }
  })
  it("is not a code-shaped file in a documents folder, nor data a task reads", () => {
    for (const path of [
      "goals/x/census.ts",
      "explorations/erp-ontology/terms.yaml",
      "docs/tsconfig.json",
      "explorations/erp-ontology/q.rq",
      "docs/notes.mdx",
      "goals/x/README"
    ]) {
      expect(isDocument(path), path).toBe(false)
    }
  })
  it("follows the table it is given", () => {
    const table = DocumentsTable.make({ folders: ["notes/"], extensions: [".txt"] })
    expect(isDocumentIn(table)("notes/a.txt")).toBe(true)
    expect(isDocumentIn(table)("docs/ui.md")).toBe(false)
  })
})

describe("a change's kind", () => {
  it("runs every job when it could not be read, touches the list or holds an unknown path, and only then", () => {
    const { Unreadable, Rules, Unknown, Documents, Code } = ChangeKind.cases
    expect(ChangeKind.runsEverything(Unreadable.make({ why: "no merge base" }))).toBe(true)
    expect(ChangeKind.runsEverything(Rules.make({ file: "bun.lock", entry: "bun.lock", kind: "Install" }))).toBe(true)
    expect(ChangeKind.runsEverything(Unknown.make({ file: "vitest.shared.ts" }))).toBe(true)
    expect(ChangeKind.runsEverything(Documents.make({ files: 2 }))).toBe(false)
    expect(ChangeKind.runsEverything(Code.make({ files: 2 }))).toBe(false)
  })
  it.effect(
    "decodes a profile and refuses a job the workflows do not have",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const profile = yield* ChangeProfile.encodeEffect(
        ChangeProfile.make({
          job: "fold",
          change: ChangeKind.cases.Documents.make({ files: 1 }),
          run: false,
          sentence: "skips"
        })
      )
      expect(ChangeProfile.decodeOption(profile).pipe(O.isSome)).toBe(true)
      expect(ChangeProfile.decodeUnknownOption({ ...profile, job: "lint" }).pipe(O.isSome)).toBe(false)
    })
  )
})

type PackageOptions = { readonly dependencies?: ReadonlyArray<string>; readonly scripts?: ReadonlyArray<string> }

const pkg: {
  (dir: string, options: PackageOptions): (name: string) => ProfilePackage
  (name: string, dir: string, options: PackageOptions): ProfilePackage
} = dual(3, (name: string, dir: string, { dependencies = [], scripts = [] }: PackageOptions): ProfilePackage =>
  ProfilePackage.make({ name, dir, dependencies, scripts })
)
/** The jobs' own subjects, on a graph small enough to read: the web package on the review, the model alone. */
const graph = [
  pkg("@beep/types", "packages/types", {}),
  pkg("@inventory/review", "packages/review", { dependencies: ["@beep/types"] }),
  pkg("@inventory/catalog-web", "packages/catalog/web", {
    dependencies: ["@inventory/review"],
    scripts: ["test", "fold", "fold:second"]
  }),
  pkg("@inventory/catalog-domain", "packages/catalog/domain", {
    dependencies: ["@beep/types"],
    scripts: ["test", "prove", "verify"]
  }),
  pkg("@inventory/ontology", "packages/ontology", { dependencies: [], scripts: ["test", "reason"] }),
  pkg("@beep/repo-cli", "packages/tooling/tool/cli", { dependencies: [], scripts: ["test", "test:slow"] })
]
const reads = [
  TaskRead.cases.One.make({
    reader: "@inventory/ontology",
    glob: "explorations/erp-ontology/DECISIONS.md",
    task: O.some("test")
  }),
  TaskRead.cases.One.make({ reader: "@beep/repo-cli", glob: "packages/ontology/src/Stack.ts" }),
  TaskRead.cases.Every.make({ glob: "vitest.shared.ts", task: O.some("test") }),
  TaskRead.cases.Every.make({ glob: "custom-global-input.ts" })
]
const profile: {
  (changedFiles: ReadonlyArray<string>): (job: ProfileJob) => ChangeProfile
  (job: ProfileJob, changedFiles: ReadonlyArray<string>): ChangeProfile
} = dual(2, (job: ProfileJob, changedFiles: ReadonlyArray<string>): ChangeProfile =>
  changeProfile(ProfileInput.make({ job, base: "1234567890abcdef", packages: graph, taskReads: reads, changedFiles }))
)
const every: ReadonlyArray<ProfileJob> = ProfileJob.literals

describe("the profile of a change", () => {
  it("answers each job from a change read once as it answers the job alone", () => {
    const changes: ReadonlyArray<ReadonlyArray<string>> = [
      [],
      ["docs/ci.md"],
      ["docs/ci.md", ".oxlintrc.json"],
      ["packages/ontology/src/Stack.ts", "docs/ci.md"],
      ["vitest.shared.ts"],
      ["an-unknown-file.bin"],
      [lockfile]
    ]
    for (const changedFiles of changes) {
      const answer = profileOfRead(
        ChangeRead.cases.Read.make({ base: "1234567890abcdef", packages: graph, taskReads: reads, changedFiles })
      )
      for (const job of every)
        expect(answer(job), `${job}: ${A.join(changedFiles, ", ")}`).toEqual(profile(job, changedFiles))
    }
  })

  it("runs every job when the always-run list is touched, and names the file and the entry", () => {
    for (const job of every) {
      const answer = profile(job, ["docs/ui.md", "bun.lock", "packages/review/src/A.ts"])
      expect(answer.run, job).toBe(true)
      expect(answer.change).toEqual(
        ChangeKind.cases.Rules.make({ file: "bun.lock", entry: "bun.lock", kind: "Install" })
      )
    }
    expect(profile("fold", [".github/workflows/ci.yml"]).sentence).toBe(
      "runs: .github/workflows/ci.yml changed since 12345678, and a skip is decided by .github/workflows/ci.yml."
    )
  })
  it("runs every job on a path it does not know: a root file, a new top folder, data in a documents folder", () => {
    for (const path of [
      ".unknown-setting.json",
      "tools/new.ts",
      "explorations/erp-ontology/terms.yaml",
      "goals/x/a.ts",
      ".agents/tsconfig.json",
      ".agents/skills/a/tool.ts",
      "scratchpad/tsconfig.json",
      "scratchpad/experiments/a/witness.ts"
    ]) {
      for (const job of every) {
        const answer = profile(job, ["docs/ui.md", path])
        expect(answer.run, `${job} ${path}`).toBe(true)
        expect(answer.change, path).toEqual(ChangeKind.cases.Unknown.make({ file: path }))
      }
    }
  })
  it("runs every job when no file changed, which is what an unread change looks like", () => {
    for (const job of every) expect(profile(job, []).run, job).toBe(true)
    expect(ChangeKind.guards.Unreadable(profile("web", []).change)).toBe(true)
  })
  it("a workspace's manifest is a change to that workspace, and the root's still runs every job", () => {
    expect(profile("prove", ["packages/catalog/domain/package.json"]).run).toBe(true)
    expect(profile("prove", ["packages/review/package.json"]).run).toBe(false)
    expect(profile("web", ["packages/review/package.json"]).run).toBe(true)
    expect(profile("web", ["packages/review/package.json"]).change).toEqual(ChangeKind.cases.Code.make({ files: 1 }))
    for (const job of every) {
      expect(profile(job, ["package.json"]).change, job).toEqual(
        ChangeKind.cases.Rules.make({ file: "package.json", entry: "package.json", kind: "Install" })
      )
    }
  })
  it("a manifest in no workspace is a path it does not know, and runs every job", () => {
    for (const job of every) {
      expect(profile(job, ["scratchpad/package.json"]).change, job).toEqual(
        ChangeKind.cases.Unknown.make({ file: "scratchpad/package.json" })
      )
    }
  })
  it("a new decision or an agent's guidance is a documents run", () => {
    for (const path of ["decisions/2026-12-09-a-choice.md", ".agents/skills/shadcn/SKILL.md"]) {
      for (const job of every) {
        const answer = profile(job, [path])
        expect(answer.run, `${job} ${path}`).toBe(job === "rest")
        expect(documentsOnly(answer), `${job} ${path}`).toBe(true)
      }
    }
  })
  it("an index of an agent's skill a test reads is code of the workspace whose test reads it", () => {
    const index = ".agents/skills/effect-first-development/references/module-index/array.md"
    const read = [
      ...reads,
      TaskRead.cases.One.make({
        reader: "@beep/repo-cli",
        glob: ".agents/skills/effect-first-development/references/module-index/**"
      })
    ]
    const answer = changeProfile(
      ProfileInput.make({
        job: "slow",
        base: "1234567890abcdef",
        packages: graph,
        taskReads: read,
        changedFiles: [index]
      })
    )
    expect(answer.change).toEqual(ChangeKind.cases.Code.make({ files: 1 }))
    expect(answer.run).toBe(true)
  })
  it("on documents only, runs rest for the root laws and skips every other job", () => {
    const files = ["docs/ui.md", "goals/ci-speed/PLAN.md", "CLAUDE.md"]
    for (const job of every) {
      const answer = profile(job, files)
      expect(answer.run, job).toBe(job === "rest")
      expect(documentsOnly(answer), job).toBe(true)
    }
    expect(profile("rest", files).sentence).toBe(
      "runs the root laws only: all 3 changed files since 12345678 are documents."
    )
    expect(profile("fold", files).sentence).toBe("skips: all 3 changed files since 12345678 are documents.")
  })
  it("a document a task names as an input is code, and reaches the workspace that reads it", () => {
    const files = ["explorations/erp-ontology/DECISIONS.md"]
    expect(documentsOnly(profile("rest", files))).toBe(false)
    expect(profile("reason", files).run).toBe(true)
    expect(profile("reason", files).sentence).toContain("(@inventory/ontology)")
    expect(profile("prove", files).run).toBe(false)
  })
  it("markdown inside a package is code of that package", () => {
    expect(documentsOnly(profile("rest", ["packages/review/README.md"]))).toBe(false)
    expect(profile("web", ["packages/review/README.md"]).run).toBe(true)
    expect(profile("prove", ["packages/review/README.md"]).run).toBe(false)
  })
  it("on code, rest and the fallow audit always run", () => {
    for (const job of ["rest", "fallow"] as const) {
      expect(profile(job, ["packages/ontology/src/Vocabulary.ts"]).run, job).toBe(true)
    }
  })
  it("on code, a job runs when the change is in a workspace that has its script, or in one that depends on", () => {
    expect(profile("prove", ["packages/catalog/domain/src/A.ts"]).run).toBe(true)
    expect(profile("prove", ["packages/types/src/A.ts"]).run).toBe(true)
    expect(profile("fold", ["packages/review/src/A.ts"]).run).toBe(true)
    expect(profile("web", ["packages/review/src/A.ts"]).run).toBe(true)
    expect(profile("slow", ["packages/tooling/tool/cli/src/A.ts"]).run).toBe(true)
  })
  it("on code, the fold's job runs for a workspace that has either set of the fold's files", () => {
    for (const script of ["fold", "fold:second"]) {
      const answer = changeProfile(
        ProfileInput.make({
          job: "fold",
          base: "1234567890abcdef",
          packages: [pkg("@inventory/catalog-web", "packages/catalog/web", { scripts: [script] })],
          taskReads: [],
          changedFiles: ["packages/catalog/web/src/A.ts"]
        })
      )
      expect(answer.run, script).toBe(true)
    }
  })
  it("on code, a job skips a change its subjects do not reach, and says how far it looked", () => {
    const answer = profile("prove", ["packages/review/src/A.ts", "docs/ui.md"])
    expect(answer.run).toBe(false)
    expect(answer.sentence).toBe(
      "skips: none of 2 changed files since 12345678 is in the 2 workspaces it reaches, nor read by a task of one."
    )
    for (const job of ["web", "fold", "prove", "verify", "reason"] as const) {
      expect(profile(job, ["packages/tooling/tool/cli/src/A.ts"]).run, job).toBe(false)
    }
    expect(profile("reason", ["packages/catalog/domain/src/A.ts"]).run).toBe(false)
  })
  it("a file one workspace's task reads from another reaches both", () => {
    expect(profile("slow", ["packages/ontology/src/Stack.ts"]).run).toBe(true)
    expect(profile("reason", ["packages/ontology/src/Stack.ts"]).run).toBe(true)
    expect(profile("prove", ["packages/ontology/src/Stack.ts"]).run).toBe(false)
  })
  it("a file a task of every workspace reads runs every job when unmapped, and vitest.shared.ts skips unrelated jobs", () => {
    for (const job of every) expect(profile(job, ["custom-global-input.ts"]).run, job).toBe(true)
    for (const job of ["rest", "web", "slow", "prove", "verify", "fold", "fallow"] as const) {
      expect(profile(job, ["vitest.shared.ts"]).run, job).toBe(true)
    }
    expect(profile("reason", ["vitest.shared.ts"]).run).toBe(false)
  })
  it("routes root settings files by task kind, runs every job on workspace turbo.json, and finds unmapped root files", () => {
    for (const job of ["rest", "web"] as const) {
      expect(profile(job, [".oxlintrc.json"]).run, job).toBe(true)
    }
    for (const job of ["slow", "prove", "verify", "fold", "reason", "fallow"] as const) {
      expect(profile(job, [".oxlintrc.json"]).run, job).toBe(false)
    }
    expect(profile("rest", [".oxfmtrc.json"]).run).toBe(true)
    for (const job of ["web", "slow", "prove", "verify", "fold", "reason", "fallow"] as const) {
      expect(profile(job, [".oxfmtrc.json"]).run, job).toBe(false)
    }
    expect(profile("rest", [".fallowrc.jsonc"]).run).toBe(true)
    expect(profile("fallow", [".fallowrc.jsonc"]).run).toBe(true)
    expect(profile("web", [".fallowrc.jsonc"]).run).toBe(false)
    expect(profile("web", ["alchemy.run.ts"]).run).toBe(false)
    const combinedScope = changeTaskScope(
      ChangeRead.cases.Read.make({
        base: "1234567890abcdef",
        packages: graph,
        taskReads: reads,
        changedFiles: [".oxlintrc.json", "README.md"]
      })
    )
    expect(ChangeTaskScope.guards.SettingsOnly(combinedScope)).toBe(true)
    for (const job of every) {
      const answer = profile(job, ["packages/review/turbo.json"])
      expect(answer.run, job).toBe(true)
      expect(answer.change, job).toEqual(
        ChangeKind.cases.Rules.make({
          file: "packages/review/turbo.json",
          entry: "packages/review/turbo.json",
          kind: "Rules"
        })
      )
    }
    expect(alwaysRunMatch("docs/turbo.json")).toEqual(O.none())
    expect(
      unmappedRootFiles(["README.md", ".oxlintrc.json", "bun.lock", "turbo.json", ".unknown.toml", "docs/foo.ts"])
    ).toEqual([".unknown.toml"])
    new TestSchema.Asserts(TaskKind).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RootSetting).arbitrary().verifyGeneration()
    new TestSchema.Asserts(SettingTouch).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ChangeTaskScope).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TaskRead).arbitrary().verifyGeneration()
  })
  it("runs a job whose subject names no workspace, so a rename never turns it off", () => {
    const answer = profile("two-reviewers", ["packages/ontology/src/Vocabulary.ts"])
    expect(answer.run).toBe(true)
    expect(answer.sentence).toContain("no workspace is named @inventory/app")
  })
  it("says the change could not be read, and runs", () => {
    const answer = unreadableProfile({ job: "fold", why: "HEAD has no merge base with main" })
    expect(answer.run).toBe(true)
    expect(answer.sentence).toBe("runs: HEAD has no merge base with main, so the change could not be read.")
  })
})

describe("the union of the base's graph and the change's", () => {
  const head = [
    pkg("@beep/types", "packages/types", {}),
    pkg("@inventory/review", "packages/review", { dependencies: [], scripts: ["test"] }),
    pkg("@inventory/catalog-domain", "packages/catalog/domain", { dependencies: ["@beep/types"], scripts: ["test"] })
  ]
  const base = [
    pkg("@beep/types", "packages/types", {}),
    pkg("@inventory/review", "packages/review", { dependencies: ["@beep/types"], scripts: ["test"] }),
    pkg("@inventory/catalog-domain", "packages/catalog/domain", {
      dependencies: ["@beep/types"],
      scripts: ["test", "prove"]
    }),
    pkg("@inventory/gone", "packages/gone", { dependencies: [], scripts: ["prove"] })
  ]
  const union = unionPackages(head, base)
  const decided: {
    (changedFiles: ReadonlyArray<string>): (job: ProfileJob) => ChangeProfile
    (job: ProfileJob, changedFiles: ReadonlyArray<string>): ChangeProfile
  } = dual(2, (job: ProfileJob, changedFiles: ReadonlyArray<string>) =>
    changeProfile(ProfileInput.make({ job, base: "1234567890abcdef", packages: union, taskReads: [], changedFiles }))
  )
  it("keeps an edge and a script the branch removed, and a workspace it deleted", () => {
    expect(A.map(union, (each) => each.name)).toEqual([
      "@beep/types",
      "@inventory/review",
      "@inventory/catalog-domain",
      "@inventory/gone"
    ])
    expect(
      A.findFirst(union, (each) => each.name === "@inventory/review").pipe(O.map((each) => each.dependencies))
    ).toEqual(O.some(["@beep/types"]))
    expect(
      A.findFirst(union, (each) => each.name === "@inventory/catalog-domain").pipe(O.map((each) => each.scripts))
    ).toEqual(O.some(["test", "prove"]))
  })
  it("so a branch that drops a script is still judged by the job it ran in main", () => {
    expect(decided("prove", ["packages/catalog/domain/package.json"]).run).toBe(true)
  })
  it("and a deleted workspace's files are its change, not a path nobody knows", () => {
    const answer = decided("prove", ["packages/gone/src/A.ts"])
    expect(answer.change).toEqual(ChangeKind.cases.Code.make({ files: 1 }))
    expect(answer.run).toBe(true)
    expect(decided("web", ["packages/gone/src/A.ts"]).run).toBe(true)
  })
  it("a workspace moved or renamed is kept as each side has it, and a file in its folder touches both names", () => {
    const moved = unionPackages(
      [pkg("@inventory/renamed", "packages/review", {})],
      [pkg("@inventory/review", "packages/review", {})]
    )
    expect(A.map(moved, (each) => each.name)).toEqual(["@inventory/renamed", "@inventory/review"])
    const answer = changeProfile(
      ProfileInput.make({
        job: "web",
        base: "1234567890abcdef",
        packages: [...moved, ...A.filter(graph, (each) => each.name !== "@inventory/review")],
        taskReads: [],
        changedFiles: ["packages/review/src/A.ts"]
      })
    )
    expect(answer.sentence).toContain("@inventory/renamed, @inventory/review")
  })
})

it.effect("reads root globs from ordinary and just-in-time Turbo inputs", () =>
  inTree(
    {
      "turbo.json": json({
        tasks: {
          check: {
            inputs: [
              "$TURBO_ROOT$/ordinary.ts",
              { mode: "jit", globs: ["$TURBO_ROOT$/generated.ts", ".data/fingerprint"] }
            ]
          }
        }
      })
    },
    Effect.map(profileFacts(), ({ taskReads }) =>
      expect(taskReads).toEqual([
        TaskRead.cases.Every.make({ glob: "ordinary.ts", task: O.some("check") }),
        TaskRead.cases.Every.make({ glob: "generated.ts", task: O.some("check") })
      ])
    )
  )
)

const partitionsOf = (job: MatrixJob) => A.filter(partitions, (partition) => O.contains(jobOf(partition), job))

/** Each job starts at its key and ends at the next job's key. Include setup and uploads in the name check. */
const workflowJob = (text: string) => {
  const sections = Str.split(/^ {2}(?=[a-z-]+:$)/m)(text)
  return (job: MatrixJob) => {
    const section = A.join(A.filter(sections, Str.startsWith(`${job}:`)), "\n")
    const mentions = Str.matchAll(/contains\(matrix\.partitions, '([a-z-]+)'\)/g)(section)
    const named = A.flatMap(A.fromIterable(mentions), (found) => O.toArray(A.get(found, 1)))
    return { section, mentioned: A.dedupe(named) }
  }
}

const expectLawSelectors = (section: string) => {
  // A setup step may name a partition even when its work is missing. Require the guard and its command together.
  expect(section).toContain(
    "if: ${{ !cancelled() && steps.verified.outcome == 'success' }}\n        run: bun run beep check laws --part ${{ join(matrix.partitions, ' --part ') }}"
  )
  const laws = partitionsOf("laws")
  expect(
    A.map(
      A.filter(laws, (p) => PartitionWork.guards.Laws(p.work) && p.work.shard === "Documentation"),
      (p) => p.id
    )
  ).toEqual(["laws-documentation"])
  for (const part of laws) {
    if (part.id !== "laws-documentation")
      expect(PartitionWork.guards.Laws(part.work) && part.work.shard === "Root", part.id).toBe(true)
  }
}

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect(
    "a push that changed documents alone starts no Fallow run: its patterns are the documents table's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const text = yield* repo.text(repo.join(repo.root, ".github/workflows/fallow.yml"))
      const patterns = A.flatMap(documents.extensions, (extension) => [
        `*${extension}`,
        ...A.map(documents.folders, (folder) => `${folder}**/*${extension}`)
      ])
      const listed = A.join(
        A.map(patterns, (pattern) => `      - "${pattern}"`),
        "\n"
      )
      expect(text).toContain(`    paths-ignore:\n${listed}\n  schedule:`)
    })
  )
  it.effect(
    "each file and folder on the list is here, so a renamed path never leaves the list silently",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      for (const entry of alwaysRun) {
        if (AlwaysRunPath.guards.Named(entry)) continue
        const found = yield* repo.exists(repo.join(repo.root, entry.path))
        expect(found, entry.path).toBe(true)
      }
    })
  )
  it.effect(
    "the commands keep no list of their own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const folder = repo.join(repo.root, "packages/tooling/tool/cli/src/commands/Check")
      for (const name of ["CheckAffects.schema.ts", "CheckAffects.command.ts", "CheckChanged.command.ts"]) {
        const text = yield* repo.text(repo.join(folder, name))
        expect(Str.includes('"bun.lock"')(text), name).toBe(false)
        expect(Str.includes("CheckProfile.schema.ts")(text) || name === "CheckAffects.command.ts", name).toBe(true)
      }
    })
  )
  const decide: {
    (changedFiles: ReadonlyArray<string>): (job: ProfileJob) => Effect.Effect<ChangeProfile, RepoError, Repo>
    (job: ProfileJob, changedFiles: ReadonlyArray<string>): Effect.Effect<ChangeProfile, RepoError, Repo>
  } = dual(2, (job: ProfileJob, changedFiles: ReadonlyArray<string>) =>
    Effect.map(profileFacts(), (facts) =>
      changeProfile(ProfileInput.make({ job, base: "1234567890abcdef", ...facts, changedFiles }))
    )
  )
  it.effect(
    "every subject a job names is a workspace here, and every script a job runs is some workspace's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const { packages } = yield* profileFacts()
      const names = A.map(packages, (each) => each.name)
      for (const job of every) {
        const rule = jobs[job]
        if (!JobRule.guards.Reaches(rule)) continue
        for (const subject of rule.subjects) expect(A.contains(names, subject), `${job}: ${subject}`).toBe(true)
        for (const script of rule.scripts) {
          expect(
            A.some(packages, (each) => A.contains(each.scripts, script)),
            `${job}: ${script}`
          ).toBe(true)
        }
      }
    })
  )
  it.effect(
    "an idiom index a test of the CLI reads is code of the CLI (`rest` runs, `slow` skips); a decision and a skill's guide are documents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const facts = yield* profileFacts()
      for (const index of [
        ".agents/skills/effect-first-development/references/module-index/array.md",
        ".agents/skills/schema-first-development/references/schema-index/README.md"
      ]) {
        const restAnswer = yield* decide("rest", [index])
        expect(restAnswer.change, index).toEqual(ChangeKind.cases.Code.make({ files: 1 }))
        expect(restAnswer.run, index).toBe(true)
        expect(
          workspaceTaskReached({
            workspace: "@beep/repo-cli",
            task: "test",
            changedFiles: [index],
            packages: facts.packages,
            lockNames: [],
            specs: facts.taskSpecs
          }),
          index
        ).toBe(true)
        const slowAnswer = yield* decide("slow", [index])
        expect(slowAnswer.run, index).toBe(false)
      }
      for (const path of ["decisions/2026-12-09-a-choice.md", ".agents/skills/shadcn/SKILL.md"]) {
        const answer = yield* decide("rest", [path])
        expect(documentsOnly(answer), path).toBe(true)
      }
    })
  )
  it.effect(
    "a change read once keeps the declared tasks and the lockfile's reach: both leave a job out, as for the job alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const facts = yield* profileFacts()
      const read = { ...facts, base: "1234567890abcdef" }
      const readme = {
        ...read,
        changedFiles: ["packages/catalog/web/README.md"],
        lock: LockReach.cases.NotRead.make({})
      }
      const ontologyLock = {
        ...read,
        changedFiles: [lockfile],
        lock: LockReach.cases.Workspaces.make({ names: ["@inventory/ontology"] })
      }
      for (const change of [readme, ontologyLock]) {
        const answer = profileOfRead(ChangeRead.cases.Read.make(change))
        for (const job of every)
          expect(answer(job), `${job}: ${A.join(change.changedFiles, ", ")}`).toEqual(
            changeProfile(ProfileInput.make({ ...change, job }))
          )
        expect(answer("preview").run, A.join(change.changedFiles, ", ")).toBe(false)
      }
    })
  )
  it.effect(
    "reads the inputs tasks name from outside their workspace: the ontology's log, the CLI's stack file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const { taskReads } = yield* profileFacts()
      expect(taskReads).toContainEqual(
        TaskRead.cases.One.make({
          reader: "@inventory/ontology",
          glob: "explorations/erp-ontology/DECISIONS.md",
          task: O.some("test")
        })
      )
      expect(taskReads).toContainEqual(
        TaskRead.cases.One.make({
          reader: "@beep/repo-cli",
          glob: "packages/infra/src/Inventory.stack.ts",
          task: O.some("test")
        })
      )
      expect(taskReads).toContainEqual(TaskRead.cases.Every.make({ glob: "vitest.shared.ts", task: O.some("test") }))
      // The laws of the tooling package run on every change, as the root's did: what they read decides nothing, so a
      // document a law reads (`imports:check` reads the Markdown of the documents folder) is no input of the CLI's.
      expect(taskReads).not.toContainEqual(TaskRead.cases.One.make({ reader: "@beep/repo-cli", glob: "docs/**/*.md" }))
    })
  )
  it.effect(
    "a file that writes every package's generated tests reaches every package's check, tests and build, and no other CLI file does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const facts = yield* profileFacts()
      const laws = "packages/tooling/tool/cli/src/commands/Laws"
      const reached = (file: string) => (task: string) =>
        workspaceTaskReached({
          workspace: "@beep/schema",
          task,
          changedFiles: [file],
          packages: facts.packages,
          lockNames: [],
          specs: facts.taskSpecs
        })
      const readers = ["check", "test", "build"]
      const writers = [
        `${laws}/GeneratedTests.task.ts`,
        `${laws}/Encoded.check.ts`,
        "packages/tooling/tool/cli/src/commands/Docs/Examples.task.ts"
      ]
      for (const writer of writers) {
        expect(A.map(readers, reached(writer)), writer).toEqual([true, true, true])
        const web = yield* decide("web", [writer])
        expect(web.run, writer).toBe(true)
      }
      expect(A.map(readers, reached(`${laws}/Waits.check.ts`))).toEqual([false, false, false])
    })
  )
  it.effect(
    "a goal's plan and a standard are documents: rest runs the root laws, nothing else runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = ["goals/ci-speed/PLAN.md", "docs/standards/idioms.md", "CLAUDE.md"]
      for (const job of every) {
        const answer = yield* decide(job, files)
        expect(answer.run, `${job}: ${answer.sentence}`).toBe(job === "rest")
        expect(documentsOnly(answer), job).toBe(true)
      }
    })
  )
  it.effect(
    "the ontology's decision log is code read by ontology tests, not the reasoner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = ["explorations/erp-ontology/DECISIONS.md"]
      const rest = yield* decide("rest", files)
      const reason = yield* decide("reason", files)
      const web = yield* decide("web", files)
      expect(documentsOnly(rest)).toBe(false)
      expect(reason.run).toBe(false)
      expect(web.run).toBe(false)
    })
  )
  it.effect(
    "a workflow that asks for a plan, calls one that asks or is used by one, and each action they use, runs everything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const names = yield* repo.files(repo.join(repo.root, ".github/workflows"))
      const files = yield* Effect.forEach(
        names,
        (file) =>
          repo.text(file).pipe(
            Effect.map((text) => ({
              path: repo.relative(repo.root)(file),
              lines: A.filter(Str.split("\n")(text), (line) => !/^\s*#/.test(line))
            }))
          ),
        { concurrency: 1 }
      )
      // A workflow or an action of this repository, by its path or by its name on main.
      const usedBy = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
        A.getSomes(
          A.map(lines, (line) =>
            Str.match(/uses: (?:\.\/|beep-effect\/inventory-import\/)(\.github\/[^@\s]+)/)(line).pipe(
              O.flatMap((found) => A.get(found, 1))
            )
          )
        )
      const asks = A.map(
        A.filter(files, (file) =>
          A.some(file.lines, (line) => /beep (?:ci plan|check (?:profile|affects|changed))\b/.test(line))
        ),
        ({ path }) => path
      )
      expect(asks).toEqual([".github/workflows/fleet-ci.yml"])
      const usedOf = (paths: ReadonlyArray<string>) =>
        A.flatMap(files, ({ path, lines }) => (A.contains(paths, path) ? usedBy(lines) : []))
      const tied = (paths: ReadonlyArray<string>): ReadonlyArray<string> => {
        const callers = A.flatMap(files, ({ path, lines }) =>
          A.some(usedBy(lines), (used) => A.contains(paths, used)) ? [path] : []
        )
        // An action is shared by workflows that ask nothing, so the callers of a workflow alone are followed.
        const next = A.filter(A.dedupe([...paths, ...callers, ...usedOf(paths)]), isWorkflow)
        return next.length === paths.length ? next : tied(next)
      }
      const isWorkflow = Str.startsWith(".github/workflows/")
      const workflows = tied(asks)
      const actions = A.filter(usedOf(workflows), (path) => !isWorkflow(path))
      expect(A.sort(workflows, Str.Order)).toEqual(askingWorkflows)
      expect(A.dedupe(actions)).toEqual([".github/actions/setup-fleet-tools"])
      for (const path of [...workflows, ...A.map(actions, (action) => `${action}/action.yml`)]) {
        expect(
          O.map(alwaysRunMatch(path), (entry) => entry.kind),
          path
        ).toEqual(O.some("Rules"))
      }
    })
  )
  it.effect(
    "any other workflow still reaches every root law and each test that reads the workflows, and no screen or proof",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const facts = yield* profileFacts()
      const plan = planFor({
        event: "pull_request",
        change: ChangeRead.cases.Read.make({
          base: "1234567890abcdef",
          ...facts,
          changedFiles: [".github/workflows/fleet-fallow.yml"]
        }),
        table: partitions
      })
      const ids = A.map(plan.allocated, (entry) => entry.partition)
      for (const law of partitionsOf("laws")) expect(ids, law.id).toContain(law.id)
      for (const [id, task] of [
        ["rest-longest", "test"],
        ["cli-tests-second", "test:second"],
        ["cli-tests-third", "test:third"],
        ["rest-app-companions", "test"]
      ] as const) {
        const tasks = A.findFirst(plan.allocated, (entry) => entry.partition === id).pipe(
          O.map((entry) => O.getOrElse(entry.tasks, () => [task]))
        )
        expect(O.getOrElse(tasks, A.empty<string>), id).toContain(task)
      }
      for (const id of ["web", "prove", "verify", "fold", "reason", "two-reviewers", "preview"] as const)
        expect(ids, id).not.toContain(id)
    })
  )
  it.effect(
    "a change to the ui package runs the screens, the slow tests and the fold, not the reasoner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = ["packages/foundation/ui-system/ui/src/components/button.tsx"]
      for (const job of ["rest", "web", "slow", "fold", "two-reviewers", "preview", "fallow"] as const) {
        const answer = yield* decide(job, files)
        expect(answer.run, `${job}: ${answer.sentence}`).toBe(true)
      }
      const reason = yield* decide("reason", files)
      expect(reason.run, reason.sentence).toBe(false)
    })
  )
  it.effect(
    "a change to one law of the CLI runs rest, the slow tests and fold (`mutants:sample`), not the screens or proofs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = ["packages/tooling/tool/cli/src/commands/Laws/Tags.check.ts"]
      for (const job of ["rest", "slow", "fold", "fallow"] as const) {
        const answer = yield* decide(job, files)
        expect(answer.run, job).toBe(true)
      }
      for (const job of ["web", "prove", "verify", "reason", "two-reviewers", "preview"] as const) {
        const answer = yield* decide(job, files)
        expect(answer.run, `${job}: ${answer.sentence}`).toBe(false)
      }
    })
  )
  it.effect(
    "the app's slow tests read the catalog validator and its generated shapes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      for (const file of [
        "packages/ontology/src/Catalog.rules.ts",
        "packages/ontology/generated/inventory.shacl.ttl"
      ]) {
        const slow = yield* decide("slow", [file])
        expect(slow.run, slow.sentence).toBe(true)
        expect(slow.sentence).toContain("@inventory/app")
      }
    })
  )
  it.effect(
    "the two reviewers run on the review, where a draft is kept and sign-in, not on the ontology or docs test inputs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      for (const file of [
        "packages/review/src/ReviewDraft.rules.ts",
        "packages/catalog/host/src/ImportStore.adapter.ts",
        "apps/inventory/migrations/20261118191225_0001_init/migration.sql",
        "packages/access/host/src/Auth.config.ts",
        "packages/foundation/primitive/types/src/index.ts",
        // `--expect chosen` plays it on the local two-Worker stack: the model's Worker and the stack it is started from.
        "apps/model/src/Catalog.host.ts",
        "packages/infra/src/InventoryDev.stack.ts"
      ]) {
        const answer = yield* decide("two-reviewers", [file])
        expect(answer.run, `${file}: ${answer.sentence}`).toBe(true)
      }
      const ontology = yield* decide("two-reviewers", ["packages/ontology/src/Vocabulary.ts"])
      expect(ontology.run, ontology.sentence).toBe(false)
      // A document a task of a reached workspace reads is that workspace's own: `rest` classifies it as code,
      // while `two-reviewers` skips because only `@inventory/catalog-domain#test` (not `#transit`) reads it.
      const facts = yield* profileFacts()
      const readRest = yield* decide("rest", ["docs/verify.md"])
      expect(documentsOnly(readRest)).toBe(false)
      expect(
        workspaceTaskReached({
          workspace: "@inventory/catalog-domain",
          task: "test",
          changedFiles: ["docs/verify.md"],
          packages: facts.packages,
          lockNames: [],
          specs: facts.taskSpecs
        })
      ).toBe(true)
      const readReviewers = yield* decide("two-reviewers", ["docs/verify.md"])
      expect(readReviewers.run, readReviewers.sentence).toBe(false)
    })
  )
  it.effect(
    "the workflow plans once, allocates each job from the plan, and each job derives the plan again before its work",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const text = yield* repo.text(repo.join(repo.root, ".github/workflows/fleet-ci.yml"))
      expect(uncoveredPartitions({ workflow: text, partitions })).toEqual([])
      const without = ({ step, instead = "false" }: { readonly step: string; readonly instead?: string }) =>
        A.map(uncoveredPartitions({ workflow: Str.replaceAll(step, instead)(text), partitions }), (part) => part.id)
      expect(without({ step: "contains(matrix.extras, 'Ripgrep')" })).toEqual(["cli-tests-second"])
      expect(without({ step: "contains(matrix.extras, 'DataGrid')" })).toEqual(["slow-grid"])
      expect(without({ step: "contains(matrix.extras, 'SystemChrome')" })).toEqual(["slow-app-map-attack"])
      expect(without({ step: "contains(matrix.journeys, 'Username')" })).toEqual(["two-reviewers"])
      // A step turned on by one journey that runs another does not cover it.
      expect(without({ step: "beep app journey username", instead: "beep app journey import-series" })).toEqual([
        "two-reviewers"
      ])
      const turbo = A.filter(
        [...partitionsOf("parts"), ...partitionsOf("model")],
        (part) => !PartitionWork.guards.Journeys(part.work)
      )
      const table = A.map(turbo, (part) => part.id)
      expect(A.sort(without({ step: "bun run beep ci work" }), Str.Order)).toEqual(A.sort(table, Str.Order))
      expect(without({ step: "beep check laws --part ${{ join(matrix.partitions, ' --part ') }}" })).toEqual(
        A.map(partitionsOf("laws"), (part) => part.id)
      )
      expect(fleetRevision({ event: "pull_request", ref: "refs/heads/main" })).toBe("origin/main")
      expect(fleetRevision({ event: "merge_group", ref: "refs/heads/main" })).toBe("origin/main")
      expect(fleetRevision({ event: "push", ref: "refs/heads/main" })).toBe("HEAD")
      expect(fleetRevision({ event: "schedule", ref: "refs/heads/main" })).toBe("HEAD")
      expect(fleetRevision({ event: "workflow_dispatch", ref: "refs/heads/main" })).toBe("HEAD")
      expect(fleetRevision({ event: "push", ref: "refs/heads/release/7.0" })).toBe("HEAD")
      expect(fleetRevision({ event: "push", ref: "refs/heads/releases" })).toBe("origin/main")
      expect(fleetRevision({ event: "workflow_dispatch", ref: "refs/heads/topic" })).toBe("origin/main")
      expect(text).toContain("needs.plan.outputs.verified_inline == 'true' && needs.verification.result == 'skipped'")
      expect(text).toContain(
        "steps.plan.outputs.verify_inline == 'true' && (github.event_name != 'pull_request' || steps.domains.outcome == 'success')"
      )
      expect(text).toContain(
        "github.event_name == 'merge_group' || (github.event_name == 'pull_request' && needs.plan.outputs.saved_callers != 'false')"
      )
      expect(Str.includes("run: bun run beep ci plan --github")(text)).toBe(true)
      for (const job of MatrixJob.literals) {
        expect(Str.includes(`contains(fromJSON(needs.plan.outputs.jobs), '${job}')`)(text), job).toBe(true)
        expect(Str.includes(`matrix: \${{ fromJSON(needs.plan.outputs.${job}) }}`)(text), job).toBe(true)
      }
      const verify = `run: bun run beep ci plan --verify \${{ join(matrix.partitions, ' --verify ') }} "$BASE"`
      expect(Str.split(verify)(text)).toHaveLength(MatrixJob.literals.length + 1)
      // The partitions are the plan's: no job asks a profile of its own, or `check affects`.
      expect(Str.includes("beep check profile")(text)).toBe(false)
      expect(Str.includes("beep check affects")(text)).toBe(false)
      expect(Str.includes("steps.affects")(text)).toBe(false)
    })
  )
  it("accepts main's workflow while its steps still name each partition", () => {
    const step = (input: { readonly condition: string; readonly run: string }) =>
      `      - if: \${{ !cancelled() && steps.verified.outcome == 'success' && ${input.condition} }}\n        run: ${input.run}\n`
    const workflow = `jobs:\n  laws:\n    steps:\n${step({
      condition: "!contains(matrix.partitions, 'laws-documentation')",
      run: "bun run beep check laws --shard root --part ${{ join(matrix.partitions, ' --part ') }}"
    })}  parts:\n    steps:\n${step({
      condition: "contains(matrix.partitions, 'web')",
      run: "bunx turbo run check lint test --filter=@inventory/catalog-web"
    })}`
    const covered = A.map(
      A.filter(partitions, (part) => A.isReadonlyArrayEmpty(uncoveredPartitions({ workflow, partitions: [part] }))),
      (part) => part.id
    )
    expect(covered).toEqual([
      ...A.filter(
        A.map(partitionsOf("laws"), (part) => part.id),
        (id) => id !== "laws-documentation"
      ),
      "web",
      "preview",
      "fallow-audit",
      "similar-code-review"
    ])
  })
  it.effect(
    "the preview, the Fallow audit and the night's scan start from the plan's `started` list, derive it again, and ask no profile of their own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const ci = yield* repo.text(repo.join(repo.root, ".github/workflows/fleet-ci.yml"))
      expect(Str.includes("started: ${{ steps.plan.outputs.started }}")(ci)).toBe(true)
      for (const [job, partition] of [
        ["preview", "preview"],
        ["audit", "fallow-audit"],
        ["similar-code-review", "similar-code-review"]
      ] as const) {
        expect(Str.includes(`contains(fromJSON(needs.plan.outputs.started || '[]'), '${job}')`)(ci), job).toBe(true)
        expect(Str.includes(`run: bun run beep ci plan --verify ${partition} "$BASE"`)(ci), job).toBe(true)
      }
      // Heavy jobs wait for `plan` (and its first-stage laws) to succeed. The night scans the whole repository in a job
      // of its own, `similar-code-night`.
      expect(
        Str.includes(
          "if: ${{ (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch') && contains(fromJSON(needs.plan.outputs.started || '[]'), 'similar-code-review') }}"
        )(ci)
      ).toBe(true)
      // Every `ci plan` of a merge group or queue push reads its change from GROUP_BASE / PUSH_BASE.
      expect(Str.includes("  GROUP_BASE: ${{ github.event.merge_group.base_sha }}")(ci)).toBe(true)
      expect(Str.includes("  QUEUE_PUSH: ${{ github.event_name == 'push' && github.ref == 'refs/heads/main'")(ci)).toBe(
        true
      )
      // The plan leaves the laws of a merge group and a push to the `laws` job unless the workflow says it runs them.
      expect(Str.includes('  PLAN_RUNS_LAWS: "true"')(ci)).toBe(true)
      expect(Str.includes("  PUSH_BASE: ${{ github.event_name == 'push' && github.event.before")(ci)).toBe(true)
      for (const file of ["deploy.yml", "fleet-deploy.yml", "fallow.yml", "fleet-fallow.yml"]) {
        const text = yield* repo.text(repo.join(repo.root, `.github/workflows/${file}`))
        expect(Str.includes("beep check profile")(text), file).toBe(false)
        expect(Str.includes("pull_request:\n    types: [opened")(text), file).toBe(false)
        expect(Str.includes("merge_group")(text), file).toBe(false)
      }
    })
  )
  it.effect(
    "the workflow runs every partition of the table, in the job the plan allocates it to, and names no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const text = yield* repo.text(repo.join(repo.root, ".github/workflows/fleet-ci.yml"))
      const readJob = workflowJob(text)
      for (const job of MatrixJob.literals) {
        const { section, mentioned } = readJob(job)
        const expected = A.map(partitionsOf(job), (partition) => partition.id)
        expect(A.isReadonlyArrayNonEmpty(expected), job).toBe(true)
        // The coverage guard above checks the work step, including root laws selected by exclusion.
        expect(
          A.filter(mentioned, (name) => !A.some(expected, (id) => id === name)),
          job
        ).toEqual([])
        if (job === "reason") {
          expect(expected).toEqual(["reason"])
          expect(section).toContain("run: bunx turbo run reason --filter=@inventory/ontology")
        } else if (job === "laws") {
          expectLawSelectors(section)
        }
      }
    })
  )
  it.effect(
    "a workflow skips work only on an answer that says so: no step runs on `== 'true'` of `run`",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const text = yield* repo.text(repo.join(repo.root, ".github/workflows/fleet-ci.yml"))
      expect(Str.includes("steps.profile.outputs.run == 'true'")(text)).toBe(false)
      expect(Str.includes("steps.profile.outputs.documents != 'false'")(text)).toBe(false)
    })
  )
  it.effect(
    "maps every tracked root file outside a workspace, with every rootSettings entry present and non-overlapping",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      for (const entry of rootSettings) {
        const found = yield* repo.exists(repo.join(repo.root, entry.path))
        expect(found, entry.path).toBe(true)
        expect(entry.path === lockfile, entry.path).toBe(false)
        expect(alwaysRunMatch(entry.path), entry.path).toEqual(O.none())
        expect(isDocument(entry.path), entry.path).toBe(false)
      }
      const tree = yield* repo.run("git", ["ls-tree", "HEAD"])
      const blobs = A.flatMap(Str.split("\n")(tree.stdout), (line) => {
        const parts = Str.split("\t")(line)
        const kind = O.flatMap(A.get(parts, 0), (meta) => A.get(Str.split(" ")(meta), 1))
        const path = A.get(parts, 1)
        return O.contains(kind, "blob") ? O.toArray(path) : A.empty<string>()
      })
      expect(unmappedRootFiles(blobs)).toEqual([])
      expect((yield* decide("rest", [".mcp.json"])).run).toBe(true)
      expect((yield* decide("slow", [".mcp.json"])).run).toBe(false)
      // The slow profile reaches the app for caller fixtures and catalog dependencies.
      const lintOnly = yield* decide("slow", [".oxlintrc.json"])
      expect(lintOnly.run).toBe(false)
      for (const file of [
        "apps/inventory/test/server/ItemsPageCompatibility.test.ts",
        "apps/inventory/test/server/supported/items-page.json",
        "packages/catalog/contract/package.json"
      ]) {
        const decision = yield* decide("slow", [file])
        expect(decision.sentence, file).toContain("@inventory/app")
      }
      expect((yield* decide("web", [".mcp.json"])).run).toBe(false)
      expect((yield* decide("preview", ["alchemy.run.ts"])).run).toBe(true)
      expect((yield* decide("preview", [".oxlintrc.json"])).run).toBe(false)
      expect((yield* decide("two-reviewers", [".oxlintrc.json"])).run).toBe(false)
      expect((yield* decide("preview", ["vitest.shared.ts"])).run).toBe(false)
      expect((yield* decide("two-reviewers", ["vitest.shared.ts"])).run).toBe(false)
      expect((yield* decide("reason", ["vitest.shared.ts"])).run).toBe(false)
    })
  )
})

/**
 * The plan `ci plan --github` prints for the fake `beep` below: the root laws on a documents-only change, the package
 * checks besides on any other, every other partition left out.
 */
const fakePlan = (documents: boolean) =>
  documents
    ? planLine({
        allocated: [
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
        ],
        reason: LeftOutReason.cases.DocumentsOnly.make({ files: 1 })
      })
    : planLine({
        allocated: [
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
          "laws-companions",
          "laws-root",
          "laws-documentation"
        ],
        reason: LeftOutReason.cases.NotReached.make({ sentence: "not reached" })
      })

describe("a base the checkout does not hold", () => {
  it.effect(
    "leaves the change unread, so every job runs, whether history stops before the base or the base is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const read = yield* inGitTree(
        { "docs/a.md": "# A\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          const base = Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
          yield* repo.write(repo.join(repo.root, "docs", "a.md"), "# B\n")
          yield* repo.run("git", [
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qam",
            "a document"
          ])
          const whole = yield* readChange(base)
          const missing = yield* readChange("0123456789012345678901234567890123456789")
          const head = Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
          yield* repo.write(repo.join(repo.root, ".git", "shallow"), `${head}\n`)
          const cut = yield* readChange(base)
          return { base, whole, missing, cut }
        })
      )
      // The same change with its base in reach is not unread for want of one.
      expect(read.whole).not.toEqual(ChangeRead.cases.Unread.make({ why: `HEAD has no merge base with ${read.base}` }))
      expect(read.cut).toEqual(ChangeRead.cases.Unread.make({ why: `HEAD has no merge base with ${read.base}` }))
      expect(ChangeRead.guards.Unread(read.missing)).toBe(true)
      expect(R.every(jobs, (_, job) => ChangeKind.runsEverything(profileOfRead(read.cut)(job).change))).toBe(true)
    })
  )
})

describe("a file moved out of a package into a documents folder", () => {
  it.effect(
    "is a change to that package, named by both its names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const manifest = (name: string) => json({ name, scripts: { test: "vitest run" } })
      const read = yield* inGitTree(
        {
          "package.json": json({ name: "root", private: true, workspaces: ["packages/*"] }),
          "turbo.json": json({ tasks: { test: {} } }),
          "packages/pricing/package.json": manifest("@inventory/pricing"),
          "packages/pricing/NOTES.md": "# Notes\n\nWhat a price is made of.\n"
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const base = Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
          yield* repo.write(repo.join(repo.root, "docs", "a.md"), "# A\n")
          yield* repo.run("git", ["mv", "packages/pricing/NOTES.md", "docs/NOTES.md"])
          yield* committed("move the notes")
          return yield* readChange(base)
        })
      )
      expect(read).toMatchObject({
        changedFiles: ["docs/NOTES.md", "docs/a.md", "packages/pricing/NOTES.md"]
      })
      expect(ChangeKind.guards.Documents(profileOfRead(read)("rest").change)).toBe(false)
    })
  )
})

describe("static reference in the publication plan", () => {
  for (const documents of [true, false]) {
    it.effect(
      `selects the browser test after the package build when documents=${documents}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | Config.ConfigError> {
        const plan = yield* fakePlan(documents)
        return yield* inTree(
          {
            "package.json": json({ name: "root", workspaces: [], scripts: { beep: "bun profile.ts" } }),
            // `ci plan` prints the plan that every step of the hook reads.
            "plan.txt": plan,
            "profile.ts": `console.log(await Bun.file("plan.txt").text())`
          },
          Effect.gen(function* () {
            const repo = yield* Repo
            const steps = yield* prePushPlan({ cwd: repo.root, base: "main", stage: "reached" })
            const selected = A.filter(steps, (step) => step.name === "CI static reference")
            expect(A.map(selected, (step) => step.args)).toEqual(
              documents ? [] : [["run", "--cwd", "apps/docs", "test:reference"]]
            )
            if (!documents) {
              const names = A.map(steps, (step) => step.name)
              expect(A.zip(names, A.drop(names, 1))).toContainEqual([
                "CI packages (other workspaces)",
                "CI static reference"
              ])
            }
          })
        )
      })
    )
  }
})

describe("task inputs evaluation", () => {
  it("applies Turborepo exclusion semantics over inclusion and resolves $TURBO_EXTENDS$ and dependsOn", () => {
    const defRule = TaskInputRule.make({ mode: "Include", scope: "Default", glob: "" })
    const noTestsRule = TaskInputRule.make({ mode: "Exclude", scope: "Package", glob: "test/**" })
    const includeHostedRule = TaskInputRule.make({
      mode: "Include",
      scope: "Package",
      glob: "test/Reference.hosted.test.ts"
    })
    expect(
      matchesInputRules({
        rules: [defRule, noTestsRule, includeHostedRule],
        dir: "apps/docs",
        path: "apps/docs/test/Reference.hosted.test.ts"
      })
    ).toBe(false)
    expect(
      matchesInputRules({
        rules: [defRule, noTestsRule],
        dir: "apps/docs",
        path: "apps/docs/src/index.ts"
      })
    ).toBe(true)

    expect(decodeTaskDep("^transit")).toEqual(O.some(TaskDep.cases.Dependencies.make({ task: "transit" })))
    expect(decodeTaskDep("@beep/repo-cli#transit")).toEqual(
      O.some(TaskDep.cases.Package.make({ workspace: "@beep/repo-cli", task: "transit" }))
    )

    const rootTest = TaskSpec.make({
      owner: O.none(),
      task: "test",
      extendsParent: false,
      hasExplicitInputs: true,
      inputs: [defRule],
      hasExplicitDeps: true,
      dependsOn: [TaskDep.cases.Local.make({ task: "transit" })]
    })
    const cliTest = TaskSpec.make({
      owner: O.some("@beep/repo-cli"),
      task: "test",
      extendsParent: true,
      hasExplicitInputs: true,
      inputs: [TaskInputRule.make({ mode: "Include", scope: "Root", glob: ".oxfmtrc.json" })],
      hasExplicitDeps: false,
      dependsOn: []
    })
    const resolved = resolveTaskSpecs({ workspace: "@beep/repo-cli", task: "test", specs: [rootTest, cliTest] })
    expect(resolved).toHaveLength(1)
    expect(A.head(resolved).pipe(O.map((r) => r.inputs.length))).toEqual(O.some(2))
    expect(A.head(resolved).pipe(O.map((r) => r.dependsOn))).toEqual(
      O.some([TaskDep.cases.Local.make({ task: "transit" })])
    )

    const graph = [
      { name: "@beep/a", dir: "packages/a", dependencies: [] },
      { name: "@beep/b", dir: "packages/b", dependencies: ["@beep/a"] }
    ]
    const transitSpec = TaskSpec.make({
      owner: O.none(),
      task: "transit",
      extendsParent: false,
      hasExplicitInputs: true,
      inputs: [defRule, noTestsRule],
      hasExplicitDeps: true,
      dependsOn: [TaskDep.cases.Dependencies.make({ task: "transit" })]
    })
    expect(
      workspaceTaskReached({
        workspace: "@beep/b",
        task: "test",
        changedFiles: ["packages/a/test/A.test.ts"],
        packages: graph,
        lockNames: [],
        specs: [rootTest, transitSpec]
      })
    ).toBe(false)
    expect(
      workspaceTaskReached({
        workspace: "@beep/b",
        task: "test",
        changedFiles: ["packages/a/src/A.ts"],
        packages: graph,
        lockNames: [],
        specs: [rootTest, transitSpec]
      })
    ).toBe(true)
  })
})
