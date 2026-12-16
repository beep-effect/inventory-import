/**
 * Request and result models of the PDF tools driver: SVG to PDF conversion, PDF structure inspection, page raster
 * metrics, the markup-reading verbs (text blocks, raster ink coverage, annotations) and the driver's own settings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * PDF version selectable on rsvg-convert output.
 *
 * **Details**
 *
 * cairo writes the same bytes for 1.5, 1.6 and 1.7 apart from the header line. PDF 1.4 output has no object or
 * cross-reference streams, and `rsvg-convert` writes it one SVG at a time, so a 1.4 conversion takes a single SVG.
 *
 * **Example** (Check a version)
 *
 * ```ts
 * import { PdfVersion } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PdfVersion.is["1.6"]("1.6") // => true
 * ```
 *
 * @see {@link PdfVersion.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PdfVersion =
  // literal-case: PDF header versions, written into the file and passed to rsvg-convert as written
  LiteralKit(["1.4", "1.5", "1.6", "1.7"]).pipe(
    $I.annotate("PdfVersion", { description: "PDF version selectable on rsvg-convert output." })
  )

export type PdfVersion = typeof PdfVersion.Type

export declare namespace PdfVersion {
  /**
   * {@link PdfVersion} as it is encoded.
   *
   * @see {@link PdfVersion} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "1.4" | "1.5" | "1.6" | "1.7"
}

/**
 * One-based PDF page number.
 *
 * **Example** (Make a page number)
 *
 * ```ts
 * import { PageNumber } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PageNumber.make(3) // => 3
 * ```
 *
 * @see {@link PageNumber.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PageNumber = S.Int.check(
  S.isGreaterThanOrEqualTo(1, { title: "Page Number", description: "PDF pages are numbered from one." })
).pipe($I.annotate("PageNumber", { description: "One-based PDF page number." }))

export type PageNumber = typeof PageNumber.Type

export declare namespace PageNumber {
  /**
   * {@link PageNumber} as it is encoded.
   *
   * @see {@link PageNumber} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/**
 * Raster resolution in dots per inch.
 *
 * **Details**
 *
 * At least 36: a lower resolution is not useful for measurement.
 *
 * **Example** (Make a resolution)
 *
 * ```ts
 * import { Dpi } from "@beep/pdf-tools/PdfToolsModels"
 *
 * Dpi.make(300) // => 300
 * ```
 *
 * @see {@link Dpi.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const Dpi = S.Int.check(
  S.isGreaterThanOrEqualTo(36, {
    title: "Dpi",
    description: "Raster resolutions below 36 dpi are not useful for measurement."
  })
).pipe($I.annotate("Dpi", { description: "Raster resolution in dots per inch." }))

export type Dpi = typeof Dpi.Type

export declare namespace Dpi {
  /**
   * {@link Dpi} as it is encoded.
   *
   * @see {@link Dpi} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/** An absolute directory path, the only kind a pinned font or cache directory may be. */
const AbsoluteDirectory = S.NonEmptyString.check(
  S.makeFilter(Str.startsWith("/"), {
    title: "Font Directory",
    description: "A pinned font directory is an absolute path."
  })
)

/**
 * A requested font family and the pinned family it is bound to.
 *
 * **Details**
 *
 * The converter must bind it: the family an SVG requests and the family name of the font file it resolves to.
 *
 * **Example** (Bind Arial)
 *
 * ```ts
 * import { FontFamilyAlias } from "@beep/pdf-tools/PdfToolsModels"
 *
 * FontFamilyAlias.make({ requested: "Arial", family: "Liberation Sans" }).family // => "Liberation Sans"
 * ```
 *
 * @see {@link FontFamilyAlias.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FontFamilyAlias extends S.Opaque<FontFamilyAlias, { readonly brand: unique symbol }>()(
  S.Struct({
    requested: S.NonEmptyString.pipe(S.annotateKey({ description: "Family name an SVG `font-family` requests." })),
    family: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Family name of the font file in the pinned directory." })
    )
  }).pipe(
    $I.annotate("FontFamilyAlias", { description: "A requested font family and the pinned family it is bound to." })
  )
) {}

export declare namespace FontFamilyAlias {
  /**
   * {@link FontFamilyAlias} as it is encoded.
   *
   * @see {@link FontFamilyAlias} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requested: string
    readonly family: string
  }
}

/**
 * Font directory and family bindings an SVG to PDF conversion is pinned to.
 *
 * **Details**
 *
 * These are the fonts `rsvg-convert` may use: one directory, nothing else, and the family bindings inside it.
 *
 * The driver writes a fontconfig file whose only font directory is `directory`, with a strong binding per alias, and
 * runs `rsvg-convert` with `FONTCONFIG_FILE` pointing at it. System fonts are never visible, so the embedded fonts
 * depend on the directory's files alone.
 *
 * **Gotchas**
 *
 * A family the directory lacks draws nothing (rsvg-convert still exits 0); the caller's validator must check the page
 * text.
 *
 * **Example** (Pin a directory)
 *
 * ```ts
 * import { FontFamilyAlias, PinnedFonts } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const fonts = PinnedFonts.make({
 *   directory: "/fonts",
 *   families: [FontFamilyAlias.make({ requested: "Arial", family: "Arial" })]
 * })
 * fonts.directory // => "/fonts"
 * ```
 *
 * @see {@link PinnedFonts.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PinnedFonts extends S.Opaque<PinnedFonts, { readonly brand: unique symbol }>()(
  S.Struct({
    directory: AbsoluteDirectory.pipe(S.annotateKey({ description: "The only directory fonts are read from." })),
    families: S.Array(FontFamilyAlias).pipe(S.annotateKey({ description: "Requested families and their bindings." }))
  }).pipe(
    $I.annotate("PinnedFonts", {
      description: "Font directory and family bindings an SVG to PDF conversion is pinned to."
    })
  )
) {}

export declare namespace PinnedFonts {
  /**
   * {@link PinnedFonts} as it is encoded.
   *
   * @see {@link PinnedFonts} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly directory: string
    readonly families: ReadonlyArray<FontFamilyAlias.Encoded>
  }
}

/**
 * Pinned fonts and the cache directory a fontconfig file is written from.
 *
 * **Example** (Request a config for one family)
 *
 * ```ts
 * import { FontFamilyAlias, PinnedFontconfigRequest, PinnedFonts } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const fonts = PinnedFonts.make({
 *   directory: "/fonts",
 *   families: [FontFamilyAlias.make({ requested: "Arial", family: "Arial" })]
 * })
 * PinnedFontconfigRequest.make({ fonts, cacheDirectory: "/tmp/fc-cache" }).cacheDirectory // => "/tmp/fc-cache"
 * ```
 *
 * @see {@link PinnedFontconfigRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PinnedFontconfigRequest extends S.Opaque<PinnedFontconfigRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    fonts: PinnedFonts.pipe(S.annotateKey({ description: "The font directory and family bindings to pin." })),
    cacheDirectory: AbsoluteDirectory.pipe(
      S.annotateKey({ description: "Where fontconfig keeps its cache for this run." })
    )
  }).pipe(
    $I.annotate("PinnedFontconfigRequest", {
      description: "Pinned fonts and the cache directory a fontconfig file is written from."
    })
  )
) {}

export declare namespace PinnedFontconfigRequest {
  /**
   * {@link PinnedFontconfigRequest} as it is encoded.
   *
   * @see {@link PinnedFontconfigRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fonts: PinnedFonts.Encoded
    readonly cacheDirectory: string
  }
}

/** The version a conversion defaults to. */
const defaultPdfVersion: PdfVersion = "1.6"

/**
 * SVG pages to convert into one PDF with a fixed version, creation date, and optional pinned fonts.
 *
 * **Details**
 *
 * One or more SVG files become one PDF, one page per SVG, in order.
 *
 * `sourceDateEpoch` is exported as `SOURCE_DATE_EPOCH` so cairo writes a fixed `CreationDate`; the driver always sets
 * it (default 0) so output bytes do not depend on the wall clock. `fonts` pins the fonts `<text>` elements are set in
 * (see {@link PinnedFonts}); without it the host's fontconfig is used.
 *
 * **Gotchas**
 *
 * A PDF 1.4 request takes exactly one SVG: `rsvg-convert` refuses several inputs for a versioned format, and only its
 * 1.5-and-later output can be relabelled (see {@link PdfVersion}).
 *
 * **Example** (Two sheets into one PDF 1.6)
 *
 * ```ts
 * import { SvgToPdfRequest } from "@beep/pdf-tools/PdfToolsModels"
 *
 * SvgToPdfRequest.make({ svgPaths: ["s1.svg", "s2.svg"], outputPath: "out.pdf" }).pdfVersion // => "1.6"
 * ```
 *
 * @see {@link SvgToPdfRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SvgToPdfRequest extends S.Opaque<SvgToPdfRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    svgPaths: S.Array(S.NonEmptyString)
      .check(S.isMinLength(1, { title: "SVG Pages", description: "A conversion needs at least one SVG page." }))
      .pipe(S.annotateKey({ description: "SVG files, one page each, in page order." })),
    outputPath: S.NonEmptyString.pipe(S.annotateKey({ description: "Destination PDF path; overwritten." })),
    pdfVersion: PdfVersion.pipe(
      S.withConstructorDefault(Effect.succeed(defaultPdfVersion)),
      S.annotateKey({ description: "PDF version to emit. Defaults to 1.6." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultPdfVersion))
    ),
    sourceDateEpoch: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "Unix seconds used for the PDF creation date. Defaults to 0." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    ),
    fonts: S.OptionFromOptionalKey(PinnedFonts).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Font directory and bindings for `<text>`. Absent, the host fontconfig is used." })
    )
  })
    .check(
      S.makeFilter((request) => !PdfVersion.is["1.4"](request.pdfVersion) || A.length(request.svgPaths) === 1, {
        title: "PDF 1.4 Pages",
        description:
          "rsvg-convert writes several pages only at PDF 1.5 or later, so a PDF 1.4 conversion takes one SVG."
      })
    )
    .pipe(
      $I.annotate("SvgToPdfRequest", {
        description: "SVG pages to convert into one PDF with a fixed version, creation date, and optional pinned fonts."
      })
    )
) {}

export declare namespace SvgToPdfRequest {
  /**
   * {@link SvgToPdfRequest} as it is encoded.
   *
   * @see {@link SvgToPdfRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly svgPaths: ReadonlyArray<string>
    readonly outputPath: string
    readonly pdfVersion?: PdfVersion.Encoded
    readonly sourceDateEpoch?: number
    readonly fonts?: PinnedFonts.Encoded
  }
}

/**
 * Written PDF path, page count, and size.
 *
 * **Example** (Make a result)
 *
 * ```ts
 * import { SvgToPdfResult } from "@beep/pdf-tools/PdfToolsModels"
 *
 * SvgToPdfResult.make({ outputPath: "out.pdf", pageCount: 2, bytes: 1024 }).pageCount // => 2
 * ```
 *
 * @see {@link SvgToPdfResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class SvgToPdfResult extends S.Opaque<SvgToPdfResult, { readonly brand: unique symbol }>()(
  S.Struct({
    outputPath: S.NonEmptyString.pipe(S.annotateKey({ description: "Written PDF path." })),
    pageCount: S.Natural.pipe(S.annotateKey({ description: "Pages written." })),
    bytes: S.Natural.pipe(S.annotateKey({ description: "Size of the written PDF in bytes." }))
  }).pipe($I.annotate("SvgToPdfResult", { description: "Written PDF path, page count, and size." }))
) {}

export declare namespace SvgToPdfResult {
  /**
   * {@link SvgToPdfResult} as it is encoded.
   *
   * @see {@link SvgToPdfResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly outputPath: string
    readonly pageCount: number
    readonly bytes: number
  }
}

/**
 * MediaBox size in points.
 *
 * **Example** (US Letter)
 *
 * ```ts
 * import { PageSize } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PageSize.make({ widthPt: 612, heightPt: 792 }).heightPt // => 792
 * ```
 *
 * @see {@link PageSize.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PageSize extends S.Opaque<PageSize, { readonly brand: unique symbol }>()(
  S.Struct({
    widthPt: S.Finite.pipe(S.annotateKey({ description: "MediaBox width in points." })),
    heightPt: S.Finite.pipe(S.annotateKey({ description: "MediaBox height in points." }))
  }).pipe($I.annotate("PageSize", { description: "MediaBox size in points." }))
) {}

export declare namespace PageSize {
  /**
   * {@link PageSize} as it is encoded.
   *
   * @see {@link PageSize} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly widthPt: number
    readonly heightPt: number
  }
}

/** A six-letter subset tag at the start of a BaseFont name. */
const SUBSET_TAG = /^[A-Z]{6}\+/

/**
 * Font name and embedding status.
 *
 * **Details**
 *
 * A font referenced by a page and whether its program is embedded.
 *
 * **Example** (Make a font entry)
 *
 * ```ts
 * import { PdfFont } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PdfFont.make({ name: "Helvetica", embedded: false }).embedded // => false
 * ```
 *
 * @see {@link PdfFont.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfFont extends S.Class<PdfFont, { readonly brand: unique symbol }>($I.id("PdfFont"))(
  {
    name: S.String.pipe(S.annotateKey({ description: "BaseFont name, possibly subset-prefixed." })),
    embedded: S.Boolean.pipe(S.annotateKey({ description: "Whether a font program is embedded." }))
  },
  { description: "Font name and embedding status." }
) {
  /**
   * The BaseFont name without its six-letter subset tag (`ABCDEF+`).
   *
   * **Example** (A subset font)
   *
   * ```ts
   * import { PdfFont } from "@beep/pdf-tools/PdfToolsModels"
   *
   * PdfFont.make({ name: "ABCDEF+ArialMT", embedded: true }).baseName // => "ArialMT"
   * ```
   *
   * @category getters
   */
  get baseName(): string {
    return Str.replace(SUBSET_TAG, "")(this.name)
  }
}

export declare namespace PdfFont {
  /**
   * {@link PdfFont} as it is encoded.
   *
   * @see {@link PdfFont} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly embedded: boolean
  }
}

/**
 * Object number, generation, and zlib error of a FlateDecode stream that fails a strict inflate.
 *
 * **Details**
 *
 * A strict inflate needs the whole zlib stream, including the trailing Adler-32 checksum, so a stream that lost even
 * its last byte is reported here although every byte of its payload may still inflate. Lenient readers show such a
 * file; strict ones refuse the stream. Object streams and cross-reference streams are checked like any other stream.
 *
 * **Example** (A truncated font program)
 *
 * ```ts
 * import { UndecodableStream } from "@beep/pdf-tools/PdfToolsModels"
 *
 * UndecodableStream.make({ objectNumber: 52, generation: 0, reason: "unexpected end of file" }).objectNumber // => 52
 * ```
 *
 * @see {@link UndecodableStream.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UndecodableStream extends S.Opaque<UndecodableStream, { readonly brand: unique symbol }>()(
  S.Struct({
    objectNumber: S.Natural.pipe(S.annotateKey({ description: "Object number of the stream." })),
    generation: S.Natural.pipe(S.annotateKey({ description: "Generation number of the stream." })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the inflate failed, as zlib reports it." }))
  }).pipe(
    $I.annotate("UndecodableStream", {
      description: "Object number, generation, and zlib error of a FlateDecode stream that fails a strict inflate."
    })
  )
) {}

export declare namespace UndecodableStream {
  /**
   * {@link UndecodableStream} as it is encoded.
   *
   * @see {@link UndecodableStream} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly objectNumber: number
    readonly generation: number
    readonly reason: string
  }
}

/**
 * Whether a whole-file check covered every FlateDecode stream, skipped them, or stopped early.
 *
 * **Details**
 *
 * It says how far the check got: it covered everything, was skipped because the file is encrypted, or stopped at its
 * limit.
 *
 * As `streamCheck`: `Complete` means every FlateDecode stream was inflated, so the undecodable streams listed are all
 * there are; `Encrypted` means the check did not run, because the streams are ciphertext; `LimitReached` means it
 * stopped once the bytes it inflated reached `maxInflatedBytes`. As `containerDiscovery`, the same three words say
 * whether the scan for object and cross-reference streams completed, was skipped, or stopped at its candidate budget.
 *
 * **Example** (Check an outcome)
 *
 * ```ts
 * import { StreamCheck } from "@beep/pdf-tools/PdfToolsModels"
 *
 * StreamCheck.is.LimitReached("LimitReached") // => true
 * ```
 *
 * @see {@link StreamCheck.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const StreamCheck = LiteralKit(["Complete", "Encrypted", "LimitReached"]).pipe(
  $I.annotate("StreamCheck", {
    description: "Whether a whole-file check covered every FlateDecode stream, skipped them, or stopped early."
  })
)

export type StreamCheck = typeof StreamCheck.Type

export declare namespace StreamCheck {
  /**
   * {@link StreamCheck} as it is encoded.
   *
   * @see {@link StreamCheck} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Complete" | "Encrypted" | "LimitReached"
}

/** The outcome a check starts from when a payload does not name one. */
const completeCheck: StreamCheck = "Complete"

/**
 * Header version, page sizes, fonts, annotations, layers, encryption, undecodable streams, and separate discovery and
 * inflate completeness, of a PDF.
 *
 * **Example** (Make a structure)
 *
 * ```ts
 * import { PageSize, PdfStructure } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const structure = PdfStructure.make({
 *   headerVersion: "1.6",
 *   pages: [PageSize.make({ widthPt: 612, heightPt: 792 })],
 *   fonts: [],
 *   annotationCount: 0,
 *   hasOptionalContent: false,
 *   encrypted: false
 * })
 * structure.streamCheck // => "Complete"
 * ```
 *
 * @see {@link PdfStructure.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfStructure extends S.Opaque<PdfStructure, { readonly brand: unique symbol }>()(
  S.Struct({
    headerVersion: S.String.pipe(S.annotateKey({ description: "Version from the `%PDF-` header line." })),
    pages: S.Array(PageSize).pipe(S.annotateKey({ description: "MediaBox of every page, in order." })),
    fonts: S.Array(PdfFont).pipe(S.annotateKey({ description: "Distinct fonts referenced by page resources." })),
    annotationCount: S.Natural.pipe(S.annotateKey({ description: "Total `/Annots` entries across pages." })),
    hasOptionalContent: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the catalog declares layers (`/OCProperties`)." })
    ),
    encrypted: S.Boolean.pipe(S.annotateKey({ description: "Whether the file is encrypted." })),
    undecodableStreams: S.Array(UndecodableStream).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({
        description:
          "FlateDecode streams, object and cross-reference streams included, that fail a strict inflate, in object order."
      })
    ),
    containerDiscovery: StreamCheck.pipe(
      S.withConstructorDefault(Effect.succeed(completeCheck)),
      S.annotateKey({
        description:
          "Whether the raw scan for object and cross-reference streams completed, stopped at its candidate budget, or was skipped for encryption. Stream inspection is complete only when this and streamCheck are both Complete."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(completeCheck))
    ),
    streamCheck: StreamCheck.pipe(
      S.withConstructorDefault(Effect.succeed(completeCheck)),
      S.annotateKey({
        description:
          "Whether every discovered FlateDecode stream was checked, none were because the file is encrypted, or the check stopped at the inflate limit."
      })
    )
  }).pipe(
    $I.annotate("PdfStructure", {
      description:
        "Header version, page sizes, fonts, annotations, layers, encryption, undecodable streams, and separate discovery and inflate completeness, of a PDF."
    })
  )
) {}

export declare namespace PdfStructure {
  /**
   * {@link PdfStructure} as it is encoded.
   *
   * @see {@link PdfStructure} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly headerVersion: string
    readonly pages: ReadonlyArray<PageSize.Encoded>
    readonly fonts: ReadonlyArray<PdfFont.Encoded>
    readonly annotationCount: number
    readonly hasOptionalContent: boolean
    readonly encrypted: boolean
    readonly undecodableStreams: ReadonlyArray<UndecodableStream.Encoded>
    readonly containerDiscovery?: StreamCheck.Encoded
    readonly streamCheck: StreamCheck.Encoded
  }
}

/** The luminance at or below which a pixel counts as ink when a request names none. */
const defaultBlackThreshold = 128

/**
 * One page, resolution, anti-aliasing switch, and ink threshold.
 *
 * **Details**
 *
 * A request to rasterise one page and measure it.
 *
 * With `antiAlias` false, poppler renders vector edges without smoothing, so pure-black strokes land as pure black
 * pixels and any gray is real gray.
 *
 * **Example** (Page 1 at 300 dpi, no anti-aliasing)
 *
 * ```ts
 * import { RasterRequest } from "@beep/pdf-tools/PdfToolsModels"
 *
 * RasterRequest.make({ pdfPath: "sheets.pdf", page: 1, dpi: 300, antiAlias: false }).blackThreshold // => 128
 * ```
 *
 * @see {@link RasterRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RasterRequest extends S.Opaque<RasterRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    pdfPath: S.NonEmptyString.pipe(S.annotateKey({ description: "PDF to rasterise." })),
    page: PageNumber.pipe(S.annotateKey({ description: "One-based page to rasterise." })),
    dpi: Dpi.pipe(S.annotateKey({ description: "Resolution." })),
    antiAlias: S.Boolean.pipe(S.annotateKey({ description: "Whether to anti-alias text and vectors." })),
    blackThreshold: S.Int.pipe(
      S.withConstructorDefault(Effect.succeed(defaultBlackThreshold)),
      S.annotateKey({ description: "Luminance below which a pixel counts as ink (0–255). Defaults to 128." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultBlackThreshold))
    )
  }).pipe(
    $I.annotate("RasterRequest", { description: "One page, resolution, anti-aliasing switch, and ink threshold." })
  )
) {}

export declare namespace RasterRequest {
  /**
   * {@link RasterRequest} as it is encoded.
   *
   * @see {@link RasterRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pdfPath: string
    readonly page: number
    readonly dpi: number
    readonly antiAlias: boolean
    readonly blackThreshold?: number
  }
}

/**
 * Inclusive pixel bounds of the ink on a page.
 *
 * **Details**
 *
 * Each bound is in pixels from the top-left.
 *
 * **Example** (Make a box)
 *
 * ```ts
 * import { PixelBox } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PixelBox.make({ minX: 10, minY: 10, maxX: 90, maxY: 90 }).maxX // => 90
 * ```
 *
 * @see {@link PixelBox.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PixelBox extends S.Opaque<PixelBox, { readonly brand: unique symbol }>()(
  S.Struct({
    minX: S.Natural.pipe(S.annotateKey({ description: "Leftmost ink column." })),
    minY: S.Natural.pipe(S.annotateKey({ description: "Topmost ink row." })),
    maxX: S.Natural.pipe(S.annotateKey({ description: "Rightmost ink column." })),
    maxY: S.Natural.pipe(S.annotateKey({ description: "Bottommost ink row." }))
  }).pipe($I.annotate("PixelBox", { description: "Inclusive pixel bounds of the ink on a page." }))
) {}

export declare namespace PixelBox {
  /**
   * {@link PixelBox} as it is encoded.
   *
   * @see {@link PixelBox} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly minX: number
    readonly minY: number
    readonly maxX: number
    readonly maxY: number
  }
}

/**
 * Size, ink bounds, purity counts, and largest solid-ink square of a rendered page.
 *
 * **Details**
 *
 * `impurePixels` counts pixels that are neither pure black `(0,0,0)` nor pure white `(255,255,255)`; `chromaPixels`
 * is the subset whose channels differ. `largestBlackSquare` is the side, in pixels, of the largest square made entirely
 * of ink pixels, a proxy for solid-black regions.
 *
 * **Example** (Make metrics for a blank page)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { RasterMetrics } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const metrics = RasterMetrics.make({
 *   width: 2550,
 *   height: 3300,
 *   dpi: 300,
 *   inkBox: O.none(),
 *   inkPixels: 0,
 *   impurePixels: 0,
 *   chromaPixels: 0,
 *   largestBlackSquare: 0
 * })
 * metrics.width // => 2550
 * ```
 *
 * @see {@link RasterMetrics.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RasterMetrics extends S.Opaque<RasterMetrics, { readonly brand: unique symbol }>()(
  S.Struct({
    width: S.Natural.pipe(S.annotateKey({ description: "Raster width in pixels." })),
    height: S.Natural.pipe(S.annotateKey({ description: "Raster height in pixels." })),
    dpi: Dpi.pipe(S.annotateKey({ description: "Resolution the page was rendered at." })),
    inkBox: S.Option(PixelBox).pipe(S.annotateKey({ description: "Bounds of the ink, or none for a blank page." })),
    inkPixels: S.Natural.pipe(S.annotateKey({ description: "Pixels at or below the ink threshold." })),
    impurePixels: S.Natural.pipe(S.annotateKey({ description: "Pixels that are neither pure black nor pure white." })),
    chromaPixels: S.Natural.pipe(S.annotateKey({ description: "Pixels whose RGB channels differ." })),
    largestBlackSquare: S.Natural.pipe(S.annotateKey({ description: "Side of the largest all-ink square, in pixels." }))
  }).pipe(
    $I.annotate("RasterMetrics", {
      description: "Size, ink bounds, purity counts, and largest solid-ink square of a rendered page."
    })
  )
) {}

export declare namespace RasterMetrics {
  /**
   * {@link RasterMetrics} as it is encoded.
   *
   * @see {@link RasterMetrics} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly width: number
    readonly height: number
    readonly dpi: number
    readonly inkBox: O.Option<PixelBox.Encoded>
    readonly inkPixels: number
    readonly impurePixels: number
    readonly chromaPixels: number
    readonly largestBlackSquare: number
  }
}

/**
 * One page rendered to a PNG file at a resolution.
 *
 * **Example** (Preview page 2)
 *
 * ```ts
 * import { PngRequest } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PngRequest.make({ pdfPath: "sheets.pdf", page: 2, dpi: 72, outputPath: "page-2.png" }).dpi // => 72
 * ```
 *
 * @see {@link PngRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PngRequest extends S.Opaque<PngRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    pdfPath: S.NonEmptyString.pipe(S.annotateKey({ description: "PDF to render." })),
    page: PageNumber.pipe(S.annotateKey({ description: "One-based page to render." })),
    dpi: Dpi.pipe(S.annotateKey({ description: "Resolution." })),
    outputPath: S.NonEmptyString.pipe(S.annotateKey({ description: "Destination PNG path; overwritten." }))
  }).pipe($I.annotate("PngRequest", { description: "One page rendered to a PNG file at a resolution." }))
) {}

export declare namespace PngRequest {
  /**
   * {@link PngRequest} as it is encoded.
   *
   * @see {@link PngRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pdfPath: string
    readonly page: number
    readonly dpi: number
    readonly outputPath: string
  }
}

/**
 * One page of a PDF whose text is extracted.
 *
 * **Example** (Page 2)
 *
 * ```ts
 * import { PageTextRequest } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PageTextRequest.make({ pdfPath: "approval.pdf", page: 2 }).page // => 2
 * ```
 *
 * @see {@link PageTextRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PageTextRequest extends S.Opaque<PageTextRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    pdfPath: S.NonEmptyString.pipe(S.annotateKey({ description: "PDF to read." })),
    page: PageNumber.pipe(S.annotateKey({ description: "One-based page whose text is extracted." }))
  }).pipe($I.annotate("PageTextRequest", { description: "One page of a PDF whose text is extracted." }))
) {}

export declare namespace PageTextRequest {
  /**
   * {@link PageTextRequest} as it is encoded.
   *
   * @see {@link PageTextRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pdfPath: string
    readonly page: number
  }
}

/**
 * Rectangle in points from the page's top-left corner, as pdftotext reports it.
 *
 * **Details**
 *
 * This is the `pdftotext -bbox-layout` convention.
 *
 * PDF annotation rectangles are stored bottom-left up; the driver converts them to this convention so text boxes and
 * annotations share one frame.
 *
 * **Example** (A one-inch box one inch from the top-left corner)
 *
 * ```ts
 * import { PdfRect } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PdfRect.make({ xMin: 72, yMin: 72, xMax: 144, yMax: 144 }).xMax // => 144
 * ```
 *
 * @see {@link PdfRect.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfRect extends S.Opaque<PdfRect, { readonly brand: unique symbol }>()(
  S.Struct({
    xMin: S.Finite.pipe(S.annotateKey({ description: "Left edge, points from the page's left edge." })),
    yMin: S.Finite.pipe(S.annotateKey({ description: "Top edge, points down from the page's top edge." })),
    xMax: S.Finite.pipe(S.annotateKey({ description: "Right edge, points from the page's left edge." })),
    yMax: S.Finite.pipe(S.annotateKey({ description: "Bottom edge, points down from the page's top edge." }))
  }).pipe(
    $I.annotate("PdfRect", {
      description: "Rectangle in points from the page's top-left corner, as pdftotext reports it."
    })
  )
) {}

export declare namespace PdfRect {
  /**
   * {@link PdfRect} as it is encoded.
   *
   * @see {@link PdfRect} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly xMin: number
    readonly yMin: number
    readonly xMax: number
    readonly yMax: number
  }
}

/**
 * A text block from `pdftotext -bbox-layout` and its rectangle.
 *
 * **Details**
 *
 * `text` keeps the words as extracted: words of one line joined by a single space, lines joined by a newline.
 *
 * **Example** (A two-line block)
 *
 * ```ts
 * import { PdfRect, TextBlock } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const block = TextBlock.make({
 *   text: "Rotate this view\nfront to the left",
 *   rect: PdfRect.make({ xMin: 72, yMin: 80, xMax: 200, yMax: 104 })
 * })
 * block.rect.yMax // => 104
 * ```
 *
 * @see {@link TextBlock.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TextBlock extends S.Opaque<TextBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Words joined by spaces, lines joined by newlines." })),
    rect: PdfRect.pipe(S.annotateKey({ description: "Bounding rectangle of the block." }))
  }).pipe($I.annotate("TextBlock", { description: "A text block from `pdftotext -bbox-layout` and its rectangle." }))
) {}

export declare namespace TextBlock {
  /**
   * {@link TextBlock} as it is encoded.
   *
   * @see {@link TextBlock} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly rect: PdfRect.Encoded
  }
}

/**
 * A PDF file and a one-based page in it.
 *
 * **Example** (Page 3 of a sheet set)
 *
 * ```ts
 * import { PdfPageRef } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PdfPageRef.make({ pdfPath: "sheets.pdf", page: 3 }).page // => 3
 * ```
 *
 * @see {@link PdfPageRef.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfPageRef extends S.Opaque<PdfPageRef, { readonly brand: unique symbol }>()(
  S.Struct({
    pdfPath: S.NonEmptyString.pipe(S.annotateKey({ description: "PDF file." })),
    page: PageNumber.pipe(S.annotateKey({ description: "One-based page." }))
  }).pipe($I.annotate("PdfPageRef", { description: "A PDF file and a one-based page in it." }))
) {}

export declare namespace PdfPageRef {
  /**
   * {@link PdfPageRef} as it is encoded.
   *
   * @see {@link PdfPageRef} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pdfPath: string
    readonly page: number
  }
}

/**
 * Two pages, a resolution, and a tolerance for a raster ink-coverage comparison.
 *
 * **Details**
 *
 * It asks how much of a base page's ink a marked-up page covers.
 *
 * Both pages are rasterised at `dpi` without anti-aliasing and compared with zero offset from the top-left corner.
 * The marked page's ink is grown by `dilatePx` pixels in every direction first, so a re-export that moves a stroke by
 * a fraction of a pixel still covers it.
 *
 * **Example** (Compare a reviewer page with sheet 2 at 36 dpi)
 *
 * ```ts
 * import { InkCoverageRequest, PdfPageRef } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const request = InkCoverageRequest.make({
 *   base: PdfPageRef.make({ pdfPath: "sheets.pdf", page: 2 }),
 *   marked: PdfPageRef.make({ pdfPath: "reviewed.pdf", page: 1 }),
 *   dpi: 36,
 *   dilatePx: 2
 * })
 * request.dilatePx // => 2
 * ```
 *
 * @see {@link InkCoverageRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class InkCoverageRequest extends S.Opaque<InkCoverageRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    base: PdfPageRef.pipe(S.annotateKey({ description: "Page whose ink must be covered (the sheet that was sent)." })),
    marked: PdfPageRef.pipe(S.annotateKey({ description: "Page that may cover it (the page that came back)." })),
    dpi: Dpi.pipe(S.annotateKey({ description: "Resolution both pages are rasterised at." })),
    dilatePx: S.Natural.pipe(S.annotateKey({ description: "Pixels the marked ink is grown by before comparing." }))
  }).pipe(
    $I.annotate("InkCoverageRequest", {
      description: "Two pages, a resolution, and a tolerance for a raster ink-coverage comparison."
    })
  )
) {}

export declare namespace InkCoverageRequest {
  /**
   * {@link InkCoverageRequest} as it is encoded.
   *
   * @see {@link InkCoverageRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly base: PdfPageRef.Encoded
    readonly marked: PdfPageRef.Encoded
    readonly dpi: number
    readonly dilatePx: number
  }
}

/**
 * Base ink, covered ink, marked ink, and the covered fraction of a raster comparison.
 *
 * **Details**
 *
 * It says how much of a base page's ink a marked page covers.
 *
 * `coverage` is `coveredPixels / baseInkPixels`, and 0 for a blank base page. `markedInkPixels` counts the marked
 * page's own ink before dilation, so a caller can tell a page that merely contains a sparse sheet from the page that
 * sheet came back as.
 *
 * **Example** (Full coverage)
 *
 * ```ts
 * import { InkCoverage } from "@beep/pdf-tools/PdfToolsModels"
 *
 * InkCoverage.make({ baseInkPixels: 400, coveredPixels: 400, markedInkPixels: 520, coverage: 1 }).coverage // => 1
 * ```
 *
 * @see {@link InkCoverage.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class InkCoverage extends S.Opaque<InkCoverage, { readonly brand: unique symbol }>()(
  S.Struct({
    baseInkPixels: S.Natural.pipe(S.annotateKey({ description: "Ink pixels on the base page." })),
    coveredPixels: S.Natural.pipe(S.annotateKey({ description: "Base ink pixels the dilated marked ink covers." })),
    markedInkPixels: S.Natural.pipe(S.annotateKey({ description: "Ink pixels on the marked page, before dilation." })),
    coverage: S.Finite.pipe(S.annotateKey({ description: "coveredPixels / baseInkPixels; 0 for a blank base page." }))
  }).pipe(
    $I.annotate("InkCoverage", {
      description: "Base ink, covered ink, marked ink, and the covered fraction of a raster comparison."
    })
  )
) {}

export declare namespace InkCoverage {
  /**
   * {@link InkCoverage} as it is encoded.
   *
   * @see {@link InkCoverage} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly baseInkPixels: number
    readonly coveredPixels: number
    readonly markedInkPixels: number
    readonly coverage: number
  }
}

/**
 * Page, subtype, rectangle, contents, and author of one PDF annotation.
 *
 * **Details**
 *
 * An annotation object is an Acrobat-style comment, highlight, or note.
 *
 * **Example** (A sticky note)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { PdfAnnotation, PdfRect } from "@beep/pdf-tools/PdfToolsModels"
 *
 * const note = PdfAnnotation.make({
 *   page: 1,
 *   subtype: "Text",
 *   rect: PdfRect.make({ xMin: 72, yMin: 72, xMax: 92, yMax: 92 }),
 *   contents: O.some("Rotate this view"),
 *   author: O.none()
 * })
 * note.subtype // => "Text"
 * ```
 *
 * @see {@link PdfAnnotation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfAnnotation extends S.Opaque<PdfAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({
    page: PageNumber.pipe(S.annotateKey({ description: "One-based page the annotation sits on." })),
    subtype: S.String.pipe(S.annotateKey({ description: "`/Subtype` name, such as Text, FreeText, or Highlight." })),
    rect: PdfRect.pipe(S.annotateKey({ description: "`/Rect`, converted to points from the page's top-left corner." })),
    contents: S.Option(S.String).pipe(S.annotateKey({ description: "`/Contents` text, when present." })),
    author: S.Option(S.String).pipe(S.annotateKey({ description: "`/T` author, when present." }))
  }).pipe(
    $I.annotate("PdfAnnotation", {
      description: "Page, subtype, rectangle, contents, and author of one PDF annotation."
    })
  )
) {}

export declare namespace PdfAnnotation {
  /**
   * {@link PdfAnnotation} as it is encoded.
   *
   * @see {@link PdfAnnotation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly page: number
    readonly subtype: string
    readonly rect: PdfRect.Encoded
    readonly contents: O.Option<string>
    readonly author: O.Option<string>
  }
}

/** Two minutes, the default for both the run timeout and the kill grace. */
const twoMinutesMillis = 120_000

/** 512 MiB, the default ceiling on what `inspect` inflates. */
const defaultMaxInflatedBytes = 512 * 1024 * 1024

/**
 * Executable paths, per-run timeout, kill grace period, and stream-check inflate limit for the PDF tools driver.
 *
 * **Details**
 *
 * The inflate limit caps how much `inspect` may inflate while checking a file's streams.
 *
 * **Example** (Defaults)
 *
 * ```ts
 * import { PdfToolsConfig } from "@beep/pdf-tools/PdfToolsModels"
 *
 * PdfToolsConfig.make({}).rsvgConvertPath // => "rsvg-convert"
 * ```
 *
 * @see {@link PdfToolsConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PdfToolsConfig extends S.Opaque<PdfToolsConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    rsvgConvertPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed("rsvg-convert")),
      S.annotateKey({ description: "rsvg-convert executable. Defaults to the PATH name." })
    ),
    pdftoppmPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed("pdftoppm")),
      S.annotateKey({ description: "pdftoppm executable. Defaults to the PATH name." })
    ),
    pdftotextPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed("pdftotext")),
      S.annotateKey({ description: "pdftotext executable. Defaults to the PATH name." })
    ),
    forceKillAfterMillis: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(twoMinutesMillis)),
      S.annotateKey({
        description:
          "Grace between SIGTERM and SIGKILL when a run is interrupted, including by the timeout. Defaults to two minutes."
      })
    ),
    timeoutMillis: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(twoMinutesMillis)),
      S.annotateKey({
        description: "Longest a single tool run may take before it is stopped. Defaults to two minutes."
      })
    ),
    maxInflatedBytes: S.Natural.pipe(
      S.withConstructorDefault(Effect.succeed(defaultMaxInflatedBytes)),
      S.annotateKey({
        description:
          "Bytes `inspect` may inflate while checking one file's FlateDecode streams; past it the check stops and reports LimitReached. Defaults to 512 MiB."
      })
    )
  }).pipe(
    $I.annotate("PdfToolsConfig", {
      description:
        "Executable paths, per-run timeout, kill grace period, and stream-check inflate limit for the PDF tools driver."
    })
  )
) {}

export declare namespace PdfToolsConfig {
  /**
   * {@link PdfToolsConfig} as it is encoded.
   *
   * @see {@link PdfToolsConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly rsvgConvertPath: string
    readonly pdftoppmPath: string
    readonly pdftotextPath: string
    readonly forceKillAfterMillis: number
    readonly timeoutMillis: number
    readonly maxInflatedBytes: number
  }
}
