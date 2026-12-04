/**
 * Where the focus goes when the control it was on leaves the page: a popup that closes with no trigger to return to, a
 * chip or a sort key that is removed. Without this the focus falls to the page's body, and the next Tab starts again
 * from the top of the page.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

/**
 * One place the focus may go: found when it is asked for, after the page has been drawn again.
 *
 * @category models
 */
export type FocusTarget = () => O.Option<HTMLElement>

/**
 * The element a selector finds under a root (the whole page when none is given), as a {@link FocusTarget}.
 *
 * @category constructors
 */
export const found =
  (where: { readonly selector: string; readonly root?: ParentNode | null }): FocusTarget =>
  () =>
    O.fromNullishOr((where.root ?? document).querySelector<HTMLElement>(where.selector))

/**
 * The element a DOM ref holds, as a {@link FocusTarget}.
 *
 * @category constructors
 */
export const held =
  (ref: { readonly current: HTMLElement | null }): FocusTarget =>
  () =>
    O.fromNullishOr(ref.current)

// Whether the focus is lost: on the body, or on an element no longer on the page.
const focusLost = (): boolean => {
  const active = document.activeElement
  return active === null || active === document.body || !document.contains(active)
}

/**
 * After the next draw, when the focus has been lost, moves it to the first target that is on the page. A focus the
 * person moved elsewhere (a click outside a popup) is left where it is.
 *
 * @category runtime
 */
export const keepFocus = (targets: ReadonlyArray<FocusTarget>): void => {
  requestAnimationFrame(() => {
    if (focusLost()) {
      O.map(
        A.findFirst(targets, (target) => target()),
        (element) => element.focus()
      )
    }
  })
}

/**
 * The selectors of the toolbar's parts the focus returns to: a chip's sentence, a chip's remove button, a sort key's
 * remove button, and the search box.
 *
 * @category constants
 */
export const focusSelectors = {
  chip: (index: number) => `[data-filter-chip="${index}"]`,
  removeChip: (index: number) => `[data-filter-remove="${index}"]`,
  removeSortKey: (index: number) => `[data-sort-remove="${index}"]`,
  searchBox: '[role="searchbox"]'
} as const
