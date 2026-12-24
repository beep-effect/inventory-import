/**
 * The file's locale as a required service, kept apart from the reader's: how the cells of an imported file are read,
 * whatever language the person reading the screen speaks.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Layer from "effect/Layer"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * How a file's cells are read: as today, whatever language its reader speaks
 *
 * @see {@link FileReading.Encoded} for the `"AsToday"` input for FileReading
 * @category models
 */
export const FileReading = LiteralKit(["AsToday"]).pipe(
  $I.annotate("FileReading", {
    description: "How a file's cells are read: as today, whatever language its reader speaks"
  })
)
export type FileReading = typeof FileReading.Type
export declare namespace FileReading {
  /**
   * The setting that keeps the current interpretation of file cells independent of the reader's language.
   *
   * @see {@link FileReading} for the schema that checks the `"AsToday"` input for FileReading
   * @category models
   */
  export type Encoded = "AsToday"
}

/**
 * What the file's locale gives: how its cells are read.
 *
 * @category services
 */
export interface FileLocaleShape {
  /** How the cells are read. */
  readonly reading: FileReading
}

/**
 * The file's locale, required wherever a file's cells are read.
 *
 * @category services
 */
export class FileLocale extends Context.Service<FileLocale, FileLocaleShape>()($I.id("FileLocale")) {
  /** The file's locale that reads cells as the import reads them today. */
  static readonly asToday: Layer.Layer<FileLocale> = Layer.sync(FileLocale, () => {
    const reading: FileLocaleShape["reading"] = "AsToday"
    return FileLocale.of({ reading })
  })
}
