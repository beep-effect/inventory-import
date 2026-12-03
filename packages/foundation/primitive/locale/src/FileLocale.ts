/**
 * The file's locale as a required service, kept apart from the reader's: how the cells of an imported file are read,
 * whatever language the person reading the screen speaks.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Layer from "effect/Layer"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $LocaleId } from "./internal/identity.ts"

const $I = $LocaleId.create("FileLocale")

/**
 * How a file's cells are read: as today, whatever language its reader speaks
 *
 * @category models
 */
export const FileReading = LiteralKit(["as-today"]).pipe(
  $I.annoteSchema("FileReading", {
    description: "How a file's cells are read: as today, whatever language its reader speaks"
  })
)
export type FileReading = typeof FileReading.Type
export declare namespace FileReading {
  export type Encoded = "as-today"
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
export class FileLocale extends Context.Service<FileLocale, FileLocaleShape>()($I`FileLocale`) {
  /** The file's locale that reads cells as the import reads them today. */
  static readonly asToday: Layer.Layer<FileLocale> = Layer.sync(FileLocale, () => {
    const reading: FileLocaleShape["reading"] = "as-today"
    return FileLocale.of({ reading })
  })
}
