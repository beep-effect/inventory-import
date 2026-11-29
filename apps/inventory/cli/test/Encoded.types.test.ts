/**
 * Each of the CLI's errors' written-out `Encoded` compared with the schema's own encoded type, so one that drifts fails
 * the type-check: the shape `bun run beep laws encoded --write` generates for a package (goals/shape-rules, R4 and R5),
 * written by hand because that law reads no CLI of an app.
 *
 * @packageDocumentation
 */

import { describe, expectTypeOf, it } from "vitest"

import type * as M0 from "../src/Cli.errors.ts"

describe("each written-out Encoded", () => {
  it("is its schema's own encoded type", () => {
    expectTypeOf<M0.CheckFailed.Encoded>().toEqualTypeOf<typeof M0.CheckFailed.Encoded>()
    expectTypeOf<M0.CommandFailed.Encoded>().toEqualTypeOf<typeof M0.CommandFailed.Encoded>()
    expectTypeOf<M0.ToolExited.Encoded>().toEqualTypeOf<typeof M0.ToolExited.Encoded>()
    expectTypeOf<M0.ToolUnstarted.Encoded>().toEqualTypeOf<typeof M0.ToolUnstarted.Encoded>()
  })
})
