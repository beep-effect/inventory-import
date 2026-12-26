/**
 * The lines in which Claude Code names the model that runs a session, made up for tests. Capture waits for one of them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"

import { PrivateModelList } from "../../src/PrivateModelList.schema.ts"

/**
 * The private models of these tests, by the invented beginning of their names.
 *
 * @category constants
 */
export const privateModels = PrivateModelList.make({ prefixes: ["private/"] })

/**
 * Write that list into a folder of invented settings, where the commands look for it. Gives the file.
 *
 * @category programs
 */
export const listPrivateModels = Effect.fnUntraced(function* (
  folder: string
): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const file = `${folder}/private-models.json`
  yield* fs.writeFileString(file, '{"prefixes":["private/"]}')
  return file
})

/**
 * The line in which the harness tells a session its model. It stands in for any session that capture has to keep.
 *
 * @category converting
 */
export const modelLine = (model = "example-model"): string =>
  `{"type":"attachment","attachment":{"type":"model","identity":{"modelId":"${model}"}}}\n`
