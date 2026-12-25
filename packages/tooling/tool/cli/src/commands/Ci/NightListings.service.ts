/**
 * The listing one night's relevance steps share, kept in the cache folder the steps restore and save: the first step
 * lists the window and keeps it, and the steps after it read it in place of listing again.
 *
 * **Details**
 *
 * One file for each repository, `night.json` in the folder `beep/ci-relevance/<owner>/<name>` under the cache home,
 * holding the night and the window it is for. It is given only to a read that asks for that same night and window, and a new listing is
 * written over it, so the listings of past nights do not pile up. Where there is no cache home nothing is kept.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"

import { $I } from "../../internal/identity.ts"
import { cacheFolderOf } from "./CensusCache.service.ts"
import { NightAsk, NightListing } from "./NightListing.schema.ts"

/**
 * The listing one night's relevance steps share.
 *
 * @category services
 */
export interface NightListingsShape {
  /** The listing kept for a night and window; none when another's is kept, or the file cannot be read or decoded. */
  readonly kept: (ask: NightAsk) => Effect.Effect<O.Option<NightListing>>
  /** Keeps a listing in place of the one before it. One that cannot be written is said on standard error. */
  readonly keep: (listing: NightListing) => Effect.Effect<void>
}

/**
 * The listing one night's relevance steps share.
 *
 * @category services
 */
export class NightListings extends Context.Service<NightListings, NightListingsShape>()($I.id("NightListings")) {}

/**
 * The listing on disk, under the cache home.
 *
 * @category layers
 */
export const NightListingsLive: Layer.Layer<NightListings, never, FileSystem.FileSystem | Path.Path> = Layer.effect(
  NightListings,
  Effect.gen(function* () {
    const folder = yield* cacheFolderOf("ci-relevance")
    const fileOf = (repository: string) => folder.fileOf({ repository, name: "night.json" })

    const kept: NightListingsShape["kept"] = (ask: NightAsk) =>
      folder
        .read({ file: fileOf(ask.repository), decode: NightListing.FromJson.decodeEffect })
        .pipe(Effect.map(O.filter((night: NightListing) => NightAsk.equivalence(night.ask, ask))))

    const keep: NightListingsShape["keep"] = Effect.fn("NightListings.keep")(function* (
      listing: NightListing
    ): Effect.fn.Return<void> {
      const file = fileOf(listing.ask.repository)
      if (O.isNone(file)) return
      yield* NightListing.FromJson.encodeEffect(listing).pipe(
        Effect.flatMap((text) => folder.write({ file: file.value, text })),
        Effect.catch((cause) =>
          Console.error(`The night's listing was read but not kept in ${file.value}: ${cause.message}`)
        )
      )
    })

    return NightListings.of({ kept, keep })
  })
)
