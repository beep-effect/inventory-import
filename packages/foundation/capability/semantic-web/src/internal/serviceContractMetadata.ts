/**
 * The semantic metadata every service-contract schema of this package carries: one maker per contract module, so each
 * schema states only its own name and overview.
 *
 * @packageDocumentation
 */

import type { SemanticSchemaMetadata, SemanticSchemaMetadataAnnotationPayload } from "@beep/rdf/SemanticSchemaMetadata"
import { makeSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"

/**
 * The metadata maker of one contract module: it takes what the module says of all its schemas (the specifications,
 * the equivalence basis, the representations and notes), and gives the metadata of one schema from its name and
 * overview, always a stable service contract.
 *
 * **Gotchas**
 *
 * Validation runs when a schema is declared: a payload the metadata schema refuses fails the module's import.
 *
 * @see {@link makeSemanticSchemaMetadata} for the validation that runs when the module loads
 * @category constructors
 */
export const serviceContractMetadata =
  (
    facts: Pick<
      SemanticSchemaMetadata.Encoded,
      "specifications" | "equivalenceBasis" | "representations" | "implementationNotes" | "canonicalizationRequired"
    >
  ) =>
  (schema: { readonly canonicalName: string; readonly overview: string }): SemanticSchemaMetadataAnnotationPayload =>
    makeSemanticSchemaMetadata({
      ...facts,
      kind: "ServiceContract",
      status: "Stable",
      canonicalName: schema.canonicalName,
      overview: schema.overview
    })
