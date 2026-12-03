/**
 * The command-line checks and repairs of the roles and summaries on documentation records.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { checkDocRecords, fixDocRecords } from "./DocMaintenance.task.ts"

const one = Flag.String("package").pipe(Flag.withDescription("Read one package by folder or name"), Flag.optional)
const write = Flag.Boolean("write").pipe(Flag.withDescription("Apply the source edits"), Flag.withDefault(false))
const ledgerOnly = Flag.Boolean("ledger-only").pipe(
  Flag.withDescription("Compare the ledger with its Git base without extracting records"),
  Flag.withDefault(false)
)
const initial = Flag.Boolean("initial-ledger").pipe(
  Flag.withDescription("Write the workspace's first ledger before main holds it"),
  Flag.withDefault(false)
)

const fix = (kind: "categories" | "leads") => (description: string) =>
  Command.make(kind, { package: one, write }, (flags) =>
    fixDocRecords({ kind, asked: flags.package, write: flags.write }).pipe(
      Effect.flatMap(emit(identity)),
      Effect.provide(DocExtractorLive)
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
  Command.withDescription("Preview or apply generated categories and annotation leads"),
  example({ words: "categories", does: "Previews generated categories and twin block removals" }),
  Command.withSubcommands([
    fix("categories")("Write generated categories and remove twin blocks whose words the value retains"),
    fix("leads")("Copy annotation descriptions into doc-block leads")
  ])
)

const law = (name: string) => (kind: "categories" | "leads") => (description: string) =>
  Command.make(name, { package: one, initial, ledgerOnly }, (flags) =>
    checkDocRecords({ kind, asked: flags.package, initialize: flags.initial, ledgerOnly: flags.ledgerOnly }).pipe(
      Effect.flatMap(emit(identity)),
      Effect.provide(DocExtractorLive)
    )
  ).pipe(
    Command.withShortDescription(description),
    Command.withDescription(description + ". Compares each file with its falling ledger."),
    example({ words: "--package @inventory/catalog-domain", does: "Checks one package's documentation records" })
  )

/**
 * Checks the written role on each export.
 *
 * @category programs
 */
export const docCategoriesCommand = law("doc-categories")("categories")(
  "Every export has one category from the thirteen roles and agrees with its generated role"
)

/**
 * Checks the hover summary of each annotated schema or domain block.
 *
 * @category programs
 */
export const docAnnotationLeadsCommand = law("doc-annotation-leads")("leads")(
  "Every annotated schema or domain block leads with its annotation description"
)
