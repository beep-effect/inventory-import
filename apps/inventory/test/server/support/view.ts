/**
 * A request to the table assistant as a page sends it: a POST any member may send, so the server tests use it to stand
 * for every write. Typed as the contract's encoded `ViewRequest`, so a field renamed there fails here.
 *
 * @packageDocumentation
 */

import type { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"

/** The assistant asked `prompt` about the Items table, one Name column in its catalogue. */
export const viewRequest = (prompt: string): ViewRequest.Encoded => ({
  prompt,
  table: "Items",
  columns: [{ id: "name", label: "Name", type: "Text", sortable: true, hideable: false, operators: [], values: [] }],
  searchable: false
})
