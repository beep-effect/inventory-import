/**
 * The pure part of `map components`: which element stands for each component and variant, what it is called, whether
 * a React name is readable, and which routes the target keeps off film.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ComponentEntry, FoundElement } from "./Components.schema.ts"
import { ComponentStyles, FiberReading } from "./Components.schema.ts"
import type { Target } from "./Target.schema.ts"

/** One component rule of a target. */
type ComponentRule = Target["components"][number]

/**
 * The element chosen to stand for one component and variant
 *
 * @category models
 */
export interface ChosenElement {
  readonly element: FoundElement
  readonly component: string
  readonly variant: { readonly [attribute: string]: string }
}

// A production build keeps a component's name only when it is not minified; a minified name is one or two
// characters, or a short run of letters with no capital after the first.
const pascal = /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+$|^[A-Z][a-z]{3,}$/

/**
 * Whether a React component's name reads as its author wrote it
 *
 * **Details**
 *
 * Readable is PascalCase with at least two words (`DataTable`, `ImportReview`) or one capitalised word of four
 * letters or more (`Button`). A minifier's names (`e`, `Kt`, `yR`, `Xe2`) are not.
 *
 * @category predicates
 */
export const readableName = (name: string): boolean => pascal.test(name)

type Attributes = FoundElement["attributes"]
type Variant = { readonly [attribute: string]: string }

/**
 * The component's name: the value of the rule's `nameFrom` attribute, or the rule's own name
 *
 * @category getters
 */
export const componentName: {
  (rule: ComponentRule): (attributes: Attributes) => O.Option<string>
  (attributes: Attributes, rule: ComponentRule): O.Option<string>
} = dual(2, (attributes: Attributes, rule: ComponentRule): O.Option<string> =>
  O.match(rule.nameFrom, {
    onNone: () => O.some(rule.name),
    onSome: (attribute) => O.filter(R.get(attributes, attribute), Str.isNonEmpty)
  })
)

/**
 * The values of the rule's variant attributes on one element; an absent attribute is left out
 *
 * @category getters
 */
export const variantOf: {
  (rule: ComponentRule): (attributes: Attributes) => Variant
  (attributes: Attributes, rule: ComponentRule): Variant
} = dual(2, (attributes: Attributes, rule: ComponentRule): Variant =>
  R.fromEntries(
    A.getSomes(A.map(rule.variants, (name) => O.map(R.get(attributes, name), (value) => [name, value] as const)))
  )
)

const variantKey = (input: { readonly component: string; readonly variant: Variant }): string =>
  A.join(
    [
      input.component,
      ...A.map(
        A.sort(R.keys(input.variant), Order.String),
        (name) => name + "=" + O.getOrElse(R.get(input.variant, name), () => "")
      )
    ],
    "\u0000"
  )

/**
 * The first element on screen of each component and variant the rule found, in page order
 *
 * @category getters
 */
export const chooseElements: {
  (rule: ComponentRule): (found: ReadonlyArray<FoundElement>) => ReadonlyArray<ChosenElement>
  (found: ReadonlyArray<FoundElement>, rule: ComponentRule): ReadonlyArray<ChosenElement>
} = dual(
  2,
  (found: ReadonlyArray<FoundElement>, rule: ComponentRule): ReadonlyArray<ChosenElement> =>
    A.reduce(
      A.filter(found, (element) => element.shown),
      { seen: HashSet.empty<string>(), chosen: A.empty<ChosenElement>() },
      ({ seen, chosen }, element) =>
        O.match(componentName(element.attributes, rule), {
          onNone: () => ({ seen, chosen }),
          onSome: (component) => {
            const variant = variantOf(element.attributes, rule)
            const key = variantKey({ component, variant })
            return HashSet.has(seen, key)
              ? { seen, chosen }
              : { seen: HashSet.add(seen, key), chosen: A.append(chosen, { element, component, variant }) }
          }
        })
    ).chosen
)

/**
 * Count what the fibers of every found element gave as names
 *
 * @category getters
 */
export const readFibers = (found: ReadonlyArray<FoundElement>): FiberReading => {
  const names = A.getSomes(A.map(found, (element) => element.fiber))
  const readable = A.filter(names, readableName)
  const distinct = (values: ReadonlyArray<string>) => A.sort(A.dedupe(values), Order.String)
  return FiberReading.make({
    elements: found.length,
    withFiber: names.length,
    readable: readable.length,
    names: distinct(readable),
    unreadable: distinct(A.filter(names, (name) => !readableName(name)))
  })
}

const sameStyles = S.toEquivalence(ComponentStyles)

/**
 * Whether a hovered shot failed to show the hover its styles read
 *
 * **Details**
 *
 * The styles are read with the pointer over the element; when they differ from the element's at rest but the
 * screenshot's bytes are the same as at rest, the hover was gone by the time the screenshot was taken. In a browser
 * with a window, the system's own pointer over the window does that.
 *
 * @category predicates
 */
export const hoverUnseen: {
  (rest: ComponentEntry): (hover: ComponentEntry) => boolean
  (hover: ComponentEntry, rest: ComponentEntry): boolean
} = dual(
  2,
  (hover: ComponentEntry, rest: ComponentEntry): boolean =>
    hover.shot.sha256 === rest.shot.sha256 && !sameStyles(hover.styles, rest.styles)
)

/**
 * The reason a route is kept off film, when the target's capture deny list or deny paths name it
 *
 * @category getters
 */
export const deniedRoute: {
  (target: Pick<Target, "denyPaths" | "capture">): (route: string) => O.Option<string>
  (route: string, target: Pick<Target, "denyPaths" | "capture">): O.Option<string>
} = dual(2, (route: string, target: Pick<Target, "denyPaths" | "capture">): O.Option<string> =>
  O.map(
    A.findFirst([...target.denyPaths, ...target.capture.denyRoutes], (denied) => {
      const root = Str.replace(/\/+$/, "")(denied)
      return Str.isEmpty(root) || route === root || Str.startsWith(root + "/")(route)
    }),
    (denied) => `The target keeps ${denied} off film`
  )
)
