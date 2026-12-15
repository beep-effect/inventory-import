/**
 * The top of a page, a flat compound as shadcn writes its parts: `PageHeader` holds `PageHeaderContent` (the
 * `PageHeaderTitle` and the `PageHeaderLine` under it) and `PageHeaderActions`; `PageHeaderSkeleton` draws the same
 * parts while the page's code is on its way. Keep the line the same height while it loads, so the table below stays in
 * place, and keep the skeleton on these parts, so the two cannot drift.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import type * as React from "react"

import { isNarrow } from "./ContentWidth.atoms.ts"
import { screenParts } from "./ScreenParts.data.ts"
import { Skeleton } from "./components/skeleton.tsx"

/**
 * The parts of the page header.
 *
 * @category models
 */
export type PageHeaderProps = { readonly children: React.ReactNode }

const headerPart = (Host: "div" | "h1") => (slot: string) => (className: string) =>
  function HeaderPart({ children }: PageHeaderProps) {
    return (
      <Host data-slot={slot} className={className}>
        {children}
      </Host>
    )
  }

/**
 * The top of a screen: its content (the job as the `h1`, one grey line of facts under it) and the actions at the
 * right. The content asks for 15rem before the actions may sit beside it: on a phone the actions go under it instead
 * of cutting the title short.
 *
 * @category constructors
 */
export const PageHeader: (props: PageHeaderProps) => React.ReactElement = headerPart("div")("page-header")(
  screenParts.PageHeader.className
)

/**
 * The title and the line under it.
 *
 * @category models
 */
export type PageHeaderContentProps = { readonly children: React.ReactNode }

/**
 * The column that holds the title and its line, beside the actions while there is room.
 *
 * @category constructors
 */
export const PageHeaderContent: (props: PageHeaderContentProps) => React.ReactElement = headerPart("div")(
  "page-header-content"
)(screenParts.PageHeaderContent.className)

/**
 * The job the page does, in words.
 *
 * @category models
 */
export type PageHeaderTitleProps = { readonly children: React.ReactNode }

/**
 * The page's `h1`: the job ("Review records"), never the file name.
 *
 * @category constructors
 */
export const PageHeaderTitle: (props: PageHeaderTitleProps) => React.ReactElement = headerPart("h1")(
  "page-header-title"
)(screenParts.PageHeaderTitle.className)

/**
 * The facts the line states, or `loading` while they are on their way.
 *
 * @category models
 */
export type PageHeaderLineProps = { readonly children?: React.ReactNode; readonly loading?: boolean }

/**
 * The one grey line of facts under the title (the file name, a count). While `loading`, a grey bar as tall as the
 * line holds its place, so the table under it does not move when the facts arrive. Where the page has a phone's room
 * (`isNarrow`) the line wraps, so who, when and what was fixed are all read; with more room it stays one line, cut
 * short at the edge.
 *
 * @category constructors
 */
export function PageHeaderLine({ children, loading = false }: PageHeaderLineProps) {
  const narrow = useAtomValue(isNarrow)
  if (loading) {
    return (
      <div data-slot="page-header-line" className={screenParts.PageHeaderLine.className}>
        <Skeleton className="h-3.5 w-24" />
      </div>
    )
  }
  return narrow ? (
    <p data-slot="page-header-line" className="mt-0.5 text-sm wrap-break-word text-muted-foreground tabular-nums">
      {children}
    </p>
  ) : (
    <p data-slot="page-header-line" className="mt-0.5 truncate text-sm text-muted-foreground tabular-nums">
      {children}
    </p>
  )
}

/**
 * The page's buttons, the one filled button last.
 *
 * @category models
 */
export type PageHeaderActionsProps = { readonly children: React.ReactNode }

/**
 * The actions at the right of the title, or under it on a phone.
 *
 * @category constructors
 */
export const PageHeaderActions: (props: PageHeaderActionsProps) => React.ReactElement = headerPart("div")(
  "page-header-actions"
)(screenParts.PageHeaderActions.className)

/**
 * What the page already knows while its code is on its way: the title, whether it has a line, whether an action.
 *
 * @category models
 */
export type PageHeaderSkeletonProps = {
  readonly title?: string
  readonly line?: boolean
  readonly action?: boolean
}

/**
 * A page's top while the page's code is on its way, drawn with the header's own parts: its title (a bar when even
 * that depends on data), the grey line while it loads and the place of an action.
 *
 * @category constructors
 */
export function PageHeaderSkeleton(props: PageHeaderSkeletonProps) {
  return (
    <PageHeader>
      <PageHeaderContent>
        {props.title === undefined ? (
          <div className={screenParts.PageHeaderSkeleton.className}>
            <Skeleton className="h-5 w-56" />
          </div>
        ) : (
          <PageHeaderTitle>{props.title}</PageHeaderTitle>
        )}
        {props.line === true ? <PageHeaderLine loading /> : null}
      </PageHeaderContent>
      {props.action === true ? <Skeleton className="h-9 w-28" /> : null}
    </PageHeader>
  )
}
