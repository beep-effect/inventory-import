/**
 * The short role labels shared by People and the test account choices.
 *
 * @packageDocumentation
 */

import type { Role } from "@inventory/kernel/Role"

/** The short label for each membership role. */
export const roleWords: Record<Role, string> = { viewer: "Viewer", editor: "Editor", admin: "Admin" }
