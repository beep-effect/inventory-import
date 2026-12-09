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
  /**
   * Data-last: the rule first, for a pipe over one element's attributes.
   *
   * **Example** (Naming an element by its slot in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { componentName } from "./Components.rules.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * pipe({ "data-slot": "button" }, componentName(rule))
   * // => O.some("button")
   * ```
   */
  (rule: ComponentRule): (attributes: Attributes) => O.Option<string>
  /**
   * Data-first: the element's attributes and the rule.
   *
   * **Example** (An element without the naming attribute has no name)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { componentName } from "./Components.rules.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * componentName({ class: "card" }, rule)
   * // => O.none()
   * ```
   */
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
  /**
   * Data-last: the rule first, for a pipe over one element's attributes.
   *
   * **Example** (Reading a button's variant in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { variantOf } from "./Components.rules.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * pipe({ "data-slot": "button", "data-variant": "outline" }, variantOf(rule))
   * // => { "data-variant": "outline" }
   * ```
   */
  (rule: ComponentRule): (attributes: Attributes) => Variant
  /**
   * Data-first: the element's attributes and the rule.
   *
   * **Example** (An absent variant attribute is left out)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { variantOf } from "./Components.rules.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * variantOf({ "data-slot": "button" }, rule)
   * // => {}
   * ```
   */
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
  /**
   * Data-last: the rule first, for a pipe over the elements it found.
   *
   * **Example** (Choosing one button of each variant in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { chooseElements } from "./Components.rules.ts"
   * import { FoundElement } from "./Components.schema.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * const button = (index: number, variant: string) =>
   *   FoundElement.make({
   *     index,
   *     attributes: { "data-slot": "button", "data-variant": variant },
   *     fiber: O.none(),
   *     focusable: true,
   *     shown: true
   *   })
   * const chosen = pipe([button(0, "outline"), button(1, "outline"), button(2, "ghost")], chooseElements(rule))
   * A.map(chosen, ({ element }) => element.index)
   * // => [0, 2]
   * ```
   */
  (rule: ComponentRule): (found: ReadonlyArray<FoundElement>) => ReadonlyArray<ChosenElement>
  /**
   * Data-first: the elements the rule found and the rule.
   *
   * **Example** (An element off screen is never chosen)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { chooseElements } from "./Components.rules.ts"
   * import { FoundElement } from "./Components.schema.ts"
   *
   * const rule = { pattern: "[data-slot]", name: "Slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
   * const hidden = FoundElement.make({
   *   index: 0,
   *   attributes: { "data-slot": "button" },
   *   fiber: O.none(),
   *   focusable: true,
   *   shown: false
   * })
   * chooseElements([hidden], rule)
   * // => []
   * ```
   */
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
    // A component with no name gives "": it still carried a fiber, but there is no name to list.
    unreadable: distinct(A.filter(names, (name) => Str.isNonEmpty(name) && !readableName(name)))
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
  /**
   * Data-last: the shot at rest first, for a pipe over the hovered shot.
   *
   * **Example** (A hover the screenshot missed, in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * import { hoverUnseen } from "./Components.rules.ts"
   * import { ComponentEntry, ComponentShot, ComponentStyles } from "./Components.schema.ts"
   *
   * const styles = (backgroundColor: string) =>
   *   ComponentStyles.make({
   *     color: "rgb(255, 255, 255)",
   *     backgroundColor,
   *     borderColor: "rgb(0, 0, 0)",
   *     borderRadius: "4px",
   *     fontFamily: "Inter",
   *     fontSize: "14px",
   *     fontWeight: "500",
   *     padding: "8px",
   *     boxShadow: "none"
   *   })
   * const shot = (state: "Rest" | "Hover", backgroundColor: string) =>
   *   ComponentEntry.make({
   *     component: "button",
   *     rule: "[data-slot]",
   *     variant: {},
   *     state,
   *     route: "/",
   *     fiber: O.none(),
   *     styles: styles(backgroundColor),
   *     shot: ComponentShot.make({ path: "/raw/shot.png", sha256: Str.repeat("a", 64) })
   *   })
   * pipe(shot("Hover", "rgb(40, 90, 40)"), hoverUnseen(shot("Rest", "rgb(33, 78, 33)")))
   * // => true
   * ```
   */
  (rest: ComponentEntry): (hover: ComponentEntry) => boolean
  /**
   * Data-first: the hovered shot and the shot at rest.
   *
   * **Example** (A hover that changed no style is not missed)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   *
   * import { hoverUnseen } from "./Components.rules.ts"
   * import { ComponentEntry, ComponentShot, ComponentStyles } from "./Components.schema.ts"
   *
   * const styles = (backgroundColor: string) =>
   *   ComponentStyles.make({
   *     color: "rgb(255, 255, 255)",
   *     backgroundColor,
   *     borderColor: "rgb(0, 0, 0)",
   *     borderRadius: "4px",
   *     fontFamily: "Inter",
   *     fontSize: "14px",
   *     fontWeight: "500",
   *     padding: "8px",
   *     boxShadow: "none"
   *   })
   * const shot = (state: "Rest" | "Hover") =>
   *   ComponentEntry.make({
   *     component: "button",
   *     rule: "[data-slot]",
   *     variant: {},
   *     state,
   *     route: "/",
   *     fiber: O.none(),
   *     styles: styles("rgb(33, 78, 33)"),
   *     shot: ComponentShot.make({ path: "/raw/shot.png", sha256: Str.repeat("a", 64) })
   *   })
   * hoverUnseen(shot("Hover"), shot("Rest"))
   * // => false
   * ```
   */
  (hover: ComponentEntry, rest: ComponentEntry): boolean
} = dual(
  2,
  (hover: ComponentEntry, rest: ComponentEntry): boolean =>
    hover.shot.sha256 === rest.shot.sha256 && !sameStyles(hover.styles, rest.styles)
)

// The paths the browser opens for a route, as `visit` resolves it against the landing origin (whose path is `/`): the
// query, the fragment and dot segments dropped, and the path once more with its escapes decoded. A route that is no
// URL is compared as written; `visit` refuses it.
const openedPaths = (route: string): ReadonlyArray<string> =>
  O.match(O.liftThrowable(() => new URL(route, "http://route.invalid").pathname)(), {
    onNone: () => [route],
    onSome: (path) => A.dedupe([path, ...A.fromOption(O.liftThrowable(() => decodeURIComponent(path))())])
  })

/**
 * The routes `map components` walks: the ones given, or else the landing page's own route, query and fragment kept,
 * so the walk opens the screen the session check opened
 *
 * @category getters
 */
export const walkRoutes = (input: {
  readonly routes: ReadonlyArray<string>
  readonly landing: Pick<URL, "pathname" | "search" | "hash">
}): ReadonlyArray<string> =>
  A.isReadonlyArrayNonEmpty(input.routes)
    ? input.routes
    : [`${input.landing.pathname}${input.landing.search}${input.landing.hash}`]

/**
 * The selectors a component's screenshot covers: the target's masked fields and its denied dialogs
 *
 * **Details**
 *
 * A dialog the target denies is left out of the elements chosen, but a component around it still shows its pixels,
 * so it is masked as a field is.
 *
 * @category getters
 */
export const shotMasks = (capture: Pick<Target["capture"], "maskFields" | "denyDialogs">): ReadonlyArray<string> =>
  A.dedupe([...capture.maskFields, ...capture.denyDialogs])

/**
 * The reason a route is kept off film, when the target's capture deny list or deny paths name it
 *
 * @category getters
 */
export const deniedRoute: {
  /**
   * Data-last: the target first, for a pipe over routes.
   *
   * **Example** (A route under a denied path, in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { deniedRoute } from "./Components.rules.ts"
   *
   * const target = { denyPaths: ["/admin"], capture: { denyRoutes: ["/sign-in"], denyDialogs: [], maskFields: [] } }
   * pipe("/admin/users", deniedRoute(target))
   * // => O.some("The target keeps /admin off film")
   * ```
   */
  (target: Pick<Target, "denyPaths" | "capture">): (route: string) => O.Option<string>
  /**
   * Data-first: the route and the target.
   *
   * **Example** (A route the target allows)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { deniedRoute } from "./Components.rules.ts"
   *
   * const target = { denyPaths: ["/admin"], capture: { denyRoutes: ["/sign-in"], denyDialogs: [], maskFields: [] } }
   * deniedRoute("/items", target)
   * // => O.none()
   * ```
   */
  (route: string, target: Pick<Target, "denyPaths" | "capture">): O.Option<string>
} = dual(2, (route: string, target: Pick<Target, "denyPaths" | "capture">): O.Option<string> => {
  const opened = openedPaths(route)
  return O.map(
    A.findFirst([...target.denyPaths, ...target.capture.denyRoutes], (denied) => {
      const root = Str.replace(/\/+$/, "")(denied)
      return Str.isEmpty(root) || A.some(opened, (path) => path === root || Str.startsWith(root + "/")(path))
    }),
    (denied) => `The target keeps ${denied} off film`
  )
})
