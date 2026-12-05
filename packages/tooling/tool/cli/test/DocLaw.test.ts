/**
 * The cached documentation findings and the workspace's ledger are checked at separate steps.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { docLawNames } from "../src/commands/Laws/DocLaw.data.ts"
import { documentationFindings, documentationLaw, documentationLedgers } from "../src/commands/Laws/DocLaw.task.ts"
import { docLedgersCommand } from "../src/commands/Laws/Laws.command.ts"
import { ledgerAgainst, ledgerOnMain } from "../src/commands/Laws/internal/ledger.ts"
import { inTree, json, repoRunLayer } from "./support/tree.ts"

const model = json({
  version: 1,
  generatedBy: "@beep/repo-cli",
  generatedAt: "2026-12-03T00:00:00.000Z",
  inputHash: null,
  modules: [],
  apis: []
})
const packageA = "packages/one"
const packageB = "packages/two"
const blocks = "ledgers/doc-blocks.json"
const tags = "ledgers/doc-tags.json"
const file = `${packageA}/src/Original.ts`
const secondFile = `${packageB}/src/Copy.ts`
const manifests = {
  [`${packageA}/package.json`]: json({ name: "one", scripts: { "docs:model": "model" } }),
  [`${packageB}/package.json`]: json({ name: "two", scripts: { "docs:model": "model" } })
}
const packages = {
  ...manifests,
  [`${packageA}/tsconfig.json`]: "{}",
  [`${packageB}/tsconfig.json`]: "{}"
}
const local = { local: true, list: false, write: false }
const aggregate = { law: O.some("doc-blocks" as const), list: false, write: false }
const ledgersCli = Command.runWith(docLedgersCommand, { version: "0.0.0" })

const gitTree = (input: {
  readonly shard: string
  readonly before: string
  readonly renamed?: string
  readonly brokenTip?: boolean
  readonly brokenTipRef?: boolean
  readonly noBaseLedger?: boolean
}) =>
  repoRunLayer((_, args) => {
    const said = (stdout: string) =>
      Effect.succeed(toolAnswer({ code: 0, stdout, stderr: "", bytes: new TextEncoder().encode(stdout) }))
    const failed = (code: number) =>
      Effect.succeed(toolAnswer({ code, stdout: "", stderr: "", bytes: new Uint8Array() }))
    if (args[0] === "show-ref") return said("")
    if (args[0] === "rev-parse") {
      if (args[1] === "--is-shallow-repository") return said("false\n")
      return input.brokenTipRef === true && args[3] === "refs/remotes/origin/main^{commit}"
        ? failed(128)
        : said("main-tip\n")
    }
    if (args[0] === "symbolic-ref") return said("work\n")
    if (args[0] === "merge-base") return said("base\n")
    if (args[0] === "diff") return said(input.renamed ?? "")
    if (args[0] === "ls-files") return failed(1)
    const part = `${packageA}/${input.shard}`
    if (args[0] === "ls-tree" && args[1] === "-r") {
      if (args[4] === "base" && input.noBaseLedger === true) return said(`${packageA}/package.json\0`)
      if (args[4] === "main-tip" && input.brokenTip === true) return failed(128)
      return said(`${packageA}/package.json\0${part}\0`)
    }
    if (args[0] === "show" && Str.endsWith(`:${part}`)(args[1] ?? "")) return said(input.before)
    return said("")
  })

const withGit =
  (input: Parameters<typeof gitTree>[0]) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    gitTree(input).pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(effect, context))
    )

describe("documentation ledger", () => {
  it.effect("the shared command defaults to all laws and accepts a single law with list", () => {
    const emptyFindings = json({ files: [], places: [] })
    const cached = R.fromEntries(
      A.flatMap([packageA, packageB], (folder) =>
        A.map(docLawNames, (law) => [`${folder}/.data/docs/${law}.json`, emptyFindings] as const)
      )
    )
    return inTree(
      { ...packages, ...cached, [blocks]: "broken" },
      Effect.gen(function* () {
        yield* ledgersCli(["doc-tags", "--list"])
        const result = yield* Effect.result(ledgersCli([]))
        expect(Result.isFailure(result) && S.is(CheckFailed)(result.failure)).toBe(true)
      }).pipe(withGit({ shard: tags, before: "{}" }))
    )
  })

  it.effect("writing the first ledger requires one named law and a workspace check", () =>
    inTree(
      manifests,
      Effect.gen(function* () {
        yield* Effect.flip(ledgersCli(["--write"]))
        yield* Effect.flip(ledgersCli(["doc-blocks", "--write"]))
        const pkg = yield* Effect.result(documentationLaw("doc-blocks")({ ...local, write: true }))
        expect(Result.isFailure(pkg) && S.is(CheckFailed)(pkg.failure)).toBe(true)
      }),
      packageA
    )
  )

  it.effect("package finding extraction succeeds even when a workspace ledger shard is malformed", () =>
    inTree(
      { ...packages, [`${packageA}/.data/docs/model.json`]: model, [blocks]: "broken" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* documentationLaw("doc-blocks")(local)
        const cached = yield* repo.text(repo.join(repo.cwd, ".data/docs/doc-blocks.json"))
        expect(cached).toContain('"places":[]')
      }),
      packageA
    )
  )

  it.effect("one start extracts every documentation law's findings of its package from one model", () =>
    inTree(
      { ...packages, [`${packageA}/.data/docs/model.json`]: model },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* documentationFindings({ list: false })
        const written = yield* Effect.forEach(
          docLawNames,
          (law) => repo.text(repo.join(repo.cwd, `.data/docs/${law}.json`)),
          { concurrency: 1 }
        )
        expect(A.map(written, Str.includes('"places":[]'))).toEqual(A.map(docLawNames, () => true))
      }),
      packageA
    )
  )

  it.effect("one start fails when its package has no model, every law having had its turn", () =>
    inTree(
      packages,
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationFindings({ list: false }))
        expect(Result.isFailure(result) && S.is(CheckFailed)(result.failure)).toBe(true)
      }),
      packageA
    )
  )

  it.effect("the workspace check refuses two packages spending the same allowance", () => {
    const thirdPackage = "packages/three"
    const thirdFile = `${thirdPackage}/src/Copy.ts`
    const cached = (at: string) =>
      json({ files: [at], places: [{ file: at, key: at, offset: 0, message: "Give this export a lead" }] })
    return inTree(
      {
        ...packages,
        [`${thirdPackage}/package.json`]: json({ name: "three", scripts: { "docs:model": "model" } }),
        [`${thirdPackage}/tsconfig.json`]: "{}",
        [`${packageA}/.data/docs/doc-blocks.json`]: cached(file),
        [`${packageB}/.data/docs/doc-blocks.json`]: cached(secondFile),
        [`${thirdPackage}/.data/docs/doc-blocks.json`]: cached(thirdFile),
        [`${packageA}/${blocks}`]: json({ [file]: 1 }),
        [`${packageB}/${blocks}`]: json({ [secondFile]: { places: 1, from: [file] } }),
        [`${thirdPackage}/${blocks}`]: json({ [thirdFile]: { places: 1, from: [file] } })
      },
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationLedgers(aggregate))
        expect(Result.isFailure(result) && S.is(CheckFailed)(result.failure)).toBe(true)
      }).pipe(withGit({ shard: blocks, before: json({ [file]: 1 }) }))
    )
  })

  it.effect("the workspace check opens every shard again with unchanged cached findings", () =>
    inTree(
      {
        ...packages,
        [`${packageA}/.data/docs/doc-blocks.json`]: json({ files: [], places: [] }),
        [`${packageB}/.data/docs/doc-blocks.json`]: json({ files: [], places: [] })
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const check = documentationLedgers(aggregate)
        yield* check
        yield* repo.write(repo.join(repo.root, blocks), "broken")
        const result = yield* Effect.result(check)
        expect(Result.isFailure(result) && S.is(CheckFailed)(result.failure)).toBe(true)
      }).pipe(withGit({ shard: blocks, before: "{}" }))
    )
  )

  it.effect("the workspace check names a compiling package that has no model script", () =>
    inTree(
      { ...packages, [`${packageB}/package.json`]: json({ name: "two" }) },
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationLedgers(aggregate))
        expect(Result.isFailure(result) && S.is(RepoError)(result.failure) && result.failure.message).toBe(
          "missing docs:model in packages/two"
        )
        const publicLaw = yield* Effect.result(documentationLaw("doc-blocks")({ ...local, local: false }))
        expect(Result.isFailure(publicLaw) && S.is(RepoError)(publicLaw.failure) && publicLaw.failure.message).toBe(
          "missing docs:model in packages/two"
        )
      })
    )
  )

  it.effect("the workspace check names a package whose findings artifact is missing", () =>
    inTree(
      { ...packages, [`${packageA}/.data/docs/doc-blocks.json`]: json({ files: [], places: [] }) },
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationLedgers(aggregate))
        expect(Result.isFailure(result) && S.is(RepoError)(result.failure) && result.failure.message).toContain(
          "missing documentation artifact packages/two/.data/docs/doc-blocks.json"
        )
      })
    )
  )

  it.effect("package extraction names the missing model", () =>
    inTree(
      packages,
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationLaw("doc-blocks")(local))
        expect(Result.isFailure(result) && S.is(RepoError)(result.failure) && result.failure.message).toContain(
          "missing documentation artifact packages/one/.data/docs/model.json"
        )
      }),
      packageA
    )
  )

  it.effect("a carried forbidden tag keeps its tag kind", () => {
    const old = `${file}#@example`
    const next = `${secondFile}#@author`
    const carried = { [next]: { places: 1, from: [old] } }
    const comparison = { path: tags, now: { [next]: 1 }, files: [file, secondFile], keySeparator: "#@" as const }
    return inTree(
      { ...manifests, [`${packageB}/${tags}`]: json(carried) },
      Effect.map(ledgerAgainst(comparison), (found) => {
        expect(found).toContainEqual(expect.stringContaining("same tag"))
      }).pipe(withGit({ shard: tags, before: json({ [old]: 1 }) }))
    )
  })

  it.effect("a tag allowance follows a Git rename while keeping its tag kind", () => {
    const old = `${file}#@example`
    const next = `${secondFile}#@example`
    const comparison = { path: tags, now: { [next]: 1 }, files: [secondFile], keySeparator: "#@" as const }
    return inTree(
      { ...manifests, [`${packageB}/${tags}`]: json({ [next]: 1 }) },
      Effect.map(ledgerAgainst(comparison), (found) => expect(found).toEqual([])).pipe(
        withGit({ shard: tags, before: json({ [old]: 1 }), renamed: `R100\0${file}\0${secondFile}\0` })
      )
    )
  })

  it.effect("the initial writer sees a shard added after the branch left main", () =>
    inTree(
      manifests,
      Effect.gen(function* () {
        const existing = yield* ledgerOnMain(blocks)
        expect(existing).toBe(true)
        const result = yield* Effect.result(documentationLedgers({ ...aggregate, write: true }))
        expect(Result.isFailure(result) && S.is(CheckFailed)(result.failure)).toBe(true)
      }).pipe(withGit({ shard: blocks, before: "{}", noBaseLedger: true }))
    )
  )

  it.effect("the initial writer refuses an unreadable origin/main even with a readable local main", () =>
    inTree(
      manifests,
      ledgerOnMain(blocks).pipe(
        Effect.flip,
        Effect.map((error) => {
          expect(error.path).toBe(blocks)
          expect(error.message).toContain("could not read the current main tip")
        }),
        withGit({ shard: blocks, before: "{}", brokenTipRef: true })
      )
    )
  )

  it.effect("the initial writer refuses an unreadable main tree", () =>
    inTree(
      manifests,
      ledgerOnMain(blocks).pipe(
        Effect.flip,
        Effect.map((error) => {
          expect(error.path).toBe(blocks)
          expect(error.message).toContain("could not read the ledger tree")
        }),
        withGit({ shard: blocks, before: "{}", brokenTip: true })
      )
    )
  )
})
