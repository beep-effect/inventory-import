/**
 * ui-sdk has no direction provider: a component reads the `dir` of its own element or an ancestor. This plain
 * function keeps the `use` name so call sites stay as they were, but it is no React hook: it holds no state, reads no
 * context, and may be called anywhere. It does not follow a live change of `<html dir>`, which this app never makes.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

const Direction = LiteralKit(["ltr", "rtl"])
type Direction = typeof Direction.Type

function useDirection(dir?: Direction): Direction {
  if (dir !== undefined) return dir
  if (typeof document === "undefined") return "ltr"
  // A server render's stand-in document may have no root element.
  const root: HTMLElement | undefined = document.documentElement
  return root?.dir === "rtl" ? "rtl" : "ltr"
}

export {
  /**
   * Read the reading direction for the controls: the one given, else the page's `dir`, left to right by default.
   *
   * @category getters
   */
  useDirection
}

export type {
  /**
   * The reading direction of a control: left to right or right to left.
   *
   * @category models
   */
  Direction
}
