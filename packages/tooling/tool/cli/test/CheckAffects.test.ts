/**
 * `check affects`: which changes select the two-reviewer job (goals/repository-acceptance, step 4). On a small graph,
 * then on this repository's own workspaces with the subjects the CI job passes, read from `.github/workflows/ci.yml`,
 * so a subject renamed in one place and not the other fails here: a change to the review, to where a draft is kept,
 * to sign-in and to a package they depend on two steps down selects it; a change to the ontology or the docs does not.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { AffectsVerdict } from "../src/commands/Check/CheckAffects.schema.ts"
import { AffectsInput, AffectsPackage, affectsVerdict } from "../src/commands/Check/CheckAffects.schema.ts"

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

describe("check affects, on a small graph", () => {
  it("selects a subject's own file", () => {
    const answer = verdict(["packages/web/src/Screen.tsx"])
    expect(answer.run).toBe(true)
    expect(answer.matches[0]?.why).toBe("@x/web, a subject")
  })
  it("selects a file of a workspace the subject depends on two steps down, and says so", () => {
    const answer = verdict(["packages/leaf/src/Rule.ts"])
    expect(answer.run).toBe(true)
    expect(answer.matches[0]?.why).toBe("@x/leaf, which a subject depends on")
    expect(answer.reached).toEqual(["@x/web", "@x/middle", "@x/leaf"])
  })
  it("skips a workspace that depends on a subject's dependency but is not one, and a file outside every workspace", () => {
    const answer = verdict(["packages/other/src/Other.ts", "docs/guide.md"])
    expect(answer.run).toBe(false)
    expect(answer.sentence).toBe(
      "skips: none of 2 changed files since 12345678 is in the 3 workspaces it reaches or on the always-run list."
    )
  })
  it("reads a file as the innermost workspace's: a nested workspace is not its parent folder's", () => {
    expect(verdict(["packages/web/nested/src/Deep.ts"]).run).toBe(false)
    expect(verdict(["packages/web/nested/src/Deep.ts"], ["@x/nested"]).run).toBe(true)
  })
  it("selects what every install reads: the lockfile, a kept package, a patch and bun's settings", () => {
    for (const file of ["bun.lock", "vendor/alchemy/a.tgz", "packages/patches/a.patch", "bunfig.toml"]) {
      expect(verdict([file]).matches[0]?.why).toMatch(/^every install reads /)
    }
    expect(verdict(["vendorish/file"]).run).toBe(false)
  })
  it("selects what decides a skip: a workspace's manifest, a workflow and the commands that answer", () => {
    for (const file of [
      "packages/other/package.json",
      ".github/workflows/ci.yml",
      ".github/workflows/deploy.yml",
      "packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts"
    ]) {
      expect(verdict([file]).matches[0]?.why, file).toMatch(/^a skip is decided by /)
    }
  })
  it("runs and says why when a subject names no workspace, so a rename never turns the job off", () => {
    const answer = verdict(["docs/guide.md"], ["@x/web", "@x/renamed"])
    expect(answer.run).toBe(true)
    expect(answer.unknownSubjects).toEqual(["@x/renamed"])
    expect(answer.sentence).toContain("no workspace is named @x/renamed")
  })
  it("skips an empty change", () => {
    expect(verdict([]).run).toBe(false)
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
    A.map(O.toArray(O.fromUndefinedOr(manifest.name)), (name) =>
      AffectsPackage.make({
        name,
        dir: repo.relative(dir, repo.root),
        dependencies: A.flatMap(
          [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies],
          (dependencies) => A.flatMap(O.toArray(O.fromUndefinedOr(dependencies)), R.keys)
        )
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
      expect((yield* decide([])).unknownSubjects).toEqual([])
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
        expect(answer.run, file).toBe(true)
        expect(answer.matches[0]?.why, file).toMatch(/, a subject$/)
      }
    })
  )
  it.effect("selects a change to a package the subjects reach only through another", () =>
    Effect.gen(function* () {
      const answer = yield* decide(["packages/foundation/primitive/types/src/index.ts"])
      expect(answer.run).toBe(true)
      expect(answer.matches[0]?.why).toBe("@beep/types, which a subject depends on")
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
      expect(answer.run, answer.sentence).toBe(false)
    })
  )
})
