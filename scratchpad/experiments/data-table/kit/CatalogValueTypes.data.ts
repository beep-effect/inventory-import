/**
 * The catalog's value types the table knows: its cost, and its day (through the P1 bridge).
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as SchemaAST from "effect/SchemaAST"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

import { Day } from "../core/Value/Value.model.ts"
import { ValueType, ValueTypes } from "../table/ValueType.ts"

/**
 * The catalog's cost: an exact decimal, matched by its identifier `UnitCost`.
 *
 * @category data
 * @since 0.0.0
 */
export const unitCostType = ValueType.of(UnitCost, { dataType: "Decimal" })

// PROVISIONAL P1 bridge: the catalog's IsoDate decodes to a plain string, and the table's Date is the branded Day.
// So this value type names Day with IsoDate's own identifier, read from its decoded side: a field of IsoDate derives
// as Date, and Day's guard checks its values. It goes when the brand is in @beep/schema. If IsoDate has no identifier,
// none is invented: the value type stays Unidentified, and the test that catalogValueTypes has no problems fails.
const isoDateIdentifier = SchemaAST.resolveIdentifier(SchemaAST.toType(IsoDate.ast))

/**
 * The catalog's day (`IsoDate`), as the table's `Day`.
 *
 * @category data
 * @since 0.0.0
 */
export const receivedDayType = ValueType.of(Day.annotate({ identifier: isoDateIdentifier }), { dataType: "Date" })

/**
 * The value types of the catalog, in one table: what the adapter matches the catalog's fields against.
 *
 * @category data
 * @since 0.0.0
 */
export const catalogValueTypes = ValueTypes.make([unitCostType, receivedDayType])
