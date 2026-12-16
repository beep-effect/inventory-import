/**
 * `pinnedFontconfig` against the string template it replaced: the same bytes for plain names, and the same decoded
 * elements where a name needs escaping.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import * as Xml from "effect/encoding/Xml"

import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import { FontFamilyAlias, PinnedFontconfigRequest, PinnedFonts } from "@beep/pdf-tools/PdfToolsModels"
import { pinnedFontconfig } from "@beep/pdf-tools/PinnedFontconfig"
import { escapeHtml } from "@beep/utils/Html"

/** The fontconfig document the string template wrote. */
const templateFontconfig = ({ fonts, cacheDirectory }: PinnedFontconfigRequest): string =>
  A.join(
    [
      `<?xml version="1.0"?>`,
      `<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">`,
      `<fontconfig>`,
      `  <dir>${escapeHtml(fonts.directory)}</dir>`,
      `  <cachedir>${escapeHtml(cacheDirectory)}</cachedir>`,
      ...A.map(
        fonts.families,
        (alias) =>
          `  <match target="pattern"><test name="family" qual="any"><string>${escapeHtml(alias.requested)}</string></test><edit name="family" mode="assign" binding="strong"><string>${escapeHtml(alias.family)}</string></edit></match>`
      ),
      `</fontconfig>`,
      ``
    ],
    "\n"
  )

/** A request for a font directory, a cache directory and aliases as requested and pinned family pairs. */
const request = (input: {
  readonly directory: string
  readonly cacheDirectory: string
  readonly families: ReadonlyArray<readonly [string, string]>
}) =>
  PinnedFontconfigRequest.make({
    fonts: PinnedFonts.make({
      directory: input.directory,
      families: A.map(input.families, ([requested, family]) => FontFamilyAlias.make({ requested, family }))
    }),
    cacheDirectory: input.cacheDirectory
  })

/** The decoded `fontconfig` element of a document. */
const documentElement = (document: string) =>
  Stream.make(document).pipe(
    Stream.pipeThroughChannel(Xml.decodeString()),
    Stream.pipeThroughChannel(Xml.elements(["fontconfig"])),
    Stream.runCollect
  )

const plainRequests = [
  request({ directory: "/fonts", cacheDirectory: "/cache", families: [] }),
  request({ directory: "/fonts", cacheDirectory: "/cache", families: [["Arial", "Arial"]] }),
  request({
    directory: "/opt/fonts/pinned",
    cacheDirectory: "/tmp/fc-cache",
    families: [
      ["Arial", "Liberation Sans"],
      ["Times New Roman", "Liberation Serif"],
      ["Courier New", "Liberation Mono"]
    ]
  })
]

const escapedRequests = [
  request({ directory: "/fonts/a&b", cacheDirectory: "/cache/<x>", families: [["Fish & Chips", "F&C"]] }),
  request({ directory: "/fonts/'quoted'", cacheDirectory: '/cache/"dq"', families: [["A<B>", "C>D"]] })
]

describe("pinnedFontconfig against the string template", () => {
  it.effect("writes the template's exact bytes for plain names", () =>
    Effect.forEach(
      plainRequests,
      (input) => Effect.map(pinnedFontconfig(input), (document) => expect(document).toBe(templateFontconfig(input))),
      { concurrency: 1 }
    )
  )

  it.effect("decodes to the template's elements when names need escaping", () =>
    Effect.forEach(
      escapedRequests,
      Effect.fnUntraced(function* (input): Effect.fn.Return<void, PdfToolsError | Xml.XmlError> {
        const document = yield* pinnedFontconfig(input)
        const actual = yield* documentElement(document)
        const expected = yield* documentElement(templateFontconfig(input))
        expect(actual).toEqual(expected)
      }),
      { concurrency: 1 }
    )
  )
})
