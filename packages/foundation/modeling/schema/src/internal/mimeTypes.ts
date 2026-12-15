/**
 * The media types `FileExtension` and `MimeType` are built from, read from the npm `mime-db` package the root catalog
 * pins and grouped as the two modules ask. A group is one top-level type (`application`, `audio`, `image`, `text`,
 * `video`), and `misc` holds every other top-level type. Each group is what `mime-db` gives it plus the same group of
 * `mimeTypes.supplement.ts`, what beep-effect's own MIME data accepted and `mime-db` lacks, so the two schemas refuse
 * nothing upstream accepted and keep everything `mime-db` adds.
 *
 * @packageDocumentation
 */

import * as Struct from "@beep/utils/Struct"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import catalog from "mime-db/db.json" with { type: "json" }

import { extensionSupplement, registeredSupplement } from "./mimeTypes.supplement.ts"

/** What `mime-db` records of one media type, any part of it absent; its source and extensions are what is read. */
type CatalogEntry = {
  readonly source?: string
  readonly charset?: string
  readonly compressible?: boolean
  readonly extensions?: ReadonlyArray<string>
}

/** One media type of an extension table: where it is defined and the file extensions that name it, one at least. */
type TableEntry = {
  readonly source: string
  readonly extensions: A.NonEmptyReadonlyArray<string>
}

/** The media types of `mime-db`, keyed by type, in its own order. */
const entries: Readonly<Record<string, CatalogEntry>> = catalog

/** The top-level types that are a group of their own. */
const named: ReadonlyArray<string> = ["application", "audio", "image", "text", "video"]

/** The group a media type falls in: its top-level type when that is named, else `misc`. */
const groupOf = (mediaType: string): string => {
  const topLevel = pipe(mediaType, Str.split("/"), A.headNonEmpty)
  return A.contains(named, topLevel) ? topLevel : "misc"
}

/** The media types of `from` that name their source and have an extension, each with its source and extensions. */
const toTable = (from: Readonly<Record<string, CatalogEntry>>): Readonly<Record<string, TableEntry>> =>
  R.filterMap(
    from,
    ({ source, extensions }): Result.Result<TableEntry, void> =>
      source !== undefined && extensions !== undefined && A.isReadonlyArrayNonEmpty(extensions)
        ? Result.succeed({ source, extensions })
        : Result.failVoid
  )

/** Every media type whose source `mime-db` names and that has an extension, with its source and extensions. */
const withExtensions = toTable(entries)

/** Every item of `extra` that `known` does not hold, in `extra`'s order: what a merge appends. */
const notIn: {
  (known: ReadonlyArray<string>): (extra: ReadonlyArray<string>) => ReadonlyArray<string>
  (extra: ReadonlyArray<string>, known: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (extra: ReadonlyArray<string>, known: ReadonlyArray<string>): ReadonlyArray<string> => {
  const held = HashSet.fromIterable(known)
  return A.filter(extra, (item) => !HashSet.has(held, item))
})

/** The extension table of one group: `mime-db`'s, with the supplement's media types and extensions merged in. */
const tableOf = (group: string): Readonly<Record<string, TableEntry>> => {
  const fromCatalog = R.filter(withExtensions, (_, mediaType) => groupOf(mediaType) === group)
  const extra = toTable(R.get(extensionSupplement, group).pipe(O.getOrElse(() => R.empty<string, CatalogEntry>())))
  return R.union(fromCatalog, extra, (entry, more) => {
    const added = notIn(more.extensions, entry.extensions)
    return { source: entry.source, extensions: A.appendAll(entry.extensions, added) }
  })
}

/** Every media type whose source is the IANA registry. */
const registered = R.filter(entries, ({ source }) => source === "iana")

/** The supplement's registered media types of one group. */
const registeredSupplementOf = (group: string): ReadonlyArray<string> =>
  R.get(registeredSupplement, group).pipe(O.getOrElse(() => A.empty<string>()))

/** `mime-db`'s registered media types of one group, then the supplement's it lacks. */
const registeredIn = (group: string): A.NonEmptyReadonlyArray<string> => {
  const fromCatalog = R.filter(registered, (_, mediaType) => groupOf(mediaType) === group)
  const members = Struct.keysNonEmpty(fromCatalog)
  const extra = registeredSupplementOf(group)
  const added = notIn(extra, members)
  return A.appendAll(members, added)
}

/** `mime-db`'s registered media types, in its order. */
const registeredFromCatalog = Struct.keysNonEmpty(registered)

/** The groups, in the order their supplements join the whole registry. */
const groups: ReadonlyArray<string> = ["application", "audio", "image", "misc", "text", "video"]

/** The supplement's registered media types of every group, in the order of `groups`. */
const registeredSupplementAll = A.flatMap(groups, registeredSupplementOf)

/** The supplement's registered media types `mime-db` does not list as IANA's. */
const registeredAdded = notIn(registeredSupplementAll, registeredFromCatalog)

/**
 * The `application/*` media types that name their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const application = tableOf("application")

/**
 * The `audio/*` media types that name their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const audio = tableOf("audio")

/**
 * The `image/*` media types that name their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const image = tableOf("image")

/**
 * The media types of every other top-level type (`chemical`, `font`, `message`, `model`, `x-conference`) that name
 * their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const misc = tableOf("misc")

/**
 * The `text/*` media types that name their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const text = tableOf("text")

/**
 * The `video/*` media types that name their source and an extension, each with both, the supplement's merged in.
 *
 * @category constants
 */
export const video = tableOf("video")

/**
 * Every registered media type: those `mime-db` gives the IANA registry as their source, then the supplement's.
 *
 * @category constants
 */
export const OfficialMimeTypeDataTypeValues: A.NonEmptyReadonlyArray<string> = A.appendAll(
  registeredFromCatalog,
  registeredAdded
)

/**
 * The registered `application/*` media types: `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const ApplicationMimeTypeValues = registeredIn("application")

/**
 * The registered `audio/*` media types: `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const AudioMimeTypeValues = registeredIn("audio")

/**
 * The registered `image/*` media types: `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const ImageMimeTypeValues = registeredIn("image")

/**
 * The registered media types of every other top-level type (`font`, `message`, `model`, `multipart` and the rest):
 * `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const MiscMimeTypeValues = registeredIn("misc")

/**
 * The registered `text/*` media types: `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const TextMimeTypeValues = registeredIn("text")

/**
 * The registered `video/*` media types: `mime-db`'s, then the supplement's.
 *
 * @category constants
 */
export const VideoMimeTypeValues = registeredIn("video")
