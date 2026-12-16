/**
 * What an import's confirm, reopen or take-back asks for again besides the import itself. The rule this file protects:
 * after any of the three, the lists of open and past imports and the audit trail are never left as they were.
 *
 * @packageDocumentation
 */

import { catalogKeys } from "../Catalog.data.ts"

/**
 * What a confirm, a reopen or a take-back changes besides the import itself: what lists it and what it wrote.
 *
 * @category constants
 */
export const afterImportChange = [
  ...catalogKeys.openImports,
  ...catalogKeys.pastImports,
  ...catalogKeys.activity
] as const
