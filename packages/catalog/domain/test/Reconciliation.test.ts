/**
 * When a copy of the inventory may be called complete: only when it stands at the same place of the same log and
 * holds the same items.
 */
import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ComparisonDigest } from "@inventory/catalog-contract/Comparison/values/ComparisonDigest.value"
import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { Count } from "@inventory/catalog-contract/Item/values/Count.value"
import { reconcile } from "@inventory/catalog-domain/Comparison/Reconciliation.rules"
import { OrganizationId } from "@inventory/kernel/Ids"

const cut = SourceCut.make({
  organizationId: OrganizationId.make("org_prairie"),
  source: ComparisonSourceId.make(Str.repeat("a", 32)),
  position: LogPosition.make(7),
  count: Count.make(2),
  digest: ComparisonDigest.make(`v1:${Str.repeat("a", 64)}`)
})
const marker = CoverageMarker.make({
  generation: ComparisonGenerationId.make("10000000-0000-4000-8000-000000000001"),
  cut
})
const copy = O.some(marker)

const against = (inventory: SourceCut) => reconcile({ inventory: O.some(inventory), copy })

it("matches a copy with the same log, position, count and digest", () => {
  expect(reconcile({ inventory: O.some(cut), copy })).toEqual({ kind: "Matches", marker: marker })
})

it("waits for a copy at another position, whatever it holds", () => {
  const position = LogPosition.make(8)
  expect(against(SourceCut.make(Struct.assign(cut, { position }))).kind).toBe("Lagging")
  expect(against(SourceCut.make(Struct.assign(cut, { position, count: Count.make(3) }))).kind).toBe("Lagging")
})

it("differs at the same position when the count or the digest is another", () => {
  expect(against(SourceCut.make(Struct.assign(cut, { count: Count.make(3) }))).kind).toBe("Differs")
  expect(
    against(SourceCut.make(Struct.assign(cut, { digest: ComparisonDigest.make(`v1:${Str.repeat("b", 64)}`) }))).kind
  ).toBe("Differs")
})

it("differs for another log, though the positions differ as well", () => {
  const source = ComparisonSourceId.make(Str.repeat("b", 32))
  expect(against(SourceCut.make(Struct.assign(cut, { source, position: LogPosition.make(1) }))).kind).toBe("Differs")
})

it("has nothing to compare when either side is not there", () => {
  expect(reconcile({ inventory: O.none(), copy }).kind).toBe("Absent")
  expect(reconcile({ inventory: O.some(cut), copy: O.none() }).kind).toBe("Absent")
})
