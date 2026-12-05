/**
 * The production build on this machine, started by the preview command. Its own local database and model records
 * persist across starts. The local providers and personal-stage guard are shared with the development stack.
 *
 * @packageDocumentation
 */

import { localStack } from "./InventoryLocal.stack.ts"

/**
 * The isolated inventory stack used by the preview entry point.
 *
 * @category programs
 */
export default localStack("inventory-preview")
