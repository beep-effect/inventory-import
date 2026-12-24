/**
 * Browser queries and the reply decoder from the two supported Items previews.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaRepresentation from "effect/SchemaRepresentation"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import wire from "./items-page.json"
import { rows } from "./mcp.ts"

/**
 * The first working Items preview and the last one deployed before merge.
 *
 * @category constants
 */
export const previews = [
  { role: "oldest supported", revision: "4f554977b68c9bae782cab0b46a5adb4bba48511", deployment: 8561687295 },
  { role: "previous deployed", revision: "0e36bb0a0c25d7057e4384c53941d197b139a672", deployment: 8564085337 }
] as const

/**
 * The browser sends empty text when the search box is clear.
 *
 * @category constants
 */
const first = { page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "" } as const

/**
 * Search and filter the confirmed sample as the table does.
 *
 * @category constants
 */
const filtered = {
  ...first,
  search: "oak",
  sorting: [{ id: "unitCost", desc: true }],
  filters: [
    { id: "unitCost", value: "500", variant: "number", operator: "gt" },
    { id: "category", value: ["finished-goods"], variant: "select", operator: "inArray" }
  ]
} as const

/**
 * One receipt or a list may accompany the query. Neither is needed on the first visit.
 *
 * @category constants
 */
export const requests = {
  initial: { input: first },
  sorted: { input: filtered, atLeast: [] },
  empty: { input: { ...first, search: "nonexistentquartzite" } },
  smallest: { input: { ...first, perPage: 1 }, atLeast: { stream: "item", version: 1 } },
  largest: {
    input: { ...first, page: 100000, perPage: 50, joinOperator: "or" },
    atLeast: [{ stream: "item", version: 2 }]
  }
} as const

/**
 * Historical replies include the empty page and exact decimal digits beyond floating point precision.
 *
 * @category constants
 */
export const replies = {
  populated: { data: rows.prairie, pageCount: 1, total: 1 },
  empty: { data: [], pageCount: 0, total: 0 }
} as const

/**
 * The browser's ItemPage decoder with its original fields.
 *
 * **Details**
 *
 * Check the captured wire schema first so changing the shared {@link StoredItem} codec cannot silently relax
 * the old row requirements.
 *
 * @see {@link BrowserPage.Encoded} for the `data`, `pageCount` and `total` fields
 * @category models
 */
export class BrowserPage extends S.Opaque<BrowserPage, { readonly brand: unique symbol }>()(
  S.Struct({ data: S.Array(StoredItem), pageCount: S.Natural, total: S.Natural })
) {
  static readonly decode = S.decodeUnknownOption(this)
  static readonly accepts = S.is(
    SchemaRepresentation.fromJsonSchemaDocument({ ...wire.output, dialect: "draft-2020-12" }, { patterns: "apply" })
  )
}
export declare namespace BrowserPage {
  /**
   * The page on the wire before the browser reads its items.
   *
   * @see {@link BrowserPage} for the schema that checks the `data`, `pageCount` and `total` fields
   * @category models
   */
  export interface Encoded {
    readonly data: ReadonlyArray<StoredItem.Encoded>
    readonly pageCount: number
    readonly total: number
  }
}

/**
 * The historical server's request schema, independent of the current query fields.
 *
 * @category predicates
 */
export const acceptedRequest = S.is(
  SchemaRepresentation.fromJsonSchemaDocument({ ...wire.input, dialect: "draft-2020-12" }, { patterns: "apply" })
)
