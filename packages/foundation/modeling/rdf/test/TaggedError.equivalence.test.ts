import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import { pipe } from "effect/Function"

import { ProvRdfCodecError } from "@beep/rdf/ProvRdf"

describe("@beep/rdf tagged-error declared equivalence", () => {
  it("compares PROV RDF codec errors by declared message", () => {
    const first = ProvRdfCodecError.make({ message: "Unsupported PROV record" })
    const second = ProvRdfCodecError.make({ message: "Unsupported PROV record" })
    const different = ProvRdfCodecError.make({ message: "Invalid PROV relation" })

    pipe(ProvRdfCodecError.equivalence(first, second), assertTrue)
    pipe(ProvRdfCodecError.equivalence(first, different), assertFalse)
  })
})
