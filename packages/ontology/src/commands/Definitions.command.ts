/**
 * The definitions a document can cite by entry name in the kernel vocabulary.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { vocabulary } from "@inventory/kernel/Terms"

import { example } from "../Door.data.ts"

/**
 * Prints each independently named entry's definition. Concepts are scoped to their scheme.
 *
 * @category programs
 */
export const definitionsCommand = Command.make("definitions", {}, () => {
  const entries = {
    ...vocabulary.classes,
    ...vocabulary.objectProperties,
    ...vocabulary.datatypeProperties,
    ...vocabulary.schemes
  }
  return S.encodeEffect(S.fromJsonString(S.Record(S.String, S.String.check(S.isPattern(/\S/)))))(
    R.map(entries, (entry) => entry.definition)
  ).pipe(Effect.flatMap(Console.log))
}).pipe(
  Command.withDescription("Print the vocabulary's named entries and their definitions as JSON"),
  example({ does: "Prints the definitions that a glossary term can cite by name" })
)
