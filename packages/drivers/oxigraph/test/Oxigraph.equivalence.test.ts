import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { OxigraphSparqlError } from "@beep/oxigraph/Oxigraph"

describe("Oxigraph declared-field equivalence", () => {
  it("treats field-equal errors as equivalent and field-different errors as distinct", () => {
    const a = OxigraphSparqlError.make({ message: "query failed", reason: "QueryFailed" })
    const b = OxigraphSparqlError.make({ message: "query failed", reason: "QueryFailed" })
    const c = OxigraphSparqlError.make({ message: "query failed", reason: "DatasetLoadFailed" })

    assertTrue(OxigraphSparqlError.equivalence(a, b))
    assertFalse(OxigraphSparqlError.equivalence(a, c))
  })
})
