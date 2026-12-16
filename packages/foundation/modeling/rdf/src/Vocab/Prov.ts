/**
 * PROV-O vocabulary constants, built from the pinned `prov` namespace of
 * the identity registry.
 *
 * @packageDocumentation
 */

import { makeNamedNode } from "../Rdf.ts"
import { RegistryVocab } from "../Registry.ts"

/**
 * PROV-O namespace IRI, read from the identity registry.
 *
 * **Example** (Read the PROV-O namespace IRI)
 *
 * ```ts
 * import { PROV_NAMESPACE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_NAMESPACE.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const PROV_NAMESPACE = RegistryVocab.prov.iri

/**
 * PROV-O term locals, read from the identity registry.
 *
 * **Example** (Read the PROV-O term inventory)
 *
 * ```ts
 * import { PROV_TERMS } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_TERMS.length > 0 // => true
 * ```
 *
 * @category constants
 */
export const PROV_TERMS = RegistryVocab.prov.terms

/**
 * Named node for `prov:Entity`.
 *
 * **Example** (Inspect `PROV_ENTITY`)
 *
 * ```ts
 * import { PROV_ENTITY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ENTITY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ENTITY = makeNamedNode(`${PROV_NAMESPACE}Entity`)

/**
 * Named node for `prov:Activity`.
 *
 * **Example** (Inspect `PROV_ACTIVITY`)
 *
 * ```ts
 * import { PROV_ACTIVITY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ACTIVITY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ACTIVITY = makeNamedNode(`${PROV_NAMESPACE}Activity`)

/**
 * Named node for `prov:Agent`.
 *
 * **Example** (Inspect `PROV_AGENT`)
 *
 * ```ts
 * import { PROV_AGENT } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_AGENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_AGENT = makeNamedNode(`${PROV_NAMESPACE}Agent`)

/**
 * Named node for `prov:wasGeneratedBy`.
 *
 * **Example** (Inspect `PROV_WAS_GENERATED_BY`)
 *
 * ```ts
 * import { PROV_WAS_GENERATED_BY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_GENERATED_BY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_GENERATED_BY = makeNamedNode(`${PROV_NAMESPACE}wasGeneratedBy`)

/**
 * Named node for `prov:used`.
 *
 * **Example** (Inspect `PROV_USED`)
 *
 * ```ts
 * import { PROV_USED } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_USED.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_USED = makeNamedNode(`${PROV_NAMESPACE}used`)

/**
 * Named node for `prov:SoftwareAgent`.
 *
 * **Example** (Inspect `PROV_SOFTWARE_AGENT`)
 *
 * ```ts
 * import { PROV_SOFTWARE_AGENT } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_SOFTWARE_AGENT.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_SOFTWARE_AGENT = makeNamedNode(`${PROV_NAMESPACE}SoftwareAgent`)

/**
 * Named node for `prov:Usage`.
 *
 * **Example** (Inspect `PROV_USAGE`)
 *
 * ```ts
 * import { PROV_USAGE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_USAGE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_USAGE = makeNamedNode(`${PROV_NAMESPACE}Usage`)

/**
 * Named node for `prov:Generation`.
 *
 * **Example** (Inspect `PROV_GENERATION`)
 *
 * ```ts
 * import { PROV_GENERATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_GENERATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_GENERATION = makeNamedNode(`${PROV_NAMESPACE}Generation`)

/**
 * Named node for `prov:Association`.
 *
 * **Example** (Inspect `PROV_ASSOCIATION`)
 *
 * ```ts
 * import { PROV_ASSOCIATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ASSOCIATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ASSOCIATION = makeNamedNode(`${PROV_NAMESPACE}Association`)

/**
 * Named node for `prov:Attribution`.
 *
 * **Example** (Inspect `PROV_ATTRIBUTION`)
 *
 * ```ts
 * import { PROV_ATTRIBUTION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ATTRIBUTION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ATTRIBUTION = makeNamedNode(`${PROV_NAMESPACE}Attribution`)

/**
 * Named node for `prov:Derivation`.
 *
 * **Example** (Inspect `PROV_DERIVATION`)
 *
 * ```ts
 * import { PROV_DERIVATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_DERIVATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_DERIVATION = makeNamedNode(`${PROV_NAMESPACE}Derivation`)

/**
 * Named node for `prov:PrimarySource`.
 *
 * **Example** (Inspect `PROV_PRIMARY_SOURCE`)
 *
 * ```ts
 * import { PROV_PRIMARY_SOURCE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_PRIMARY_SOURCE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_PRIMARY_SOURCE = makeNamedNode(`${PROV_NAMESPACE}PrimarySource`)

/**
 * Named node for `prov:wasAssociatedWith`.
 *
 * **Example** (Inspect `PROV_WAS_ASSOCIATED_WITH`)
 *
 * ```ts
 * import { PROV_WAS_ASSOCIATED_WITH } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_ASSOCIATED_WITH.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_ASSOCIATED_WITH = makeNamedNode(`${PROV_NAMESPACE}wasAssociatedWith`)

/**
 * Named node for `prov:wasAttributedTo`.
 *
 * **Example** (Inspect `PROV_WAS_ATTRIBUTED_TO`)
 *
 * ```ts
 * import { PROV_WAS_ATTRIBUTED_TO } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_ATTRIBUTED_TO.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_ATTRIBUTED_TO = makeNamedNode(`${PROV_NAMESPACE}wasAttributedTo`)

/**
 * Named node for `prov:hadPrimarySource`.
 *
 * **Example** (Inspect `PROV_HAD_PRIMARY_SOURCE`)
 *
 * ```ts
 * import { PROV_HAD_PRIMARY_SOURCE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_HAD_PRIMARY_SOURCE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_HAD_PRIMARY_SOURCE = makeNamedNode(`${PROV_NAMESPACE}hadPrimarySource`)

/**
 * Named node for `prov:wasDerivedFrom`.
 *
 * **Example** (Inspect `PROV_WAS_DERIVED_FROM`)
 *
 * ```ts
 * import { PROV_WAS_DERIVED_FROM } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_DERIVED_FROM.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_DERIVED_FROM = makeNamedNode(`${PROV_NAMESPACE}wasDerivedFrom`)

/**
 * Named node for `prov:wasQuotedFrom`.
 *
 * **Example** (Inspect `PROV_WAS_QUOTED_FROM`)
 *
 * ```ts
 * import { PROV_WAS_QUOTED_FROM } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_QUOTED_FROM.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_QUOTED_FROM = makeNamedNode(`${PROV_NAMESPACE}wasQuotedFrom`)

/**
 * Named node for `prov:wasRevisionOf`.
 *
 * **Example** (Inspect `PROV_WAS_REVISION_OF`)
 *
 * ```ts
 * import { PROV_WAS_REVISION_OF } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_WAS_REVISION_OF.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_WAS_REVISION_OF = makeNamedNode(`${PROV_NAMESPACE}wasRevisionOf`)

/**
 * Named node for `prov:generatedAtTime`.
 *
 * **Example** (Inspect `PROV_GENERATED_AT_TIME`)
 *
 * ```ts
 * import { PROV_GENERATED_AT_TIME } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_GENERATED_AT_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_GENERATED_AT_TIME = makeNamedNode(`${PROV_NAMESPACE}generatedAtTime`)

/**
 * Named node for `prov:invalidatedAtTime`.
 *
 * **Example** (Inspect `PROV_INVALIDATED_AT_TIME`)
 *
 * ```ts
 * import { PROV_INVALIDATED_AT_TIME } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_INVALIDATED_AT_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_INVALIDATED_AT_TIME = makeNamedNode(`${PROV_NAMESPACE}invalidatedAtTime`)

/**
 * Named node for `prov:startedAtTime`.
 *
 * **Example** (Inspect `PROV_STARTED_AT_TIME`)
 *
 * ```ts
 * import { PROV_STARTED_AT_TIME } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_STARTED_AT_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_STARTED_AT_TIME = makeNamedNode(`${PROV_NAMESPACE}startedAtTime`)

/**
 * Named node for `prov:endedAtTime`.
 *
 * **Example** (Inspect `PROV_ENDED_AT_TIME`)
 *
 * ```ts
 * import { PROV_ENDED_AT_TIME } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ENDED_AT_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ENDED_AT_TIME = makeNamedNode(`${PROV_NAMESPACE}endedAtTime`)

/**
 * Named node for `prov:atTime`.
 *
 * **Example** (Inspect `PROV_AT_TIME`)
 *
 * ```ts
 * import { PROV_AT_TIME } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_AT_TIME.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_AT_TIME = makeNamedNode(`${PROV_NAMESPACE}atTime`)

/**
 * Named node for `prov:value`.
 *
 * **Example** (Inspect `PROV_VALUE`)
 *
 * ```ts
 * import { PROV_VALUE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_VALUE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_VALUE = makeNamedNode(`${PROV_NAMESPACE}value`)

/**
 * Named node for `prov:hadPlan`.
 *
 * **Example** (Inspect `PROV_HAD_PLAN`)
 *
 * ```ts
 * import { PROV_HAD_PLAN } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_HAD_PLAN.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_HAD_PLAN = makeNamedNode(`${PROV_NAMESPACE}hadPlan`)

/**
 * Named node for `prov:qualifiedUsage`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_USAGE`)
 *
 * ```ts
 * import { PROV_QUALIFIED_USAGE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_USAGE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_USAGE = makeNamedNode(`${PROV_NAMESPACE}qualifiedUsage`)

/**
 * Named node for `prov:qualifiedGeneration`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_GENERATION`)
 *
 * ```ts
 * import { PROV_QUALIFIED_GENERATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_GENERATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_GENERATION = makeNamedNode(`${PROV_NAMESPACE}qualifiedGeneration`)

/**
 * Named node for `prov:qualifiedAssociation`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_ASSOCIATION`)
 *
 * ```ts
 * import { PROV_QUALIFIED_ASSOCIATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_ASSOCIATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_ASSOCIATION = makeNamedNode(`${PROV_NAMESPACE}qualifiedAssociation`)

/**
 * Named node for `prov:qualifiedAttribution`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_ATTRIBUTION`)
 *
 * ```ts
 * import { PROV_QUALIFIED_ATTRIBUTION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_ATTRIBUTION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_ATTRIBUTION = makeNamedNode(`${PROV_NAMESPACE}qualifiedAttribution`)

/**
 * Named node for `prov:qualifiedDerivation`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_DERIVATION`)
 *
 * ```ts
 * import { PROV_QUALIFIED_DERIVATION } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_DERIVATION.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_DERIVATION = makeNamedNode(`${PROV_NAMESPACE}qualifiedDerivation`)

/**
 * Named node for `prov:qualifiedPrimarySource`.
 *
 * **Example** (Inspect `PROV_QUALIFIED_PRIMARY_SOURCE`)
 *
 * ```ts
 * import { PROV_QUALIFIED_PRIMARY_SOURCE } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_QUALIFIED_PRIMARY_SOURCE.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_QUALIFIED_PRIMARY_SOURCE = makeNamedNode(`${PROV_NAMESPACE}qualifiedPrimarySource`)

/**
 * Named node for `prov:entity`.
 *
 * **Example** (Inspect `PROV_ENTITY_PROPERTY`)
 *
 * ```ts
 * import { PROV_ENTITY_PROPERTY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ENTITY_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ENTITY_PROPERTY = makeNamedNode(`${PROV_NAMESPACE}entity`)

/**
 * Named node for `prov:activity`.
 *
 * **Example** (Inspect `PROV_ACTIVITY_PROPERTY`)
 *
 * ```ts
 * import { PROV_ACTIVITY_PROPERTY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_ACTIVITY_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_ACTIVITY_PROPERTY = makeNamedNode(`${PROV_NAMESPACE}activity`)

/**
 * Named node for `prov:agent`.
 *
 * **Example** (Inspect `PROV_AGENT_PROPERTY`)
 *
 * ```ts
 * import { PROV_AGENT_PROPERTY } from "@beep/rdf/Vocab/Prov"
 *
 * PROV_AGENT_PROPERTY.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const PROV_AGENT_PROPERTY = makeNamedNode(`${PROV_NAMESPACE}agent`)
