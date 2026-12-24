/**
 * A change of documents alone runs `laws-root` and no other part of the root laws, so a law that reads a document has
 * to be held there: under another part it would never see the document it is for.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { decodeJsonc, readEntries } from "../src/Text.schema.ts"
import { lawPackage, lawPackageDir } from "../src/Turbo.schema.ts"
import { rootLaws } from "../src/commands/Check/CheckLaws.command.ts"
import { isDocument } from "../src/commands/Check/CheckProfile.schema.ts"
import { PartitionReach } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { lawsHeldBy } from "../src/commands/Check/CiPlan.rules.ts"
import { globFits } from "../src/commands/Laws/ModelInputs.check.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** A turbo.json, as far as the inputs its tasks name. */
class TurboFile extends S.Opaque<TurboFile, { readonly brand: unique symbol }>()(
  S.Struct({
    tasks: S.Record(
      S.String,
      S.Struct({
        // literal-case: Turbo reads the input hashing mode as "jit" in turbo.json.
        inputs: S.Array(S.Union([S.String, S.Struct({ mode: S.Literal("jit"), globs: S.Array(S.String) })])).pipe(
          S.OptionFromOptionalKey
        )
      })
    )
  })
) {}

const fromRoot = "$TURBO_ROOT$/"

/** Whether a task's written inputs take a file, named from the repository's root. */
const readsFile = (inputs: ReadonlyArray<string>) => {
  const globsAfter = (lead: string) =>
    A.map(
      A.flatMap(inputs, (input) => (Str.startsWith(lead)(input) ? [Str.slice(lead.length)(input)] : [])),
      globFits
    )
  const taken = globsAfter(fromRoot)
  const left = globsAfter(`!${fromRoot}`)
  return (file: string) => A.some(taken, (fits) => fits(file)) && !A.some(left, (fits) => fits(file))
}

layer(here)("on this repository", (it) => {
  it.effect(
    "holds every law that reads a document in a part a change of documents alone runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TurboFile, RepoError, Repo> {
        const text = yield* repo.text(repo.join(repo.root, file))
        return yield* decodeJsonc(TurboFile)(file, text)
      })
      const own = yield* read(`${lawPackageDir}/turbo.json`)
      const root = yield* read("turbo.json")
      const listed = yield* repo.run("git", ["ls-files", "-z"])
      const entries = yield* readEntries(listed.stdout)
      const documents = A.filter(entries, isDocument)
      const laws = yield* rootLaws()
      const reading = A.filter(laws, (law) => {
        const task = Str.startsWith(`${lawPackage}#`)(law)
          ? R.get(own.tasks, Str.slice(lawPackage.length + 1)(law))
          : R.get(root.tasks, law)
        const inputs = A.flatMap(
          task.pipe(
            O.flatMap((one) => one.inputs),
            O.getOrElse(A.empty)
          ),
          (input) => (S.is(S.String)(input) ? [input] : input.globs)
        )
        return A.some(documents, readsFile(inputs))
      })
      // The imports law reads the code in the pages of `docs/`, and the format law every document there is.
      expect(reading).toEqual(expect.arrayContaining([`${lawPackage}#imports:check`, `${lawPackage}#format:check`]))
      const everyChange = A.filter(partitions, ({ reach }) => PartitionReach.guards.Every(reach))
      const always = A.flatMap(everyChange, (partition) => lawsHeldBy({ table: partitions, laws, partition }))
      expect(A.filter(reading, (law) => !A.contains(always, law))).toEqual([])
    })
  )
})
