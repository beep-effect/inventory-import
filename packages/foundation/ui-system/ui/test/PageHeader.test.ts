import { RegistryContext } from "@effect/atom-react"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderSkeleton,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { Views, ViewsSkeleton } from "@inventory/ui/Views.component"

// The line reads how much room the page has, from the window: a desk's 1440 pixels unless a test says otherwise.
vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})
afterAll(() => vi.unstubAllGlobals())

const draw = (element: React.ReactElement) => ReactDOMServer.renderToStaticMarkup(element)
const h = React.createElement

/** The markup `element` draws in a fresh registry on a window as wide as a phone's (390 pixels). */
const drawOnAPhone = (element: React.ReactElement) => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 390 }))
  const registry = AtomRegistry.make()
  const markup = ReactDOMServer.renderToStaticMarkup(h(RegistryContext.Provider, { value: registry }, element))
  registry.dispose()
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
  return markup
}

/** The data-slot attributes the compound's parts add; the vendored `Skeleton`'s own `data-slot="skeleton"` stays. */
const withoutSlots = Str.replaceAll(/ data-slot="(page-header|views)[a-z-]*"/g, "")

/**
 * The markup the props form of `PageHeader`, `Views` and the two skeletons rendered before the flat compound,
 * captured from that code with these same inputs (ui-grammar step 4). Nothing a person sees may change.
 */
const before = {
  titleAlone:
    '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1 basis-60"><h1 class="truncate text-xl font-semibold tracking-tight">Activity</h1></div></div>',
  titleAndLine:
    '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1 basis-60"><h1 class="truncate text-xl font-semibold tracking-tight">Match columns</h1><p class="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">items.csv · 9 of 12 fields matched</p></div></div>',
  lineLoading:
    '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1 basis-60"><h1 class="truncate text-xl font-semibold tracking-tight">Items</h1><div class="mt-0.5 flex h-5 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-3.5 w-24"></div></div></div></div>',
  withActions:
    '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1 basis-60"><h1 class="truncate text-xl font-semibold tracking-tight">People</h1><p class="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">Acme · 3 people</p></div><div class="flex flex-wrap items-center gap-2"><span>Add person</span><span>Import</span></div></div>',
  views:
    '<div role="group" aria-label="What to show" class="flex flex-wrap gap-1 px-4 pb-2 sm:px-8"><span>Decisions 12</span><span>Events 30</span></div>',
  viewsSkeleton:
    '<div class="flex flex-wrap gap-1 px-4 pb-2 sm:px-8"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-24"></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-24"></div></div>'
}

/**
 * The page header's skeleton as it was: a copy of the header's box in `Skeletons.component.tsx` whose title column
 * lacked the header's `basis-60`. Kept to show the one deliberate change below.
 */
const skeletonBefore = {
  bare: '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1"><div class="flex h-7 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-5 w-56"></div></div></div></div>',
  full: '<div class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div class="min-w-0 flex-1"><h1 class="truncate text-xl font-semibold tracking-tight">Items</h1><div class="mt-0.5 flex h-5 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-3.5 w-24"></div></div></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-9 w-28"></div></div>'
}

/**
 * The skeleton now draws the header's own parts, so its title column gains `basis-60`: on a phone its action skeleton
 * wraps under the title as the real actions do, where before it sat beside it and moved when the page arrived.
 */
const skeletonAfter = R.map(skeletonBefore, Str.replace('class="min-w-0 flex-1"', 'class="min-w-0 flex-1 basis-60"'))

/** The same inputs as `before`, written in the flat form. */
const flat = {
  titleAlone: draw(h(PageHeader, null, h(PageHeaderContent, null, h(PageHeaderTitle, null, "Activity")))),
  titleAndLine: draw(
    h(
      PageHeader,
      null,
      h(
        PageHeaderContent,
        null,
        h(PageHeaderTitle, null, "Match columns"),
        h(PageHeaderLine, null, "items.csv · 9 of 12 fields matched")
      )
    )
  ),
  lineLoading: draw(
    h(
      PageHeader,
      null,
      h(PageHeaderContent, null, h(PageHeaderTitle, null, "Items"), h(PageHeaderLine, { loading: true }))
    )
  ),
  withActions: draw(
    h(
      PageHeader,
      null,
      h(PageHeaderContent, null, h(PageHeaderTitle, null, "People"), h(PageHeaderLine, null, "Acme · 3 people")),
      h(PageHeaderActions, null, h("span", null, "Add person"), h("span", null, "Import"))
    )
  ),
  views: draw(
    h(Views, {
      label: "What to show",
      children: h(React.Fragment, null, h("span", null, "Decisions 12"), h("span", null, "Events 30"))
    })
  ),
  viewsSkeleton: draw(h(ViewsSkeleton, { count: 2 }))
}

const skeleton = {
  bare: draw(h(PageHeaderSkeleton, {})),
  full: draw(h(PageHeaderSkeleton, { title: "Items", line: true, action: true }))
}

it("renders what the props form rendered, but for the parts' data-slot attributes", () => {
  expect(R.map(flat, withoutSlots)).toEqual(before)
})

it("gives the page header's skeleton the header's title column, basis-60 included, and changes nothing else", () => {
  expect(R.map(skeleton, withoutSlots)).toEqual(skeletonAfter)
  expect(skeletonAfter).not.toEqual(skeletonBefore)
})

it("names each part with its data-slot", () => {
  expect(flat).toEqual({
    titleAlone:
      '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><h1 data-slot="page-header-title" class="truncate text-xl font-semibold tracking-tight">Activity</h1></div></div>',
    titleAndLine:
      '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><h1 data-slot="page-header-title" class="truncate text-xl font-semibold tracking-tight">Match columns</h1><p data-slot="page-header-line" class="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">items.csv · 9 of 12 fields matched</p></div></div>',
    lineLoading:
      '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><h1 data-slot="page-header-title" class="truncate text-xl font-semibold tracking-tight">Items</h1><div data-slot="page-header-line" class="mt-0.5 flex h-5 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-3.5 w-24"></div></div></div></div>',
    withActions:
      '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><h1 data-slot="page-header-title" class="truncate text-xl font-semibold tracking-tight">People</h1><p data-slot="page-header-line" class="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">Acme · 3 people</p></div><div data-slot="page-header-actions" class="flex flex-wrap items-center gap-2"><span>Add person</span><span>Import</span></div></div>',
    views:
      '<div data-slot="views" role="group" aria-label="What to show" class="flex flex-wrap gap-1 px-4 pb-2 sm:px-8"><span>Decisions 12</span><span>Events 30</span></div>',
    viewsSkeleton:
      '<div data-slot="views-skeleton" class="flex flex-wrap gap-1 px-4 pb-2 sm:px-8"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-24"></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-8 w-24"></div></div>'
  })
  expect(skeleton).toEqual({
    bare: '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><div class="flex h-7 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-5 w-56"></div></div></div></div>',
    full: '<div data-slot="page-header" class="flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"><div data-slot="page-header-content" class="min-w-0 flex-1 basis-60"><h1 data-slot="page-header-title" class="truncate text-xl font-semibold tracking-tight">Items</h1><div data-slot="page-header-line" class="mt-0.5 flex h-5 items-center"><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-3.5 w-24"></div></div></div><div data-slot="skeleton" class="animate-pulse rounded-md bg-accent h-9 w-28"></div></div>'
  })
})

it("wraps the grey line on a phone, so the result's who, when and values fixed are all read, and keeps it one line on a desk", () => {
  // DECISIONS.md "Known wrong or missing", line 4: the Result step's line was cut to one line on a phone.
  const line = h(PageHeaderLine, null, "Dana Whitfield · Dec 3, 2026, 3:58 AM · 41 values fixed for you in 30 rows")
  expect(drawOnAPhone(line)).toBe(
    '<p data-slot="page-header-line" class="mt-0.5 text-sm wrap-break-word text-muted-foreground tabular-nums">Dana Whitfield · Dec 3, 2026, 3:58 AM · 41 values fixed for you in 30 rows</p>'
  )
  expect(draw(line)).toBe(
    '<p data-slot="page-header-line" class="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">Dana Whitfield · Dec 3, 2026, 3:58 AM · 41 values fixed for you in 30 rows</p>'
  )
})
