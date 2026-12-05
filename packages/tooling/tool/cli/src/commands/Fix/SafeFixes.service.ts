/**
 * The safe fixes of one file: its text read once, parsed once, given to every law that has a `fix`, the rewrites
 * written through the one applier, pass after pass until a pass writes nothing or the cap is reached. It formats
 * nothing: the caller runs oxfmt once after. The one thing not to break: it never fails on a file, so a text that
 * cannot be read, or rewrites that meet, leave the text as it was.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../../internal/identity.ts"
import type { FixOutcome } from "./Fix.schema.ts"

/**
 * What the edit hook and `lint:fix` ask of the safe fixes.
 *
 * @category services
 */
export interface SafeFixesShape {
  /**
   * The safe fixes of every law that reads `input.file` (a path from the repository's root) applied to `input.source`,
   * pass after pass, with what was written, what was left and how it ended. Nothing is written to the file.
   */
  readonly fixFile: (input: { readonly file: string; readonly source: string }) => Effect.Effect<FixOutcome>
}

/**
 * The safe fixes of one file.
 *
 * @category services
 */
export class SafeFixes extends Context.Service<SafeFixes, SafeFixesShape>()($I.id("SafeFixes")) {}
