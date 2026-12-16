/**
 * The UI framework markers `map stack` reads in saved bundles: strings a framework writes into its own build, kept
 * after minifying, that neither the pinned fingerprint rules nor the library signatures read.
 *
 * @packageDocumentation
 */

import { BundleMarker } from "./Stack.schema.ts"

// A version as a framework exports it, in any of the three quotes a minifier may choose.
const quotedVersion = "[`\"'](\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?)[`\"']"

/**
 * The markers, one per framework: React and React DOM, and Radix UI's primitives.
 *
 * **Details**
 *
 * React writes its element types as `Symbol.for("react.transitional.element")` (19) or `"react.element"` (earlier),
 * and exports its version beside `useTransition`; React DOM keys its nodes with `__reactFiber$`, `__reactContainer$`
 * and `__reactProps$`, exports its version beside `useHostTransitionStatus`, and checks React's version against its
 * own with error 527. Radix UI marks its primitives with `Symbol.for("radix.slottable")` and the window with
 * `Symbol.for("radix-ui")`.
 *
 * @category constants
 */
export const bundleMarkers: ReadonlyArray<BundleMarker> = [
  BundleMarker.make({
    name: "React",
    categories: ["JavaScript frameworks"],
    present: ["Symbol\\.for\\([`\"']react\\.(?:transitional\\.)?element[`\"']\\)"],
    version: [
      `useTransition\\(\\)\\}?,?\\s*[\\w$.]*\\.?version\\s*=\\s*${quotedVersion}`,
      `!==\\s*${quotedVersion}\\)\\s*throw\\s+(?:new\\s+)?Error\\([\\w$]+\\(527\\b`
    ]
  }),
  BundleMarker.make({
    name: "React DOM",
    categories: ["JavaScript frameworks"],
    present: ["__react(?:Fiber|Container|Props)\\$"],
    version: [`useHostTransitionStatus\\(\\)\\}?,?\\s*[\\w$.]*\\.?version\\s*=\\s*${quotedVersion}`]
  }),
  BundleMarker.make({
    name: "Radix UI",
    categories: ["UI frameworks"],
    present: ["Symbol\\.for\\([`\"']radix(?:\\.slottable|-ui)[`\"']\\)"],
    version: []
  })
]
