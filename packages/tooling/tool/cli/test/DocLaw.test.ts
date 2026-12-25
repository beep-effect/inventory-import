/**
 * The documentation laws read every package's model in one process, where no law has a ledger: one place in any
 * package fails the check, and a package that cannot be read hides no other's places. A package's own findings are
 * extracted by themselves too, and the two agree.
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
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { given } from "../src/Groups.command.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { docsModel } from "../src/commands/Docs/DocModel.task.ts"
import type { DocLaw } from "../src/commands/Laws/DocLaw.data.ts"
import { docLawNames } from "../src/commands/Laws/DocLaw.data.ts"
import { DocPackageFindings } from "../src/commands/Laws/DocLaw.schema.ts"
import { documentationFindings, documentationLaw, documentationLedgers } from "../src/commands/Laws/DocLaw.task.ts"
import { docLedgersCommand } from "../src/commands/Laws/Laws.command.ts"
import { ledgerAgainst, ledgerOnMain } from "../src/commands/Laws/internal/ledger.ts"
import { consoleMark, printedSince } from "./support/console.ts"
import { inGitTree, inTree, json, repoRunLayer } from "./support/tree.ts"

const model = json({
  version: 1,
  generatedBy: "@beep/repo-cli",
  generatedAt: "2026-12-03T00:00:00.000Z",
  inputHash: null,
  signatures: "Overloads",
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
const config = json({
  compilerOptions: {
    allowImportingTsExtensions: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
    noLib: true,
    types: []
  },
  include: ["src"]
})
const packages = {
  ...manifests,
  [`${packageA}/tsconfig.json`]: config,
  [`${packageB}/tsconfig.json`]: config
}
const local = { local: true, list: false }
const every = { law: O.none(), list: false }

/** One source that breaks each of the seven documentation laws. */
const planted = `import * as Domain from "@alchemy.run/domain"
import { dual } from "effect/Function"

export const bare = 1

/**
 * See {@link Missing}.
 *
 * @category constants
 */
export const linked = 2

/**
 * A tagged value.
 *
 * @param x
 * @category constants
 */
export const tagged = 3

/**
 * A value with a badly titled example.
 *
 * **Example (One row)**
 *
 * \x60\x60\x60ts
 * laid
 * \x60\x60\x60
 *
 * @category constants
 */
export const laid = 4

/**
 * Old summary.
 *
 * @category models
 */
export class First extends Domain.Event("First", {}, { description: "The first reading" }) {}

/**
 * Adds two numbers.
 *
 * @category converting
 */
export const plus: {
  (a: number, b: number): number
  (b: number): (a: number) => number
} = dual(2, (a: number, b: number) => a + b)
`

/** A value that breaks the law of blocks and the law of categories, and no law of links or tags. */
const bare = "export const bare = 1\n"

const documented = (name: string) => `/**
 * A value.
 *
 * @category constants
 */
export const ${name} = 1
`

/** The one TypeScript pass that writes the model of every package, as the check runs it before the laws. */
const writeModels = docsModel({ package: O.none(), force: false, workspaceInputsOnly: true }).pipe(
  given(DocExtractorLive)
)

/** What the workspace check printed, and whether it refused. */
const checked = Effect.fn("DocLawTest.checked")(function* (
  flags: Parameters<typeof documentationLedgers>[0]
): Effect.fn.Return<{ readonly refused: boolean; readonly said: string }, never, Repo> {
  const mark = yield* consoleMark
  const result = yield* Effect.result(documentationLedgers(flags))
  return { refused: Result.isFailure(result) && CheckFailed.is(result.failure), said: yield* printedSince(mark) }
})

const ledgersCli = Command.runWith(docLedgersCommand, { version: "0.0.0" })

type GitTreeInput = {
  readonly shard: string
  readonly before: string
  readonly renamed?: string
  readonly brokenTip?: boolean
  readonly brokenTipRef?: boolean
  readonly noBaseLedger?: boolean
}

type GitReply = ReturnType<Repo["Service"]["run"]>
type GitFixtureCall = {
  readonly input: GitTreeInput
  readonly args: ReadonlyArray<string>
  readonly said: (stdout: string) => GitReply
  readonly failed: (code: number) => GitReply
}

/** The fixture's main-tip and shallow-repository replies. */
const revParseAnswer = ({ input, args, said, failed }: GitFixtureCall): GitReply => {
  if (args[1] === "--is-shallow-repository") return said("false\n")
  return input.brokenTipRef === true && args[3] === "refs/remotes/origin/main^{commit}"
    ? failed(128)
    : said("main-tip\n")
}

/** Replies to git discovery commands. */
const basicGitAnswer = ({ input, args, said, failed }: GitFixtureCall): GitReply | undefined => {
  if (args[0] === "show-ref") return said("")
  if (args[0] === "rev-parse") return revParseAnswer({ input, args, said, failed })
  if (args[0] === "symbolic-ref") return said("work\n")
  if (args[0] === "merge-base") return said("base\n")
  if (args[0] === "ls-files") return failed(1)
  return undefined
}

/** The ledger shard that a base or tip tree contains. */
const listTreeAnswer = ({ input, args, said, failed }: GitFixtureCall): GitReply => {
  const part = `${packageA}/${input.shard}`
  if (args[4] === "base" && input.noBaseLedger === true) return said(`${packageA}/package.json\0`)
  if (args[4] === "main-tip" && input.brokenTip === true) return failed(128)
  return said(`${packageA}/package.json\0${part}\0`)
}

/** Replies to git commands that read the stored ledger. */
const ledgerGitAnswer = ({ input, args, said, failed }: GitFixtureCall): GitReply | undefined => {
  const part = `${packageA}/${input.shard}`
  if (args[0] === "ls-tree" && args[1] === "-r") return listTreeAnswer({ input, args, said, failed })
  if (args[0] === "show" && Str.endsWith(`:${part}`)(args[1] ?? "")) return said(input.before)
  return undefined
}

const gitTree = (input: GitTreeInput) =>
  repoRunLayer((_, args) => {
    const said = (stdout: string) =>
      Effect.succeed(toolAnswer({ code: 0, stdout, stderr: "", bytes: new TextEncoder().encode(stdout) }))
    const failed = (code: number) =>
      Effect.succeed(toolAnswer({ code, stdout: "", stderr: "", bytes: new Uint8Array() }))
    if (args[0] === "diff") return said(input.renamed ?? "")
    return basicGitAnswer({ input, args, said, failed }) ?? ledgerGitAnswer({ input, args, said, failed }) ?? said("")
  })

const withGit =
  (input: Parameters<typeof gitTree>[0]) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    gitTree(input).pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(effect, context))
    )

describe("documentation laws over the workspace", () => {
  it.effect(
    "one process refuses a planted defect of every law in each package, at the places the package's own reading gives",
    () =>
      inGitTree(
        { ...packages, [file]: planted, [secondFile]: planted },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* writeModels
          const own = yield* Effect.forEach(
            [packageA, packageB],
            Effect.fnUntraced(function* (folder: string): Effect.fn.Return<
              ReadonlyArray<{
                readonly law: DocLaw
                readonly folder: string
                readonly places: DocPackageFindings["places"]
              }>,
              RepoError | CheckFailed
            > {
              const cwd = repo.join(repo.root, folder)
              yield* documentationFindings({ list: false }).pipe(Effect.provideService(Repo, Repo.of({ ...repo, cwd })))
              return yield* Effect.forEach(
                docLawNames,
                (law) =>
                  Effect.map(repo.json(DocPackageFindings)(repo.join(cwd, `.data/docs/${law}.json`)), ({ places }) => ({
                    law,
                    folder,
                    places
                  })),
                { concurrency: 1 }
              )
            }),
            { concurrency: 1 }
          )
          for (const { law, folder, places } of A.flatten(own)) {
            expect([law, folder, A.isReadonlyArrayNonEmpty(places)]).toEqual([law, folder, true])
            const { refused, said } = yield* checked({ law: O.some(law), list: false })
            expect([law, refused]).toEqual([law, true])
            for (const place of places) {
              expect(place.file).toBe(folder === packageA ? file : secondFile)
              expect(said).toContain(`${place.key}  `)
              expect(said).toContain(`  ${place.offset}: ${place.message}`)
            }
          }
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "the shared command defaults to every law and accepts one law with list",
    () =>
      inGitTree(
        { ...packages, [file]: bare, [secondFile]: documented("copy") },
        Effect.gen(function* () {
          yield* writeModels
          yield* ledgersCli(["doc-tags", "--list"])
          const result = yield* Effect.result(ledgersCli([]))
          expect(Result.isFailure(result) && CheckFailed.is(result.failure)).toBe(true)
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "a ledger written by hand, at the root or in a package, lets no place through",
    () =>
      inGitTree(
        {
          ...packages,
          [file]: bare,
          [secondFile]: documented("copy"),
          [blocks]: json(R.singleton(file, 1)),
          [`${packageA}/${blocks}`]: json(R.singleton(file, 1))
        },
        Effect.gen(function* () {
          yield* writeModels
          const { refused } = yield* checked({ law: O.some("doc-blocks"), list: false })
          expect(refused).toBe(true)
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "a package whose model cannot be read is named under every law and hides no place of another",
    () =>
      inGitTree(
        { ...packages, [file]: planted, [secondFile]: planted },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* writeModels
          yield* repo.write(repo.join(repo.root, packageA, ".data/docs/model.json"), "broken")
          const { refused, said } = yield* checked(every)
          expect(refused).toBe(true)
          for (const law of docLawNames) {
            expect(said).toContain(`${law}: ${packageA}/.data/docs/model.json  `)
            expect(said).not.toContain(`${law}: 0 places`)
          }
          expect(said).toContain(`${secondFile}  `)
          expect(said).not.toContain(`${file}  `)
          yield* repo.remove(repo.join(repo.root, packageA, ".data/docs/model.json"))
          const missing = yield* checked(every)
          expect(missing.refused).toBe(true)
          expect(missing.said).toContain(`missing documentation artifact ${packageA}/.data/docs/model.json`)
          expect(missing.said).toContain(`${secondFile}  `)
        })
      ),
    { timeout: 60_000 }
  )

  it.effect(
    "a link is judged over every package's records, and without them the other laws still answer",
    () =>
      inGitTree(
        {
          ...packages,
          [file]: documented("original"),
          [secondFile]: `import type { original } from "../../one/src/Original.ts"

/**
 * A copy of {@link original}.
 *
 * @category constants
 */
export const copy: typeof original = 1
`
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* writeModels
          const whole = yield* checked(every)
          expect(whole.said).toContain("doc-links: 0 places")
          const targets = repo.join(repo.root, packageA, ".data/docs/targets.json")
          yield* repo.write(targets, "[]")
          const broken = yield* checked(every)
          expect(broken.refused).toBe(true)
          expect(broken.said).toContain(`${secondFile}  `)
          expect(broken.said).toContain("{@link original}")
          yield* repo.remove(targets)
          const missing = yield* checked(every)
          expect(missing.refused).toBe(true)
          expect(missing.said).toContain(`doc-links: ${packageA}/.data/docs/targets.json  `)
          expect(missing.said).toContain("doc-blocks: 0 places")
        })
      ),
    { timeout: 60_000 }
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
      R.set(packages, `${packageA}/.data/docs/model.json`, model),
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
        expect(Result.isFailure(result) && CheckFailed.is(result.failure)).toBe(true)
      }),
      packageA
    )
  )

  it.effect(
    "the workspace check names a compiling package that has no model script",
    () =>
      inGitTree(
        {
          ...packages,
          [`${packageB}/package.json`]: json({ name: "two" }),
          [file]: documented("original"),
          [secondFile]: documented("copy")
        },
        Effect.gen(function* () {
          yield* writeModels
          const { refused, said } = yield* checked({ law: O.some("doc-tags"), list: false })
          expect(refused).toBe(true)
          expect(said).toContain("missing docs:model in packages/two")
          expect(said).toContain("doc-tags: 0 places")
        })
      ),
    { timeout: 60_000 }
  )

  it.effect("package extraction names the missing model", () =>
    inTree(
      packages,
      Effect.gen(function* () {
        const result = yield* Effect.result(documentationLaw("doc-blocks")(local))
        expect(Result.isFailure(result) && RepoError.is(result.failure) && result.failure.message).toContain(
          "missing documentation artifact packages/one/.data/docs/model.json"
        )
        // Read from the error: the printed line can hide a path that was shortened against the wrong folder.
        expect(Result.isFailure(result) && RepoError.is(result.failure) && result.failure.path).toBe(
          "./packages/one/.data/docs/model.json"
        )
      }),
      packageA
    )
  )
})

describe("ledger history over tag keys", () => {
  it.effect("a carried forbidden tag keeps its tag kind", () => {
    const old = `${file}#@example`
    const next = `${secondFile}#@author`
    const carried = R.singleton(next, { places: 1, from: [old] })
    const comparison = { path: tags, now: R.singleton(next, 1), files: [file, secondFile], keySeparator: "#@" as const }
    return inTree(
      R.set(manifests, `${packageB}/${tags}`, json(carried)),
      Effect.map(ledgerAgainst(comparison), (found) => {
        expect(found).toContainEqual(expect.stringContaining("same tag"))
      }).pipe(withGit({ shard: tags, before: json(R.singleton(old, 1)) }))
    )
  })

  it.effect("a tag allowance follows a Git rename while keeping its tag kind", () => {
    const old = `${file}#@example`
    const next = `${secondFile}#@example`
    const comparison = { path: tags, now: R.singleton(next, 1), files: [secondFile], keySeparator: "#@" as const }
    return inTree(
      R.set(manifests, `${packageB}/${tags}`, json(R.singleton(next, 1))),
      Effect.map(ledgerAgainst(comparison), (found) => expect(found).toEqual([])).pipe(
        withGit({ shard: tags, before: json(R.singleton(old, 1)), renamed: `R100\0${file}\0${secondFile}\0` })
      )
    )
  })

  it.effect("main is seen holding a shard added after the branch left main", () =>
    inTree(
      manifests,
      Effect.map(ledgerOnMain(blocks), (existing) => expect(existing).toBe(true)).pipe(
        withGit({ shard: blocks, before: "{}", noBaseLedger: true })
      )
    )
  )

  it.effect("reading main refuses an unreadable origin/main even with a readable local main", () =>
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

  it.effect("reading main refuses an unreadable main tree", () =>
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
