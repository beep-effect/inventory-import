/**
 * Instance IRIs: the IRI a content id prints as, and its parser.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IRI } from "@beep/iri/Iri"
import { ContentHash } from "@beep/schema/ContentHash"

import { mint, namespace } from "./Registry.ts"

const instancePrefix = `${namespace("instance").iri}sha256-`

const instanceSegment = (hash: ContentHash): string => Str.replace("sha256:", "sha256-")(hash)

const decodeContentHash = S.decodeUnknownOption(ContentHash)

/**
 * The instance IRI a content id prints as:
 * `https://beep-effect.com/ns/instance/sha256-<hex>`.
 *
 * **Details**
 *
 * Annotation, occurrence, run-entity, activity and capture ids all print this
 * way; their domain tags keep the hashes of different brands apart.
 *
 * **Example** (Print an id)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { instanceIri } from "@beep/rdf/InstanceIri"
 * import { ContentHash } from "@beep/schema/ContentHash"
 *
 * const hex = Str.repeat(64)("a")
 * instanceIri(ContentHash.make(`sha256:${hex}`)) ===
 *   `https://beep-effect.com/ns/instance/sha256-${hex}` // => true
 * ```
 *
 * @category converting
 */
export const instanceIri = (hash: ContentHash): IRI => IRI.make(mint("instance", [instanceSegment(hash)]))

/**
 * The content id an instance IRI prints, or none for any other IRI.
 *
 * **Example** (Parse an instance IRI)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 * import { IRI } from "@beep/iri/Iri"
 * import { instanceHash, instanceIri } from "@beep/rdf/InstanceIri"
 * import { ContentHash } from "@beep/schema/ContentHash"
 *
 * const hash = ContentHash.make(`sha256:${Str.repeat(64)("a")}`)
 * O.contains(instanceHash(instanceIri(hash)), hash) // => true
 * O.isNone(instanceHash(IRI.make("https://example.org/activity/1"))) // => true
 * ```
 *
 * @category converting
 */
export const instanceHash = (value: IRI): O.Option<ContentHash> =>
  O.some(value).pipe(
    O.filter(Str.startsWith(instancePrefix)),
    O.flatMap((instance) => decodeContentHash(`sha256:${Str.slice(instancePrefix.length)(instance)}`))
  )
