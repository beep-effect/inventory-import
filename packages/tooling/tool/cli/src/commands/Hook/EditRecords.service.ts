/**
 * The edit hook's record: one line a call, appended to `<git common dir>/beep/edit-hook.ndjson`, the one file every
 * worktree of the clone shares. The one thing not to break: appending never fails the hook, and a line holds law names
 * and counts, never a path or code.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../../internal/identity.ts"
import type { EditRecord } from "./EditOnce.schema.ts"

/**
 * What the edit hook asks of its record.
 *
 * @category services
 */
export interface EditRecordsShape {
  /**
   * Appends one line: the record encoded as JSON, in one write to the file opened for appending, so a line another
   * agent's hook appends at the same moment never cuts into it. A line that cannot be written is dropped.
   */
  readonly append: (record: EditRecord) => Effect.Effect<void>
}

/**
 * The edit hook's record.
 *
 * @category services
 */
export class EditRecords extends Context.Service<EditRecords, EditRecordsShape>()($I.id("EditRecords")) {}
