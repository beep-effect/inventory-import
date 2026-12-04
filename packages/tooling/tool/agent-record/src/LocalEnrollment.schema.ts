/**
 * Public tool entry point for the machine enrollment shared with repository outcome readers.
 *
 * @packageDocumentation
 */

/**
 * One enrolled repository and its clones here
 *
 * @category models
 */
export { EnrolledRepository } from "@beep/agent-record-model/LocalEnrollment"

/**
 * The machine's enrollment, as its file holds it
 *
 * @category models
 */
export { LocalEnrollment } from "@beep/agent-record-model/LocalEnrollment"

/**
 * The enrollment file's text
 *
 * @category models
 */
export { LocalEnrollmentFromJson } from "@beep/agent-record-model/LocalEnrollment"

/**
 * The shared projection from a machine's local enrollment to the names it sends to the Worker.
 *
 * @category getters
 */
export { toEnrollment } from "@beep/agent-record-model/LocalEnrollment"
