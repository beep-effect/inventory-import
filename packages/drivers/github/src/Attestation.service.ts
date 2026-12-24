/**
 * Artifact attestations through GitHub's REST API.
 *
 * **Details**
 *
 * Uploads a signed attestation bundle to a repository and lists what is attested about a subject digest. Requests pin
 * the `2026-03-10` API version and decode responses with schemas owned by this module.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import { GitHubErrorKind } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * The api-version this surface pins.
 *
 * **Details**
 *
 * The legacy shape, which inlines the whole bundle in the listing, is deprecated with a stated sunset. Pinning the
 * version means the response is on a contract the generated types do not describe, which is why this module is the
 * one that uses `requestDecoded` with owned schemas rather than the route table.
 */
const API_VERSION = "2026-03-10"

/**
 * A stored attestation.
 *
 * **Example** (Read a stored attestation URL)
 *
 * ```ts
 * import { AttestationRecord } from "@beep/github/Attestation"
 *
 * AttestationRecord.make({ id: 42, url: "https://github.com/example/project/attestations/42" }).id // => 42
 * ```
 *
 * @see {@link AttestationRecord.Encoded} for the `id` and `url` fields
 * @category models
 */
export class AttestationRecord extends S.Opaque<AttestationRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    /** GitHub's id for it, when the response carried one. */
    id: S.optionalKey(S.Int).pipe(S.annotateKey({ description: "GitHub's id for it, when the response carried one." })),
    /** Where a human can look at it. */
    url: S.String.pipe(S.annotateKey({ description: "Where a human can look at it." }))
  }).pipe($I.annotate("AttestationRecord", { description: "A stored attestation." }))
) {}

export declare namespace AttestationRecord {
  /**
   * {@link AttestationRecord} as it is encoded.
   *
   * @see {@link AttestationRecord} for the schema that checks the `id` and `url` fields
   * @category models
   */
  export interface Encoded {
    readonly id?: number
    readonly url: string
  }
}

/**
 * One entry from an attestation listing.
 *
 * **Example** (Read a listed predicate type)
 *
 * ```ts
 * import { AttestationListEntry } from "@beep/github/Attestation"
 *
 * const entry = AttestationListEntry.make({
 *   url: "https://example.com/bundle",
 *   predicateType: "https://slsa.dev/provenance/v1"
 * })
 * entry.predicateType // => "https://slsa.dev/provenance/v1"
 * ```
 *
 * @see {@link AttestationListEntry.Encoded} for the `url` and `predicateType` fields
 * @category models
 */
export class AttestationListEntry extends S.Opaque<AttestationListEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Where the bundle lives. */
    url: S.String.pipe(S.annotateKey({ description: "Where the bundle lives." })),
    /** The in-toto predicate type, when the listing reported one. */
    predicateType: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The in-toto predicate type, when the listing reported one." })
    )
  }).pipe($I.annotate("AttestationListEntry", { description: "One entry from an attestation listing." }))
) {}

export declare namespace AttestationListEntry {
  /**
   * {@link AttestationListEntry} as it is encoded.
   *
   * @see {@link AttestationListEntry} for the schema that checks the `url` and `predicateType` fields
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly predicateType?: string
  }
}

/**
 * How an attestation listing is narrowed.
 *
 * **Details**
 *
 * An empty value lists every predicate type; `predicateType` keeps only the attestations of that in-toto predicate.
 *
 * **Example** (List only provenance attestations)
 *
 * ```ts
 * import { AttestationListOptions } from "@beep/github/Attestation"
 *
 * AttestationListOptions.make({ predicateType: "provenance" }).predicateType // => "provenance"
 * ```
 *
 * @see {@link AttestationListOptions.Encoded} for the `predicateType` field
 * @category models
 */
export class AttestationListOptions extends S.Opaque<AttestationListOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The in-toto predicate type to keep, when only one is wanted. */
    predicateType: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The in-toto predicate type to keep, when only one is wanted." })
    )
  }).pipe($I.annotate("AttestationListOptions", { description: "How an attestation listing is narrowed." }))
) {}

export declare namespace AttestationListOptions {
  /**
   * {@link AttestationListOptions} as it is encoded.
   *
   * @see {@link AttestationListOptions} for the schema that checks the `predicateType` field
   * @category models
   */
  export interface Encoded {
    readonly predicateType?: string
  }
}

class AttestationUploadResponse extends S.Opaque<AttestationUploadResponse, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.optionalKey(S.Int) }).pipe(
    $I.annotate("AttestationUploadResponse", { description: "What GitHub answers to an attestation upload." })
  )
) {}

class AttestationListResponse extends S.Opaque<AttestationListResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    attestations: S.Struct({
      id: S.optionalKey(S.Int),
      bundle_url: S.optionalKey(S.String),
      predicate_type: S.optionalKey(S.String)
    }).pipe(S.Array, S.optionalKey)
  }).pipe($I.annotate("AttestationListResponse", { description: "What GitHub answers to an attestation listing." }))
) {}

/**
 * The attestation REST surface.
 *
 * **Details**
 *
 * Upload and listing only. Building a statement belongs to an SBOM package, and signing it into a bundle to a
 * Sigstore signer; assembling those into a pipeline belongs to the consumer.
 *
 * @category services
 */
export interface AttestationShape {
  /**
   * Everything attested about a subject digest.
   *
   * **Details**
   *
   * **404 and 422 both mean "none"**, not "broken": GitHub answers a digest it has never seen either way depending
   * on the path, and a caller asking "is this attested?" wants an empty list for both.
   */
  readonly listForSubject: {
    /**
     * Data-last: the options first, then the subject digest.
     *
     * **Example** (List a digest given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { AttestationShape } from "@beep/github/Attestation"
     * import { Attestation } from "@beep/github/Attestation"
     *
     * const program = Effect.gen(function* () {
     *   const service: AttestationShape = yield* Attestation
     *   return yield* service.listForSubject({ predicateType: "provenance" })("abc123")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: AttestationListOptions.Encoded
    ): (self: string) => Effect.Effect<ReadonlyArray<AttestationListEntry>, GitHubError, Repo>
    /**
     * Data-first: the subject digest and the options in one call.
     *
     * **Example** (List what is attested about a digest)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { AttestationShape } from "@beep/github/Attestation"
     * import { Attestation } from "@beep/github/Attestation"
     *
     * const program = Effect.gen(function* () {
     *   const service: AttestationShape = yield* Attestation
     *   return yield* service.listForSubject("abc123", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: AttestationListOptions.Encoded
    ): Effect.Effect<ReadonlyArray<AttestationListEntry>, GitHubError, Repo>
  }
  /** Store a signed bundle against the repository. */
  readonly upload: (bundle: unknown) => Effect.Effect<AttestationRecord, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "Attestation" }))

const attestedNothing = (error: GitHubError): boolean =>
  GitHubErrorKind.is.NotFound(error.kind) || (error.status === 422 && GitHubErrorKind.is.Rejected(error.kind))

/**
 * One listed attestation and the repository it was listed for.
 */
interface ListedAttestation {
  readonly entry: {
    readonly id?: number
    readonly bundle_url?: string
    readonly predicate_type?: string
  }
  readonly owner: string
  readonly repo: string
}

const entryOf = (listed: ListedAttestation): O.Option<AttestationListEntry> => {
  const pageUrl = O.map(
    O.fromUndefinedOr(listed.entry.id),
    (id) => `https://github.com/${listed.owner}/${listed.repo}/attestations/${id}`
  )
  const url = O.orElse(O.fromUndefinedOr(listed.entry.bundle_url), () => pageUrl)
  return O.map(url, (found) =>
    AttestationListEntry.make({
      url: found,
      ...O.getSomesStruct({ predicateType: O.fromUndefinedOr(listed.entry.predicate_type) })
    })
  )
}

const digestOf = (subject: string): string => (Str.startsWith("sha256:")(subject) ? subject : `sha256:${subject}`)

/**
 * Uploads signed attestation bundles to a repository and lists what is attested about a subject digest.
 *
 * **Details**
 *
 * Provide it with {@link Attestation.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Example** (Compose the Attestation service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Attestation } from "@beep/github/Attestation"
 *
 * const program = Effect.flatMap(Attestation, (service) => service.listForSubject("abc123", {}))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class Attestation extends Context.Service<Attestation, AttestationShape>()($I.id("Attestation")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Build the live Attestation layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Attestation } from "@beep/github/Attestation"
   *
   * Layer.isLayer(Attestation.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Attestation, never, GitHubClient> = Layer.effect(
    Attestation,
    Effect.gen(function* () {
      const client: GitHubClientShape = yield* GitHubClient

      const upload: AttestationShape["upload"] = Effect.fn("Attestation.upload")(function* (
        bundle: unknown
      ): Effect.fn.Return<AttestationRecord, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const stored = yield* client.requestDecoded(
          "POST /repos/{owner}/{repo}/attestations",
          { owner, repo, bundle, headers: R.singleton("x-github-api-version", API_VERSION) },
          AttestationUploadResponse
        )
        return AttestationRecord.make({
          ...O.getSomesStruct({ id: O.fromUndefinedOr(stored.id) }),
          url: `https://github.com/${owner}/${repo}/attestations/${P.isUndefined(stored.id) ? "" : `${stored.id}`}`
        })
      })

      const listForSubject: AttestationShape["listForSubject"] = dual(
        2,
        Effect.fn("Attestation.listForSubject")(function* (
          self: string,
          options: AttestationListOptions.Encoded
        ): Effect.fn.Return<ReadonlyArray<AttestationListEntry>, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const listed = yield* client
            .requestDecoded(
              "GET /repos/{owner}/{repo}/attestations/{subject_digest}",
              {
                owner,
                repo,
                subject_digest: digestOf(self),
                ...O.getSomesStruct({ predicate_type: O.fromUndefinedOr(options.predicateType) }),
                headers: R.singleton("x-github-api-version", API_VERSION)
              },
              AttestationListResponse
            )
            .pipe(Effect.catchIf(attestedNothing, () => Effect.succeed(AttestationListResponse.make({}))))
          const entries = P.isUndefined(listed.attestations) ? [] : listed.attestations
          const found = A.map(entries, (entry) => entryOf({ entry, owner, repo }))
          return A.getSomes(found)
        })
      )

      return Attestation.of({ listForSubject, upload })
    })
  )

  /**
   * An in-memory double: an unstubbed member dies naming itself when it runs.
   *
   * **Example** (Stub Attestation operations)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { Attestation } from "@beep/github/Attestation"
   *
   * const service = Attestation.makeTest({
   *   listForSubject: dual(2, (_self: string, _options: object) => Effect.succeed([]))
   * })
   * typeof service.listForSubject // => "function"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<AttestationShape>): AttestationShape => {
    const given: Partial<AttestationShape> = P.isUndefined(overrides) ? {} : overrides
    const listForSubject: AttestationShape["listForSubject"] = P.isUndefined(given.listForSubject)
      ? dual(2, (_self: string, _options: AttestationListOptions.Encoded) => Effect.die(unstubbed("listForSubject")))
      : given.listForSubject
    const upload: AttestationShape["upload"] = P.isUndefined(given.upload)
      ? () => Effect.die(unstubbed("upload"))
      : given.upload
    return { listForSubject, upload }
  }

  /**
   * {@link Attestation.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an Attestation test layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Attestation } from "@beep/github/Attestation"
   *
   * Layer.isLayer(Attestation.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<AttestationShape>): Layer.Layer<Attestation> =>
    Layer.sync(Attestation, () => {
      const shape = Attestation.makeTest(overrides)
      const listForSubject: AttestationShape["listForSubject"] = shape.listForSubject
      const upload: AttestationShape["upload"] = shape.upload
      return Attestation.of({ listForSubject, upload })
    })
}
