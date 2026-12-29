/**
 * The files no pull request may change until a named time, each group with its reason and the goal it serves.
 *
 * **Details**
 *
 * `orchestrator ready` blocks a pull request that changes one of them, and says of an entry whose time has ended that
 * it can be removed. A frozen file is one whose change would start a running measurement again.
 *
 * @packageDocumentation
 */

import type { FrozenFiles } from "./Ready.schema.ts"

/**
 * Every freeze, the ended ones until someone removes them. There is none.
 *
 * @category constants
 */
export const frozenFiles: ReadonlyArray<FrozenFiles> = []
