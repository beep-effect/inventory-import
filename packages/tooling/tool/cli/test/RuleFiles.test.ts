/**
 * The rule files: of the CLI, only the modules that decide which jobs a change runs
 * are on the always-run list, and the list is held true by their imports. Every module a rule file imports inside the
 * CLI is a rule file too, or is named below with the reason it decides nothing; a new import fails here until it is
 * one or the other.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { alwaysRunMatch, ruleFiles } from "../src/commands/Check/CheckProfile.schema.ts"
import { readImports } from "../src/commands/Laws/internal/importsCode.ts"

const cli = "packages/tooling/tool/cli/src/"

/**
 * The modules a rule file imports that decide nothing, each with its reason. A path here is from the CLI's `src/`.
 */
const decidesNothing: ReadonlyArray<readonly [string, string]> = A.map(
  [
    ["Cli.errors.ts", "the error a failed read carries; a read that fails runs every job"],
    ["internal/identity.ts", "the identifiers schemas are annotated with"],
    ["Tool.schema.ts", "the shape of a tool's run, with no tool named in it"],
    ["Door.data.ts", "the examples of a command's help"],
    ["Report.schema.ts", "how the model-inputs law prints its findings, not the glob match the profile uses"],
    ["Specifier.schema.ts", "the model-inputs law's reading of a test's imports, not the glob match"],
    ["commands/Mutants/Mutants.schema.ts", "the model-inputs law's reading of mutants.json, not the glob match"],
    ["commands/Laws/Encoded.check.ts", "the model-inputs law's list of encoded tests, not the glob match"],
    ["commands/Laws/internal/importsCode.ts", "the model-inputs law's reading of imports, not the glob match"],
    ["internal/reportFormatting.ts", "the words the model-inputs law prints its counts in, not the glob match"],
    ["commands/Ci/CiGitHub.service.ts", "mirrors advisory plan marks as pull request labels; decides no job"]
  ] as const,
  ([path, why]) => [`${cli}${path}`, why] as const
)

/**
 * The commands that answer a workflow: rule files whose own imports are not followed, since they route a command to
 * the rules and hold every other command of their group beside it.
 */
const routers: ReadonlyArray<string> = [`${cli}commands/Check/Check.command.ts`]

/** The rule files no other one imports: the two commands the workflows and the hooks ask by name. */
const entries: ReadonlyArray<string> = [`${cli}commands/Check/Check.command.ts`, `${cli}commands/Ci/CiPlan.command.ts`]

/** A relative specifier resolved against the file that writes it, from the repository's root. */
const resolved = (file: string) => (specifier: string) => {
  const folders = A.dropRight(Str.split("/")(file), 1)
  return A.join(
    A.reduce(Str.split("/")(specifier), folders, (path, part) =>
      part === "." ? path : part === ".." ? A.dropRight(path, 1) : A.append(path, part)
    ),
    "/"
  )
}

/** What some files of the CLI import from beside them, from the repository's root. */
const importedBy = Effect.fnUntraced(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const each = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) =>
        A.map(A.filter(readImports({ file, source }), Str.startsWith(".")), resolved(file))
      ),
    { concurrency: 1 }
  )
  return A.flatten(each)
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

describe("the rule files", () => {
  layer(here)("on this repository", (it) => {
    it.effect(
      "each is on the always-run list by its own path, and exists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        for (const file of ruleFiles) {
          expect(
            O.map(alwaysRunMatch(file), (entry) => entry.kind),
            file
          ).toEqual(O.some("Rules"))
          const found = yield* repo.exists(repo.join(repo.root, file))
          expect(found, file).toBe(true)
        }
      })
    )
    it.effect(
      "import, inside the CLI, only rule files or modules named as deciding nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        const exempt = A.map(decidesNothing, ([path]) => path)
        const followed = A.filter(ruleFiles, (file) => !A.contains(routers, file))
        const unlisted = yield* Effect.forEach(
          followed,
          Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
            const source = yield* repo.text(repo.join(repo.root, file))
            const inside = A.filter(
              A.map(
                A.filter(readImports({ file, source }), (specifier) => Str.startsWith(".")(specifier)),
                resolved(file)
              ),
              (path) => Str.startsWith(cli)(path)
            )
            return A.map(
              A.filter(inside, (path) => !A.contains(ruleFiles, path) && !A.contains(exempt, path)),
              (path) => `${file} imports ${path}`
            )
          }),
          { concurrency: 1 }
        )
        expect(A.flatten(unlisted)).toEqual([])
      })
    )
    it.effect(
      "and each module named as deciding nothing is still imported by one, so the list of them never goes stale",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const imported = yield* importedBy(A.filter(ruleFiles, (file) => !A.contains(routers, file)))
        for (const [path] of decidesNothing) expect(A.contains(imported, path), path).toBe(true)
      })
    )
    it.effect(
      "and each rule file is imported by another, or asked by name, so one that stopped deciding leaves the list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const imported = yield* importedBy(ruleFiles)
        expect(A.filter(ruleFiles, (file) => !A.contains(imported, file))).toEqual(entries)
      })
    )
  })
  describe("a file of the check commands that is no rule", () => {
    for (const path of [
      `${cli}commands/Check/CheckRunner.task.ts`,
      `${cli}commands/Check/CheckReplay.schema.ts`,
      `${cli}commands/Check/HostBudget.service.ts`
    ])
      it.effect(`is not on the list: ${path}`, () => Effect.sync(() => expect(alwaysRunMatch(path)).toEqual(O.none())))
  })
})
