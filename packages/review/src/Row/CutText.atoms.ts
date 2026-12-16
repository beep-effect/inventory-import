/**
 * One cut text's own: whether it is cut and its card open, and the ref callback that measures it.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { refCallback } from "@beep/browser/Dom"

/**
 * One cut text's own: whether it is cut and its card open, and the ref callback for its span, the same for as long as
 * the text is drawn: it measures the span when it appears and again whenever its box changes size.
 *
 * @category constants
 */
export const CutScope = ScopedAtom.make(() =>
  Atom.readable((get) => {
    const registry = get.registry
    const held = Atom.make({ cut: false, open: false })
    const measured = refCallback<HTMLSpanElement, undefined | (() => void)>((element) =>
      O.match(element, {
        onNone: () => undefined,
        onSome: (element) => {
          const measure = () => {
            const now = element.scrollWidth > element.clientWidth + 1
            registry.update(held, (before) => (before.cut === now ? before : { ...before, cut: now }))
          }
          measure()
          const observer = new ResizeObserver(measure)
          observer.observe(element)
          return () => observer.disconnect()
        }
      })
    )
    return { held, measured }
  })
)
