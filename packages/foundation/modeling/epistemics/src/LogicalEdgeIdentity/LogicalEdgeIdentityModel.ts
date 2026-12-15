/**
 * The logical identity of a bitemporal epistemic edge: a schema factory over a bound endpoint, and the canonical
 * encoding whose digest names one logical edge.
 *
 * **Details**
 *
 * The digest becomes the `logical_key` column every bitemporal backstop partitions on. It exists because a
 * multi-column key cannot carry the partition: SQL treats NULL components as distinct under `=`, so optional scopes
 * would silently split one logical edge into several. Folding every component, absent ones included, into one total
 * encoding makes "same logical edge" a decidable string equality.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import { Sha256Hex } from "@beep/schema/Sha256"

import type { EdgeEndpointShape } from "../EdgeEndpoint/EdgeEndpointModel.ts"
import { encodeEdgeEndpointKey } from "../EdgeEndpoint/EdgeEndpointModel.ts"
import { EdgeRelation, isSymmetricEdgeRelation } from "../EdgeRelation/EdgeRelationModel.ts"
import type { SchemaIdentity } from "../Factory/FactoryModel.ts"

const canonicalEncodingVersion = "v1"

const absentScopeMarker = "<none>"

/**
 * Builds the logical edge identity schemas over a caller-bound edge endpoint schema.
 *
 * **Details**
 *
 * Returns the scope and qualifier schemas, `LogicalEdgeKey`, and `LogicalEdgeIdentitySchema`, the annotated struct a
 * binding wraps in its own `S.Opaque` class. Pair it with {@link makeLogicalEdgeKey} once that class exists. Every
 * schema is named with the caller's `identity`.
 *
 * **Example** (Binding logical edge identity to a local endpoint)
 *
 * ```ts
 * import { makeEdgeEndpoint } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
 * import { makeLogicalEdgeIdentity } from "@beep/epistemics/LogicalEdgeIdentity/LogicalEdgeIdentityModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 * import * as Struct from "effect/Struct"
 *
 * const identity = Identity.make("@beep/scratch")
 * const endpoints = makeEdgeEndpoint({
 *   identity,
 *   ids: { candidateClaim: S.String.pipe(S.brand("ClaimId")), evidence: S.String.pipe(S.brand("EvidenceId")) }
 * })
 * const { LogicalEdgeIdentitySchema } = makeLogicalEdgeIdentity({ identity, EdgeEndpoint: endpoints.EdgeEndpoint })
 *
 * Struct.keys(LogicalEdgeIdentitySchema.fields).length // => 7
 * ```
 *
 * @category constructors
 */
export const makeLogicalEdgeIdentity = <Endpoint extends S.Top>(config: {
  readonly identity: SchemaIdentity
  readonly EdgeEndpoint: Endpoint
}) => {
  const { identity, EdgeEndpoint } = config

  const EdgeOrgScope = S.NonEmptyString.pipe(
    identity.annotate("EdgeOrgScope", {
      description: "Stringified owning organization id that scopes a logical epistemic edge."
    })
  )

  const EdgeMatterScope = S.NonEmptyString.pipe(
    identity.annotate("EdgeMatterScope", {
      description: "Optional matter scope narrowing a logical epistemic edge."
    })
  )

  const EdgeEvidenceScope = S.NonEmptyString.pipe(
    identity.annotate("EdgeEvidenceScope", {
      description: "Optional evidence-set scope narrowing a logical epistemic edge."
    })
  )

  const EdgeQualifiers = S.Record(S.String, S.String).pipe(
    identity.annotate("EdgeQualifiers", {
      description: "Order-insensitive string qualifiers that further partition a logical epistemic edge."
    })
  )

  const LogicalEdgeKey = Sha256Hex.pipe(
    S.brand("LogicalEdgeKey"),
    identity.annotate("LogicalEdgeKey", {
      description: "Lowercase SHA-256 hex digest naming one logical epistemic edge."
    })
  )

  return {
    EdgeOrgScope,
    EdgeMatterScope,
    EdgeEvidenceScope,
    EdgeQualifiers,
    LogicalEdgeKey,
    LogicalEdgeIdentitySchema: S.Struct({
      evidenceScope: EdgeEvidenceScope.pipe(
        S.annotateKey({ description: "Optional evidence-set scope the edge was asserted under." }),
        S.OptionFromNullOr
      ),
      matterScope: EdgeMatterScope.pipe(
        S.annotateKey({ description: "Optional matter scope the edge was asserted under." }),
        S.OptionFromNullOr
      ),
      orgScope: EdgeOrgScope.pipe(S.annotateKey({ description: "Stringified owning organization id." })),
      qualifiers: EdgeQualifiers.pipe(
        S.annotateKey({ description: "Further string qualifiers partitioning the edge." })
      ),
      relation: EdgeRelation.pipe(S.annotateKey({ description: "Relation the source endpoint bears to the target." })),
      source: EdgeEndpoint.annotateKey({ description: "Endpoint recorded as the source of the edge." }),
      target: EdgeEndpoint.annotateKey({ description: "Endpoint recorded as the target of the edge." })
    }).pipe(
      identity.annotate("LogicalEdgeIdentity", {
        description: "Time-independent identity of a bitemporal epistemic edge."
      })
    )
  }
}

/**
 * The fields of any bound logical edge identity that the canonical encoding reads.
 *
 * @category services
 */
export interface LogicalEdgeIdentityShape {
  readonly evidenceScope: O.Option<string>
  readonly matterScope: O.Option<string>
  readonly orgScope: string
  readonly qualifiers: { readonly [key: string]: string }
  readonly relation: EdgeRelation
  readonly source: EdgeEndpointShape
  readonly target: EdgeEndpointShape
}

const escapeCanonicalComponent: (value: string) => string = flow(Str.replaceAll("%", "%25"), Str.replaceAll("|", "%7C"))

const escapeQualifierComponent: (value: string) => string = flow(
  escapeCanonicalComponent,
  Str.replaceAll("=", "%3D"),
  Str.replaceAll(",", "%2C")
)

const encodeScope: (scope: O.Option<string>) => string = O.match({
  onNone: () => absentScopeMarker,
  onSome: (value) => `some:${escapeCanonicalComponent(value)}`
})

const byEntryKey = Order.mapInput(Order.String, ([key]: readonly [string, string]) => key)

const encodeQualifiers = (qualifiers: { readonly [key: string]: string }): string =>
  pipe(
    R.toEntries(qualifiers),
    A.sort(byEntryKey),
    A.map(([key, value]) => `${escapeQualifierComponent(key)}=${escapeQualifierComponent(value)}`),
    A.join(",")
  )

// The encoding is pinned in stored keys: each relation is written in its original lower-case word, whatever the
// spelling of the relation's member.
const relationWord = EdgeRelation.match({
  Supports: () => "supports",
  Refutes: () => "refutes",
  Contradicts: () => "contradicts"
})

/**
 * Builds the canonical encoding and digest over a caller-bound logical edge identity class.
 *
 * **Details**
 *
 * `encodeLogicalEdgeIdentity` folds the relation, both endpoints (swapped into a canonical order for symmetric
 * relations), the org scope, optional matter and evidence scopes, and sorted qualifiers into one escaped `|`-joined
 * string prefixed with the encoding version. `logicalEdgeKey` is its lowercase SHA-256 hex digest. Both functions
 * are typed on the caller's identity class.
 *
 * Every component is percent-escaped, `%` first, so no free-form scope or endpoint ref can smuggle the `|`
 * delimiter in and merge two identities onto one key; qualifier keys and values also escape `=` and `,`. An absent
 * scope encodes as a marker token distinct from every present `some:` scope.
 *
 * **Gotchas**
 *
 * This is a pinned encoder: the logical edge key is stored in SQL, so the `|`-joined preimage keeps its exact bytes
 * and never moves to the canonical JSON owner. A new format needs a new encoding version, never an edit to this one,
 * so old and new keys never collide in a table that holds both.
 *
 * **Example** (Encoding a bound logical edge identity)
 *
 * ```ts
 * import { makeEdgeEndpoint } from "@beep/epistemics/EdgeEndpoint/EdgeEndpointModel"
 * import {
 *   makeLogicalEdgeIdentity,
 *   makeLogicalEdgeKey
 * } from "@beep/epistemics/LogicalEdgeIdentity/LogicalEdgeIdentityModel"
 * import * as Identity from "@beep/identity/Identity"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const identity = Identity.make("@beep/scratch")
 * const endpoints = makeEdgeEndpoint({
 *   identity,
 *   ids: { candidateClaim: S.String.pipe(S.brand("ClaimId")), evidence: S.String.pipe(S.brand("EvidenceId")) }
 * })
 * const schemas = makeLogicalEdgeIdentity({ identity, EdgeEndpoint: endpoints.EdgeEndpoint })
 * const { encodeLogicalEdgeIdentity } = makeLogicalEdgeKey({
 *   LogicalEdgeIdentity: schemas.LogicalEdgeIdentitySchema,
 *   LogicalEdgeKey: schemas.LogicalEdgeKey
 * })
 *
 * S.decodeOption(schemas.LogicalEdgeIdentitySchema)({
 *   evidenceScope: null,
 *   matterScope: null,
 *   orgScope: "1",
 *   qualifiers: {},
 *   relation: "Supports",
 *   source: { kind: "Evidence", evidenceId: "e-1" },
 *   target: { kind: "Claim", claimId: "c-1" }
 * }).pipe(O.map(encodeLogicalEdgeIdentity))
 * // => O.some("v1|supports|evidence:e-1|claim:c-1|1|<none>|<none>|")
 * ```
 *
 * @category constructors
 */
export const makeLogicalEdgeKey = <Identity extends S.Top & { readonly Type: LogicalEdgeIdentityShape }, Key>(config: {
  readonly LogicalEdgeIdentity: Identity
  readonly LogicalEdgeKey: { readonly make: (digest: string) => Key }
}) => {
  const { LogicalEdgeKey } = config

  const orderEndpoints = (identity: Identity["Type"]): ReadonlyArray<string> =>
    pipe(
      [
        escapeCanonicalComponent(encodeEdgeEndpointKey(identity.source)),
        escapeCanonicalComponent(encodeEdgeEndpointKey(identity.target))
      ],
      (endpoints) => (isSymmetricEdgeRelation(identity.relation) ? A.sort(endpoints, Order.String) : endpoints)
    )

  const encodeLogicalEdgeIdentity = (identity: Identity["Type"]): string =>
    A.join(
      [
        canonicalEncodingVersion,
        relationWord(identity.relation),
        ...orderEndpoints(identity),
        escapeCanonicalComponent(identity.orgScope),
        encodeScope(identity.matterScope),
        encodeScope(identity.evidenceScope),
        encodeQualifiers(identity.qualifiers)
      ],
      "|"
    )

  const logicalEdgeKey = (identity: Identity["Type"]): Key =>
    LogicalEdgeKey.make(bytesToHex(sha256(utf8ToBytes(encodeLogicalEdgeIdentity(identity)))))

  return { encodeLogicalEdgeIdentity, logicalEdgeKey }
}
