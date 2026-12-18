/**
 * The query keys of the access screens, the words of each role and what a held Remove says, in a module with no runtime
 * import: the session controller is in the first download, which carries neither Effect's HTTP code nor the contract.
 *
 * @packageDocumentation
 */

import type { Role } from "@inventory/kernel/Role"

/**
 * The keys the access screens cache under. A change to who is in the organization makes `people` stale and writes an
 * audit line, so `activity` too.
 *
 * @category constants
 */
export const accessKeys = {
  /** Who is signed in and as whom (`useSession`): fetched once per page load, dropped on sign-in or a switch. */
  session: ["identity", "session"],
  members: ["identity", "members"],
  activity: ["activity"],
  people: ["people"],
  directoryChanges: ["people", "directory-changes"],
  teams: ["people", "teams"],
  roles: ["people", "roles"]
} as const

/**
 * The short label for each membership {@link Role}, shared by People and the test account choices.
 *
 * @category constants
 */
export const roleWords = { viewer: "Viewer", editor: "Editor", admin: "Admin" } as const satisfies Record<Role, string>
