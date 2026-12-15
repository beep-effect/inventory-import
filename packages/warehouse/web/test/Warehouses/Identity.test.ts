/**
 * `@inventory/warehouse-web` resolves, its identity composes and its first module's data file names the
 * module: the package's first test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { moduleName } from "../../src/Warehouses/Warehouses.data.ts"
import { $I } from "../../src/internal/identity.ts"

describe("@inventory/warehouse-web", () => {
  it("composes its identifiers under its own path", () => {
    expect($I.id("Smoke")).toBe("@inventory/warehouse-web/Smoke")
    expect($I.requestContext("Actor", "CurrentActor")).toBe("@inventory/warehouse-web/Actor/CurrentActor")
  })

  it("names its first module as its folder is named", () => {
    expect(moduleName).toBe("Warehouses")
  })
})
