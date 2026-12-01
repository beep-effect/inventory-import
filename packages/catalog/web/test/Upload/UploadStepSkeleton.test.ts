import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it } from "vitest"

import { UploadStepSkeleton } from "@inventory/catalog-web/Upload/UploadStepSkeleton.component"

/** The markup the kit's `UploadSkeleton` drew before it left the kit (ui-grammar step 8). */
const before =
  '<div class="mx-auto flex h-full w-full max-w-2xl flex-col" aria-busy="true"><div class="px-4 pt-5 pb-3 sm:px-9"><h1 class="truncate text-xl font-semibold tracking-tight">Import items</h1><p class="mt-0.5 truncate text-sm text-muted-foreground">.csv or .xlsx</p></div><div class="flex flex-col gap-4 px-4 sm:px-9"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent min-h-40 w-full"></div><div class="flex h-8 items-center gap-6"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-4 w-20"></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-28"></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-28"></div></div></div></div>'

it("draws the upload step's skeleton as the kit drew it: its title, drop zone and sample row", () => {
  expect(ReactDOMServer.renderToStaticMarkup(React.createElement(UploadStepSkeleton))).toBe(before)
})
