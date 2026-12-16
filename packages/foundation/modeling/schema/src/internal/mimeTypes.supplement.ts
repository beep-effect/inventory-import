/**
 * What beep-effect's MIME data accepted and the npm `mime-db` package (1.54.0, the root catalog's) lacks, so that
 * `FileExtension` and `MimeType` refuse nothing upstream accepted. Upstream's extension tables are an older `mime-db`
 * with hand-added extensions, and its media types are the IANA registry itself, newer than `mime-db` and with its
 * obsolete and deprecated entries spelled as the registry spells them. Each group here is merged into the same group
 * read from `mime-db`, which keeps what `mime-db` adds. A newer `mime-db` that holds an entry makes it redundant here,
 * never wrong.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import supplement from "./mimeTypes.supplement.json" with { type: "json" }

/** One media type's supplement: where upstream says it is defined, and the extensions `mime-db` does not give it. */
type SupplementEntry = {
  readonly source: string
  readonly extensions: ReadonlyArray<string>
}

/**
 * Per group, the media types whose extensions upstream accepted and `mime-db` lacks in that group, each with those
 * extensions as upstream spelled them. The data is JSON beside this module: file extensions such as `es` are not
 * language tags.
 *
 * @category constants
 */
export const extensionSupplement: R.ReadonlyRecord<string, R.ReadonlyRecord<string, SupplementEntry>> =
  supplement.extensions

/**
 * Per group, the registered media types upstream accepted that `mime-db` does not list as IANA's, spelled as the
 * registry spells them.
 *
 * @category constants
 */
export const registeredSupplement: R.ReadonlyRecord<string, ReadonlyArray<string>> = supplement.registered
