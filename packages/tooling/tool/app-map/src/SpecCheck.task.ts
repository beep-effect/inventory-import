/**
 * Run the spec check over a spec folder before Playwright loads any spec in it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import { checkSpec } from "./SpecCheck.rules.ts"
import type { SpecFinding } from "./SpecCheck.schema.ts"

const say = (finding: SpecFinding): string => "  " + finding.file + ":" + finding.line + "  " + finding.construct

/**
 * Check every spec of the folder, and fail with each refused construct named by file and line
 *
 * **Details**
 *
 * A spec is every `*.spec.ts` under the folder, as the package's Playwright configuration matches them. `map test`
 * runs it before the runner starts; the configuration runs it again as each worker loads, so a spec written during a
 * `map test --mcp` session is checked before it is loaded too.
 *
 * @category programs
 */
export const checkSpecFolder = Effect.fn("Map.checkSpecFolder")(function* (
  folder: string
): Effect.fn.Return<void, string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const names = yield* fs.readDirectory(folder, { recursive: true })
  const specs = A.filter(names, Str.endsWith(".spec.ts"))
  const findings = yield* Effect.forEach(
    specs,
    (name) => {
      const file = paths.join(folder, name)
      return Effect.map(fs.readFileString(file), (source) => checkSpec({ file, source }))
    },
    { concurrency: 1 }
  )
  const refused = A.flatten(findings)
  if (A.isReadonlyArrayNonEmpty(refused))
    return yield* Effect.fail(
      A.join(
        [
          "A spec may use only the fixture's test, expect and page, Playwright's page, locator and expect methods, literals, const and let, and arrow functions: anything else could pass the guard. Refused:",
          ...A.map(refused, say)
        ],
        "\n"
      )
    )
})
