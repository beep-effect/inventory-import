/**
 * The digest that names a version of the edit hook. The one thing not to break: it covers every source file the hook
 * loads, so two calls with one digest ran the same code.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { parseSync } from "oxc-parser"

import { RepoError } from "../src/Cli.errors.ts"
import type { RepoShape } from "../src/Repo.service.ts"
import { Repo } from "../src/Repo.service.ts"
import { hookDigest, hookSources, loadedBy } from "../src/commands/Hook/HookDigest.task.ts"

const cli = "packages/tooling/tool/cli/src"
const hookFolder = `${import.meta.dirname}/../src/commands/Hook`
const safeFixes = "/commands/Fix/SafeFixes.service.ts"

/** This checkout, with the read of one file changed. */
const reading = (input: { readonly file: string; readonly as: (text: string) => Effect.Effect<string, RepoError> }) =>
  Repo.use((repo) =>
    Effect.succeed(
      Struct.assign(repo, {
        text: ((path) =>
          Str.endsWith(input.file)(path)
            ? Effect.flatMap(repo.text(path), input.as)
            : repo.text(path)) satisfies RepoShape["text"]
      })
    )
  )

/** The modules of this repository the parser says a file loads while it runs, in no order. */
const parsed = (source: string): ReadonlyArray<string> => {
  const { module } = parseSync("a.ts", source)
  const imported = A.filter(
    module.staticImports,
    ({ entries }) => !A.isReadonlyArrayNonEmpty(entries) || A.some(entries, ({ isType }) => !isType)
  )
  const exported = A.flatMap(module.staticExports, ({ entries }) => A.filter(entries, ({ isType }) => !isType))
  const all = A.flatten([
    A.map(imported, ({ moduleRequest }) => moduleRequest.value),
    A.map(A.getSomes(A.map(exported, ({ moduleRequest }) => O.fromNullOr(moduleRequest))), ({ value }) => value),
    A.map(module.dynamicImports, ({ moduleRequest }) =>
      Str.replaceAll(Str.slice(source, moduleRequest.start, moduleRequest.end), '"', "")
    )
  ])
  return A.filter(all, (path) => Str.startsWith(".")(path) || Str.startsWith("@beep/")(path))
}

const distinct = (paths: ReadonlyArray<string>): ReadonlyArray<string> => A.sort(A.dedupe(paths), Order.String)

layer(
  Repo.layer({ cwd: hookFolder }).pipe(
    Layer.provideMerge(Digest.layerWebCrypto),
    Layer.provideMerge(NodeServices.layer)
  )
)("the digest of the edit hook", (it) => {
  it.effect(
    "changes with the code of the fixes, and is the same for the same code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const first = yield* hookDigest()
      const again = yield* hookDigest()
      const repo = yield* reading({ file: safeFixes, as: (text) => Effect.succeed(`${text}\n// one more line`) })
      const changed = yield* hookDigest().pipe(Effect.provideService(Repo, repo))
      expect(again).toBe(first)
      expect(changed).not.toBe(first)
    })
  )

  it.effect(
    "is the same for the same code in a checkout whose installed packages lie elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const here = yield* hookDigest()
      const repo = yield* Repo
      const elsewhere = Struct.assign(repo, { root: repo.join(repo.root, "linked") })
      const sources = yield* hookSources().pipe(Effect.provideService(Repo, elsewhere))
      const there = yield* hookDigest().pipe(Effect.provideService(Repo, elsewhere))
      expect(A.every(sources, ([file]) => Str.startsWith("../")(file))).toBe(true)
      expect(there).toBe(here)
    })
  )

  it.effect(
    "covers the fixes, the laws, the type server and the workspace's own packages",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const sources = yield* hookSources()
      expect(A.map(sources, ([file]) => file)).toEqual(
        expect.arrayContaining([
          `${cli}/commands/Check/TypeServer.command.ts`,
          `${cli}/commands/Fix/SafeFixes.data.ts`,
          `${cli}${safeFixes}`,
          `${cli}/commands/Hook/EditOnce.task.ts`,
          `${cli}/commands/Laws/Unions.check.ts`,
          expect.stringMatching(/\/LiteralKit[^/]*\.ts$/)
        ])
      )
    })
  )

  it.effect(
    "follows exactly the modules the parser finds in each of its files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const sources = yield* hookSources()
      const found = A.map(sources, ([file, source]) => [file, distinct(loadedBy(source))])
      expect(found).toEqual(A.map(sources, ([file, source]) => [file, distinct(parsed(source))]))
    })
  )

  it.effect(
    "is not given when a file of the hook cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const gone = RepoError.make({ path: safeFixes, message: "gone" })
      const repo = yield* reading({ file: safeFixes, as: () => Effect.fail(gone) })
      const said = yield* hookDigest().pipe(Effect.provideService(Repo, repo), Effect.result)
      assertFailure(said, gone)
    })
  )
})
