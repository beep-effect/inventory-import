/**
 * The phone's bottom sheet, loaded when one first opens: its code (vaul) is a chunk of its own, never fetched on a desk.
 *
 * @packageDocumentation
 */

import * as React from "react"

// The phone's bottom sheet (vaul) is its own chunk, fetched when one first opens (and ahead of that on a phone by
// ReviewRegion, whose preload names the same module), never on a desk.
/**
 * Load the phone review drawer when the region needs to open it.
 *
 * @category constructors
 */
export const PhoneDrawerLazy = React.lazy(() => import("./PhoneDrawer.component.tsx"))
