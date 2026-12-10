/**
 * Tests proving the QuickBooks Online CLI coverage and drift rules reconcile all operations and refuse missing, duplicate or drifted operations.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { expectTypeOf } from "vitest"

import { diffInventories, reconcileCoverage } from "../src/commands/QuickBooksOnline/QuickBooksOnline.rules.ts"
import {
  CurationsFile,
  InventoryHttpMethod,
  InventoryOperation,
  InventoryOperationGroup,
  InventoryRequestEncoding,
  InventoryResponseEncoding,
  OperationInventory,
  OperationPrerequisites,
  QuickBooksCheckFinding
} from "../src/commands/QuickBooksOnline/QuickBooksOnline.schema.ts"

const makeOp = (overrides: {
  readonly operationId: string
  readonly resource?: string
  readonly action?: string
  readonly path?: string
  readonly publicExport?: string
  readonly streamExport?: O.Option<string>
  readonly contractTest?: string
}): InventoryOperation =>
  InventoryOperation.make({
    operationId: overrides.operationId,
    resource: O.getOrElse(O.fromUndefinedOr(overrides.resource), () => "CompanyInfo"),
    action: O.getOrElse(O.fromUndefinedOr(overrides.action), () => "Read"),
    group: InventoryOperationGroup.Enum.Entity,
    title: "Read companyinfo",
    method: InventoryHttpMethod.Enum.GET,
    path: O.getOrElse(O.fromUndefinedOr(overrides.path), () => "/v3/company/{realmId}/companyinfo/{realmId}"),
    staticQuery: {},
    sourceUrl: "https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/companyinfo",
    reviewDate: "2026-12-09",
    minorVersion: 75,
    requestEncoding: InventoryRequestEncoding.Enum.None,
    responseEncoding: InventoryResponseEncoding.Enum.JsonEntity,
    envelopeKey: "CompanyInfo",
    supportsRequestId: false,
    requestIdMaxLength: 0,
    allowEmptyEnvelope: false,
    supportsPagination: false,
    queryEntityName: "",
    prerequisites: OperationPrerequisites.none,
    publicExport: O.getOrElse(O.fromUndefinedOr(overrides.publicExport), () => overrides.operationId),
    streamExport: O.getOrElse(O.fromUndefinedOr(overrides.streamExport), () => O.none<string>()),
    contractTest: O.getOrElse(O.fromUndefinedOr(overrides.contractTest), () => `wire:${overrides.operationId}`)
  })

const makeInventory = (operations: ReadonlyArray<InventoryOperation>): OperationInventory =>
  OperationInventory.make({
    minorVersion: 75,
    reviewDate: "2026-12-09",
    resourceCount: 1,
    operationCount: operations.length,
    operations
  })

describe("QuickBooks Online CLI coverage and drift checks", () => {
  it("keeps the encoded inventory, curation and diagnostic contracts in sync", () => {
    expectTypeOf<OperationInventory.Encoded>().toEqualTypeOf<typeof OperationInventory.Encoded>()
    expectTypeOf<CurationsFile.Encoded>().toEqualTypeOf<typeof CurationsFile.Encoded>()
    expectTypeOf<QuickBooksCheckFinding.Encoded>().toEqualTypeOf<typeof QuickBooksCheckFinding.Encoded>()
  })

  it("passes when every operation reconciles 1-to-1 with a public export and wire test", () => {
    const op = makeOp({ operationId: "readCompanyInfo" })
    const findings = reconcileCoverage({
      inventory: makeInventory([op]),
      exportedNames: ["readCompanyInfo"],
      contractTestIds: ["wire:readCompanyInfo"]
    })
    expect(A.isReadonlyArrayEmpty(findings)).toBe(true)
  })

  it("fails on missing public export, missing stream export, missing wire test and uninventoried export", () => {
    const op = makeOp({
      operationId: "queryCustomer",
      resource: "Customer",
      action: "Query",
      path: "/v3/company/{realmId}/query",
      streamExport: O.some("queryCustomerStream")
    })
    const findings = reconcileCoverage({
      inventory: makeInventory([op]),
      exportedNames: ["rogueExport"],
      contractTestIds: []
    })
    const codes = A.map(findings, (f) => f.code)
    expect(codes).toContain("MissingPublicExport")
    expect(codes).toContain("MissingStreamExport")
    expect(codes).toContain("MissingContractTest")
    expect(codes).toContain("UninventoriedExport")
  })

  it("fails on duplicate operationId or duplicate (resource, action, method, path) composite key", () => {
    const first = makeOp({ operationId: "readCompanyInfo" })
    const dupId = makeOp({ operationId: "readCompanyInfo", action: "ReadAlt", path: "/v3/company/{realmId}/alt" })
    const dupComposite = makeOp({ operationId: "readCompanyInfoAgain" })

    const findings = reconcileCoverage({
      inventory: makeInventory([first, dupId, dupComposite]),
      exportedNames: ["readCompanyInfo", "readCompanyInfoAgain"],
      contractTestIds: ["wire:readCompanyInfo", "wire:readCompanyInfoAgain"]
    })
    const codes = A.map(findings, (f) => f.code)
    expect(codes).toContain("DuplicateOperationId")
    expect(codes).toContain("DuplicateCompositeKey")
  })

  it("produces a visible diff when a new upstream operation appears", () => {
    const baseOp = makeOp({ operationId: "readCompanyInfo" })
    const newOp = makeOp({
      operationId: "readNewEntity",
      resource: "NewEntity",
      action: "Read",
      path: "/v3/company/{realmId}/newentity/{entityId}"
    })
    const diffs = diffInventories({
      expected: makeInventory([baseOp, newOp]),
      actual: makeInventory([baseOp])
    })
    expect(A.map(diffs, (f) => f.code)).toEqual(["OperationAddedUpstream"])
    expect(diffs[0]?.message).toContain("readNewEntity")
  })
})
