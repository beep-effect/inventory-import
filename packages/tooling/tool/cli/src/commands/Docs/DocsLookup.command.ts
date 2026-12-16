/**
 * Look up a verified public package import from the repository's current files.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { lookupJson, lookupText, packageLookup } from "./PackageLookup.task.ts"

/**
 * Find caller-appropriate public imports in a workspace package.
 *
 * @category programs
 */
export const docsLookupCommand = Command.make(
  "lookup",
  {
    query: Argument.String("query").pipe(
      Argument.withDescription("A public import path, source file, symbol, or words describing the task"),
      Argument.filter(
        (query) => Str.isNonEmpty(Str.trim(query)),
        () => "Give a nonempty lookup query"
      )
    ),
    package: Flag.String("package").pipe(
      Flag.withDescription("Target workspace package name or repository-relative directory")
    ),
    caller: Flag.String("caller").pipe(
      Flag.withDescription("Caller workspace package name or repository-relative directory"),
      Flag.optional
    ),
    from: Flag.String("from").pipe(
      Flag.withDescription("Repository-relative importing file for server and test restrictions"),
      Flag.optional
    ),
    limit: Flag.Int("limit").pipe(
      Flag.withDescription("Maximum results to show unless --all is set"),
      Flag.filter(
        (limit) => limit > 0 && Number.isSafeInteger(limit),
        () => "Give a positive integer result limit"
      ),
      Flag.withDefault(5)
    ),
    all: Flag.Boolean("all").pipe(Flag.withDescription("Show every match"), Flag.withDefault(false)),
    json: Flag.Boolean("json").pipe(Flag.withDescription("Print one versioned JSON result"), Flag.withDefault(false))
  },
  (flags) =>
    packageLookup(flags).pipe(
      (lookup) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((extractor) => Effect.provideContext(lookup, extractor))
        ),
      Effect.flatMap((result) => (flags.json ? lookupJson(result) : Effect.succeed(lookupText(result)))),
      Effect.flatMap(emit(identity))
    )
).pipe(
  Command.withShortDescription(
    "Find public imports by path, symbol, or purpose and check whether the caller can use them"
  ),
  Command.withDescription(
    "Find a public TypeScript import in one workspace from current exports and source. Exact paths and symbols come before prose. Show the source, use case, value and type exports, and caller status. Use --from for restrictions tied to a server or test file. Up to five matches are shown by default. Use --limit or --all to expand, and --json for versioned output."
  ),
  examples([
    {
      words: '"config loading events" --package @beep/config-file --caller @beep/xdg --json',
      does: "Finds config loading events for a caller that declares the dependency"
    },
    {
      words: "ConfigEventPayload --package @beep/config-file --all",
      does: "Finds all matches for the config event payload symbol"
    }
  ])
)
