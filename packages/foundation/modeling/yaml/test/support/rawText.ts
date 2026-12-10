/**
 * The raw text of the package's checked-in fixtures and sources, read from disk as bytes, so no newline is
 * normalised on the way in. A suite that compares positions with the source must read it here, never through a
 * loader that rewrites line endings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"

import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

const decoder = new TextDecoder()
const packageRoot = fileURLToPath(new URL("../../", import.meta.url))

/**
 * The entries of a folder, by its path from the package root, sorted by name, with whether each is a folder.
 *
 * @category accessors
 */
export const entriesIn = (relative: string): ReadonlyArray<{ readonly name: string; readonly folder: boolean }> =>
  BeepFileSystem.readdirSync(`${packageRoot}${relative}`, { withFileTypes: true }).pipe(
    Effect.runSync,
    A.map((entry) => ({ name: entry.name, folder: entry.isDirectory() })),
    A.sort(Order.mapInput(Order.String, (entry: { readonly name: string }) => entry.name))
  )

/**
 * The text of a file, by its path from the package root, decoded from its bytes as UTF-8.
 *
 * @category accessors
 */
export const readText = (relative: string): string =>
  decoder.decode(Effect.runSync(BeepFileSystem.readFileSync(`${packageRoot}${relative}`)))
