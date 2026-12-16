/**
 * Private management Worker in the source account, with one Workflow and no HTTP handler.
 *
 * @packageDocumentation
 */

/**
 * The capture Workflow, the only class this Worker exports.
 *
 * @category services
 */
export { CaptureStagingObject } from "./rehearsalWorkflow.ts"

/**
 * The Worker's default export, empty: it serves no HTTP request.
 *
 * @category constants
 */
export default {}
