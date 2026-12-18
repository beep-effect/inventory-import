/**
 * The frame shared by sign-in and the signed-in pages.
 * The one thing a reader must not break: the skip link must reach the main content in both layouts.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet } from "@effect/atom-react"

import type * as React from "react"

import { sidebarExpanded } from "@inventory/ui/ContentWidth.atoms"
import { barSlot } from "@inventory/ui/ShellSlots.atoms"
import { ThemeToggle } from "@inventory/ui/ThemeToggle.component"
import { Separator } from "@inventory/ui/components/separator"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@inventory/ui/components/sidebar"

import { BrandMark } from "./BrandMark.component.tsx"

const skipLink = (
  <a
    href="#main"
    className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
  >
    Skip to content
  </a>
)

/**
 * The sidebar, title and content to display in the workspace frame.
 *
 * @category models
 */
export type AppShellProps = {
  readonly title: string
  /** The app's sidebar. Left out, the frame is a plain header: nobody is signed in yet. */
  readonly sidebar?: React.ReactNode
  /** Where the person is, beside the sidebar's button: a breadcrumb. */
  readonly crumbs?: React.ReactNode
  readonly actions?: React.ReactNode
  /**
   * The page fills the screen below the header and never scrolls; what is inside scrolls in its own frame (a review
   * table). The page brings its own gutters, full width. Default is a centred reading column.
   */
  readonly fill?: boolean
  readonly children: React.ReactNode
}

/**
 * The frame's classes. A page that fills the screen never scrolls and brings its own gutters at full width; any other
 * page is a centred reading column that scrolls. The sidebar's own parts take static class strings in
 * `SidebarFrame`, where the design lint can read them.
 */
const shellClasses = (fill: boolean) => {
  if (fill)
    return {
      frame: "w-full px-4 sm:px-9",
      main: "min-h-0 flex-1",
      page: "flex h-svh flex-col overflow-hidden"
    }
  const frame = "mx-auto w-full max-w-5xl px-4 sm:px-6"
  return { frame, main: `flex-1 py-8 ${frame}`, page: "flex min-h-svh flex-col" }
}

/**
 * The signed-in frame: the sidebar beside a slim bar (the sidebar's button, where the person is, the theme) with the
 * page under it. A page that fills the screen keeps the provider and the inset from scrolling.
 */
function SidebarFrame(props: AppShellProps & { readonly main: string }) {
  const [expanded, setExpanded] = useAtom(sidebarExpanded)
  const setSlot = useAtomSet(barSlot)
  return (
    <SidebarProvider
      open={expanded}
      onOpenChange={setExpanded}
      className={props.fill === true ? "h-svh overflow-hidden" : ""}
    >
      {skipLink}
      {props.sidebar}
      {/* min-w-0: a wide table scrolls inside its own frame instead of pushing the page past the screen. */}
      <SidebarInset className={props.fill === true ? "min-h-0 min-w-0 overflow-hidden" : "min-w-0"}>
        <header className="flex h-12 flex-none items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1 max-sm:size-11" />
          <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
          <span className="sr-only">{props.title}</span>
          <div className="min-w-0">{props.crumbs}</div>
          {/* A page's own navigation (the import's steps), put here by the page: one bar instead of two. */}
          <div ref={setSlot} className="flex min-w-0 flex-1 items-center gap-4 pl-4 empty:hidden" />
          <div className="ml-auto flex items-center gap-1.5">
            {props.actions}
            <ThemeToggle />
          </div>
        </header>
        <div id="main" className={props.main}>
          {props.children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

/**
 * The page frame. Signed in, it is the sidebar beside a slim bar (the sidebar's button, where the person is, the
 * theme) with the page under it. Without a `sidebar` (signing in, creating an organization) it is that bar alone,
 * with the mark, over one centred column.
 *
 * @category constructors
 */
export function AppShell(props: AppShellProps) {
  const { frame, main, page } = shellClasses(props.fill === true)
  if (props.sidebar !== undefined)
    return (
      <SidebarFrame
        title={props.title}
        sidebar={props.sidebar}
        crumbs={props.crumbs}
        actions={props.actions}
        fill={props.fill === true}
        main={main}
      >
        {props.children}
      </SidebarFrame>
    )
  return (
    <div className={page}>
      {skipLink}
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className={`flex h-14 items-center gap-3 ${frame}`}>
          {/* The lambda sits 6px inside its 28px box; -ml-1.5 lines its stroke up with the page's left edge. */}
          <BrandMark className="-ml-1.5 size-7 shrink-0" />
          {/* The mark stands for the name: every word in the header counts against a screen's budget of words. */}
          <span className="sr-only">{props.title}</span>
          <div className="ml-auto flex items-center gap-1.5">
            {props.actions}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className={main}>
        {props.children}
      </main>
    </div>
  )
}
