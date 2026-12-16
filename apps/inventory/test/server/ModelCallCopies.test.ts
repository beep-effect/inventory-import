/**
 * The day's limit of model calls is written in two places, because the boundaries law lets no model read another
 * context's contract: the usage contract (the one the Usage model and the allowance's gateway read) and the catalog's
 * in-memory ports. Only an app may read both, so the comparison is here. A change to either limit must keep their values in agreement.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { offline } from "@inventory/catalog-domain/Catalog.memory"
import * as Usage from "@inventory/usage-contract/Allowance/ModelCall.payload"

describe("the copies of the day's model calls", () => {
  it("the catalog's in-memory limit is the usage contract's", () => {
    expect(offline.calls).toEqual(Usage.dailyModelCalls)
  })
})
