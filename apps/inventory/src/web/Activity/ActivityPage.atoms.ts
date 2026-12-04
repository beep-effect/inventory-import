/**
 * Decision columns for the language selected by the signed-in reader.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Atom from "effect/reactivity/Atom"

import * as Formatters from "@beep/locale/Formatters"
import { Reader } from "@beep/locale/Reader"
import { browserTimeZone } from "@beep/locale/ReaderRequest"
import { wordsFor } from "@beep/locale/Words"

import { readerLanguage } from "@inventory/access-web/Session/Session.atoms"
import { decisionColumnsFor } from "@inventory/catalog-web/Activity/ImportDecisionsTable.rules"

/**
 * Activity decision columns with reason text in the current reader’s language.
 *
 * @category getters
 */
export const readerDecisionColumns = Atom.map(readerLanguage, (tag) =>
  decisionColumnsFor(
    wordsFor(Formatters.make(Reader.make({ tag, zone: DateTime.zoneMakeNamedUnsafe(browserTimeZone()) })))
  )
)
