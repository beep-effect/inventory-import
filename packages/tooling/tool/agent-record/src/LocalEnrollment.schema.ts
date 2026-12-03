/**
 * Public tool entry point for the machine enrollment shared with repository outcome readers.
 *
 * @packageDocumentation
 */

export { EnrolledRepository, LocalEnrollment, LocalEnrollmentFromJson } from "@beep/agent-record-model/LocalEnrollment"

/**
 * The shared projection from a machine's local enrollment to the names it sends to the Worker.
 *
 * @category getters
 */
export { toEnrollment } from "@beep/agent-record-model/LocalEnrollment"
