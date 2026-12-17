/**
 * The files of beep-effect's kit that `bun run beep vendor check` holds byte for byte to beep-effect: each `files` entry of
 * a `vendor.json` under the foundation packages. A file of `local`, written here and hashed by nothing, is not one of
 * them, and a law reads it like any other. This reads only the names a manifest lists; that each file is the one its
 * hash says is `vendor:check`'s to hold, and it fails on any file that differs, so a manifest cannot leave out a file
 * it does not hold byte for byte.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { readEntries } from "../../../Text.schema.ts"

/** The part of a `vendor.json` this reads: each hashed file's path, from the package's folder. */
const Manifest = S.fromJsonString(S.Struct({ files: S.Array(S.Struct({ path: S.String, sha256: S.String })) })).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The paths, from the root, of every file a kit manifest holds by its hash.
 *
 * @category programs
 */
export const hashedKitFiles = Effect.fn("kit.hashedKitFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", ["ls-files", "-z", "--", ":(glob)packages/foundation/**/vendor.json"])
  const entries = yield* readEntries(listed.stdout)
  const manifests = A.filter(entries, Str.endsWith("/vendor.json"))
  const each = yield* Effect.forEach(
    manifests,
    (manifest) =>
      Effect.map(repo.text(repo.join(repo.root, manifest)), (text) => {
        const folder = Str.slice(0, manifest.length - "vendor.json".length)(manifest)
        return O.match(Manifest.decodeOption(text), {
          onNone: () => A.empty<string>(),
          onSome: (read) => A.map(read.files, (file) => `${folder}${file.path}`)
        })
      }),
    { concurrency: 1 }
  )
  return A.flatten(each)
})
