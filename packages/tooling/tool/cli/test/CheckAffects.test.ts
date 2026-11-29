/**
 * `check affects`: which changes select the two-reviewer job (goals/repository-acceptance, step 4). On a small graph,
 * then on this repository's own workspaces with the subjects the CI job passes, read from `.github/workflows/ci.yml`,
 * so a subject renamed in one place and not the other fails here: a change to the review, to where a draft is kept,
 * to sign-in and to a package they depend on two steps down selects it; a change to the ontology or the docs does not.
 *
 * @packageDocumentation
 */
import { SessionSourcesLive } from "../src/commands/Pr/SessionSources.service.ts"
import { GitHubLive } from "../src/commands/Pr/GitHub.service.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import { Workstation } from "../src/commands/Infra/Workstation.service.ts"
import { inTree, json, onMain } from "./support/tree.ts"
import { assertFailure } from "@effect/vitest/utils"
import * as TestConsole from "effect/testing/TestConsole"
import * as Command from "effect/cli/Command"
import { rootCommand } from "@beep/repo-cli/Root"
import * as S from "effect/Schema"
import * as Arbitrary from "effect/Arbitrary"
import { Manifest } from "../src/Repo.schema.ts"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import {
  AffectsInput,
  AffectsMatch,
  AffectsPackage,
  AffectsVerdict,
  affectsRun,
  affectsSentence,
  affectsVerdict
} from "../src/commands/Check/CheckAffects.schema.ts"
import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"

const pkg = (name: string, dir: string, dependencies: ReadonlyArray<string> = []) =>
  AffectsPackage.make({ name, dir, dependencies })
const leaf = pkg("@x/leaf", "packages/leaf")
const middle = pkg("@x/middle", "packages/middle", ["@x/leaf", "effect"])
const web = pkg("@x/web", "packages/web", ["@x/middle"])
const nested = pkg("@x/nested", "packages/web/nested")
const other = pkg("@x/other", "packages/other", ["@x/leaf"])
const graph = [leaf, middle, web, nested, other]
const verdict = (changedFiles: ReadonlyArray<string>, subjects: ReadonlyArray<string> = ["@x/web"]) =>
  affectsVerdict(AffectsInput.make({ base: "1234567890abcdef", subjects, packages: graph, changedFiles }))

const matchesOf = (answer: AffectsVerdict) => (AffectsVerdict.guards.Skipped(answer) ? [] : answer.matches)
const unknownOf = (answer: AffectsVerdict) =>
  AffectsVerdict.guards.UnknownSubjects(answer) ? answer.unknownSubjects : []

describe("check affects, on a small graph", () => {
  it.prop("AffectsPackage generates valid values", [Arbitrary.schema(AffectsPackage)], ([value]) => {
    expect(S.is(AffectsPackage)(value)).toBe(true)
  })
  it.prop("AffectsInput generates valid values", [Arbitrary.schema(AffectsInput)], ([value]) => {
    expect(S.is(AffectsInput)(value)).toBe(true)
  })
  it.prop("AffectsMatch generates valid values", [Arbitrary.schema(AffectsMatch)], ([value]) => {
    expect(S.is(AffectsMatch)(value)).toBe(true)
  })
  it.prop("AffectsVerdict generates valid values", [Arbitrary.schema(AffectsVerdict)], ([value]) => {
    expect(S.is(AffectsVerdict)(value)).toBe(true)
  })

  it("selects a subject's own file", () => {
    const answer = verdict(["packages/web/src/Screen.tsx"])
    expect(affectsRun(answer)).toBe(true)
    expect(matchesOf(answer)[0]?.why).toBe("@x/web, a subject")
  })
  it("selects a file of a workspace the subject depends on two steps down, and says so", () => {
    const answer = verdict(["packages/leaf/src/Rule.ts"])
    expect(affectsRun(answer)).toBe(true)
    expect(matchesOf(answer)[0]?.why).toBe("@x/leaf, which a subject depends on")
    expect(answer.reached).toEqual(["@x/web", "@x/middle", "@x/leaf"])
  })
  it("skips a workspace that depends on a subject's dependency but is not one, and a file outside every workspace", () => {
    const answer = verdict(["packages/other/src/Other.ts", "docs/guide.md"])
    expect(affectsRun(answer)).toBe(false)
    expect(affectsSentence(answer)).toBe(
      "skips: none of 2 changed files since 12345678 is in the 3 workspaces it reaches or in what every install reads."
    )
  })
  it("reads a file as the innermost workspace's: a nested workspace is not its parent folder's", () => {
    expect(affectsRun(verdict(["packages/web/nested/src/Deep.ts"]))).toBe(false)
    expect(affectsRun(verdict(["packages/web/nested/src/Deep.ts"], ["@x/nested"]))).toBe(true)
  })
  it("selects what every install reads: the lockfile, a kept package, a patch and the workflow itself", () => {
    for (const file of ["bun.lock", "vendor/alchemy/a.tgz", "packages/patches/a.patch", ".github/workflows/ci.yml"]) {
      expect(matchesOf(verdict([file]))[0]?.why).toMatch(/^every install reads /)
    }
    expect(affectsRun(verdict(["vendorish/file"]))).toBe(false)
  })
  it("runs and says why when a subject names no workspace, so a rename never turns the job off", () => {
    const answer = verdict(["packages/leaf/src/Rule.ts"], ["@x/web", "@x/renamed"])
    expect(affectsRun(answer)).toBe(true)
    expect(unknownOf(answer)).toEqual(["@x/renamed"])
    expect(matchesOf(answer)[0]?.file).toBe("packages/leaf/src/Rule.ts")
    expect(affectsSentence(answer)).toContain("no workspace is named @x/renamed")
  })
  it("skips an empty change", () => {
    expect(affectsRun(verdict([]))).toBe(false)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The subjects the CI job passes, from the line in ci.yml that runs `check affects`. */
const ciSubjects = Effect.fn("ciSubjects")(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, ".github/workflows/ci.yml"))
  const line = A.findFirst(Str.split("\n")(text), (each) => Str.includes("beep check affects")(each))
  const words = O.match(line, { onNone: () => [], onSome: (found) => Str.split(/\s+/)(Str.trim(found)) })
  return A.filter(words, Str.startsWith("@"))
})

/** This repository's workspaces, as the command reads them. */
const workspaces = Effect.fn("workspaces")(function* (): Effect.fn.Return<
  ReadonlyArray<AffectsPackage>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const found = yield* repo.workspaces
  return A.flatMap(found, ({ dir, manifest }) =>
    A.map(O.toArray(manifest.name), (name) =>
      AffectsPackage.make({
        name,
        dir: repo.relative(dir, repo.root),
        dependencies: Manifest.dependencyNames(manifest)
      })
    )
  )
})

layer(here)("check affects, on this repository with the CI job's subjects", (it) => {
  const decide = Effect.fn("decide")(function* (
    changedFiles: ReadonlyArray<string>
  ): Effect.fn.Return<AffectsVerdict, RepoError, Repo> {
    const subjects = yield* ciSubjects()
    const packages = yield* workspaces()
    return affectsVerdict(AffectsInput.make({ base: "1234567890abcdef", subjects, packages, changedFiles }))
  })

  it.effect("names ten subjects, each a workspace here", () =>
    Effect.gen(function* () {
      const subjects = yield* ciSubjects()
      expect(subjects).toHaveLength(10)
      const answer = yield* decide([])
      expect(unknownOf(answer)).toEqual([])
    })
  )
  it.effect("selects a change to the review, to where a draft is kept and to sign-in", () =>
    Effect.gen(function* () {
      for (const file of [
        "packages/review/src/ReviewDraft.rules.ts",
        "packages/catalog/host/src/ImportStore.adapter.ts",
        "apps/inventory/migrations/0001_init.sql",
        "packages/access/host/src/Auth.config.ts"
      ]) {
        const answer = yield* decide([file])
        expect(affectsRun(answer), file).toBe(true)
        expect(matchesOf(answer)[0]?.why, file).toMatch(/, a subject$/)
      }
    })
  )
  it.effect("selects a change to a package the subjects reach only through another", () =>
    Effect.gen(function* () {
      const answer = yield* decide(["packages/foundation/primitive/types/src/index.ts"])
      expect(affectsRun(answer)).toBe(true)
      expect(matchesOf(answer)[0]?.why).toBe("@beep/types, which a subject depends on")
      const packages = yield* workspaces()
      const subjects = yield* ciSubjects()
      // Transitive: no subject names it among its own dependencies.
      const direct = A.flatMap(
        A.filter(packages, (each) => A.contains(subjects, each.name)),
        (each: AffectsPackage): ReadonlyArray<string> => each.dependencies
      )
      expect(A.contains(direct, "@beep/types")).toBe(false)
    })
  )
  it.effect("skips a change to the ontology, the docs and a goal's plan", () =>
    Effect.gen(function* () {
      const answer = yield* decide([
        "packages/ontology/src/Vocabulary.ts",
        "docs/verify.md",
        "goals/repository-acceptance/PLAN.md"
      ])
      expect(affectsRun(answer), affectsSentence(answer)).toBe(false)
    })
  )
})

const root = Command.runWith(rootCommand, { version: "0.0.0" })
const runRoot = Effect.gen(function* () {
  const repo = yield* Repo
  const services = Layer.mergeAll(Workstation.layer, Vitest.layer, GitHubLive, SessionSourcesLive).pipe(
    Layer.provideMerge(Repo.layer({ cwd: repo.root })),
    Layer.provideMerge(NodeServices.layer),
    Layer.provide(Digest.layerWebCrypto)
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
      { ...commandTree, [file]: "export const before = 1\n" },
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
