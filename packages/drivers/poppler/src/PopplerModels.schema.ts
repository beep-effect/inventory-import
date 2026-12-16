/**
 * The data the Poppler rasterizer works with: the tools' configuration and the page a caller asks it to render.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { PosInt } from "@beep/schema/PosInt"

import { $I } from "./internal/identity.ts"

const defaultDpi = PosInt.make(300)
const defaultTimeoutMillis = PosInt.make(60_000)
const defaultPdfinfoPath = "pdfinfo"
const defaultPdftoppmPath = "pdftoppm"

/**
 * Paths, render resolution and per-call timeout for the Poppler command-line tools.
 *
 * **Details**
 *
 * Every field has a default, applied when the value is made and when it is decoded: both tools on the `PATH`, 300 dots
 * per inch and one minute for one call.
 *
 * **Example** (Default rasterizer configuration)
 *
 * ```ts
 * import { PopplerConfig } from "@beep/poppler/PopplerModels"
 *
 * PopplerConfig.make({}).dpi // => 300
 * ```
 *
 * @see {@link PopplerConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PopplerConfig extends S.Opaque<PopplerConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    dpi: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(defaultDpi)),
      S.annotateKey({ description: "Render resolution in dots per inch." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultDpi))
    ),
    pdfinfoPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed(defaultPdfinfoPath)),
      S.annotateKey({ description: "Executable path or command name of pdfinfo." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultPdfinfoPath))
    ),
    pdftoppmPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed(defaultPdftoppmPath)),
      S.annotateKey({ description: "Executable path or command name of pdftoppm." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultPdftoppmPath))
    ),
    timeoutMillis: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(defaultTimeoutMillis)),
      S.annotateKey({ description: "Timeout in milliseconds for one pdfinfo or pdftoppm call." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultTimeoutMillis))
    )
  }).pipe(
    $I.annotate("PopplerConfig", {
      description: "Paths, render resolution and per-call timeout for the Poppler command-line tools."
    })
  )
) {
  /**
   * Decodes a configuration, filling the fields a caller left out with their defaults.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace PopplerConfig {
  /**
   * {@link PopplerConfig} as it is encoded.
   *
   * @see {@link PopplerConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dpi?: number
    readonly pdfinfoPath?: string
    readonly pdftoppmPath?: string
    readonly timeoutMillis?: number
  }
}

/**
 * One page of a PDF on disk to render: the file and the one-based page number.
 *
 * **Example** (Ask for the second page)
 *
 * ```ts
 * import { PopplerPage } from "@beep/poppler/PopplerModels"
 *
 * PopplerPage.make({ pageNumber: 2, pdfPath: "/tmp/synthetic.pdf" }).pageNumber // => 2
 * ```
 *
 * @see {@link PopplerPage.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PopplerPage extends S.Opaque<PopplerPage, { readonly brand: unique symbol }>()(
  S.Struct({
    pageNumber: PosInt.pipe(S.annotateKey({ description: "The one-based number of the page to render." })),
    pdfPath: S.NonEmptyString.pipe(S.annotateKey({ description: "Path of the PDF file the page is in." }))
  }).pipe(
    $I.annotate("PopplerPage", {
      description: "One page of a PDF on disk to render: the file and the one-based page number."
    })
  )
) {}

export declare namespace PopplerPage {
  /**
   * {@link PopplerPage} as it is encoded.
   *
   * @see {@link PopplerPage} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pageNumber: number
    readonly pdfPath: string
  }
}
