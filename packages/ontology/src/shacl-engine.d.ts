/**
 * The RDF/JS surface used by the stored catalog gate.
 *
 * @packageDocumentation
 */

declare module "shacl-engine" {
  import type { DataFactory, Store } from "n3"
  export class Validator {
    constructor(shapes: Store, options: { factory: typeof DataFactory })
    validate(input: { dataset: Store }): Promise<{
      conforms: boolean
      results: ReadonlyArray<{
        focusNode: { term: { value: string } }
        path?: ReadonlyArray<{ predicates: ReadonlyArray<{ value: string }> }>
      }>
    }>
  }
}
