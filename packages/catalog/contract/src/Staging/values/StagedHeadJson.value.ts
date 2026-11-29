/**
 * A staged head as the server stores it, beside its rows: `StagedHead` as JSON text. The one thing not to break: it
 * reads every note a stored file has.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StagedHead } from "./StagedHead.value.ts"

/**
 * A staged head as the server stores it, beside its rows: `StagedHead` as JSON text. It reads every note a stored file
 * has, so a file staged before `maxNotes` still opens.
 */
export const StagedHeadJson = S.fromJsonString(StagedHead)
