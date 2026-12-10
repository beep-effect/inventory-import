/**
 * A long body's view of its scrolling region: how far the region is scrolled and how tall it is, rounded out to whole
 * steps (`scrollBand`), and how tall its drawn rows are, per kind (`measuredPitch`). The body's ref follows the
 * region's scroll and size and its own rows, and writes both to the frame's atoms only when they change, so a scroll
 * draws the body again a few lines at a time, never the heading, the toolbar or the totals.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { gridMarks } from "./GridRegion.data.ts"
import { scrollStepLines } from "./RowWindow.data.ts"
import { measuredPitch, scrollBand } from "./RowWindow.rules.ts"
import type { BodyLineKind, LinePitch, ScrollBand } from "./values/RowWindow.value.ts"

/**
 * What a long body reads and takes from its frame: the view in steps, the rows' measured heights, and the ref its
 * `tbody` takes.
 *
 * @category models
 */
export interface RowWindowKit {
  readonly band: Atom.Atom<ScrollBand>
  readonly pitch: Atom.Atom<LinePitch>
  readonly ref: (body: HTMLTableSectionElement | null) => (() => void) | undefined
}

// The scrolling region a body is drawn in: the parent of the table's container.
const regionOf = (body: Element): O.Option<HTMLElement> =>
  O.flatMap(O.fromNullishOr(body.closest("[data-slot=table-container]")), (container) =>
    O.fromNullishOr(container.parentElement)
  )

// Each drawn line's pitch: from its top to the next drawn line's top, when the next row is a line too (not a spacer).
const pitches = (body: Element): ReadonlyArray<{ readonly kind: BodyLineKind; readonly pitch: number }> => {
  const lines = A.fromIterable(body.children)
  return A.flatMap(lines, (row, index) => {
    const kind = row.getAttribute(gridMarks.kind)
    return O.match(A.get(lines, index + 1), {
      onNone: () => [],
      onSome: (next) =>
        next.hasAttribute(gridMarks.kind) && (kind === "Item" || kind === "Group")
          ? [{ kind, pitch: next.getBoundingClientRect().top - row.getBoundingClientRect().top }]
          : []
    })
  })
}

/**
 * The window kit of one frame, over its atoms in `registry`.
 *
 * @category constructors
 */
export const rowWindowKit: {
  /**
   * Data-last: the frame's atoms first, for a pipe from the registry.
   *
   * **Example** (The kit reads the frame's own atoms)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { rowWindowKit } from "@inventory/data-table/RowWindow.runtime"
   * import { LinePitch, ScrollBand } from "@inventory/data-table/values/RowWindow.value"
   *
   * const band = Atom.make(ScrollBand.make({ offset: 0, viewport: 400 }))
   * const pitch = Atom.make(LinePitch.make({ item: 32, group: 36 }))
   * pipe(AtomRegistry.make(), rowWindowKit({ band, pitch })).band === band // => true
   * ```
   */
  (atoms: {
    readonly band: Atom.Writable<ScrollBand>
    readonly pitch: Atom.Writable<LinePitch>
  }): (registry: AtomRegistry.AtomRegistry) => RowWindowKit
  /**
   * Data-first: the registry and the frame's atoms.
   *
   * **Example** (No body, nothing to watch)
   *
   * ```ts
   * import * as Atom from "effect/reactivity/Atom"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { rowWindowKit } from "@inventory/data-table/RowWindow.runtime"
   * import { LinePitch, ScrollBand } from "@inventory/data-table/values/RowWindow.value"
   *
   * const band = Atom.make(ScrollBand.make({ offset: 0, viewport: 400 }))
   * const pitch = Atom.make(LinePitch.make({ item: 32, group: 36 }))
   * rowWindowKit(AtomRegistry.make(), { band, pitch }).ref(null) // => undefined
   * ```
   */
  (
    registry: AtomRegistry.AtomRegistry,
    atoms: { readonly band: Atom.Writable<ScrollBand>; readonly pitch: Atom.Writable<LinePitch> }
  ): RowWindowKit
} = dual(
  2,
  (
    registry: AtomRegistry.AtomRegistry,
    atoms: { readonly band: Atom.Writable<ScrollBand>; readonly pitch: Atom.Writable<LinePitch> }
  ): RowWindowKit => ({
    band: atoms.band,
    pitch: atoms.pitch,
    ref: (element) =>
      O.fromNullOr(element).pipe(
        O.flatMap((body) => O.map(regionOf(body), (region) => ({ body, region }))),
        O.match({
          onNone: () => undefined,
          onSome: ({ body, region }) => {
            const measure = () => {
              const now = registry.get(atoms.pitch)
              const next = measuredPitch(now, pitches(body))
              if (Math.abs(next.item - now.item) > 0.01 || Math.abs(next.group - now.group) > 0.01)
                registry.set(atoms.pitch, next)
            }
            const read = () => {
              const step = scrollStepLines * registry.get(atoms.pitch).item
              const now = registry.get(atoms.band)
              const next = scrollBand({ top: region.scrollTop, height: region.clientHeight }, step)
              if (next.offset !== now.offset || next.viewport !== now.viewport) registry.set(atoms.band, next)
            }
            // One read a frame, however many scroll events the frame had.
            let queued = false
            const onScroll = () => {
              if (queued) return
              queued = true
              requestAnimationFrame(() => {
                queued = false
                read()
              })
            }
            read()
            measure()
            region.addEventListener("scroll", onScroll, { passive: true })
            const sized = new ResizeObserver(onScroll)
            sized.observe(region)
            const drawn = new MutationObserver(measure)
            drawn.observe(body, { childList: true })
            return () => {
              region.removeEventListener("scroll", onScroll)
              sized.disconnect()
              drawn.disconnect()
            }
          }
        })
      )
  })
)
