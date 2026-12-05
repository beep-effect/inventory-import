/**
 * The imports law's repairs of one text, in process: every Effect import made whole from its module's own path under
 * its one name, then every path and React import written as `docs/standards/imports.md` asks. They are the repairs
 * `bun run beep laws imports --write` makes, on a text given, with nothing written. The one thing not to break: a file
 * the law does not read comes back unchanged, and a repair that cannot be made whole leaves the text as it was.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { importsMayRead, importsReading, importsRepaired } from "../Laws/EffectImports.check.ts"
import { ImportsRepaired } from "./Fix.schema.ts"

/**
 * What the edit hook asks of the imports law's repairs.
 *
 * @category services
 */
export interface ImportRepairsShape {
  /**
   * The repairs of `input.source`, the Effect imports first and the paths after, with the repairs that changed it.
   * `input.file` is read as `SafeFixes` reads it: from the folder the command was started in, or absolute. A file the
   * law does not read (outside its folders, vendored, of another ending) comes back unchanged. It fails only when the
   * checkout cannot be read: its installed packages, its workspaces or its files.
   */
  readonly repairFile: (input: {
    readonly file: string
    readonly source: string
  }) => Effect.Effect<ImportsRepaired, RepoError>
}

/**
 * The members of `ImportRepairs` over the checkout the repository is in: what the law reads of it read once, at the
 * first file it could read, so a call for a file it never reads (a document, a file outside its folders) reads nothing.
 */
const importRepairsOf = Effect.fn("ImportRepairs.importRepairsOf")(function* (): Effect.fn.Return<
  ImportRepairsShape,
  never,
  Repo
> {
  const repo = yield* Repo
  const reading = yield* Effect.cached(importsReading().pipe(Effect.provideService(Repo, repo)))
  const repairFile: ImportRepairsShape["repairFile"] = Effect.fnUntraced(function* (given: {
    readonly file: string
    readonly source: string
  }): Effect.fn.Return<ImportsRepaired, RepoError> {
    const file = repo.relative(repo.resolve(repo.cwd, given.file), repo.root)
    if (!importsMayRead(file)) return ImportsRepaired.make({ text: given.source, repaired: [] })
    const read = yield* reading
    return importsRepaired(read)({ file, source: given.source })
  })
  return { repairFile }
})

/**
 * The imports law's repairs of one text.
 *
 * @category services
 */
export class ImportRepairs extends Context.Service<ImportRepairs, ImportRepairsShape>()($I.id("ImportRepairs")) {
  /**
   * The repairs over the checkout the repository is in, as `bun run beep laws imports --write` makes them.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ImportRepairs, never, Repo> = importRepairsOf().pipe(
    Effect.map(ImportRepairs.of),
    Layer.effect(ImportRepairs)
  )

  /**
   * Repairs nothing: every text comes back as it was given. For a test of the edit hook that is not about imports.
   *
   * @category layers
   */
  static readonly layerNone: Layer.Layer<ImportRepairs> = Layer.sync(ImportRepairs, () => {
    const repairFile: ImportRepairsShape["repairFile"] = (given) =>
      Effect.succeed(ImportsRepaired.make({ text: given.source, repaired: [] }))
    return ImportRepairs.of({ repairFile })
  })
}
