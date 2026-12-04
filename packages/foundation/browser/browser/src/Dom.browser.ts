/**
 * The page's DOM read as Options: every nullable read becomes an Option at the read, so no caller compares with null.
 * The one thing a reader must not break: a read happens when its caller calls it, never earlier, so a selector is
 * asked of the DOM as it is at that moment; the selectors and what is done with a node stay with the callers.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/**
 * Finds a node under `root` at the moment the caller needs it, without changing the selector or the time of the read.
 *
 * @category getters
 */
export const query = <A extends Element = HTMLElement>(input: {
  readonly selector: string
  readonly root: ParentNode
}): O.Option<A> => O.fromNullOr(input.root.querySelector<A>(input.selector))

/**
 * The nearest ancestor (or the node itself) that matches `selector`.
 *
 * @category getters
 */
export const closest =
  <A extends Element = HTMLElement>(selector: string) =>
  (node: Element): O.Option<A> =>
    O.fromNullOr(node.closest<A>(selector))

/**
 * A dataset key may be absent; its empty string still means present.
 *
 * @category getters
 */
export const data =
  (key: string) =>
  (node: HTMLElement): O.Option<string> =>
    O.fromUndefinedOr(node.dataset[key])

/**
 * A node may have no element child yet (a scroll viewport before its content is drawn).
 *
 * @category getters
 */
export const firstChild = (node: Element): O.Option<Element> => O.fromNullOr(node.firstElementChild)

/**
 * The element with this id, which may not be on the page (a control drawn in a sheet rather than on the page).
 *
 * @category getters
 */
export const byId = (id: string): O.Option<HTMLElement> => O.fromNullOr(document.getElementById(id))

/**
 * Reads the scroll viewport from the nullable root React supplies to its ref callback.
 *
 * @category getters
 */
export const viewport = (root: HTMLElement | null): O.Option<HTMLElement> =>
  O.flatMap(O.fromNullOr(root), (root) => query({ selector: '[data-slot="scroll-area-viewport"]', root }))

/**
 * Reads a mounted file picker through its React DOM ref, then reads its input.
 *
 * @category getters
 */
export const inputInPicker = (ref: { readonly current: HTMLDivElement | null }): O.Option<HTMLInputElement> =>
  O.flatMap(O.fromNullOr(ref.current), (root) => query<HTMLInputElement>({ selector: 'input[type="file"]', root }))

/**
 * A drop may have no transfer; a present empty FileList remains present.
 *
 * @category getters
 */
export const droppedFiles = (event: DragEvent): O.Option<FileList> => O.fromNullishOr(event.dataTransfer?.files)

/**
 * URLSearchParams distinguishes a missing key from an explicitly empty value.
 *
 * @category getters
 */
export const parameter =
  (key: string) =>
  (params: URLSearchParams): O.Option<string> =>
    O.fromNullOr(params.get(key))

/**
 * A slot of the shell to draw into: null until its element is mounted and after it is removed, so none then.
 *
 * @category converting
 */
export const portalTarget = (target: HTMLElement | null): O.Option<HTMLElement> => O.fromNullOr(target)

/**
 * Converts React's nullable DOM callback argument at callback entry, preserving its cleanup return.
 *
 * @category combinators
 */
export const refCallback =
  <A extends Element, B>(use: (node: O.Option<A>) => B) =>
  (node: A | null): B =>
    use(O.fromNullOr(node))
