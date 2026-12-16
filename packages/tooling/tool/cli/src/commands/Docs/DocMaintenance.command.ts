/**
 * The command-line checks and repairs of the roles and summaries on documentation records.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import type { DocFixInput } from "./DocFix.rules.ts"
import { fixDocRecords } from "./DocMaintenance.task.ts"

const one = Flag.String("package").pipe(Flag.withDescription("Read one package by folder or name"), Flag.optional)
const write = Flag.Boolean("write").pipe(Flag.withDescription("Apply the source edits"), Flag.withDefault(false))
const fix = (kind: DocFixInput["kind"]) => (description: string) =>
  Command.make(kind, { package: one, write }, (flags) =>
    fixDocRecords({ kind, asked: flags.package, write: flags.write }).pipe(
      (fix) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((extractor) => Effect.provideContext(fix, extractor))
        ),
      Effect.flatMap(emit(identity))
    )
  ).pipe(
    Command.withShortDescription(description),
    Command.withDescription(description + ". Reports the count for each package. Add --write to apply the edits."),
    example({ words: "--package @inventory/catalog-domain", does: "Previews the package's edits" })
  )

/**
 * Previews or applies the edits generated from documentation records.
 *
 * @category programs
 */
export const docsFixCommand = Command.make("fix").pipe(
  Command.withShortDescription("Preview or apply documentation fixes"),
  Command.withDescription("Preview or apply generated categories, annotation leads and refused-tag removals"),
  example({ words: "categories", does: "Previews generated categories and twin block removals" }),
  Command.withSubcommands([
    fix("categories")("Write generated categories and remove twin blocks whose words the value retains"),
    fix("leads")("Copy annotation descriptions into doc-block leads"),
    fix("tags")("Remove refused tag entries. Move any prose or examples from those entries into the block first")
  ])
)
