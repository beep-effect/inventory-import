/**
 * What jsdom lacks for ui-sdk's popups, laid over one test document: the top layer's `showPopover` and `hidePopover`,
 * animations, layout reads and a `ResizeObserver`, each assigned (jsdom has some without the parts that matter), and
 * `[popover]` drawn so a query finds open content. A test that opens a dialog, popover, menu, select, tooltip or toast
 * calls it on its own document before anything opens (ui-sdk's testing page, "jsdom").
 *
 * @packageDocumentation
 */

/** Gives a jsdom window what ui-sdk's popups need before anything opens. */
export const stubTopLayer = (window: Window & typeof globalThis): void => {
  window.HTMLElement.prototype.showPopover = function () {}
  window.HTMLElement.prototype.hidePopover = function () {}
  window.Element.prototype.getAnimations = () => []
  window.Element.prototype.scrollIntoView = function () {}
  window.Element.prototype.checkVisibility = () => true
  window.Element.prototype.getClientRects = () => window.document.createElement("div").getClientRects()
  window.document.elementFromPoint = () => null
  window.document.elementsFromPoint = () => []
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  const style = window.document.createElement("style")
  style.textContent = "[popover] { display: block !important }"
  window.document.head.append(style)
}
