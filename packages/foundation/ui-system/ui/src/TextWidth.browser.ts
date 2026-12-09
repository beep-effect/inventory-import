/**
 * How wide a piece of text is drawn, in pixels, without putting it on the page: a column can then be made wide
 * enough for what it has to show before the table is laid out. Measured on a canvas, which touches no element and
 * forces no layout pass. Until the app's faces have loaded the browser measures its fallback face, which is a
 * little narrower; callers leave a few pixels of room.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { fontFamilyWithDefault } from "./FontFamily.rules.ts"
import { $I } from "./internal/identity.ts"

class FontFamilies extends S.Opaque<FontFamilies, { readonly brand: unique symbol }>()(
  S.Struct({
    sans: fontFamilyWithDefault("sans-serif").annotateKey({ description: "Computed sans-serif font stack" }),
    mono: fontFamilyWithDefault("monospace").annotateKey({ description: "Computed monospace font stack" })
  }).pipe($I.annotate("FontFamilies", { description: "Font stacks used when measuring a table cell." }))
) {
  static readonly decodeOption = S.decodeOption(FontFamilies)
}

// The outer Option distinguishes not initialized from a browser that has no 2D context.
let context: O.Option<O.Option<CanvasRenderingContext2D>> = O.none()
let families: O.Option<FontFamilies> = O.none()

const canvasContext = (): O.Option<CanvasRenderingContext2D> =>
  O.match(context, {
    onSome: (held) => held,
    onNone: () => {
      const read = O.fromNullishOr(document.createElement("canvas").getContext("2d"))
      context = O.some(read)
      return read
    }
  })

const fontFamilies = (): O.Option<FontFamilies> =>
  O.match(families, {
    onSome: O.some,
    onNone: () => {
      const style = getComputedStyle(document.documentElement)
      const read = FontFamilies.decodeOption({
        sans: style.getPropertyValue("--font-sans"),
        mono: style.getPropertyValue("--font-mono")
      })
      families = read
      return read
    }
  })
const cache = MutableHashMap.empty<string, number>()

/** The table's text size (`--text-table` in `index.css`), in pixels. */
const tableTextSize = 13

type TextWidthOptions = { readonly medium: boolean; readonly mono: boolean }

/**
 * The width of `text` in the table's face: the text face, or the mono face a SKU is set in; `medium` is the weight
 * a proposed value's chip uses. The same text is measured once.
 *
 * @category getters
 */
export const textWidth: {
  /**
   * Data-last. Estimating SKU width without a canvas.
   *
   * **Example** (Estimating SKU width without a canvas)
   *
   * ```ts
   * import { textWidth } from "@inventory/ui/TextWidth.browser"
   * import { onTestFinished, vi } from "vitest"
   *
   * vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * const measure = textWidth({ medium: true, mono: true })
   * measure("A123") // => 30
   * ```
   */
  (options: TextWidthOptions): (text: string) => number
  /**
   * Data-first. Giving an empty label zero width.
   *
   * **Example** (Giving an empty label zero width)
   *
   * ```ts
   * import { textWidth } from "@inventory/ui/TextWidth.browser"
   * import { onTestFinished, vi } from "vitest"
   *
   * vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * textWidth("", { medium: false, mono: false }) // => 0
   * ```
   */
  (text: string, options: TextWidthOptions): number
} = dual(2, (text: string, options: TextWidthOptions): number => {
  const medium = options.medium
  const mono = options.mono
  const key = `${medium ? "m" : "r"}${mono ? "c" : "t"}${text}`
  return cache.pipe(
    MutableHashMap.get(key),
    O.match({
      onSome: (known) => known,
      onNone: () =>
        O.match(canvasContext(), {
          onNone: () => text.length * 7.5,
          onSome: (context) => {
            const font = O.map(fontFamilies(), (families) => (mono ? families.mono : families.sans))
            return O.match(font, {
              onNone: () => text.length * 7.5,
              onSome: (family) => {
                context.font = `${medium ? 500 : 400} ${tableTextSize}px ${family}`
                const width = context.measureText(text).width
                MutableHashMap.set(cache, key, width)
                return width
              }
            })
          }
        })
    })
  )
})
