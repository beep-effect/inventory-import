/**
 * Test data loaders for the checked-in CommonMark and GFM conformance corpora.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

import { $I } from "../../src/internal/identity.ts"

const utf8Decoder = new TextDecoder()
const fixtureFolderRoot = fileURLToPath(new URL("../fixtures/conformance/", import.meta.url))

const readConformanceJson = (relative: string): string =>
  utf8Decoder.decode(Effect.runSync(BeepFileSystem.readFileSync(`${fixtureFolderRoot}${relative}`)))

/**
 * A single CommonMark or GFM conformance example.
 *
 * @see {@link SpecExample.Encoded} for fields such as `example` and `html`
 * @category models
 */
export class SpecExample extends S.Opaque<SpecExample, { readonly brand: unique symbol }>()(
  S.Struct({
    example: S.Finite,
    html: S.String,
    markdown: S.String,
    section: S.String
  }).pipe($I.annotate("SpecExample", { description: "A single CommonMark or GFM conformance example." }))
) {}

export declare namespace SpecExample {
  /**
   * {@link SpecExample} as it is encoded.
   *
   * @see {@link SpecExample} for the schema that checks fields such as `example` and `html`
   * @category models
   */
  export interface Encoded {
    readonly example: number
    readonly html: string
    readonly markdown: string
    readonly section: string
  }
}

/**
 * Group conformance examples by their specification section.
 *
 * @category utilities
 */
export const bySection = (
  examples: ReadonlyArray<SpecExample>
): R.ReadonlyRecord.GroupByResult<string, A.NonEmptyReadonlyArray<SpecExample>> =>
  A.groupBy(examples, (example) => example.section)

const decodeExamples = SpecExample.pipe(S.Array, S.fromJsonString, S.decodeResult)

const loadExamples = (relative: string): ReadonlyArray<SpecExample> =>
  Result.getOrThrow(decodeExamples(readConformanceJson(relative)))

/**
 * Load the CommonMark 0.31.2 conformance corpus from the checked-in `spec.json` fixture.
 *
 * @category constructors
 */
export const loadSpecExamples = (): ReadonlyArray<SpecExample> => loadExamples("commonmark/spec.json")

/**
 * Load the GFM extension-section conformance corpus from the checked-in `spec-extensions.json` fixture.
 *
 * @category constructors
 */
export const loadGfmSpecExtensionExamples = (): ReadonlyArray<SpecExample> => loadExamples("gfm/spec-extensions.json")

/**
 * Load the GFM `extensions.txt` conformance corpus from the checked-in `extensions.json` fixture.
 *
 * @category constructors
 */
export const loadGfmExtensionsExamples = (): ReadonlyArray<SpecExample> => loadExamples("gfm/extensions.json")
