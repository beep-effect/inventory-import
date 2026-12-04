/**
 * Read session evidence for a single repository from the local Witness generation.
 *
 * @packageDocumentation
 */

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { readWitnessSessions } from "./Parquet.task.ts"

/**
 * Decode only the enrolled repository's session witnesses from one pinned table generation.
 *
 * @category programs
 */
export const repositorySessions = (input: { readonly tables: string; readonly repository: string }) =>
  readWitnessSessions({
    tables: input.tables,
    selection: { repository: input.repository },
    unavailable: () => ViewStopped.make({ reason: "The session Witness partition could not be read." })
  })
