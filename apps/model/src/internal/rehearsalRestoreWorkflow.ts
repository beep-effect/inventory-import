/**
 * Private management Worker in the isolated account, with one Workflow and no HTTP handler.
 *
 * @packageDocumentation
 */

/**
 * The restore Workflow, the only class this Worker exports.
 *
 * @category services
 */
export { RestoreStagingObject } from "./rehearsalWorkflow.ts"

/**
 * The Worker's default export, empty: it serves no HTTP request.
 *
 * @category constants
 */
export default {}
