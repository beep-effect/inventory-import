/**
 * The name the session says a change under in localStorage, in a module with no imports: the first download, the other
 * tabs and the tests read the same bytes.
 *
 * @packageDocumentation
 */

/**
 * Said in localStorage each time who is signed in changes in this tab on purpose (a sign-in, a sign-out, a switch of
 * organization) or is found ended: the other tabs of the browser hear it (the `storage` event) and ask who is signed in
 * again (`askedWhenChangedElsewhere`). Its value is new each time, and means nothing else.
 *
 * @category constants
 */
export const changedKey = "inventory:signed-in-changed"
