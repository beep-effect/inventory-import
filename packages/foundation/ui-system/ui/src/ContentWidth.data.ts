/**
 * The widths the page's own area is worked out from: the sidebar's two widths and the window widths at which the
 * sidebar becomes a drawer and the page becomes a phone's.
 *
 * @packageDocumentation
 */

/**
 * The open sidebar's width in `components/sidebar.tsx` (16rem), in pixels.
 *
 * @category constants
 */
export const sidebarOpen = 256
/**
 * The folded sidebar's width in `components/sidebar.tsx` (3rem, its icons), in pixels.
 *
 * @category constants
 */
export const sidebarFolded = 48
/**
 * The window width below which the sidebar is a drawer that takes no room (`hooks/use-mobile.ts`).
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
