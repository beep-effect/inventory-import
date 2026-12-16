/**
 * Column sets more than one catalog table stores under the same names and types.
 *
 * @packageDocumentation
 */

import { text } from "drizzle-orm/sqlite-core"

/**
 * The descriptive values of an item that a stored item and its kept earlier values both hold.
 *
 * **Gotchas**
 *
 * Each call builds new columns: a column builder belongs to the one table it is declared in.
 *
 * @category constructors
 */
export const itemValueColumns = () => ({
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").notNull(),
  uom: text("uom").notNull(),
  unitCost: text("unitCost").notNull()
})

/**
 * The import a confirm wrote and who confirmed it when.
 *
 * **Gotchas**
 *
 * Each call builds new columns: a column builder belongs to the one table it is declared in.
 *
 * @category constructors
 */
export const confirmedColumns = () => ({
  importId: text("importId").notNull(),
  confirmedById: text("confirmedById").notNull(),
  confirmedByName: text("confirmedByName").notNull(),
  confirmedAt: text("confirmedAt").notNull()
})
