/**
 * The fontconfig document a pinned SVG to PDF conversion runs under: one font directory, no system configuration, and
 * a strong binding for each requested family.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import * as Xml from "effect/encoding/Xml"

import { PdfToolsError } from "./PdfTools.errors.ts"
import type { PinnedFontconfigRequest } from "./PdfToolsModels.schema.ts"

/** One element of the document: its name, its attributes and its children. */
interface ElementParts {
  readonly name: string
  readonly attributes: Readonly<Record<string, string>>
  readonly children: ReadonlyArray<Xml.Element | string>
}

const element = (parts: ElementParts): Xml.Element => ({
  name: parts.name,
  attributes: parts.attributes,
  children: parts.children
})

const familyString = (name: string): Xml.Element => element({ name: "string", attributes: {}, children: [name] })

/** The XML declaration and the fontconfig DOCTYPE, each on its own line, written before the root element. */
const FONTCONFIG_PROLOG = '<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">\n'

/**
 * The fontconfig file a pinned conversion runs under.
 *
 * **Details**
 *
 * The file names `fonts.directory` as the only font directory (fontconfig reads it recursively) and includes no
 * system configuration, so no host font is visible. Each alias rebinds its requested family to the resolved family with
 * a strong binding. `cacheDirectory` holds fontconfig's scan cache. Names are XML-escaped.
 *
 * **Example** (Pin one family)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { FontFamilyAlias, PinnedFontconfigRequest, PinnedFonts } from "@beep/pdf-tools/PdfToolsModels"
 * import { pinnedFontconfig } from "@beep/pdf-tools/PinnedFontconfig"
 *
 * const fonts = PinnedFonts.make({
 *   directory: "/fonts",
 *   families: [FontFamilyAlias.make({ requested: "Arial", family: "Arial" })]
 * })
 * Effect.isEffect(pinnedFontconfig(PinnedFontconfigRequest.make({ fonts, cacheDirectory: "/tmp/fc-cache" })))
 * // => true
 * ```
 *
 * @category converting
 */
export const pinnedFontconfig = (request: PinnedFontconfigRequest): Effect.Effect<string, PdfToolsError> => {
  const { fonts, cacheDirectory } = request
  const root = element({
    name: "fontconfig",
    attributes: {},
    children: [
      "\n  ",
      element({ name: "dir", attributes: {}, children: [fonts.directory] }),
      "\n  ",
      element({ name: "cachedir", attributes: {}, children: [cacheDirectory] }),
      ...A.flatMap(fonts.families, (alias) => [
        "\n  ",
        element({
          name: "match",
          attributes: { target: "pattern" },
          children: [
            element({
              name: "test",
              attributes: { name: "family", qual: "any" },
              children: [familyString(alias.requested)]
            }),
            element({
              name: "edit",
              attributes: { name: "family", mode: "assign", binding: "strong" },
              children: [familyString(alias.family)]
            })
          ]
        })
      ]),
      "\n"
    ]
  })
  return Stream.fromIterable(Xml.toEvents(root)).pipe(
    Stream.pipeThroughChannel(Xml.encodeString()),
    Stream.mkString,
    Effect.mapBoth({
      onFailure: (cause) =>
        PdfToolsError.fromUnknown({
          reason: "InvalidRequest",
          message: "The pinned fonts do not form a fontconfig document.",
          cause
        }),
      onSuccess: (body) => `${FONTCONFIG_PROLOG}${body}\n`
    })
  )
}
