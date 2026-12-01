/**
 * The short role labels shared by People and the test account choices, and what each role may do, as People's role
 * boxes say it.
 *
 * @packageDocumentation
 */

import { Role } from "@inventory/kernel/Role"

/** The short label for each membership role. */
export const roleWords = Role.match({ viewer: () => "Viewer", editor: () => "Editor", admin: () => "Admin" })

/** What each role may do, as the role boxes say it beside its label. */
export const roleCapabilities = Role.match({
  viewer: () => "can look",
  editor: () => "can import",
  admin: () => "can manage people"
})
