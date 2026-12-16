/**
 * Default columns for the decisions table.
 *
 * @packageDocumentation
 */

import * as English from "@beep/locale/English"

import { decisionColumnsFor } from "./ImportDecisionsTable.rules.ts"

/**
 * The English columns used by the skeleton and the default list.
 *
 * @category constants
 */
export const importDecisionColumns = decisionColumnsFor(English.words)
