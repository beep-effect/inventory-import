/**
 * What a spec `map test` replays may use, and what the spec check reports: one construct outside that list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A construct of a spec that could reach a server without the browser's guard
 *
 * **Details**
 *
 * Each finding is one construct the spec check refused, with the line it stands on. A spec `map test` replays runs
 * as Node code beside the guard, so anything that reaches Node's own network, its
 * modules or its evaluator would pass the guard by leaving the browser. The check refuses the spec before Playwright
 * loads it, and names each construct with its line.
 *
 * @see {@link SpecFinding.Encoded} for fields such as `file` and `line`
 * @category models
 */
export class SpecFinding extends S.Opaque<SpecFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "Path of the spec file" })),
    line: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "Line of the construct, from 1" })),
    construct: S.NonEmptyString.pipe(S.annotateKey({ description: "What was refused, in words" }))
  }).pipe(
    $I.annotate("SpecFinding", {
      description: "A construct of a spec that could reach a server without the browser's guard"
    })
  )
) {}

export declare namespace SpecFinding {
  /**
   * The finding as JSON carries it.
   *
   * @see {@link SpecFinding} for the schema that checks fields such as `file` and `line`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly line: number
    readonly construct: string
  }
}

/**
 * The names a spec may import from the fixture, `@beep/app-map/playwright`: its test and its assertions
 *
 * @see {@link SpecImport.Encoded} for the accepted spec import values
 * @category models
 */
// literal-case: names a spec imports from the fixture, matched against its source
export const SpecImport = LiteralKit(["test", "expect"]).pipe(
  $I.annotate("SpecImport", {
    description: "The names a spec may import from the fixture, `@beep/app-map/playwright`: its test and its assertions"
  })
)
export type SpecImport = typeof SpecImport.Type
export declare namespace SpecImport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SpecImport} for the schema that checks the accepted spec import values
   * @category models
   */
  export type Encoded = SpecImport
}

/**
 * The fixtures a test may take: the guarded page alone. context, request, browser and playwright reach routes, API
 * requests and new browsers
 *
 * **Details**
 *
 * `context`, `request`, `browser` and `playwright` reach routes, API requests and new browsers, which the guard does
 * not see through a page.
 *
 * @see {@link SpecFixture.Encoded} for the accepted spec fixture values
 * @category models
 */
// literal-case: a Playwright Test fixture name, matched against the spec source
export const SpecFixture = LiteralKit(["page"]).pipe(
  $I.annotate("SpecFixture", {
    description:
      "The fixtures a test may take: the guarded page alone. context, request, browser and playwright reach routes, API requests and new browsers"
  })
)
export type SpecFixture = typeof SpecFixture.Type
export declare namespace SpecFixture {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SpecFixture} for the schema that checks the accepted spec fixture values
   * @category models
   */
  export type Encoded = SpecFixture
}

/**
 * The global names a spec may use: printing a line and reading or writing JSON send nothing
 *
 * @see {@link SpecGlobal.Encoded} for the accepted spec global values
 * @category models
 */
// literal-case: JavaScript global names, matched against the spec source
export const SpecGlobal = LiteralKit(["console", "JSON", "undefined"]).pipe(
  $I.annotate("SpecGlobal", {
    description: "The global names a spec may use: printing a line and reading or writing JSON send nothing"
  })
)
export type SpecGlobal = typeof SpecGlobal.Type
export declare namespace SpecGlobal {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SpecGlobal} for the schema that checks the accepted spec global values
   * @category models
   */
  export type Encoded = SpecGlobal
}

/**
 * The member names a spec may read or call: Playwright's test, page, locator and expect methods that send nothing from
 * Node and remove no route
 *
 * **Details**
 *
 * Playwright's test and expect, the page's navigation and its locators, the locator's actions and readings, the
 * expect matchers, and a few methods of strings, arrays, the console and JSON. None of them sends a request from Node
 * or removes a route: what a spec makes the page do, the page's route judges. `evaluate` is on the list because the
 * code it runs is the page's, and every request the page sends passes the context's route, which no spec can remove
 * (`lockedMethods`). Not on the list, whatever object they are read from: `request`, `context`, `route`, `unroute`,
 * `unrouteAll`, `evaluateHandle`, `exposeFunction`, `exposeBinding`, `addInitScript`, `routeFromHAR`,
 * `routeWebSocket`, `browser`, `newContext`, `newPage`, `waitForEvent`, `on`, `setInputFiles` and every
 * `_`-prefixed name.
 *
 * @see {@link SpecMember.Encoded} for the accepted spec member values
 * @category models
 */
// literal-case: Playwright, JavaScript and expect member names, matched against the spec source
export const SpecMember = LiteralKit([
  // test
  "describe",
  "step",
  "beforeEach",
  "afterEach",
  "skip",
  "fixme",
  "slow",
  "only",
  "setTimeout",
  // the page
  "goto",
  "reload",
  "goBack",
  "goForward",
  "waitForURL",
  "waitForLoadState",
  "waitForTimeout",
  "url",
  "title",
  "content",
  "evaluate",
  "keyboard",
  "mouse",
  "setViewportSize",
  "bringToFront",
  // finding an element, on the page or a locator
  "getByRole",
  "getByText",
  "getByLabel",
  "getByPlaceholder",
  "getByTestId",
  "getByAltText",
  "getByTitle",
  "locator",
  "first",
  "last",
  "nth",
  "filter",
  "and",
  "or",
  "all",
  // acting on an element, the keyboard or the mouse
  "click",
  "dblclick",
  "tap",
  "fill",
  "clear",
  "press",
  "pressSequentially",
  "type",
  "insertText",
  "down",
  "up",
  "move",
  "wheel",
  "check",
  "uncheck",
  "setChecked",
  "selectOption",
  "selectText",
  "hover",
  "focus",
  "blur",
  "scrollIntoViewIfNeeded",
  "waitFor",
  // reading an element
  "textContent",
  "innerText",
  "innerHTML",
  "inputValue",
  "getAttribute",
  "isVisible",
  "isHidden",
  "isEnabled",
  "isDisabled",
  "isChecked",
  "isEditable",
  "count",
  "allTextContents",
  "allInnerTexts",
  "ariaSnapshot",
  // expect
  "not",
  "soft",
  "toBeVisible",
  "toBeHidden",
  "toBeAttached",
  "toBeEnabled",
  "toBeDisabled",
  "toBeEditable",
  "toBeChecked",
  "toBeFocused",
  "toBeEmpty",
  "toBeInViewport",
  "toHaveText",
  "toContainText",
  "toHaveValue",
  "toHaveValues",
  "toHaveAttribute",
  "toHaveClass",
  "toHaveCount",
  "toHaveURL",
  "toHaveTitle",
  "toHaveAccessibleName",
  "toHaveAccessibleDescription",
  "toHaveRole",
  "toMatchAriaSnapshot",
  "toBe",
  "toEqual",
  "toStrictEqual",
  "toContain",
  "toMatch",
  "toHaveLength",
  "toBeTruthy",
  "toBeFalsy",
  "toBeNull",
  "toBeDefined",
  "toBeUndefined",
  "toBeGreaterThan",
  "toBeGreaterThanOrEqual",
  "toBeLessThan",
  "toBeLessThanOrEqual",
  // strings, arrays, the console and JSON
  "length",
  "includes",
  "startsWith",
  "endsWith",
  "trim",
  "split",
  "join",
  "map",
  "some",
  "every",
  "find",
  "log",
  "stringify",
  "parse"
]).pipe(
  $I.annotate("SpecMember", {
    description:
      "The member names a spec may read or call: Playwright's test, page, locator and expect methods that send nothing from Node and remove no route"
  })
)
export type SpecMember = typeof SpecMember.Type
export declare namespace SpecMember {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SpecMember} for the schema that checks the accepted spec member values
   * @category models
   */
  export type Encoded = SpecMember
}

/**
 * The declarations a spec may bind a name with: var is hoisted out of its block
 *
 * **Details**
 *
 * `var` is hoisted out of its block, and the check keeps one scope a block.
 *
 * @see {@link SpecBinding.Encoded} for the accepted spec binding values
 * @category models
 */
// literal-case: JavaScript declaration keywords, matched against the spec source
export const SpecBinding = LiteralKit(["const", "let"]).pipe(
  $I.annotate("SpecBinding", {
    description: "The declarations a spec may bind a name with: var is hoisted out of its block"
  })
)
export type SpecBinding = typeof SpecBinding.Type
export declare namespace SpecBinding {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SpecBinding} for the schema that checks the accepted spec binding values
   * @category models
   */
  export type Encoded = SpecBinding
}
