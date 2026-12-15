/**
 * The package's tagged errors compare by their sanitized fields, and an opaque cause never decides equality.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
import { SourceTextResolverError } from "@beep/file-processing/SourceText/SourceText"

const expectDeclaredEquivalence = <Schema extends S.Top>(input: {
  readonly schema: Schema
  readonly first: Schema["Type"]
  readonly second: Schema["Type"]
  readonly different: Schema["Type"]
}): void => {
  const same = S.toEquivalence(input.schema)

  assertTrue(same(input.first, input.second))
  assertFalse(same(input.first, input.different))
}

describe("@beep/file-processing tagged-error declared equivalence", () => {
  it("compares operation errors by their sanitized fields", () => {
    expectDeclaredEquivalence({
      schema: FileProcessingOperationError,
      first: FileProcessingOperationError.fromReason("EngineUnavailable", { message: "Engine unavailable" }),
      second: FileProcessingOperationError.fromReason("EngineUnavailable", { message: "Engine unavailable" }),
      different: FileProcessingOperationError.fromReason("OperationTimedOut", { message: "Operation timed out" })
    })
  })

  it("ignores opaque causes in path-safety and source-text errors", () => {
    expectDeclaredEquivalence({
      schema: PathSafetyError,
      first: PathSafetyError.make({
        candidate: "../secret",
        cause: O.some({ side: "left" }),
        message: "Path rejected",
        reason: "CandidateNotResolvable",
        resolved: O.none(),
        root: "/srv/data"
      }),
      second: PathSafetyError.make({
        candidate: "../secret",
        cause: O.some({ side: "right" }),
        message: "Path rejected",
        reason: "CandidateNotResolvable",
        resolved: O.none(),
        root: "/srv/data"
      }),
      different: PathSafetyError.make({
        candidate: "../other",
        cause: O.none(),
        message: "Path rejected",
        reason: "CandidateNotResolvable",
        resolved: O.none(),
        root: "/srv/data"
      })
    })
    expectDeclaredEquivalence({
      schema: SourceTextResolverError,
      first: SourceTextResolverError.new("SourceUnavailable", {
        message: "Source unavailable",
        cause: { side: "left" }
      }),
      second: SourceTextResolverError.new("SourceUnavailable", {
        message: "Source unavailable",
        cause: { side: "right" }
      }),
      different: SourceTextResolverError.new("TextUnavailable", {
        message: "Text unavailable",
        cause: { side: "left" }
      })
    })
  })
})
