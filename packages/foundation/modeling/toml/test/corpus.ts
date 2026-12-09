import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

const VALID_ROOT = fileURLToPath(new URL("./fixtures/toml-test/valid/", import.meta.url))
const INVALID_ROOT = fileURLToPath(new URL("./fixtures/toml-test/invalid/", import.meta.url))
const decoder = new TextDecoder()

const filesUnder: {
  (prefix: string): (directory: string) => ReadonlyArray<string>
  (directory: string, prefix: string): ReadonlyArray<string>
} = dual(2, (directory: string, prefix: string): ReadonlyArray<string> =>
  A.flatMap(Effect.runSync(BeepFileSystem.readdirSync(directory, { withFileTypes: true })), (entry) =>
    entry.isDirectory()
      ? filesUnder(`${directory}${entry.name}/`, `${prefix}${entry.name}/`)
      : A.of(`${prefix}${entry.name}`)
  )
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/toml/decisions/2026-11-22-raw-corpus-loading.md
const tomlCases = (root: string): ReadonlyArray<string> =>
  A.sort(A.filter(filesUnder(root, ""), Str.endsWith(".toml")), Order.String)

const read: {
  (relPath: string): (root: string) => string
  (root: string, relPath: string): string
} = dual(2, (root: string, relPath: string): string =>
  decoder.decode(Effect.runSync(BeepFileSystem.readFileSync(`${root}${relPath}`)))
)

/** Every valid-tree `.toml` case, as sorted paths relative to the valid root. */
export const validCases = tomlCases(VALID_ROOT)

/** Every invalid-tree `.toml` case, as sorted paths relative to the invalid root. */
export const invalidCases = tomlCases(INVALID_ROOT)

/** The raw source of a valid case. */
export const readValid = (relPath: string): string => read(VALID_ROOT, relPath)

/** The raw tagged-JSON expectation paired with a valid case. */
export const readValidExpected = (relPath: string): string => read(VALID_ROOT, Str.replace(/\.toml$/, ".json")(relPath))

/** The raw source of an invalid case. */
export const readInvalid = (relPath: string): string => read(INVALID_ROOT, relPath)
