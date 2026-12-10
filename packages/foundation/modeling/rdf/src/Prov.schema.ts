/**
 * Minimal stable PROV core and early extension tier for `@beep/rdf`.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { makeSemanticSchemaMetadata } from "./SemanticSchemaMetadata.ts"
import { $I } from "./internal/identity.ts"

const $Prov = $I.create("prov")

const iriRegExp = /^\w+:\/*([^:<>{}|\\^`"\s/]+[^<>{}|\\^`"\s]*(?::[^:<>{}|\\^`"\s]+)?)?$/
const curieRegExp = /^[A-Za-z_][^\s:/]*:[^:<>{}|\\^`"\s]*(\?[^<>{}|\\^`" ]*)?(#[^<>{}|\\^`"\s]*)?$/
const localPartRegExp = /^[^:<>{}|\\^`"\s]*(\?[^<>{}|\\^`"\s]*)?(#[^<>{}|\\^`"\s]*)?$/
const dateTimeRegExp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/

const provObjectRefChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      (value: string) => iriRegExp.test(value) || curieRegExp.test(value) || localPartRegExp.test(value),
      $Prov.annotate("ProvObjectRefPatternCheck", {
        title: "PROV Object Reference Pattern",
        description: "A PROV object reference encoded as an IRI, CURIE, or local identifier.",
        message: "Object references must be valid IRIs, CURIEs, or local identifiers"
      })
    )
  ],
  $Prov.annotate("ProvObjectRefChecks", {
    title: "PROV Object Reference",
    description: "Checks for PROV object references."
  })
)

const provDateTimeCanonicalYearCheck = S.makeIsBetween<DateTime.Utc>({
  order: DateTime.Order,
  formatter: DateTime.formatIso
})(
  {
    minimum: DateTime.makeUnsafe("0000-01-01T00:00:00.000Z"),
    maximum: DateTime.makeUnsafe("9999-12-31T23:59:59.999Z")
  },
  $Prov.annotate("ProvDateTimeCanonicalYearCheck", {
    title: "PROV Canonical Timestamp Year",
    description: "A UTC instant whose canonical encoding fits the existing four-digit PROV timestamp wire format.",
    message: "Expected a UTC instant with a canonical year from 0000 through 9999"
  })
)

const provDateTimeChecks = S.makeFilterGroup(
  [
    S.isPattern(
      dateTimeRegExp,
      $Prov.annotate("ProvDateTimePatternCheck", {
        title: "PROV Date Time Pattern",
        description: "An ISO 8601 date-time with optional fractional seconds and timezone offset.",
        message: "Expected an ISO 8601 date-time string"
      })
    ),
    S.makeFilter(
      (value: string) => O.isSome(DateTime.make(value)),
      $Prov.annotate("ProvDateTimeParseableCheck", {
        title: "PROV Date Time Parseable",
        description: "A date-time string that can be parsed into an Effect DateTime value.",
        message: "Expected a parseable date-time string"
      })
    )
  ],
  $Prov.annotate("ProvDateTimeChecks", {
    title: "PROV Date Time",
    description: "Checks for PROV timestamp fields."
  })
)

/**
 * PROV object reference encoded as an IRI, CURIE, or local identifier.
 *
 * **Example** (Decode CURIE object ref)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ObjectRef } from "@beep/rdf/Prov"
 *
 * const ref = S.decodeUnknownSync(ObjectRef)("prov:entity1")
 * ref // => "prov:entity1"
 * ```
 *
 * @category models
 */
export const ObjectRef = S.String.check(provObjectRefChecks).pipe(
  S.brand("ProvObjectRef"),
  $Prov.annotate("ObjectRef", {
    description: "PROV object reference encoded as an IRI, CURIE, or local identifier.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "ProvenanceConstruct",
      canonicalName: "ObjectRef",
      overview: "PROV object reference encoded as an IRI, CURIE, or local identifier.",
      status: "Stable",
      specifications: [{ name: "PROV-O", section: "Qualified Relations", disposition: "Normative" }],
      equivalenceBasis: "Exact reference-string equality inside a bounded provenance bundle.",
      provenanceProfile: "minimal-core-v1"
    })
  })
)

export type ObjectRef = typeof ObjectRef.Type

export declare namespace ObjectRef {
  /**
   * Wire shape of an {@link ObjectRef}.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Encoded PROV timestamp string.
 *
 * **Example** (Decode encoded timestamp)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProvDateTimeEncoded } from "@beep/rdf/Prov"
 *
 * const encoded = S.decodeUnknownSync(ProvDateTimeEncoded)("2024-01-02T03:04:05Z")
 * encoded // => "2024-01-02T03:04:05Z"
 * ```
 *
 * @category models
 */
export const ProvDateTimeEncoded = S.String.check(provDateTimeChecks).pipe(
  S.brand("ProvDateTimeEncoded"),
  $Prov.annotate("ProvDateTimeEncoded", {
    description: "Encoded PROV timestamp string.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "ProvenanceConstruct",
      canonicalName: "ProvDateTimeEncoded",
      overview: "Encoded PROV timestamp string.",
      status: "Stable",
      specifications: [{ name: "PROV-O", section: "Time", disposition: "Normative" }],
      equivalenceBasis: "Canonical ISO string equality after decoding and re-encoding.",
      timeSemantics: "PROV activity and lifecycle timestamps remain distinct from domain lifecycle fields."
    })
  })
)

export type ProvDateTimeEncoded = typeof ProvDateTimeEncoded.Type

export declare namespace ProvDateTimeEncoded {
  /**
   * Wire shape of a {@link ProvDateTimeEncoded}.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * PROV timestamp decoded to `DateTime.Utc`.
 *
 * **Details**
 *
 * Decoded UTC instants must canonicalize to years 0000 through 9999, matching
 * this codec's existing four-digit encoded format. Offset normalization is
 * checked against the same bounds. This is the package wire contract, not a
 * restriction on the complete PROV-O timestamp vocabulary.
 *
 * **Example** (Decode to `DateTime.Utc`)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProvDateTime } from "@beep/rdf/Prov"
 *
 * const instant = S.decodeUnknownSync(ProvDateTime)("2024-01-02T03:04:05Z")
 * console.log(instant)
 * ```
 *
 * @category models
 */
export const ProvDateTime = ProvDateTimeEncoded.pipe(
  S.decodeTo(S.DateTimeUtcFromString.check(provDateTimeCanonicalYearCheck)),
  $Prov.annotate("ProvDateTime", {
    description: "PROV timestamp decoded to DateTime.Utc.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "ProvenanceConstruct",
      canonicalName: "ProvDateTime",
      overview: "PROV timestamp decoded to DateTime.Utc.",
      status: "Stable",
      specifications: [{ name: "PROV-O", section: "Time", disposition: "Normative" }],
      equivalenceBasis: "UTC instant equality.",
      timeSemantics: "PROV timestamps express activity and influence time, not all domain lifecycle semantics."
    })
  })
)

export type ProvDateTime = typeof ProvDateTime.Type

export declare namespace ProvDateTime {
  /**
   * Wire shape of a {@link ProvDateTime}.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Explicit lifecycle time fields retained outside plain PROV activity timestamps.
 *
 * **Example** (Decode observedAt option)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { LifecycleTimes } from "@beep/rdf/Prov"
 *
 * const times = S.decodeUnknownSync(LifecycleTimes)({
 *   observedAt: "2024-01-02T03:04:05Z"
 * })
 * O.isSome(times.observedAt) // => true
 * ```
 *
 * @category models
 */
export class LifecycleTimes extends S.Opaque<LifecycleTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    observedAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    publishedAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    ingestedAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    assertedAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    derivedAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    effectiveAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    supersededAt: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("LifecycleTimes", {
      description: "Explicit lifecycle time fields retained outside plain PROV activity timestamps.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "ProvenanceConstruct",
        canonicalName: "LifecycleTimes",
        overview: "Explicit lifecycle time fields retained outside plain PROV activity timestamps.",
        status: "Stable",
        specifications: [{ name: "PROV-O", disposition: "Informative" }],
        equivalenceBasis: "UTC instant equality per lifecycle field.",
        provenanceProfile: "minimal-core-v1",
        timeSemantics:
          "Lifecycle semantics remain explicit and are not collapsed into prov:startedAtTime or prov:endedAtTime."
      })
    })
  )
) {}

export declare namespace LifecycleTimes {
  /**
   * Wire shape of {@link LifecycleTimes}.
   *
   * @category models
   */
  export interface Encoded {
    readonly observedAt?: ProvDateTime.Encoded
    readonly publishedAt?: ProvDateTime.Encoded
    readonly ingestedAt?: ProvDateTime.Encoded
    readonly assertedAt?: ProvDateTime.Encoded
    readonly derivedAt?: ProvDateTime.Encoded
    readonly effectiveAt?: ProvDateTime.Encoded
    readonly supersededAt?: ProvDateTime.Encoded
  }
}

const constructMetadata = (options: {
  readonly canonicalName: string
  readonly overview: string
  readonly section: string
  readonly equivalenceBasis: string
  readonly profile: "minimal-core-v1" | "extension-tier-v1"
}) =>
  makeSemanticSchemaMetadata({
    kind: "ProvenanceConstruct",
    canonicalName: options.canonicalName,
    overview: options.overview,
    status: "Stable",
    specifications: [{ name: "PROV-O", section: options.section, disposition: "Normative" }],
    equivalenceBasis: options.equivalenceBasis,
    provenanceProfile: options.profile
  })

/**
 * PROV entity.
 *
 * **Example** (Decode PROV entity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Entity } from "@beep/rdf/Prov"
 *
 * const entity = S.decodeUnknownSync(Entity)({
 *   provType: "Entity",
 *   id: "entity:artifact"
 * })
 * entity.provType // => "Entity"
 * ```
 *
 * @category models
 */
export class Entity extends S.Opaque<Entity, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Entity"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    wasGeneratedBy: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    wasAttributedTo: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    hadPrimarySource: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    wasQuotedFrom: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    wasRevisionOf: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    wasDerivedFrom: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    generatedAtTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    invalidatedAtTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    value: S.OptionFromOptionalKey(S.Union([S.String, S.Finite, S.Boolean])).pipe(
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $Prov.annotate("Entity", {
      description: "PROV entity.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Entity",
        overview: "PROV entity.",
        section: "Entity",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Entity {
  /**
   * Wire shape of an {@link Entity}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Entity"
    readonly id?: ObjectRef.Encoded
    readonly wasGeneratedBy?: ReadonlyArray<ObjectRef.Encoded>
    readonly wasAttributedTo?: ReadonlyArray<ObjectRef.Encoded>
    readonly hadPrimarySource?: ReadonlyArray<ObjectRef.Encoded>
    readonly wasQuotedFrom?: ReadonlyArray<ObjectRef.Encoded>
    readonly wasRevisionOf?: ReadonlyArray<ObjectRef.Encoded>
    readonly wasDerivedFrom?: ReadonlyArray<ObjectRef.Encoded>
    readonly generatedAtTime?: ProvDateTime.Encoded
    readonly invalidatedAtTime?: ProvDateTime.Encoded
    readonly value?: string | number | boolean
  }
}

/**
 * PROV activity.
 *
 * **Example** (Decode PROV activity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Activity } from "@beep/rdf/Prov"
 *
 * const activity = S.decodeUnknownSync(Activity)({
 *   provType: "Activity",
 *   id: "activity:build"
 * })
 * activity.provType // => "Activity"
 * ```
 *
 * @category models
 */
export class Activity extends S.Opaque<Activity, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Activity"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    used: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    wasAssociatedWith: ObjectRef.pipe(S.Array, S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    startedAtTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone)),
    endedAtTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Activity", {
      description: "PROV activity.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Activity",
        overview: "PROV activity.",
        section: "Activity",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Activity {
  /**
   * Wire shape of an {@link Activity}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Activity"
    readonly id?: ObjectRef.Encoded
    readonly used?: ReadonlyArray<ObjectRef.Encoded>
    readonly wasAssociatedWith?: ReadonlyArray<ObjectRef.Encoded>
    readonly startedAtTime?: ProvDateTime.Encoded
    readonly endedAtTime?: ProvDateTime.Encoded
  }
}

/**
 * PROV agent.
 *
 * **Example** (Decode PROV agent)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Agent } from "@beep/rdf/Prov"
 *
 * const agent = S.decodeUnknownSync(Agent)({
 *   provType: "Agent",
 *   name: "CI"
 * })
 * agent.provType // => "Agent"
 * ```
 *
 * @category models
 */
export class Agent extends S.Opaque<Agent, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Agent"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Agent", {
      description: "PROV agent.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Agent",
        overview: "PROV agent.",
        section: "Agent",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Agent {
  /**
   * Wire shape of an {@link Agent}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Agent"
    readonly id?: ObjectRef.Encoded
    readonly name?: string
  }
}

/**
 * PROV software agent.
 *
 * **Example** (Decode software agent)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SoftwareAgent } from "@beep/rdf/Prov"
 *
 * const agent = S.decodeUnknownSync(SoftwareAgent)({
 *   provType: "SoftwareAgent",
 *   id: "agent:ingest-worker",
 *   name: "ingest-worker"
 * })
 * agent.provType // => "SoftwareAgent"
 * ```
 *
 * @category models
 */
export class SoftwareAgent extends S.Opaque<SoftwareAgent, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("SoftwareAgent"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("SoftwareAgent", {
      description: "PROV software agent.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "SoftwareAgent",
        overview: "PROV software agent.",
        section: "SoftwareAgent",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace SoftwareAgent {
  /**
   * Wire shape of a {@link SoftwareAgent}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "SoftwareAgent"
    readonly id?: ObjectRef.Encoded
    readonly name?: string
  }
}

/**
 * PROV plan in the early extension tier.
 *
 * **Example** (Decode PROV plan)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Plan } from "@beep/rdf/Prov"
 *
 * const plan = S.decodeUnknownSync(Plan)({
 *   provType: "Plan",
 *   id: "plan:refresh",
 *   name: "Refresh dataset"
 * })
 * plan.provType // => "Plan"
 * ```
 *
 * @category models
 */
export class Plan extends S.Opaque<Plan, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Plan"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Plan", {
      description: "PROV plan in the early extension tier.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Plan",
        overview: "PROV plan in the early extension tier.",
        section: "Plan",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Plan {
  /**
   * Wire shape of a {@link Plan}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Plan"
    readonly id?: ObjectRef.Encoded
    readonly name?: string
  }
}

/**
 * PROV collection in the early extension tier.
 *
 * **Example** (Decode collection members)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Collection } from "@beep/rdf/Prov"
 *
 * const collection = S.decodeUnknownSync(Collection)({
 *   provType: "Collection",
 *   id: "collection:bundle",
 *   hadMember: ["entity:source", "entity:derived"]
 * })
 * collection.hadMember.length // => 2
 * ```
 *
 * @category models
 */
export class Collection extends S.Opaque<Collection, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Collection"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    hadMember: S.Array(ObjectRef)
  }).pipe(
    $Prov.annotate("Collection", {
      description: "PROV collection in the early extension tier.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Collection",
        overview: "PROV collection in the early extension tier.",
        section: "Collection",
        equivalenceBasis: "Identifier and member equality within a bounded provenance bundle.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Collection {
  /**
   * Wire shape of a {@link Collection}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Collection"
    readonly id?: ObjectRef.Encoded
    readonly hadMember: ReadonlyArray<ObjectRef.Encoded>
  }
}

/**
 * PROV person in the early extension tier.
 *
 * **Example** (Decode PROV person)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Person } from "@beep/rdf/Prov"
 *
 * const person = S.decodeUnknownSync(Person)({
 *   provType: "Person",
 *   id: "person:ada",
 *   name: "Ada"
 * })
 * person.provType // => "Person"
 * ```
 *
 * @category models
 */
export class Person extends S.Opaque<Person, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Person"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Person", {
      description: "PROV person in the early extension tier.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Person",
        overview: "PROV person in the early extension tier.",
        section: "Person",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Person {
  /**
   * Wire shape of a {@link Person}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Person"
    readonly id?: ObjectRef.Encoded
    readonly name?: string
  }
}

/**
 * PROV organization in the early extension tier.
 *
 * **Example** (Decode PROV organization)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Organization } from "@beep/rdf/Prov"
 *
 * const organization = S.decodeUnknownSync(Organization)({
 *   provType: "Organization",
 *   id: "org:beep",
 *   name: "Beep"
 * })
 * organization.provType // => "Organization"
 * ```
 *
 * @category models
 */
export class Organization extends S.Opaque<Organization, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Organization"),
    id: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone)),
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Organization", {
      description: "PROV organization in the early extension tier.",
      semanticSchemaMetadata: constructMetadata({
        canonicalName: "Organization",
        overview: "PROV organization in the early extension tier.",
        section: "Organization",
        equivalenceBasis: "Identifier and field equality within a bounded provenance bundle.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Organization {
  /**
   * Wire shape of an {@link Organization}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Organization"
    readonly id?: ObjectRef.Encoded
    readonly name?: string
  }
}

const relationMetadata = (options: {
  readonly canonicalName: string
  readonly overview: string
  readonly profile: "minimal-core-v1" | "extension-tier-v1"
}) =>
  makeSemanticSchemaMetadata({
    kind: "ProvenanceConstruct",
    canonicalName: options.canonicalName,
    overview: options.overview,
    status: "Stable",
    specifications: [{ name: "PROV-O", disposition: "Normative" }],
    equivalenceBasis: "Field equality within a bounded provenance bundle.",
    provenanceProfile: options.profile
  })

/**
 * PROV usage relation.
 *
 * **Example** (Decode usage relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Usage } from "@beep/rdf/Prov"
 *
 * const usage = S.decodeUnknownSync(Usage)({
 *   provType: "Usage",
 *   activity: "activity:build",
 *   entity: "entity:source"
 * })
 * usage.activity // => "activity:build"
 * ```
 *
 * @category models
 */
export class Usage extends S.Opaque<Usage, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Usage"),
    activity: ObjectRef,
    entity: ObjectRef,
    atTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Usage", {
      description: "PROV usage relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Usage",
        overview: "PROV usage relation.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Usage {
  /**
   * Wire shape of a {@link Usage}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Usage"
    readonly activity: ObjectRef.Encoded
    readonly entity: ObjectRef.Encoded
    readonly atTime?: ProvDateTime.Encoded
  }
}

/**
 * PROV generation relation.
 *
 * **Example** (Decode generation relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Generation } from "@beep/rdf/Prov"
 *
 * const generation = S.decodeUnknownSync(Generation)({
 *   provType: "Generation",
 *   entity: "entity:artifact",
 *   activity: "activity:build"
 * })
 * generation.entity // => "entity:artifact"
 * ```
 *
 * @category models
 */
export class Generation extends S.Opaque<Generation, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Generation"),
    entity: ObjectRef,
    activity: ObjectRef,
    atTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Generation", {
      description: "PROV generation relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Generation",
        overview: "PROV generation relation.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Generation {
  /**
   * Wire shape of a {@link Generation}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Generation"
    readonly entity: ObjectRef.Encoded
    readonly activity: ObjectRef.Encoded
    readonly atTime?: ProvDateTime.Encoded
  }
}

/**
 * PROV association relation.
 *
 * **Example** (Decode association with plan)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Association } from "@beep/rdf/Prov"
 *
 * const association = S.decodeUnknownSync(Association)({
 *   provType: "Association",
 *   activity: "activity:build",
 *   agent: "agent:ci",
 *   hadPlan: "plan:refresh"
 * })
 * association.agent // => "agent:ci"
 * ```
 *
 * @category models
 */
export class Association extends S.Opaque<Association, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Association"),
    activity: ObjectRef,
    agent: ObjectRef,
    hadPlan: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Association", {
      description: "PROV association relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Association",
        overview: "PROV association relation.",
        profile: "minimal-core-v1"
      })
    })
  )
) {}

export declare namespace Association {
  /**
   * Wire shape of an {@link Association}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Association"
    readonly activity: ObjectRef.Encoded
    readonly agent: ObjectRef.Encoded
    readonly hadPlan?: ObjectRef.Encoded
  }
}

/**
 * PROV attribution relation.
 *
 * **Example** (Decode attribution relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Attribution } from "@beep/rdf/Prov"
 *
 * const attribution = S.decodeUnknownSync(Attribution)({
 *   provType: "Attribution",
 *   entity: "entity:artifact",
 *   agent: "agent:ci"
 * })
 * attribution.entity // => "entity:artifact"
 * ```
 *
 * @category models
 */
export class Attribution extends S.Opaque<Attribution, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Attribution"),
    entity: ObjectRef,
    agent: ObjectRef
  }).pipe(
    $Prov.annotate("Attribution", {
      description: "PROV attribution relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Attribution",
        overview: "PROV attribution relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Attribution {
  /**
   * Wire shape of an {@link Attribution}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Attribution"
    readonly entity: ObjectRef.Encoded
    readonly agent: ObjectRef.Encoded
  }
}

/**
 * PROV delegation relation.
 *
 * **Example** (Decode delegation relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Delegation } from "@beep/rdf/Prov"
 *
 * const delegation = S.decodeUnknownSync(Delegation)({
 *   provType: "Delegation",
 *   delegate: "agent:worker",
 *   responsible: "agent:service",
 *   activity: "activity:build"
 * })
 * delegation.delegate // => "agent:worker"
 * ```
 *
 * @category models
 */
export class Delegation extends S.Opaque<Delegation, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Delegation"),
    delegate: ObjectRef,
    responsible: ObjectRef,
    activity: S.OptionFromOptionalKey(ObjectRef).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Delegation", {
      description: "PROV delegation relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Delegation",
        overview: "PROV delegation relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Delegation {
  /**
   * Wire shape of a {@link Delegation}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Delegation"
    readonly delegate: ObjectRef.Encoded
    readonly responsible: ObjectRef.Encoded
    readonly activity?: ObjectRef.Encoded
  }
}

/**
 * PROV derivation relation.
 *
 * **Example** (Decode derivation relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Derivation } from "@beep/rdf/Prov"
 *
 * const derivation = S.decodeUnknownSync(Derivation)({
 *   provType: "Derivation",
 *   generatedEntity: "entity:derived",
 *   usedEntity: "entity:source"
 * })
 * derivation.usedEntity // => "entity:source"
 * ```
 *
 * @category models
 */
export class Derivation extends S.Opaque<Derivation, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Derivation"),
    generatedEntity: ObjectRef,
    usedEntity: ObjectRef
  }).pipe(
    $Prov.annotate("Derivation", {
      description: "PROV derivation relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Derivation",
        overview: "PROV derivation relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Derivation {
  /**
   * Wire shape of a {@link Derivation}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Derivation"
    readonly generatedEntity: ObjectRef.Encoded
    readonly usedEntity: ObjectRef.Encoded
  }
}

/**
 * PROV primary-source relation.
 *
 * **Example** (Decode primary-source relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PrimarySource } from "@beep/rdf/Prov"
 *
 * const source = S.decodeUnknownSync(PrimarySource)({
 *   provType: "PrimarySource",
 *   entity: "entity:claim",
 *   source: "entity:record"
 * })
 * source.source // => "entity:record"
 * ```
 *
 * @category models
 */
export class PrimarySource extends S.Opaque<PrimarySource, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("PrimarySource"),
    entity: ObjectRef,
    source: ObjectRef
  }).pipe(
    $Prov.annotate("PrimarySource", {
      description: "PROV primary-source relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "PrimarySource",
        overview: "PROV primary-source relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace PrimarySource {
  /**
   * Wire shape of a {@link PrimarySource}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "PrimarySource"
    readonly entity: ObjectRef.Encoded
    readonly source: ObjectRef.Encoded
  }
}

/**
 * PROV quotation relation.
 *
 * **Example** (Decode quotation relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Quotation } from "@beep/rdf/Prov"
 *
 * const quotation = S.decodeUnknownSync(Quotation)({
 *   provType: "Quotation",
 *   entity: "entity:quote",
 *   source: "entity:transcript"
 * })
 * quotation.entity // => "entity:quote"
 * ```
 *
 * @category models
 */
export class Quotation extends S.Opaque<Quotation, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Quotation"),
    entity: ObjectRef,
    source: ObjectRef
  }).pipe(
    $Prov.annotate("Quotation", {
      description: "PROV quotation relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Quotation",
        overview: "PROV quotation relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Quotation {
  /**
   * Wire shape of a {@link Quotation}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Quotation"
    readonly entity: ObjectRef.Encoded
    readonly source: ObjectRef.Encoded
  }
}

/**
 * PROV revision relation.
 *
 * **Example** (Decode revision relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Revision } from "@beep/rdf/Prov"
 *
 * const revision = S.decodeUnknownSync(Revision)({
 *   provType: "Revision",
 *   entity: "entity:v2",
 *   source: "entity:v1"
 * })
 * revision.source // => "entity:v1"
 * ```
 *
 * @category models
 */
export class Revision extends S.Opaque<Revision, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Revision"),
    entity: ObjectRef,
    source: ObjectRef
  }).pipe(
    $Prov.annotate("Revision", {
      description: "PROV revision relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Revision",
        overview: "PROV revision relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Revision {
  /**
   * Wire shape of a {@link Revision}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Revision"
    readonly entity: ObjectRef.Encoded
    readonly source: ObjectRef.Encoded
  }
}

/**
 * PROV start relation.
 *
 * **Example** (Decode start relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Start } from "@beep/rdf/Prov"
 *
 * const start = S.decodeUnknownSync(Start)({
 *   provType: "Start",
 *   activity: "activity:build",
 *   trigger: "entity:commit",
 *   atTime: "2024-01-02T03:04:05Z"
 * })
 * start.activity // => "activity:build"
 * ```
 *
 * @category models
 */
export class Start extends S.Opaque<Start, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("Start"),
    activity: ObjectRef,
    trigger: ObjectRef,
    atTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("Start", {
      description: "PROV start relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "Start",
        overview: "PROV start relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace Start {
  /**
   * Wire shape of a {@link Start}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "Start"
    readonly activity: ObjectRef.Encoded
    readonly trigger: ObjectRef.Encoded
    readonly atTime?: ProvDateTime.Encoded
  }
}

/**
 * PROV end relation.
 *
 * **Example** (Decode end relation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { End } from "@beep/rdf/Prov"
 *
 * const end = S.decodeUnknownSync(End)({
 *   provType: "End",
 *   activity: "activity:build",
 *   trigger: "entity:artifact",
 *   atTime: "2024-01-02T03:05:06Z"
 * })
 * end.trigger // => "entity:artifact"
 * ```
 *
 * @category models
 */
export class End extends S.Opaque<End, { readonly brand: unique symbol }>()(
  S.Struct({
    provType: S.tag("End"),
    activity: ObjectRef,
    trigger: ObjectRef,
    atTime: S.OptionFromOptionalKey(ProvDateTime).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("End", {
      description: "PROV end relation.",
      semanticSchemaMetadata: relationMetadata({
        canonicalName: "End",
        overview: "PROV end relation.",
        profile: "extension-tier-v1"
      })
    })
  )
) {}

export declare namespace End {
  /**
   * Wire shape of an {@link End}.
   *
   * @category models
   */
  export interface Encoded {
    readonly provType: "End"
    readonly activity: ObjectRef.Encoded
    readonly trigger: ObjectRef.Encoded
    readonly atTime?: ProvDateTime.Encoded
  }
}

/**
 * Public PROV record union for the stable semantic-web surface.
 *
 * **Example** (Narrow `ProvRecord` union)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Agent, ProvRecord } from "@beep/rdf/Prov"
 *
 * const decoded = S.decodeUnknownSync(ProvRecord)({ provType: "Agent", name: "bob" })
 * S.is(Agent)(decoded) // => true
 * ```
 *
 * @category models
 */
export const ProvRecord = S.Union([
  Entity,
  Activity,
  Agent,
  SoftwareAgent,
  Plan,
  Collection,
  Person,
  Organization,
  Usage,
  Generation,
  Association,
  Attribution,
  Delegation,
  Derivation,
  PrimarySource,
  Quotation,
  Revision,
  Start,
  End
]).pipe(
  S.toTaggedUnion("provType"),
  $Prov.annotate("ProvRecord", {
    description: "Public PROV record union for the stable semantic-web surface.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "ProvenanceConstruct",
      canonicalName: "ProvRecord",
      overview: "Public PROV record union for the stable semantic-web surface.",
      status: "Stable",
      specifications: [{ name: "PROV-O", disposition: "Normative" }],
      equivalenceBasis: "Variant-aware field equality within a bounded provenance bundle.",
      provenanceProfile: "minimal-core-v1"
    })
  })
)

export type ProvRecord = typeof ProvRecord.Type

export declare namespace ProvRecord {
  /**
   * Wire shape of a {@link ProvRecord}.
   *
   * @category models
   */
  export type Encoded =
    | Entity.Encoded
    | Activity.Encoded
    | Agent.Encoded
    | SoftwareAgent.Encoded
    | Plan.Encoded
    | Collection.Encoded
    | Person.Encoded
    | Organization.Encoded
    | Usage.Encoded
    | Generation.Encoded
    | Association.Encoded
    | Attribution.Encoded
    | Delegation.Encoded
    | Derivation.Encoded
    | PrimarySource.Encoded
    | Quotation.Encoded
    | Revision.Encoded
    | Start.Encoded
    | End.Encoded
}

/**
 * Bounded provenance bundle exported by the semantic-web surface.
 *
 * **Example** (Decode empty `ProvBundle`)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProvBundle } from "@beep/rdf/Prov"
 *
 * const bundle = S.decodeUnknownSync(ProvBundle)({ records: [] })
 * bundle.records.length // => 0
 * ```
 *
 * @category models
 */
export class ProvBundle extends S.Opaque<ProvBundle, { readonly brand: unique symbol }>()(
  S.Struct({
    records: S.Array(ProvRecord),
    lifecycle: S.OptionFromOptionalKey(LifecycleTimes).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $Prov.annotate("ProvBundle", {
      description: "Bounded provenance bundle exported by the semantic-web surface.",
      semanticSchemaMetadata: makeSemanticSchemaMetadata({
        kind: "ProvenanceConstruct",
        canonicalName: "ProvBundle",
        overview: "Bounded provenance bundle exported by the semantic-web surface.",
        status: "Stable",
        specifications: [{ name: "PROV-O", disposition: "Informative" }],
        equivalenceBasis: "Record collection equality plus lifecycle equality.",
        provenanceProfile: "minimal-core-v1",
        evidenceAnchoring: "Bundle exports are expected to be paired with explicit evidence anchors.",
        timeSemantics: "Lifecycle fields remain explicit adjuncts instead of being collapsed into activity timestamps."
      })
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(ProvBundle)
  static readonly is = S.is(ProvBundle)
}

export declare namespace ProvBundle {
  /**
   * Wire shape of a {@link ProvBundle}.
   *
   * @category models
   */
  export interface Encoded {
    readonly records: ReadonlyArray<ProvRecord.Encoded>
    readonly lifecycle?: LifecycleTimes.Encoded
  }
}

/**
 * Public provenance entrypoint union.
 *
 * **Example** (Narrow `ProvO` to bundle)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProvBundle, ProvO } from "@beep/rdf/Prov"
 *
 * const provenance = S.decodeUnknownSync(ProvO)({ records: [] })
 * S.is(ProvBundle)(provenance) // => true
 * ```
 *
 * @category models
 */
export const ProvO = S.Union([ProvBundle, ProvRecord]).pipe(
  $Prov.annotate("ProvO", {
    description: "Public provenance entrypoint union.",
    semanticSchemaMetadata: makeSemanticSchemaMetadata({
      kind: "ProvenanceConstruct",
      canonicalName: "ProvO",
      overview: "Public provenance entrypoint union for bounded provenance values and bundles.",
      status: "Stable",
      specifications: [{ name: "PROV-O", disposition: "Normative" }],
      equivalenceBasis: "Variant-aware field equality within a bounded provenance export.",
      provenanceProfile: "minimal-core-v1"
    })
  })
)

export type ProvO = typeof ProvO.Type

export declare namespace ProvO {
  /**
   * Wire shape of a {@link ProvO}.
   *
   * @category models
   */
  export type Encoded = ProvBundle.Encoded | ProvRecord.Encoded
}
