/**
 * One work-list strip's atoms: whether chips are hidden past its edges, and the ref callback that follows its scroll,
 * its size and a wheel that turns down. Moved from `WorkList.component.tsx` (was `internal/WorkList.tsx`).
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { firstChild, viewport } from "@beep/browser/Dom"

/** Whether a strip has chips hidden past its left and right edges. */
type More = { readonly left: boolean; readonly right: boolean }

/**
 * One strip's own: whether chips are hidden past its edges, and the ref callback for its `nav`, the same for as long
 * as the strip is drawn. From the moment the strip appears until it goes it hears the strip's scroll, its size, and a
 * wheel that turns down.
 *
 * @category constants
 */
export const StripScope = ScopedAtom.make(() =>
  Atom.readable((get) => {
    const registry = get.registry
    const more = Atom.make<More>({ left: false, right: false })
    const follow = (root: HTMLElement | null) => {
      const found = viewport(root)
      if (O.isNone(found)) return undefined
      const element = found.value
      const measure = () => {
        const left = element.scrollLeft > 1
        const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
        registry.update(more, (before) => (before.left === left && before.right === right ? before : { left, right }))
      }
      measure()
      // A wheel that turns down moves the line along: a mouse has no sideways wheel.
      const onWheel = (event: WheelEvent) => {
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || element.scrollWidth <= element.clientWidth) return
        event.preventDefault()
        element.scrollLeft += event.deltaY
      }
      element.addEventListener("scroll", measure, { passive: true })
      element.addEventListener("wheel", onWheel, { passive: false })
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      O.map(firstChild(element), (child) => observer.observe(child))
      return () => {
        element.removeEventListener("scroll", measure)
        element.removeEventListener("wheel", onWheel)
        observer.disconnect()
      }
    }
    return { more, follow }
  })
)
