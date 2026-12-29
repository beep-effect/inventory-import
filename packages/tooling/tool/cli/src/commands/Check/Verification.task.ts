/**
 * Inventory every domain first. For each affected domain run the named cases, then require its mutation
 * to be detected in a fresh copy after the unchanged copy passes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { render } from "../../Report.schema.ts"
import { FileStatus, MutantsFile, TestStatus, VitestReport, mutantsFile } from "../Mutants/Mutants.schema.ts"
import { MutantsFinding, mutants } from "../Mutants/Mutants.task.ts"
import type { Vitest } from "../Mutants/Vitest.service.ts"
import { AffectsInput, AffectsVerdict, affectsVerdict } from "./CheckAffects.schema.ts"
import { touchedSince, workspacePackages } from "./CheckChange.task.ts"
import type { ProfilePackage, TaskKind } from "./CheckProfile.schema.ts"
import { isDocument, ownerOf, rootSettingMatch } from "./CheckProfile.schema.ts"
import { VerificationDomain, VerificationFolders } from "./Verification.schema.ts"

const registry = "verification/domains.json"

interface CaseRun {
  readonly requirement: string
  readonly obligation: VerificationDomain["invariant"]
  readonly workspace: ProfilePackage
  readonly args: ReadonlyArray<string>
}

interface Inventory {
  readonly domain: ProfilePackage
  readonly cases: ReadonlyArray<CaseRun>
  readonly mutant: string
}

const problem = (path: string) => (message: string) => RepoError.make({ path, message: `${path}: ${message}` })

const scriptOf = (test: string) =>
  Str.endsWith(".slow.test.ts")(test) ? "test:slow" : Str.endsWith(".prove.test.ts")(test) ? "prove" : "test"

const caseOf = Effect.fn("Verification.caseOf")(function* (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly requirement: string
  readonly obligation: VerificationDomain["invariant"]
}): Effect.fn.Return<CaseRun, RepoError, Repo> {
  const repo = yield* Repo
  const { obligation, requirement } = input
  const refuse = problem(requirement)
  const workspace = ownerOf(input.packages)(obligation.test)
  if (O.isNone(workspace)) return yield* refuse(`name a workspace test instead of ${obligation.test}`)
  const script = scriptOf(obligation.test)
  if (!A.contains(workspace.value.scripts, script))
    return yield* refuse(`restore the ${script} task in ${workspace.value.dir}`)
  for (const path of [obligation.test, ...obligation.inputs]) {
    if (!(yield* repo.exists(repo.join(repo.root, path))))
      return yield* refuse(`restore ${path} or update test/verification.json`)
  }
  const file = repo.relative(repo.join(repo.root, obligation.test), repo.join(repo.root, workspace.value.dir))
  const args = ["run", "--cwd", workspace.value.dir, script, file]
  yield* Console.log(`${requirement} · ${obligation.example} · bun ${A.join(args, " ")} · ${obligation.title}`)
  return { requirement, obligation, workspace: workspace.value, args }
})

const inventoryOf = Effect.fn("Verification.inventoryOf")(function* (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly folder: string
}): Effect.fn.Return<Inventory, RepoError, Repo> {
  const repo = yield* Repo
  const { folder, packages } = input
  const domain = A.findFirst(packages, (pkg) => pkg.dir === folder)
  if (O.isNone(domain)) return yield* problem(folder)("enroll a workspace folder from the repository root")
  const path = repo.join(repo.root, folder, "test/verification.json")
  const spec = yield* repo
    .json(VerificationDomain)(path)
    .pipe(
      Effect.mapError((cause) =>
        problem(folder)(`supply invariant, refusal, recovery and mutant in test/verification.json. ${cause.message}`)
      )
    )
  const cases = yield* Effect.forEach(
    [
      { name: "invariant", obligation: spec.invariant },
      { name: "refusal", obligation: spec.refusal },
      { name: "recovery", obligation: spec.recovery }
    ],
    ({ name, obligation }) => caseOf({ packages, requirement: `${folder} ${name}`, obligation }),
    { concurrency: 1 }
  )
  const controls = yield* repo.json(MutantsFile)(repo.join(repo.root, folder, mutantsFile))
  const matches = A.filter(controls.mutants, (control) => control.key === spec.mutant)
  if (matches.length !== 1)
    return yield* problem(folder)(`declare mutant ${spec.mutant} exactly once in ${mutantsFile}`)
  yield* Console.log(`${folder} mutant · bun run beep mutants ${folder} --only ${spec.mutant}`)
  return { domain: domain.value, cases, mutant: spec.mutant }
})

const runCases = Effect.fn("Verification.runCases")(function* (
  checks: A.NonEmptyReadonlyArray<CaseRun>
): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { obligation, requirement, args } = A.headNonEmpty(checks)
  const directory = yield* fs
    .makeTempDirectoryScoped({ prefix: "beep-verification-" })
    .pipe(Effect.mapError((cause) => problem(requirement)(cause.message)))
  const result = repo.join(directory, "result.json")
  const answer = yield* repo.run("bun", [...args, "--reporter=json", `--outputFile.json=${result}`])
  const report = yield* repo
    .json(VitestReport)(result)
    .pipe(
      Effect.mapError(() =>
        problem(requirement)(`no Vitest report. Run bun ${A.join(args, " ")}. ${Str.slice(-500)(answer.stderr)}`)
      )
    )
  const files = A.filter(report.testResults, (entry) => entry.name === repo.join(repo.root, obligation.test))
  const results = A.flatMap(files, (entry) => entry.assertionResults)
  for (const check of checks) {
    const { title } = check.obligation
    const matches = A.filter(results, (test) => test.title === title)
    if (matches.length > 1) {
      return yield* problem(check.requirement)(
        `give "${title}" a unique title in ${obligation.test} and update test/verification.json`
      )
    }
    const ran =
      A.every(files, (entry) => FileStatus.is.passed(entry.status)) &&
      O.exists(A.head(matches), (test) => TestStatus.is.passed(test.status))
    if (answer.code !== 0 || !ran) {
      return yield* problem(check.requirement)(
        `restore and pass "${check.obligation.title}" in ${obligation.test}. Run bun ${A.join(args, " ")}`
      )
    }
  }
}, Effect.scoped)

const exercise = Effect.fn("Verification.exercise")(function* (
  inventory: Inventory
): Effect.fn.Return<void, RepoError, Repo | Vitest | FileSystem.FileSystem> {
  const repo = yield* Repo
  const groups = A.groupBy(inventory.cases, (entry) => entry.obligation.test)
  yield* Effect.forEach(R.values(groups), runCases, { concurrency: 1, discard: true })
  const folder = inventory.domain.dir
  const findings = yield* mutants(
    {
      folder: repo.join(repo.root, folder),
      only: O.some(inventory.mutant),
      all: false,
      sample: false,
      list: false,
      except: "",
      shard: O.none(),
      turn: O.none(),
      night: O.none(),
      judge: "every-file",
      jobs: 1,
      nice: 0,
      keep: false,
      baseline: true,
      timeout: Duration.hours(1),
      proofLimit: O.none()
    },
    () => Effect.void
  )
  const report = render(MutantsFinding.mutantsSentence)(findings)
  if (report.failed) {
    const errors = A.map(
      A.filter(report.lines, (line) => line.to === "Err"),
      (line) => line.text
    )
    return yield* problem(folder)(
      `mutant ${inventory.mutant}: restore the baseline and make the check catch the planted error. ${A.join(errors, "\n")}`
    )
  }
  yield* Console.log(`${folder} passed its three obligations and caught ${inventory.mutant}`)
})

/** The checks a domain's cases and mutant depend on. */
const caseKinds: ReadonlyArray<TaskKind> = ["Types", "Test", "Build", "Proof"]

/** Whether a file outside every workspace reaches the cases. One the settings table does not list always does. */
const reachesCases = (path: string): boolean =>
  !isDocument(path) &&
  O.match(rootSettingMatch(path), {
    onNone: () => true,
    onSome: ({ kinds }) => A.some(kinds, (kind) => A.contains(caseKinds, kind))
  })

const selected = (options: {
  readonly inventory: Inventory
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly paths: ReadonlyArray<string>
  readonly base: string
}) => {
  const { inventory, packages, paths, base } = options
  const owner = ownerOf(packages)
  const inputs = A.flatMap(inventory.cases, (entry) => entry.obligation.inputs)
  if (A.some(paths, (path) => A.contains(inputs, path) || (O.isNone(owner(path)) && reachesCases(path)))) return true
  const workspaces = A.getSomes(A.map(inputs, owner))
  const subjects = [
    inventory.domain.name,
    "@beep/repo-cli",
    ...A.map(inventory.cases, (entry) => entry.workspace.name),
    ...A.map(workspaces, (workspace) => workspace.name)
  ]
  return AffectsVerdict.affectsRun(affectsVerdict(AffectsInput.make({ base, subjects, packages, changedFiles: paths })))
}

const changed = Effect.fn("Verification.changed")(function* (input: {
  readonly base: string
  readonly folders: VerificationFolders
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const paths = yield* touchedSince(input.base)
  const prior = yield* repo.run("git", ["ls-tree", "--name-only", input.base, "--", registry])
  if (prior.code !== 0) return yield* problem(registry)(`fetch ${input.base} before comparing enrollment`)
  if (Str.isEmpty(prior.stdout)) return paths
  const previous = yield* repo.run("git", ["show", `${input.base}:${registry}`])
  if (previous.code !== 0) return yield* problem(registry)(`cannot read enrollment at ${input.base}`)
  const enrolled = yield* VerificationFolders.decode(previous.stdout).pipe(
    Effect.mapError((cause) => problem(registry)(cause.message))
  )
  const removed = A.difference(enrolled, input.folders)
  if (A.isReadonlyArrayNonEmpty(removed))
    return yield* problem(registry)(`restore enrolled packages: ${A.join(removed, ", ")}`)
  return paths
})

/**
 * Validates every declaration before selecting tests. Enrollment writes only after the new package passes.
 *
 * @category programs
 */
export const checkVerification = Effect.fn("Check.verification")(function* (options: {
  readonly base: O.Option<string>
  readonly enroll: O.Option<string>
}): Effect.fn.Return<void, RepoError, Repo | Vitest | FileSystem.FileSystem> {
  const repo = yield* Repo
  const file = repo.join(repo.root, registry)
  const folders = yield* repo.json(VerificationFolders)(file)
  const packages = yield* workspacePackages()
  if (O.isSome(options.enroll)) {
    if (O.isSome(options.base)) return yield* problem(registry)("use --enroll without --base")
    const folder = options.enroll.value
    if (A.contains(folders, folder)) return yield* problem(folder)("already enrolled. Run check verification")
    const inventory = yield* inventoryOf({ packages, folder })
    yield* exercise(inventory)
    const text = yield* VerificationFolders.encode(A.append(folders, folder)).pipe(
      Effect.mapError((cause) => problem(registry)(cause.message))
    )
    return yield* repo.write(file, `${text}\n`)
  }
  const inventories = yield* Effect.forEach(folders, (folder) => inventoryOf({ packages, folder }), { concurrency: 1 })
  const picked = yield* O.match(options.base, {
    onNone: () => Effect.succeed(inventories),
    onSome: (base) =>
      changed({ base, folders }).pipe(
        Effect.map((paths) => A.filter(inventories, (inventory) => selected({ inventory, base, paths, packages })))
      )
  })
  yield* Console.log(`verification: ${picked.length} of ${folders.length} enrolled packages selected`)
  yield* Effect.forEach(picked, exercise, { concurrency: 1, discard: true })
})
