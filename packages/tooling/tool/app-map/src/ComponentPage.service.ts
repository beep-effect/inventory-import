/**
 * The page `map components` reads: it opens a route, finds what a component rule names, and shoots one element in one
 * state. The live layer works on a page of the guarded browser `map capture` opened, each pointer and focus move
 * paced as one of the agent's actions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Page } from "playwright-core"

import { shotMasks } from "./Components.rules.ts"
import type { ComponentState } from "./Components.schema.ts"
import { ComponentStyles, ComponentsError, FoundElement } from "./Components.schema.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One element shot in one state: what the browser computed for it and the screenshot's bytes
 *
 * @category models
 */
export interface Shot {
  readonly styles: ComponentStyles
  readonly png: Uint8Array
}

/**
 * One element of a page: the match at `index` of a component rule's selector
 *
 * @category models
 */
export interface PageElement {
  readonly pattern: string
  readonly index: number
}

/**
 * Each move `map components` makes on a browser page, as one effect: `fromPage` makes them on a Playwright page, and
 * a test gives its own
 *
 * @category models
 */
export interface ComponentBrowser {
  /** Open the URL and wait for its load event. */
  readonly open: (url: string) => Effect.Effect<void, ComponentsError>
  /** Wait for the page's network to go quiet. */
  readonly quiet: Effect.Effect<void, ComponentsError>
  /** Evaluate an expression in the page and give back its value. */
  readonly evaluate: (expression: string) => Effect.Effect<unknown, ComponentsError>
  /** Move the pointer over the element. */
  readonly hover: (element: PageElement) => Effect.Effect<void, ComponentsError>
  /** Put the keyboard focus on the element. */
  readonly focus: (element: PageElement) => Effect.Effect<void, ComponentsError>
  /** Move the pointer to the page's corner, off every element. */
  readonly pointerOff: Effect.Effect<void, ComponentsError>
  /** Screenshot the element with its animations stopped and each selector of `masks` covered. */
  readonly screenshot: (input: {
    readonly element: PageElement
    readonly masks: ReadonlyArray<string>
  }) => Effect.Effect<Uint8Array, ComponentsError>
}

/**
 * The page of a guarded session, as `map components` reads it
 *
 * @category services
 */
export interface ComponentPageShape {
  /** Open one route of the target's landing origin and wait for it to load. One paced action. */
  readonly visit: (route: string) => Effect.Effect<void, ComponentsError>
  /** Every element the rule's selector matches, in page order, with its attributes and its fiber's name. */
  readonly find: (pattern: string) => Effect.Effect<ReadonlyArray<FoundElement>, ComponentsError>
  /** Put one element in one state, read its computed styles and shoot it with the target's fields masked. */
  readonly shoot: (input: {
    readonly pattern: string
    readonly index: number
    readonly state: ComponentState
  }) => Effect.Effect<Shot, ComponentsError>
}

// Runs in the page. Reads each match's attributes, whether it is on screen (a box, and not hidden by its style) and
// outside a denied dialog, whether it takes focus, and the display name of the nearest function or class component above it from its React fiber.
const findSource = `(elements, denied) => elements.map((element, index) => {
  const attributes = {};
  for (const attribute of Array.from(element.attributes)) attributes[attribute.name] = attribute.value;
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const inDenied = denied.some((selector) => element.closest(selector) !== null);
  const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$"));
  let fiber = null;
  if (key !== undefined) {
    fiber = "";
    for (let node = element[key]; node; node = node.return) {
      const type = node.type;
      if (typeof type === "function") { fiber = type.displayName || type.name || ""; break; }
      if (type && typeof type === "object") {
        const inner = type.render || type.type;
        const name = type.displayName || (inner && (inner.displayName || inner.name));
        if (name) { fiber = name; break; }
      }
    }
  }
  return {
    index,
    attributes,
    fiber,
    focusable: element.tabIndex >= 0 && !element.hasAttribute("disabled"),
    shown: box.width > 0 && box.height > 0 && style.visibility === "visible" && !inDenied
  };
})`

// Runs in the page. Ends the element's transitions and animations first, as the screenshot's `animations: "disabled"`
// does (a finite one jumps to its end, an endless one is cancelled), so the styles and the screenshot show one state.
const stylesSource = `(element) => {
  for (const animation of element.getAnimations()) {
    try { animation.finish(); } catch { animation.cancel(); }
  }
  const style = getComputedStyle(element);
  return {
    color: style.color,
    backgroundColor: style.backgroundColor,
    borderColor: style.borderTopColor,
    borderRadius: style.borderTopLeftRadius,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    padding: style.padding,
    boxShadow: style.boxShadow
  };
}`

// A string given to Playwright is evaluated as an expression and never called, so each probe is sent as a call of its
// source on the rule's matches, the selector and any argument written in as JSON.
const jsonText = S.encodeEffect(S.fromJsonString(S.String))
const jsonList = S.encodeEffect(S.fromJsonString(S.Array(S.String)))
const call = Effect.fnUntraced(function* (input: {
  readonly source: string
  readonly pattern: string
  readonly index: O.Option<number>
  readonly extra: ReadonlyArray<string>
}): Effect.fn.Return<string, ComponentsError> {
  const unwritable = () => ComponentsError.make({ message: "A page probe could not be written" })
  const selector = yield* jsonText(input.pattern).pipe(Effect.mapError(unwritable))
  const extra = yield* jsonList(input.extra).pipe(Effect.mapError(unwritable))
  const matches = `Array.from(document.querySelectorAll(${selector}))`
  return O.match(input.index, {
    onNone: () => `(${input.source})(${matches}, ${extra})`,
    onSome: (index) => `(${input.source})(${matches}[${index}])`
  })
})

const failed = (message: string) => () => ComponentsError.make({ message })

/**
 * The page `map components` reads
 *
 * @category services
 */
export class ComponentPage extends Context.Service<ComponentPage, ComponentPageShape>()($I.id("ComponentPage")) {
  /** Read a page of the guarded browser, on the target's landing origin, with its pace and masks. */
  static readonly make = (input: {
    readonly browser: ComponentBrowser
    readonly pace: SessionPace
    readonly target: Target
    readonly origin: string
  }): ComponentPageShape => {
    const { browser, pace, target, origin } = input
    const visit: ComponentPageShape["visit"] = (route) =>
      pace
        .action(
          browser
            .open(new URL(route, origin).href)
            .pipe(Effect.mapError(failed(`The route ${route} could not be opened`)))
        )
        .pipe(
          Effect.andThen(
            browser.quiet.pipe(
              Effect.ignore({ log: "Debug", message: "A route kept its network busy; it is read as it stands" })
            )
          )
        )
    const find: ComponentPageShape["find"] = (pattern) =>
      call({ source: findSource, pattern, index: O.none(), extra: target.capture.denyDialogs }).pipe(
        Effect.flatMap((expression) =>
          browser.evaluate(expression).pipe(Effect.mapError(failed(`The elements of ${pattern} could not be read`)))
        ),
        Effect.flatMap((answer) =>
          S.decodeUnknownEffect(S.Array(FoundElement))(answer).pipe(
            Effect.mapError(failed(`The page answered for ${pattern} in a form it should not have`))
          )
        )
      )
    const release = pace.action(
      browser.pointerOff.pipe(
        Effect.mapError(failed("The pointer could not be moved off a component")),
        Effect.andThen(
          browser
            .evaluate("document.activeElement instanceof HTMLElement && document.activeElement.blur()")
            .pipe(Effect.mapError(failed("The focus could not be moved off a component")))
        )
      )
    )
    // A shot at rest starts from no pointer over the page and no focus in it, so a field the page focused on load is
    // not shot as at rest. Hover and Focus are then put on the element alone, and taken off again after their shot.
    const settle = ({ state, element }: { readonly state: ComponentState; readonly element: PageElement }) =>
      state === "Hover"
        ? pace.action(browser.hover(element).pipe(Effect.mapError(failed("A component took no hover"))))
        : state === "Focus"
          ? pace.action(browser.focus(element).pipe(Effect.mapError(failed("A component took no focus"))))
          : release
    const shoot: ComponentPageShape["shoot"] = ({ pattern, index, state }) => {
      const element = { pattern, index }
      return settle({ state, element }).pipe(
        Effect.andThen(
          call({ source: stylesSource, pattern, index: O.some(index), extra: [] }).pipe(
            Effect.flatMap((expression) =>
              browser.evaluate(expression).pipe(Effect.mapError(failed("A component's styles could not be read")))
            )
          )
        ),
        Effect.flatMap((answer) =>
          S.decodeUnknownEffect(ComponentStyles)(answer).pipe(
            Effect.mapError(failed("A component's styles came back in a form they should not have"))
          )
        ),
        Effect.zipWith(
          browser
            .screenshot({ element, masks: shotMasks(target.capture) })
            .pipe(Effect.mapError(failed("A component could not be shot"))),
          (styles, png): Shot => ({ styles, png })
        ),
        Effect.ensuring(
          state === "Rest"
            ? Effect.void
            : release.pipe(
                Effect.ignore({
                  log: "Warn",
                  message: "The pointer or focus stayed on a component; the next shot may show it"
                })
              )
        )
      )
    }
    return { visit, find, shoot }
  }

  /** Make each move on a page of Playwright's guarded browser. */
  static readonly fromPage = (page: Page): ComponentBrowser => {
    const at = ({ pattern, index }: PageElement) => page.locator(pattern).nth(index)
    return {
      open: (url) =>
        Effect.tryPromise({
          try: () => page.goto(url, { waitUntil: "load", timeout: 30000 }),
          catch: failed(`${url} could not be opened`)
        }).pipe(Effect.asVoid),
      quiet: Effect.tryPromise({
        try: () => page.waitForLoadState("networkidle", { timeout: 15000 }),
        catch: failed("The page did not settle")
      }),
      evaluate: (expression) =>
        Effect.tryPromise({ try: () => page.evaluate(expression), catch: failed("A page probe failed") }),
      hover: (element) =>
        Effect.tryPromise({
          try: () => at(element).hover({ timeout: 5000 }),
          catch: failed("A component took no hover")
        }),
      focus: (element) =>
        Effect.tryPromise({
          try: () => at(element).focus({ timeout: 5000 }),
          catch: failed("A component took no focus")
        }),
      pointerOff: Effect.tryPromise({
        try: () => page.mouse.move(0, 0),
        catch: failed("The pointer could not be moved")
      }),
      screenshot: ({ element, masks }) =>
        Effect.tryPromise({
          try: () =>
            at(element).screenshot({
              mask: A.map(masks, (selector) => page.locator(selector)),
              animations: "disabled",
              timeout: 10000
            }),
          catch: failed("A component could not be shot")
        }).pipe(Effect.map((png) => new Uint8Array(png)))
    }
  }
}
