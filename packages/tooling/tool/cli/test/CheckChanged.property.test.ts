import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { expectTypeOf, vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { lawPackage, lawPackageDir } from "../src/Turbo.schema.ts"
import { checkChanged } from "../src/commands/Check/CheckChanged.command.ts"
import {
  ChangedCheckInput,
  ChangedCheckPlan,
  CheckPackage,
  LocalStage,
  TurboPackages,
  changedCheckArguments,
  changedCheckPlan
} from "../src/commands/Check/CheckChanged.schema.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { LawSelection, PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const leaf = CheckPackage.make({ name: "@x/leaf", scripts: ["check", "lint", "test"], dependencies: [] })
const model = CheckPackage.make({ name: "@x/model", scripts: ["test", "prove"], dependencies: [] })
const web = CheckPackage.make({ name: "@x/web", scripts: ["test"], dependencies: ["@x/model"] })
const app = CheckPackage.make({ name: "@x/app", scripts: ["test"], dependencies: ["@x/web"] })
const input = ChangedCheckInput.make({
  base: "1234567890",
  changedPackages: [leaf.name],
  packages: [leaf, model, web, app],
  rootTasks: ["//#defaults:check", "//#assertions:check"],
  globalChange: false
})

const dispatchedFor = ({
  file,
  selected
}: {
  readonly file: string
  readonly selected: ReadonlyArray<{ readonly name: string }>
}) =>
  changedIn({
    tree: {
      "package.json": json({
        name: "root",
        workspaces: ["packages/*"],
        scripts: { check: "beep check run --tier loop --" }
      }),
      "turbo.json": json({ tasks: { "//#defaults:check": {}, "//#assertions:check": {}, check: {} } })
    },
    file,
    selected,
    stage: "reached"
  })

/**
 * Runs `check changed` at `stage` in a tree of two packages and `tree`'s files, on a branch one commit past main with
 * `file` written and not committed, through a turbo of the test's own: `ls` answers `selected`, and each run appends
 * its words, one run a line.
 */
const changedIn = ({
  tree,
  file,
  selected,
  stage
}: {
  readonly tree: Readonly<Record<string, string>>
  readonly file: string
  readonly selected: ReadonlyArray<{ readonly name: string }>
  readonly stage: LocalStage
}) =>
  inTree(
    {
      ...tree,
      "packages/leaf/package.json": json({ name: "@x/leaf", scripts: { test: "true", prove: "true" } }),
      "packages/model/package.json": json({ name: "@x/model", scripts: { test: "true", prove: "true" } }),
      "bin/turbo": A.join(
        [
          "#!/bin/sh",
          'if [ "$1" = ls ]; then',
          "  printf '%s\n' \"$@\" > selected.txt",
          `  printf '%s' '${json({ packages: { items: selected } })}'`,
          "else",
          "  printf '%s\n' \"$*\" >> dispatched.txt",
          "fi"
        ],
        "\n"
      )
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* onMain()
      const base = yield* repo.run("git", ["rev-parse", "HEAD"])
      expect(base.code).toBe(0)
      const commit = (message: string) =>
        repo.run("git", [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-q",
          "--allow-empty",
          "-m",
          message
        ])
      expect((yield* repo.run("git", ["switch", "-q", "main"])).code).toBe(0)
      expect((yield* commit("main advanced")).code).toBe(0)
      expect((yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "main"])).code).toBe(0)
      expect((yield* repo.run("git", ["switch", "-q", "work"])).code).toBe(0)
      expect((yield* commit("work advanced")).code).toBe(0)
      const bin = repo.join(repo.root, "bin")
      const executable = yield* repo.run("chmod", ["+x", repo.join(bin, "turbo")])
      expect(executable.code).toBe(0)
      yield* repo.write(repo.join(repo.root, file), "{}")
      const oldPath = yield* Config.String("PATH")
      yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          vi.stubEnv("PATH", `${bin}:${oldPath}`)
        }),
        () => checkChanged({ base: O.none(), stage, args: [] }),
        () =>
          Effect.sync(() => {
            vi.unstubAllEnvs()
          })
      )
      const dispatched = yield* repo.text(repo.join(repo.root, "dispatched.txt"))
      const runs = A.filter(Str.split("\n")(dispatched), Str.isNonEmpty)
      const listed = (yield* repo.exists(repo.join(repo.root, "selected.txt")))
        ? yield* repo.text(repo.join(repo.root, "selected.txt"))
        : ""
      return {
        base: Str.trim(base.stdout),
        runs,
        run: O.match(A.head(runs), { onNone: A.empty<string>, onSome: Str.split(" ") }),
        ls: Str.split("\n")(listed)
      }
    })
  )

describe("changed check planner", () => {
  it.effect(
    "dispatches every package's own tests and proofs when a shared root file is untracked",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | Config.ConfigError | CheckRunFailed | PlatformError
    > {
      const { run: args } = yield* dispatchedFor({ file: "tsconfig.base.json", selected: [] })
      expect(A.take(args, 9)).toEqual([
        "run",
        "check",
        "lint",
        "//#defaults:check",
        "//#assertions:check",
        "@x/leaf#test",
        "@x/leaf#prove",
        "@x/model#test",
        "@x/model#prove"
      ])
    })
  )

  it.effect(
    "dispatches tests and proofs only for the workspace selected by Turbo",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | Config.ConfigError | CheckRunFailed | PlatformError
    > {
      const {
        base,
        ls,
        run: args
      } = yield* dispatchedFor({ file: "packages/leaf/edited.ts", selected: [{ name: "@x/leaf" }] })
      expect(ls).toContain(`--filter=[${base}]`)
      expect(args).toContain(`--filter=...[${base}]`)
      expect(args).toContain("@x/leaf#test")
      expect(args).toContain("@x/leaf#prove")
      expect(args).not.toContain("@x/model#test")
      expect(args).not.toContain("@x/model#prove")
    })
  )

  it.effect(
    "runs the laws of the plan's first stage alone, and no package task, by default",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | Config.ConfigError | CheckRunFailed | PlatformError
    > {
      // Every law the partition table names is a task of the law package's own turbo.json, so each law partition
      // holds one at least; the root's own law and the documentation ledgers take the rest of each half.
      const named = A.flatMap(partitions, (partition) =>
        PartitionWork.guards.Laws(partition.work) && LawSelection.guards.Named(partition.work.laws)
          ? partition.work.laws.laws
          : A.empty<string>()
      )
      const own = A.map(named, Str.slice(`${lawPackage}#`.length))
      const { runs } = yield* changedIn({
        tree: {
          "package.json": json({ name: "root", workspaces: ["packages/*"] }),
          "turbo.json": json({
            tasks: { "//#defaults:check": {}, [`${lawPackage}#doc-ledgers:check`]: {}, check: {}, lint: {}, test: {} }
          }),
          [`${lawPackageDir}/turbo.json`]: json({ tasks: R.fromEntries(A.map(own, (task) => [task, {}])) })
        },
        file: "packages/leaf/edited.ts",
        selected: [{ name: "@x/leaf" }],
        stage: "first"
      })
      const words = A.flatMap(runs, Str.split(" "))
      expect(A.every(runs, Str.startsWith("run "))).toBe(true)
      for (const law of [...named, "//#defaults:check", `${lawPackage}#doc-ledgers:check`]) expect(words).toContain(law)
      for (const task of ["check", "lint", "test", "@x/leaf#test", "@x/leaf#prove"]) expect(words).not.toContain(task)
      expect(A.some(words, Str.startsWith("--filter"))).toBe(false)
    })
  )

  it("writes a stage as it is typed on the command line", () => {
    expectTypeOf<LocalStage.Encoded>().toEqualTypeOf<typeof LocalStage.Encoded>()
    expect(LocalStage.literals).toEqual(["first", "reached"])
  })

  it("forwards turbo flags when Bun consumed the separator, preserving explicit separators and CLI help", () => {
    expect(changedCheckArguments(["check", "changed", "--filter=@x/a", "--force"])).toEqual([
      "check",
      "changed",
      "--",
      "--filter=@x/a",
      "--force"
    ])
    expect(changedCheckArguments(["check", "changed", "--", "--force"])).toEqual(["check", "changed", "--", "--force"])
    expect(changedCheckArguments(["check", "changed", "--help"])).toEqual(["check", "changed", "--help"])
    expect(changedCheckArguments(["check", "changed"])).toEqual(["check", "changed"])
    expect(changedCheckArguments(["check", "changed", "--base", "abc", "--concurrency=2"])).toEqual([
      "check",
      "changed",
      "--base",
      "abc",
      "--",
      "--concurrency=2"
    ])
    expect(changedCheckArguments(["check", "changed", "--base", "abc", "--", "--force"])).toEqual([
      "check",
      "changed",
      "--base",
      "abc",
      "--",
      "--force"
    ])
    expect(changedCheckArguments(["check", "changed", "--base", "abc"])).toEqual(["check", "changed", "--base", "abc"])
    expect(
      changedCheckArguments(["check", "changed", "--stage", "reached", "--base", "abc", "--concurrency=2"])
    ).toEqual(["check", "changed", "--stage", "reached", "--base", "abc", "--", "--concurrency=2"])
    expect(changedCheckArguments(["check", "changed", "--stage", "reached"])).toEqual([
      "check",
      "changed",
      "--stage",
      "reached"
    ])
    expect(changedCheckArguments(["check", "run", "--", "turbo", "run", "check"])).toEqual([
      "check",
      "run",
      "--",
      "turbo",
      "run",
      "check"
    ])
  })

  it("runs a leaf's own test and every root law in one turbo run", () => {
    const plan = changedCheckPlan(input)
    expect(plan.words).toEqual([
      "turbo",
      "run",
      "check",
      "lint",
      ...input.rootTasks,
      "@x/leaf#test",
      "--filter=...[1234567890]"
    ])
    expect(plan.sentence).toContain("1 package changed since 12345678 (@x/leaf)")
    expect(plan.sentence).toContain("lint of 1 package")
  })
  it("checks transitive dependents but runs only the changed package's tests and prove", () => {
    const plan = changedCheckPlan(ChangedCheckInput.make(Struct.assign(input, { changedPackages: [model.name] })))
    expect(plan.words).toEqual([
      "turbo",
      "run",
      "check",
      "lint",
      ...input.rootTasks,
      "@x/model#test",
      "@x/model#prove",
      "--filter=...[1234567890]"
    ])
    expect(plan.sentence).toContain("lint of 3 packages")
    expect(plan.sentence).toContain("Dependents' tests run in `bun run check`")
  })
  it("runs only root laws when no workspace changed", () => {
    const plan = changedCheckPlan(ChangedCheckInput.make(Struct.assign(input, { changedPackages: [] })))
    expect(plan.words).toEqual(["turbo", "run", ...input.rootTasks])
    expect(plan.sentence).toBe("check:changed: no package changed since 12345678; root laws only.")
  })
  it("runs every package's own tests and proofs for shared root changes even if turbo selects none", () => {
    const plan = changedCheckPlan(
      ChangedCheckInput.make(Struct.assign(input, { changedPackages: [], globalChange: true }))
    )
    expect(plan.words).toEqual([
      "turbo",
      "run",
      "check",
      "lint",
      ...input.rootTasks,
      "@x/leaf#test",
      "@x/model#test",
      "@x/model#prove",
      "@x/web#test",
      "@x/app#test"
    ])
    expect(plan.sentence).toContain("shared root configuration changed")
    expect(plan.sentence).toContain("every package's own tests and proofs")
  })
  it("does not invent a test script for a package without one and terminates on dependency cycles", () => {
    const a = CheckPackage.make({ name: "@x/a", scripts: [], dependencies: ["@x/b"] })
    const b = CheckPackage.make({ name: "@x/b", scripts: ["test"], dependencies: ["@x/a"] })
    const plan = changedCheckPlan(
      ChangedCheckInput.make(Struct.assign(input, { packages: [a, b], changedPackages: [a.name] }))
    )
    expect(plan.words).toEqual(["turbo", "run", "check", "lint", ...input.rootTasks, "--filter=...[1234567890]"])
    expect(plan.sentence).toContain("lint of 2 packages")
  })
  it.prop("CheckPackage generates valid values", [Arbitrary.schema(CheckPackage)], ([value]) => {
    expect(CheckPackage.is(value)).toBe(true)
  })
  it.prop("ChangedCheckInput generates valid values", [Arbitrary.schema(ChangedCheckInput)], ([value]) => {
    expect(ChangedCheckInput.is(value)).toBe(true)
  })
  it.prop("ChangedCheckPlan generates valid values", [Arbitrary.schema(ChangedCheckPlan)], ([value]) => {
    expect(ChangedCheckPlan.is(value)).toBe(true)
  })
  it.prop("TurboPackages generates valid values", [Arbitrary.schema(TurboPackages)], ([value]) => {
    expect(TurboPackages.is(value)).toBe(true)
  })
})
