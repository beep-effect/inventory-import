/**
 * A shared media query reports the phone-width breakpoint on the first read and follows viewport changes.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as Atom from "effect/reactivity/Atom"

const MOBILE_BREAKPOINT = 768

/**
 * Whether the window is a phone's width, one for the page: known on the first read (local change: starting at
 * undefined drew a phone a desktop table, then its cards), and followed while anything on screen reads it. The
 * listener goes with the atom.
 *
 * @category constants
 */
export const phoneWidth: Atom.Atom<boolean> = Atom.readable((get) => {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
  const onChange = () => {
    get.setSelf(window.innerWidth < MOBILE_BREAKPOINT)
  }
  mql.addEventListener("change", onChange)
  get.addFinalizer(() => mql.removeEventListener("change", onChange))
  return window.innerWidth < MOBILE_BREAKPOINT
})

/**
 * Observe whether the viewport falls within the phone-width breakpoint.
 *
 * @category predicates
 */
export function useIsMobile() {
  return useAtomValue(phoneWidth)
}
