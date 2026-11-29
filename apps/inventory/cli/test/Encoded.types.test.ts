/**
 * Each written-out `Encoded` of the CLI's errors and the journeys' compared with the schema's own encoded type, so one
 * that drifts fails the type-check: the shape `bun run beep laws encoded --write` generates for a package
 * (goals/shape-rules, R4 and R5), written by hand because that law reads no CLI of an app.
 *
 * @packageDocumentation
 */

import { describe, expectTypeOf, it } from "vitest"

import type * as M0 from "../src/Cli.errors.ts"
import type * as M1 from "../src/commands/Journey/Journey.errors.ts"

describe("each written-out Encoded", () => {
  it("is its schema's own encoded type", () => {
    expectTypeOf<M0.CheckFailed.Encoded>().toEqualTypeOf<typeof M0.CheckFailed.Encoded>()
    expectTypeOf<M0.CommandFailed.Encoded>().toEqualTypeOf<typeof M0.CommandFailed.Encoded>()
    expectTypeOf<M0.ToolExited.Encoded>().toEqualTypeOf<typeof M0.ToolExited.Encoded>()
    expectTypeOf<M0.ToolUnstarted.Encoded>().toEqualTypeOf<typeof M0.ToolUnstarted.Encoded>()
    expectTypeOf<M1.BrowserMissing.Encoded>().toEqualTypeOf<typeof M1.BrowserMissing.Encoded>()
    expectTypeOf<M1.JourneyFailed.Encoded>().toEqualTypeOf<typeof M1.JourneyFailed.Encoded>()
    expectTypeOf<M1.ServerLate.Encoded>().toEqualTypeOf<typeof M1.ServerLate.Encoded>()
    expectTypeOf<M1.ServerStopped.Encoded>().toEqualTypeOf<typeof M1.ServerStopped.Encoded>()
    expectTypeOf<M1.StepThrew.Encoded>().toEqualTypeOf<typeof M1.StepThrew.Encoded>()
  })
})
