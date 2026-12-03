/**
 * The keys the ontology pointers put on a schema, named to Effect's annotations with the types the helpers return:
 * `term` (from `aboutClass`, `aboutProperty` and `aboutScheme`), `path` (from `aboutPath`) and `noTerm` (from
 * `noTerm`). The composer checks a record's keys against the ones Effect knows, so a key a package adds is declared
 * where its maker lives: in the package this stands in `@beep/vocabulary`'s `Pointer.ts`, beside `TermMark`.
 *
 * @packageDocumentation
 */

import type { LiftPath, NoTermRead } from "@beep/vocabulary/Pointer"

declare module "effect/Schema" {
  namespace Annotations {
    interface Annotations {
      readonly term?: string
      readonly path?: LiftPath<string, string, string>
      readonly noTerm?: NoTermRead.Encoded
    }
  }
}
