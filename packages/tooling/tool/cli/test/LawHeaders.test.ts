/**
 * The header of every law (`*.check.ts`) says the rule and its reason, and carries no provenance: no person's name,
 * no date, no goal, no step and no pull request number (`docs/standards/documentation.md`, DOC-14). Who decided and
 * when live in the decision files and in git. The provenance law reads every comment once it is built; this holds the
 * laws' own headers until then.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"

const here = new URL("../../../../../", import.meta.url).pathname

// A name, a date, a goal or an exploration's packet, a step, and a pull request number.
const provenance = /Benjamin|\b20\d\d-\d\d-\d\d\b|goals\/[a-z]|explorations\/[a-z]|\b[Ss]teps? \d|#\d{2,}/

/** The lines of a file's opening doc block, or none when the file opens with anything else. */
const headerOf = (text: string): ReadonlyArray<string> => {
  const lines = Str.split("\n")(text)
  return O.match(A.head(lines), {
    onNone: () => [],
    onSome: (first) => (first === "/**" ? A.takeWhile(lines, (line) => Str.trim(line) !== "*/") : [])
  })
}

const real = Repo.layer({ cwd: here }).pipe(
  Layer.provide(Digest.layerWebCrypto),
  Layer.provideMerge(NodeServices.layer)
)

layer(real)("law headers", (it) => {
  it.effect(
    "no law's header carries a name, a date, a goal, a step or a pull request number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const commands = repo.join(repo.root, "packages/tooling/tool/cli/src/commands")
      const files = yield* repo.files(commands)
      const laws = A.filter(files, (path) => Str.endsWith(".check.ts")(path))
      const found = yield* Effect.forEach(
        laws,
        (path) =>
          Effect.map(repo.text(repo.resolve(commands, path)), (text) =>
            A.map(
              A.filter(headerOf(text), (line) => provenance.test(line)),
              (line) => `${repo.relative(repo.root)(repo.resolve(commands, path))}: ${Str.trim(line)}`
            )
          ),
        { concurrency: 1 }
      )
      expect(A.isArrayNonEmpty(laws)).toBe(true)
      expect(A.flatten(found)).toEqual([])
    })
  )
})
