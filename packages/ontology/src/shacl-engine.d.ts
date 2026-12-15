/**
 * The RDF/JS surface used by the stored catalog gate.
 *
 * @packageDocumentation
 */

declare module "shacl-engine" {
  import type * as Effect from "effect/Effect"

  import type { DataFactory, Store } from "n3"
  interface ValidationReport {
    conforms: boolean
    results: ReadonlyArray<{
      focusNode: { term: { value: string } }
      path?: ReadonlyArray<{ predicates: ReadonlyArray<{ value: string }> }>
    }>
  }
  // The engine is consumed only by Effect.promise. Use its asynchronous evaluator result at this boundary.
  type ValidationResult = ReturnType<Parameters<typeof Effect.promise<ValidationReport>>[0]>
  export class Validator {
    constructor(shapes: Store, options: { factory: typeof DataFactory })
    validate(input: { dataset: Store }): ValidationResult
  }
}
