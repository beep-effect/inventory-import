/**
 * Read design tokens from the computed styles of `map components`' entries: every distinct colour, length, font family
 * and font weight, ranked by how many entries used it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { ComponentEntry, ComponentStyles } from "./Components.schema.ts"
import type { ColorSpace } from "./Tokens.schema.ts"
import {
  ColorToken,
  DesignTokens,
  DimensionToken,
  FontFamilyToken,
  FontWeightToken,
  TokenExtensions,
  TokenUse
} from "./Tokens.schema.ts"

/**
 * A colour as a computed style gives it
 *
 * @category models
 */
export interface ParsedColor {
  readonly colorSpace: ColorSpace
  readonly components: readonly [number, number, number]
  readonly alpha: number
}

const numberIn = (value: string): O.Option<number> => {
  const percent = Str.endsWith("%")(value)
  const parsed = Num.parse(percent ? Str.slice(0, -1)(value) : value)
  return O.map(parsed, (n) => (percent ? n / 100 : n))
}

const colorFunction = /^(rgba?|oklch|oklab)\(\s*([^)]*)\)$/

// Three or four numbers, every part of the body read as one; anything else is no colour.
const colorNumbers = (body: string): O.Option<ReadonlyArray<number>> => {
  const parts = A.filter(Str.split(/[\s,/]+/)(Str.trim(body)), Str.isNonEmpty)
  const numbers = A.getSomes(A.map(parts, numberIn))
  return numbers.length === parts.length && numbers.length >= 3 && numbers.length <= 4 ? O.some(numbers) : O.none()
}

const srgbPart = (channel: number): number => Num.round(channel / 255, 4)

/**
 * Read `rgb()`, `rgba()`, `oklch()` and `oklab()` as the browser serialises them; anything else, and a colour with
 * no opacity, is no token
 *
 * @category converting
 */
export const parseColor = (value: string): O.Option<ParsedColor> =>
  O.flatMap(O.fromNullishOr(colorFunction.exec(Str.trim(value))), ([, name = "", body = ""]) =>
    colorNumbers(body).pipe(
      O.filter(([, , , alpha = 1]) => alpha > 0 && alpha <= 1),
      O.map(([first = 0, second = 0, third = 0, alpha = 1]) =>
        Str.startsWith("rgb")(name)
          ? { colorSpace: "srgb" as const, components: [srgbPart(first), srgbPart(second), srgbPart(third)], alpha }
          : {
              colorSpace: name === "oklch" ? ("oklch" as const) : ("oklab" as const),
              components: [first, second, third],
              alpha
            }
      )
    )
  )

/**
 * A computed length in pixels, other than zero
 *
 * @category converting
 */
export const parsePixels = (value: string): O.Option<number> =>
  O.fromNullishOr(/^(-?\d+(?:\.\d+)?)px$/.exec(Str.trim(value))).pipe(
    O.flatMap(([, digits = ""]) => Num.parse(digits)),
    O.filter((n) => n !== 0)
  )

// One family of a `font-family` list: a quoted name, which may hold commas, or a run of plain words.
const familyPart = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^,"']+)/g

/**
 * The families of a computed `font-family`, first choice first, quotes removed; a comma inside quotes is part of the
 * name
 *
 * @category converting
 */
export const parseFamilies = (value: string): ReadonlyArray<string> =>
  A.filter(
    A.map(A.fromIterable(Str.matchAll(value, familyPart)), ([, double, single, bare]) =>
      O.match(O.firstSomeOf(A.map([double, single], O.fromNullishOr)), {
        onNone: () =>
          O.fromNullishOr(bare).pipe(
            O.getOrElse(() => ""),
            Str.trim
          ),
        onSome: Str.replace(/\\(.)/g, "$1")
      })
    ),
    Str.isNonEmpty
  )

// A family list's key, kept whole: a family name holds no NUL, so the list is split back exactly.
const familiesKey = (list: ReadonlyArray<string>): string => A.join(list, "\u0000")
const familiesOf = (key: string): ReadonlyArray<string> => Str.split(key, "\u0000")

interface Seen {
  readonly key: string
  readonly property: keyof ComponentStyles
  readonly component: string
  /** The entry's place in the list, so a value one entry holds in two properties is one use. */
  readonly entry: number
}

interface Tally {
  readonly entries: HashSet.HashSet<number>
  readonly components: HashSet.HashSet<string>
  readonly properties: HashSet.HashSet<string>
}

const tally = (seen: ReadonlyArray<Seen>): ReadonlyArray<readonly [string, TokenUse]> => {
  const counted = A.reduce(seen, HashMap.empty<string, Tally>(), (map, { key, property, component, entry }) => {
    const previous = HashMap.get(map, key).pipe(
      O.getOrElse(() => ({
        entries: HashSet.empty<number>(),
        components: HashSet.empty<string>(),
        properties: HashSet.empty<string>()
      }))
    )
    return HashMap.set(map, key, {
      entries: HashSet.add(previous.entries, entry),
      components: HashSet.add(previous.components, component),
      properties: HashSet.add(previous.properties, property)
    })
  })
  const sorted = (set: HashSet.HashSet<string>) => pipe(A.fromIterable(set), A.sort(Order.String))
  const ranked = pipe(
    A.fromIterable(counted),
    A.sort(
      Order.combine(
        Order.mapInput(Order.flip(Order.Number), ([, { entries }]: readonly [string, Tally]) => HashSet.size(entries)),
        Order.mapInput(Order.String, ([key]: readonly [string, Tally]) => key)
      )
    )
  )
  return A.map(
    ranked,
    ([key, { entries, components, properties }]) =>
      [
        key,
        TokenUse.make({ uses: HashSet.size(entries), components: sorted(components), properties: sorted(properties) })
      ] as const
  )
}

const named = <T>(input: {
  readonly group: string
  readonly ranked: ReadonlyArray<readonly [string, TokenUse]>
  readonly token: (entry: readonly [string, TokenUse]) => O.Option<T>
}): { readonly [name: string]: T } =>
  R.fromEntries(
    A.getSomes(
      A.map(input.ranked, (entry, index) =>
        O.map(input.token(entry), (value) => [`${input.group}-${index + 1}`, value] as const)
      )
    )
  )

const colorKey = (color: ParsedColor): string =>
  A.join([color.colorSpace, ...A.map(color.components, String), String(color.alpha)], " ")

const colorProperties = ["color", "backgroundColor", "borderColor"] as const
const dimensionProperties = ["fontSize", "borderRadius"] as const

/**
 * The design tokens of a set of component entries
 *
 * **Details**
 *
 * Each distinct value becomes one token, named by its group and its rank of use (`color-1` is the colour most entries
 * used, an entry counted once however many of its properties hold it). A fully transparent colour, a zero length and
 * a value the browser serialised in another form are not tokens.
 *
 * @category converting
 */
export const readTokens = (entries: ReadonlyArray<ComponentEntry>): DesignTokens => {
  const colors = A.flatMap(entries, (entry, index) =>
    A.getSomes(
      A.map(colorProperties, (property) =>
        O.map(parseColor(entry.styles[property]), (color) => ({
          seen: { key: colorKey(color), property, component: entry.component, entry: index },
          color
        }))
      )
    )
  )
  const colorByKey = HashMap.fromIterable(A.map(colors, ({ seen, color }) => [seen.key, color] as const))
  const dimensions = A.flatMap(entries, (entry, index) =>
    A.getSomes(
      A.map(dimensionProperties, (property) =>
        O.map(parsePixels(entry.styles[property]), (px): Seen => ({
          key: String(px),
          property,
          component: entry.component,
          entry: index
        }))
      )
    )
  )
  const families = A.getSomes(
    A.map(entries, (entry, index) =>
      A.match(parseFamilies(entry.styles.fontFamily), {
        onEmpty: () => O.none<Seen>(),
        onNonEmpty: (list) =>
          O.some<Seen>({ key: familiesKey(list), property: "fontFamily", component: entry.component, entry: index })
      })
    )
  )
  const weights = A.getSomes(
    A.map(entries, (entry, index) =>
      Num.parse(entry.styles.fontWeight).pipe(
        O.filter((n) => Number.isInteger(n) && n >= 1 && n <= 1000),
        O.map((n): Seen => ({ key: String(n), property: "fontWeight", component: entry.component, entry: index }))
      )
    )
  )
  const extension = (use: TokenUse) => TokenExtensions.make({ "app-map": use })
  return DesignTokens.make({
    color: named({
      group: "color",
      ranked: tally(A.map(colors, ({ seen }) => seen)),
      token: ([key, use]) =>
        HashMap.get(colorByKey, key).pipe(
          O.map((color) => ColorToken.make({ $type: "color", $value: color, $extensions: extension(use) }))
        )
    }),
    dimension: named({
      group: "dimension",
      ranked: tally(dimensions),
      token: ([key, use]) =>
        O.map(Num.parse(key), (value) =>
          DimensionToken.make({ $type: "dimension", $value: { value, unit: "px" }, $extensions: extension(use) })
        )
    }),
    fontFamily: named({
      group: "fontFamily",
      ranked: tally(families),
      token: ([key, use]) =>
        A.match(familiesOf(key), {
          onEmpty: () => O.none(),
          onNonEmpty: (list) =>
            O.some(FontFamilyToken.make({ $type: "fontFamily", $value: list, $extensions: extension(use) }))
        })
    }),
    fontWeight: named({
      group: "fontWeight",
      ranked: tally(weights),
      token: ([key, use]) =>
        O.map(Num.parse(key), (value) =>
          FontWeightToken.make({ $type: "fontWeight", $value: value, $extensions: extension(use) })
        )
    })
  })
}
