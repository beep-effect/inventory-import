/**
 * Review is independent of the API client. These are its DOM reads; its storage and navigator reads are
 * `@beep/browser`'s.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/** Finds a node without changing the selector or the time of the read. */
export const query = <A extends Element = HTMLElement>(input: {
  readonly selector: string
  readonly root: ParentNode
}): O.Option<A> => O.fromNullOr(input.root.querySelector<A>(input.selector))
/** Reads the scroll viewport from the nullable root React supplies to its ref callback. */
export const viewport = (root: HTMLElement | null): O.Option<HTMLElement> =>
  O.flatMap(O.fromNullOr(root), (root) => query({ selector: '[data-slot="scroll-area-viewport"]', root }))
/** A nullable closest lookup becomes Option at the read. */
export const closest =
  <A extends Element = HTMLElement>(selector: string) =>
  (node: Element): O.Option<A> =>
    O.fromNullOr(node.closest<A>(selector))
/** Dataset keys distinguish omission from an empty value. */
export const data =
  (key: string) =>
  (node: HTMLElement): O.Option<string> =>
    O.fromUndefinedOr(node.dataset[key])
/** A scroll viewport may have no content child yet. */
export const firstChild = (node: Element): O.Option<Element> => O.fromNullOr(node.firstElementChild)
/** The match control may be in a sheet rather than on the page. */
export const byId = (id: string): O.Option<HTMLElement> => O.fromNullOr(document.getElementById(id))

/** Converts React's nullable DOM callback argument at callback entry, preserving its cleanup return. */
export const refCallback =
  <A extends Element, B>(use: (node: O.Option<A>) => B) =>
  (node: A | null): B =>
    use(O.fromNullOr(node))
