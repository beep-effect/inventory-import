// The region's own part: the phone's drawer as a chunk of its own.
// `ReviewRegion.component.tsx` and `ActivityPanel.tsx` draw it; nothing here is exported from the package.

import { lazy } from "react"

// The phone's drawers (vaul) are their own chunk: fetched on a phone once the review is drawn, never on a desk.
export const PhoneDrawer = lazy(() => import("../PhoneDrawer.tsx").then((module) => ({ default: module.PhoneDrawer })))
