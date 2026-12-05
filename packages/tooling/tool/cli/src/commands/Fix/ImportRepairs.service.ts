/**
 * The imports law's repairs of one text, in process: every Effect import made whole from its module's own path under
 * its one name, then every path and React import written as `docs/standards/imports.md` asks. They are the repairs
 * `bun run beep laws imports --write` makes, on a text given, with nothing written. The one thing not to break: a file
 * the law does not read comes back unchanged, and a repair that cannot be made whole leaves the text as it was.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import type { ImportsRepaired } from "./Fix.schema.ts"

/**
 * What the edit hook asks of the imports law's repairs.
 *
 * @category services
 */
export interface ImportRepairsShape {
  /**
   * The repairs of `input.source`, the Effect imports first and the paths after, with the repairs that changed it.
   * `input.file` is read as `SafeFixes` reads it: from the folder the command was started in, or absolute. A file the
   * law does not read (outside its folders, vendored, of another ending) comes back unchanged. It fails only when the
   * checkout cannot be read: its installed packages, its workspaces or its files.
   */
  readonly repairFile: (input: {
    readonly file: string
    readonly source: string
  }) => Effect.Effect<ImportsRepaired, RepoError>
}

/**
 * The imports law's repairs of one text.
 *
 * @category services
 */
export class ImportRepairs extends Context.Service<ImportRepairs, ImportRepairsShape>()($I.id("ImportRepairs")) {}
