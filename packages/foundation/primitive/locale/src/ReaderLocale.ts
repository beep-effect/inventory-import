/**
 * The reader's locale as a required service: who reads, and the formatters their full tag builds. It has no default,
 * so code that formats for a reader cannot run until one is given.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Layer from "effect/Layer"

import * as Formatters from "./Formatters.ts"
import type { Reader } from "./Reader.schema.ts"
import { $LocaleId } from "./internal/identity.ts"

const $I = $LocaleId.create("ReaderLocale")

/**
 * What the reader's locale gives: who reads, and their formatters.
 *
 * @category services
 */
export interface ReaderLocaleShape {
  /** Who reads: the tag and the zone. */
  readonly reader: Reader
  /** Their formatters, built from the full tag. */
  readonly formatters: Formatters.Formatters
}

/**
 * The reader's locale, required wherever text is written for a person.
 *
 * @category services
 */
export class ReaderLocale extends Context.Service<ReaderLocale, ReaderLocaleShape>()($I`ReaderLocale`) {
  /** The reader's locale for a reader, with the formatters their tag and zone build. */
  static readonly layer = (given: Reader): Layer.Layer<ReaderLocale> =>
    Layer.sync(ReaderLocale, () => {
      const reader: ReaderLocaleShape["reader"] = given
      const formatters: ReaderLocaleShape["formatters"] = Formatters.make(given)
      return ReaderLocale.of({ reader, formatters })
    })
}
