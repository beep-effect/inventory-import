import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import type * as Equivalence from "effect/Equivalence"

import { CanonicalizationError } from "@beep/semantic-web/services/canonicalization"
import { ShaclValidationError } from "@beep/semantic-web/services/shacl-validation"
import { SparqlQueryError } from "@beep/semantic-web/services/sparql-query"

const expectDeclaredEquivalence = <A>(cases: {
  readonly same: Equivalence.Equivalence<A>
  readonly first: A
  readonly second: A
  readonly different: A
}): void => {
  assertTrue(cases.same(cases.first, cases.second))
  assertFalse(cases.same(cases.first, cases.different))
}

describe("@beep/semantic-web tagged-error declared equivalence", () => {
  it("compares canonicalization, SHACL, and SPARQL errors by declared fields", () => {
    expectDeclaredEquivalence({
      same: CanonicalizationError.equivalence,
      first: CanonicalizationError.make({ message: "Unsupported algorithm", reason: "UnsupportedAlgorithm" }),
      second: CanonicalizationError.make({ message: "Unsupported algorithm", reason: "UnsupportedAlgorithm" }),
      different: CanonicalizationError.make({ message: "Fingerprint failed", reason: "FingerprintFailure" })
    })
    expectDeclaredEquivalence({
      same: ShaclValidationError.equivalence,
      first: ShaclValidationError.make({ message: "Shape invalid", reason: "InvalidShape" }),
      second: ShaclValidationError.make({ message: "Shape invalid", reason: "InvalidShape" }),
      different: ShaclValidationError.make({ message: "Engine failed", reason: "EngineFailure" })
    })
    expectDeclaredEquivalence({
      same: SparqlQueryError.equivalence,
      first: SparqlQueryError.make({ message: "Profile unsupported", reason: "UnsupportedProfile" }),
      second: SparqlQueryError.make({ message: "Profile unsupported", reason: "UnsupportedProfile" }),
      different: SparqlQueryError.make({ message: "Query unimplemented", reason: "Unimplemented" })
    })
  })
})
