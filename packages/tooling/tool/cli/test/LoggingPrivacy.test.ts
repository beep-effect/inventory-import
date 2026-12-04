/**
 * The logging privacy laws report the source line of each planted breach.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import {
  logKeysSpec,
  logPayloadsSpec,
  redactedOpeningsSpec,
  schemaReportInputSpec
} from "../src/commands/Laws/LoggingPrivacy.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"

const findings = (spec: ListedSpec) => (source: string) =>
  foundIn(readListed({ file: "packages/example/src/example.ts", source }, spec.offsets))

describe("laws logging-privacy", () => {
  it("refuses untyped detail even when its name is cause", () => {
    expect(
      findings(logPayloadsSpec)(`const refused = (cause: unknown) => Effect.logWarning("Refused", cause)
const object = Effect.logWithLevel("Warn")("Refused", { proof: "synthetic" })
const recovered = work.pipe(Effect.catchCause((why) => Effect.logError("Failed", why)))
class Report extends S.TaggedError()("Report", { count: S.Int }) {}
const bounded = Effect.logWarning("Refused", Report.make({ count: 3 }))
const unbounded = Effect.logWarning("Refused", Report.make({ reason: "synthetic" }))`)
    ).toEqual([1, 2, 6])
  })

  it("requires a string as the log message", () => {
    expect(
      findings(logPayloadsSpec)(`const refused = (failure: unknown) => Effect.logWarning(failure)
const whole = { private: "synthetic" }
Effect.logWarning(whole)
const said = "Refused"
Effect.logWarning(said)
const report = (message: string) => Effect.logError(message)`)
    ).toEqual([1, 3])
  })

  it("refuses unregistered and unresolved annotation keys", () => {
    expect(
      findings(logKeysSpec)(`Effect.annotateLogs("error.type", "ReadFailed")
Effect.annotateLogs("email", "synthetic")
Effect.annotateLogs({ "error.kind": "failure", username: "synthetic" })
Effect.annotateLogs({ ...metadata })
Span.logAnnotations(identity)`)
    ).toEqual([2, 3, 4])
  })

  it("refuses opening a Redacted value under a string conversion or telemetry call", () => {
    expect(
      findings(redactedOpeningsSpec)(
        A.join(
          [
            "const value = `secret: ${Redacted.value(secret)}`",
            "const converted = String(Redacted.value(secret))",
            'Effect.logWarning("Missing", secret.pipe(Redacted.value))',
            'Span.before({ "error.type": Redacted["value"](secret) })',
            "request({ password: Redacted.value(secret) })"
          ],
          "\n"
        )
      )
    ).toEqual([1, 2, 3, 4])
  })

  it("refuses decode options that can print the input", () => {
    expect(
      findings(schemaReportInputSpec)(`S.decodeUnknownEffect(Email)(candidate, { reportInput: true })
S.decodeUnknownEffect(Email)(candidate, { "reportInput": reveal })
S.decodeUnknownEffect(Email)(candidate, { reportInput: false })
S.decodeUnknownEffect(Email)(candidate)`)
    ).toEqual([1, 2])
  })
})
