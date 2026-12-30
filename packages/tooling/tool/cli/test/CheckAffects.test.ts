import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as TestConsole from "effect/testing/TestConsole"

import { rootCommand } from "@beep/repo-cli/Root"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { AlchemyRegistry } from "../src/commands/Alchemy/AlchemyRegistry.service.ts"
import { Deflate } from "../src/commands/Alchemy/Deflate.service.ts"
import { RefusingProxy } from "../src/commands/Alchemy/RefusingProxy.service.ts"
import { CacheWorker } from "../src/commands/Cache/CacheWorker.service.ts"
import {
  AffectsInput,
  AffectsMatch,
  AffectsVerdict,
  affectsVerdict
} from "../src/commands/Check/CheckAffects.schema.ts"
import { workspacePackages } from "../src/commands/Check/CheckChange.task.ts"
import { JobRule, ProfilePackage, jobs } from "../src/commands/Check/CheckProfile.schema.ts"
import { ProcessSignals } from "../src/commands/Check/ProcessSignals.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { Workstation } from "../src/commands/Infra/Workstation.service.ts"
import { LeftoverHost } from "../src/commands/Leftovers/LeftoverHost.service.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import { ReadyGitHubLive } from "../src/commands/Orchestrator/ReadyGitHub.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { SweepGitHubLive } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import { SweptRecord } from "../src/commands/Orchestrator/SweptRecord.service.ts"
import { TellGitHubLive } from "../src/commands/Orchestrator/TellGitHub.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadStart } from "../src/commands/Orchestrator/ThreadStart.service.ts"
import { ToldRecord } from "../src/commands/Orchestrator/ToldRecord.service.ts"
import { CheckedOutLive } from "../src/commands/Pr/CheckedOut.service.ts"
import { GitHubLive } from "../src/commands/Pr/GitHub.service.ts"
import { MergeCheckLive } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHubLive } from "../src/commands/Pr/MergeGitHub.service.ts"
/**
 * `check affects`: which changes reach a set of workspaces. On a small graph, then on this repository's own
 * workspaces with the subjects of the two-reviewer job, taken from the table of
 * jobs `check profile` answers from, which is what the CI job asks: a change to the review, to where a draft is
 * kept, to sign-in and to a package they depend on two steps down selects it; a change to the ontology or the docs
 * does not.
 *
 * @packageDocumentation
 */
import { SessionSourcesLive } from "../src/commands/Pr/SessionSources.service.ts"
import { secretCaptureLive } from "../src/commands/Secrets/SecretCapture.service.ts"
import { inTree, json, onMain } from "./support/tree.ts"

type PackageOptions = { readonly dependencies?: ReadonlyArray<string> }

const pkg: {
  (dir: string, options: PackageOptions): (name: string) => ProfilePackage
  (name: string, dir: string, options: PackageOptions): ProfilePackage
} = dual(3, (name: string, dir: string, { dependencies = [] }: PackageOptions): ProfilePackage =>
  ProfilePackage.make({ name, dir, dependencies, scripts: [] })
)
const leaf = pkg("@x/leaf", "packages/leaf", {})
const middle = pkg("@x/middle", "packages/middle", { dependencies: ["@x/leaf", "effect"] })
const web = pkg("@x/web", "packages/web", { dependencies: ["@x/middle"] })
const nested = pkg("@x/nested", "packages/web/nested", {})
const other = pkg("@x/other", "packages/other", { dependencies: ["@x/leaf"] })
const graph = [leaf, middle, web, nested, other]
type VerdictOptions = { readonly subjects?: ReadonlyArray<string> }

const verdict: {
  (options: VerdictOptions): (changedFiles: ReadonlyArray<string>) => AffectsVerdict
  (changedFiles: ReadonlyArray<string>, options: VerdictOptions): AffectsVerdict
} = dual(2, (changedFiles: ReadonlyArray<string>, { subjects = ["@x/web"] }: VerdictOptions): AffectsVerdict =>
  affectsVerdict(AffectsInput.make({ base: "1234567890abcdef", subjects, packages: graph, changedFiles }))
)

const matchesOf: (answer: AffectsVerdict) => ReadonlyArray<AffectsMatch> = AffectsVerdict.match({
  UnknownSubjects: ({ matches }) => matches,
  Reached: ({ matches }) => matches,
  Skips: () => []
})
const unknownOf: (answer: AffectsVerdict) => ReadonlyArray<string> = AffectsVerdict.match({
  UnknownSubjects: ({ subjects }) => subjects,
  Reached: () => [],
  Skips: () => []
})
const reachedOf: (answer: AffectsVerdict) => ReadonlyArray<string> = AffectsVerdict.match({
  UnknownSubjects: () => [],
  Reached: ({ reached }) => reached,
  Skips: ({ reached }) => reached
})

describe("check affects, on a small graph", () => {
  it.prop("ProfilePackage generates valid values", [Arbitrary.schema(ProfilePackage)], ([value]) => {
    expect(ProfilePackage.is(value)).toBe(true)
  })
  it.prop("AffectsInput generates valid values", [Arbitrary.schema(AffectsInput)], ([value]) => {
    expect(AffectsInput.is(value)).toBe(true)
  })
  it.prop("AffectsMatch generates valid values", [Arbitrary.schema(AffectsMatch)], ([value]) => {
    expect(AffectsMatch.is(value)).toBe(true)
  })
  it.prop("AffectsVerdict generates valid values", [Arbitrary.schema(AffectsVerdict)], ([value]) => {
    expect(AffectsVerdict.is(value)).toBe(true)
  })

  it("selects a subject's own file", () => {
    const answer = verdict(["packages/web/src/Screen.tsx"], {})
    expect(AffectsVerdict.affectsRun(answer)).toBe(true)
    expect(matchesOf(answer)[0]?.why).toBe("@x/web, a subject")
  })
  it("selects a file of a workspace the subject depends on two steps down, and says so", () => {
    const answer = verdict(["packages/leaf/src/Rule.ts"], {})
    expect(AffectsVerdict.affectsRun(answer)).toBe(true)
    expect(matchesOf(answer)[0]?.why).toBe("@x/leaf, which a subject depends on")
    expect(reachedOf(answer)).toEqual(["@x/web", "@x/middle", "@x/leaf"])
  })
  it("skips a workspace that depends on a subject's dependency but is not one, and a file outside every workspace", () => {
    const answer = verdict(["packages/other/src/Other.ts", "docs/guide.md"], {})
    expect(AffectsVerdict.affectsRun(answer)).toBe(false)
    expect(AffectsVerdict.affectsSentence(answer)).toBe(
      "skips: none of 2 changed files since 12345678 is in the 3 workspaces it reaches or on the always-run list."
    )
  })
  it("reads a file as the innermost workspace's: a nested workspace is not its parent folder's", () => {
    expect(AffectsVerdict.affectsRun(verdict(["packages/web/nested/src/Deep.ts"], {}))).toBe(false)
    expect(AffectsVerdict.affectsRun(verdict(["packages/web/nested/src/Deep.ts"], { subjects: ["@x/nested"] }))).toBe(
      true
    )
  })
  it("selects what every install reads: the lockfile, a kept package, a patch and bun's settings", () => {
    for (const file of ["bun.lock", "vendor/alchemy/a.tgz", "packages/patches/a.patch", "bunfig.toml"]) {
      expect(matchesOf(verdict([file], {}))[0]?.why).toMatch(/^every install reads /)
    }
    expect(AffectsVerdict.affectsRun(verdict(["vendorish/file"], {}))).toBe(false)
  })
  it("selects a workspace's own manifest when a subject reaches it, and skips another's", () => {
    expect(AffectsVerdict.affectsRun(verdict(["packages/middle/package.json"], {}))).toBe(true)
    expect(matchesOf(verdict(["packages/middle/package.json"], {}))[0]?.why).toBe(
      "@x/middle, which a subject depends on"
    )
    expect(AffectsVerdict.affectsRun(verdict(["packages/other/package.json"], {}))).toBe(false)
  })
  it("selects what decides a skip: a workflow that asks for a plan and the rule files", () => {
    for (const file of [
      ".github/workflows/ci.yml",
      ".github/workflows/fleet-ci.yml",
      "packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts"
    ]) {
      expect(matchesOf(verdict([file], {}))[0]?.why, file).toMatch(/^a skip is decided by /)
    }
    expect(matchesOf(verdict([".github/workflows/deploy.yml"], {}))).toEqual([])
  })
  it("runs and says why when a subject names no workspace, so a rename never turns the job off", () => {
    const answer = verdict(["packages/leaf/src/Rule.ts"], { subjects: ["@x/web", "@x/renamed"] })
    expect(AffectsVerdict.affectsRun(answer)).toBe(true)
    expect(unknownOf(answer)).toEqual(["@x/renamed"])
    expect(matchesOf(answer)[0]?.file).toBe("packages/leaf/src/Rule.ts")
    expect(AffectsVerdict.affectsSentence(answer)).toContain("no workspace is named @x/renamed")
  })
  it("skips an empty change", () => {
    expect(AffectsVerdict.affectsRun(verdict([], {}))).toBe(false)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The subjects of the two-reviewer job, from the one table of jobs that `check profile` answers from. */
const ciSubjects = JobRule.match(jobs["two-reviewers"], {
  RootLaws: () => [],
  EveryCodeChange: () => [],
  Reaches: (rule) => rule.subjects
})

/** This repository's workspaces, as the command reads them. */
const workspaces = workspacePackages

layer(here)("check affects, on this repository with the CI job's subjects", (it) => {
  const decide = Effect.fn("decide")(function* (
    changedFiles: ReadonlyArray<string>
  ): Effect.fn.Return<AffectsVerdict, RepoError, Repo> {
    const packages = yield* workspaces()
    return affectsVerdict(AffectsInput.make({ base: "1234567890abcdef", subjects: ciSubjects, packages, changedFiles }))
  })

  it.effect(
    "names ten subjects, each a workspace here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      expect(ciSubjects).toHaveLength(10)
      const answer = yield* decide([])
      expect(unknownOf(answer)).toEqual([])
    })
  )
  it.effect(
    "selects a change to the review, to where a draft is kept and to sign-in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      for (const file of [
        "packages/review/src/ReviewDraft.rules.ts",
        "packages/catalog/host/src/ImportStore.adapter.ts",
        "apps/inventory/migrations/20261118191225_0001_init/migration.sql",
        "packages/access/host/src/Auth.config.ts"
      ]) {
        const answer = yield* decide([file])
        expect(AffectsVerdict.affectsRun(answer), file).toBe(true)
        expect(matchesOf(answer)[0]?.why, file).toMatch(/, a subject$/)
      }
    })
  )
  it.effect(
    "selects a change to a package the subjects reach only through another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const answer = yield* decide(["packages/foundation/primitive/types/src/index.ts"])
      expect(AffectsVerdict.affectsRun(answer)).toBe(true)
      expect(matchesOf(answer)[0]?.why).toBe("@beep/types, which a subject depends on")
      const packages = yield* workspaces()
      // Transitive: no subject names it among its own dependencies.
      const direct = A.flatMap(
        A.filter(packages, (each) => A.contains(ciSubjects, each.name)),
        (each: ProfilePackage): ReadonlyArray<string> => each.dependencies
      )
      expect(A.contains(direct, "@beep/types")).toBe(false)
    })
  )
  it.effect(
    "skips a change to the ontology, the docs and a goal's plan",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const answer = yield* decide([
        "packages/ontology/src/Vocabulary.ts",
        "docs/verify.md",
        "goals/repository-acceptance/PLAN.md"
      ])
      expect(AffectsVerdict.affectsRun(answer), AffectsVerdict.affectsSentence(answer)).toBe(false)
    })
  )
})

const root = Command.runWith(rootCommand, { version: "0.0.0" })
const runRoot = Effect.gen(function* () {
  const repo = yield* Repo
  const services = Layer.mergeAll(
    Workstation.layer,
    Vitest.layer,
    GitHubLive,
    MergeGitHubLive,
    MergeCheckLive,
    SessionSourcesLive,
    CheckedOutLive,
    AlchemyRegistry.layer.pipe(Layer.provide(FetchHttpClient.layer)),
    Deflate.layer,
    RefusingProxy.layer,
    ProcessSignals.layer,
    secretCaptureLive,
    LeftoverHost.layer.pipe(Layer.provide(ProcessTable.layer)),
    CacheWorker.layer.pipe(Layer.provide(FetchHttpClient.layer)),
    RoleStore.layer,
    ReadyGitHubLive,
    SweepGitHubLive,
    TellGitHubLive,
    SweptRecord.layer,
    ToldRecord.layer,
    ThreadSend.layer,
    ThreadStart.layer
  ).pipe(
    Layer.provideMerge(Repo.layer({ cwd: repo.root })),
    Layer.provideMerge(NodeServices.layer),
    Layer.provideMerge(Digest.layerWebCrypto)
  )
  const context = yield* Layer.build(services)
  return yield* root(["check", "affects", "origin/main", "@x/web"]).pipe(Effect.provideContext(context))
}).pipe(Effect.scoped)
const commandTree = {
  "packages/web/package.json": json({ name: "@x/web", dependencies: { "@x/leaf": "workspace:*" } }),
  "packages/leaf/package.json": json({ name: "@x/leaf" })
}

layer(TestConsole.layer)("check affects through the root command", (it) => {
  it.effect.each([
    { file: "packages/leaf/untracked.ts", decision: "run=true" },
    { file: "unrelated.txt", decision: "run=false" }
  ])("prints the decision for an untracked $file", ({ file, decision }) =>
    inTree(
      commandTree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        const base = yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])
        expect(base.code).toBe(0)
        yield* repo.write(repo.join(repo.root, file), "fixture")
        yield* runRoot
        const logs = yield* TestConsole.logLines
        expect(A.last(logs)).toEqual(O.some(decision))
      })
    )
  )

  it.effect("skips a subject dependency edit committed only on origin/main", () => {
    const dependency = "packages/leaf/tracked.ts"
    const unrelated = "unrelated.txt"
    return inTree(
      { ...commandTree, [dependency]: "export const value = 1\n", [unrelated]: "before\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const git = (args: ReadonlyArray<string>) =>
          Effect.tap(repo.run("git", args), (answer) => Effect.sync(() => expect(answer.code, answer.stderr).toBe(0)))
        const commit = (file: string) =>
          git([
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-qm",
            "edit fixture",
            "--",
            file
          ])
        yield* onMain()
        yield* git(["switch", "-q", "main"])
        yield* repo.write(repo.join(repo.root, dependency), "export const value = 2\n")
        yield* commit(dependency)
        yield* git(["update-ref", "refs/remotes/origin/main", "main"])
        yield* git(["switch", "-q", "work"])
        yield* repo.write(repo.join(repo.root, unrelated), "after\n")
        yield* commit(unrelated)
        yield* runRoot
        const logs = yield* TestConsole.logLines
        expect(A.last(logs)).toEqual(O.some("run=false"))
      })
    )
  })

  it.effect("prints the dependency file changed in a commit after the base", () => {
    const file = "packages/leaf/tracked.ts"
    return inTree(
      R.set(commandTree, file, "export const before = 1\n"),
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        const base = yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])
        expect(base.code).toBe(0)
        yield* repo.write(repo.join(repo.root, file), "export const after = 2\n")
        const committed = yield* repo.run("git", [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-qm",
          "edit tracked dependency",
          "--",
          file
        ])
        expect(committed.code).toBe(0)
        const before = yield* TestConsole.logLines
        yield* runRoot
        const lines = yield* TestConsole.logLines
        const logs = A.drop(lines, before.length)
        expect(A.some(A.map(logs, String), Str.includes(file))).toBe(true)
        expect(A.last(logs)).toEqual(O.some("run=true"))
      })
    )
  })

  it.effect("fails without a base and prints no decision", () =>
    inTree(
      commandTree,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        const head = yield* repo.run("git", ["log", "-1", "--format=%s", "HEAD"])
        expect([head.code, Str.trim(head.stdout)]).toEqual([0, "main"])
        const origin = yield* repo.run("git", ["show-ref", "--verify", "--quiet", "refs/remotes/origin/main"])
        expect(origin.code).toBe(1)
        const before = yield* TestConsole.logLines
        const result = yield* Effect.result(runRoot)
        assertFailure(
          result,
          RepoError.make({
            path: "origin/main",
            message:
              "Cannot find a merge base of HEAD with origin/main: fetch it (CI needs fetch-depth: 0), then retry."
          })
        )
        const logs = yield* TestConsole.logLines
        expect(A.some(A.map(A.drop(logs, before.length), String), Str.startsWith("run="))).toBe(false)
      })
    )
  )
})
