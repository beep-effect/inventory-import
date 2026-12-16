/**
 * The widths the page's own area is worked out from: the sidebar's two widths and the window widths at which the
 * sidebar becomes a drawer and the page becomes a phone's.
 *
 * @packageDocumentation
 */

/**
 * The open sidebar width in pixels, equivalent to 16rem at the default font size.
 *
 * @category constants
 */
export const sidebarOpen = 256
/**
 * The folded sidebar width in pixels, enough to show its icons.
 *
 * @category constants
 */
export const sidebarFolded = 48
/**
 * The window width below which the sidebar is a drawer that takes no horizontal space.
 *
 * @category constants
 */
export const drawerBelow = 768

/**
 * Below this the page's area is a phone's: tables become cards and the review is one decision at a time.
 *
 * @category constants
 */
export const narrowBelow = 768
