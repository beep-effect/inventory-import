/**
 * What a `laws` command loads before it runs its law. The one thing not to break: the TypeScript compiler is loaded by
 * the law that needs it, never by the start of every `laws` command. The start-up budget measures the same start in
 * processor time, which a slow runner stretches and a fast one hides; this reads the imports, the same on every machine.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { parseSync } from "oxc-parser"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { loadedAtOnce } from "./support/moduleLoads.ts"

const lawsCommand = "commands/Laws/Laws.command.ts"
const compilers = ["ts-morph", "typescript"]

/** A file of the CLI and the modules it loads as soon as it is loaded itself. */
type Loaded = { readonly file: string; readonly modules: ReadonlyArray<string> }

/** Every file loaded at once from the ones asked for, each read one time. */
const closure = Effect.fnUntraced(function* (input: {
  readonly asked: ReadonlyArray<string>
  readonly read: ReadonlyArray<Loaded>
}): Effect.fn.Return<ReadonlyArray<Loaded>, RepoError, Repo> {
  const { asked, read } = input
  if (!A.isReadonlyArrayNonEmpty(asked)) return read
  const repo = yield* Repo
  const found = yield* Effect.forEach(
    asked,
    (file) =>
      Effect.map(repo.text(file), (text): Loaded => ({ file, modules: loadedAtOnce(parseSync("a.ts", text).module) })),
    { concurrency: 8 }
  )
  const all = A.appendAll(read, found)
  const next = A.flatMap(found, ({ file, modules }) =>
    A.map(A.filter(modules, Str.startsWith(".")), (path) => repo.join(file, "..", path))
  )
  const known = A.map(all, ({ file }) => file)
  return yield* closure({
    asked: A.filter(A.dedupe(next), (file) => !A.contains(known, file)),
    read: all
  })
})

layer(Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer)))(
  "the start of a laws command",
  (it) => {
    it.effect(
      "loads no TypeScript compiler: a law that needs one imports it when it runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        const loaded = yield* closure({ asked: [repo.join(import.meta.dirname, "../src", lawsCommand)], read: [] })
        const files = A.map(loaded, ({ file }) => file)
        expect(A.some(files, Str.endsWith("/Laws/Unions.check.ts"))).toBe(true)
        const compiled = A.filter(loaded, ({ modules }) => A.some(modules, (name) => A.contains(compilers, name)))
        expect(A.map(compiled, ({ file }) => file)).toEqual([])
      })
    )
  }
)
