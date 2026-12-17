/**
 * Labels used to review an organization's directory changes.
 *
 * @packageDocumentation
 */

/** Directory review labels.
 *
 * @category constants
 */
export const directoryChangeWords = {
  heading: "Directory changes",
  pending: "Needs a decision",
  Deactivation: "Remove access",
  Reactivation: "Restore access as Viewer",
  noGrant: "Waiting for a directory role",
  ViewerGrant: "Change role to Viewer"
} as const
