/**
 * Draws the signed-in shell and loads the current page.
 * The one thing a reader must not break: keep the matching page skeleton in place while its code loads.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as UrlParams from "effect/http/UrlParams"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { session, sessionView } from "@inventory/access-web/Session/Session.atoms"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { askBeforeLeaving } from "@inventory/catalog-web/Draft/Leaving.atoms"
import { importInAddress, stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { ImportStep } from "@inventory/catalog-web/Import/values/ImportStep.value"
import { KeptNotices } from "@inventory/catalog-web/Notices/KeptNotices.component"
import { ReviewStepSkeleton } from "@inventory/catalog-web/Review/ReviewStepSkeleton.component"
import { UploadStepSkeleton } from "@inventory/catalog-web/Upload/UploadStepSkeleton.component"
import type { ChunkLoad } from "@inventory/client/Chunk.browser"
import { ChunkNotLoaded, loadChunk, prefetchChunk } from "@inventory/client/Chunk.browser"
import { sayError } from "@inventory/client/SayError.rules"
import { reloadAction } from "@inventory/client/Toast.browser"
import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"
import { contentBelowOf, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { location } from "@inventory/ui/Route.atoms"
import { linkTo } from "@inventory/ui/Route.browser"
import { StepsSkeleton } from "@inventory/ui/StepsSkeleton.component"
import { TablePageSkeleton } from "@inventory/ui/TablePageSkeleton.component"
import { someColumns } from "@inventory/ui/TableSkeleton.rules"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@inventory/ui/components/breadcrumb"
import { Button } from "@inventory/ui/components/button"

import { AppShell } from "@/components/app/AppShell.component"
import type { AppPage } from "@/components/app/AppSidebar.component"
import { AppSidebar, appPages } from "@/components/app/AppSidebar.component"

/** The path of one of the workspace's pages: the sidebar's links, and the page and skeleton the workspace draws. */
// literal-case: the application URL paths.
const AppPath = LiteralKit(["/", "/items", "/activity", "/people"]).annotate({
  description: "The path of one of the workspace's pages"
})

/** The decoded value of `AppPath`. */
export type AppPath = typeof AppPath.Type

/** The encoded value of `AppPath`, written out. */
export declare namespace AppPath {
  // literal-case: the application URL paths.
  export type Encoded = "/" | "/items" | "/activity" | "/people"
}

// Each page is its own chunk, fetched when it is first opened: the shell loads without the review table, the
// spreadsheet reader or the other pages.
const importPage: ChunkLoad<typeof import("@inventory/catalog-web/Import/ImportPage.screen")> = () =>
  import("@inventory/catalog-web/Import/ImportPage.screen")
// A page whose code did not load (a deploy replaced it) reads "A newer version is out" in its place (LazyScreen).
const importPageScreen = loadChunk(importPage).pipe(Effect.map((module) => module.ImportPage))
// A signed-in person most likely lands on the import page: its code is fetched with this chunk, not after it. An
// import the address names is already on its way (`Preload.browser.ts` asks for its view and rows early).
if (window.location.pathname === "/") prefetchChunk(importPage)
const itemsPageScreen = loadChunk(() => import("@inventory/catalog-web/Items/ItemsPage.screen")).pipe(
  Effect.map((module) => module.ItemsPage)
)
const activityPageScreen = loadChunk(() => import("@/pages/ActivityPage.screen")).pipe(
  Effect.map((module) => module.ActivityPage)
)
const peoplePageScreen = loadChunk(() => import("@inventory/access-web/People/PeoplePage.screen")).pipe(
  Effect.map((module) => module.PeoplePage)
)

/**
 * What shows for the moment a page's code is on its way: a skeleton of that page, in its own boxes, so nothing moves
 * when the page arrives. The import page's depends on its step.
 */
function PageSkeleton(props: { readonly path: AppPath; readonly params: URLSearchParams }) {
  const { path, params } = props
  const { actor } = useAtomValue(sessionView)
  // A place is held for a page's action only for the person who gets one: on a phone the action has a row of its
  // own under the title, so holding it for a viewer moves the page up when it arrives.
  const may = (role: Role) => O.exists(actor, (member) => hasRole(member.role, role))
  return AppPath.match(path, {
    "/": () => <ImportPageSkeleton params={params} />,
    "/items": () => (
      <TablePageSkeleton title="Items" line action={may("editor")} caption="Items" columns={someColumns(7)} />
    ),
    "/activity": () => <TablePageSkeleton title="Activity" views={2} caption="Activity" columns={someColumns(8)} />,
    "/people": () => (
      <TablePageSkeleton
        title="People"
        line
        action={may("admin")}
        caption="People in the organization"
        columns={someColumns(4)}
      />
    )
  })
}

/** The import page's skeleton, by its step. */
function ImportPageSkeleton(props: { readonly params: URLSearchParams }) {
  // No import named: the upload. One named: the step the address names, the review when it names none.
  const opened = O.isSome(UrlParams.getFirst(UrlParams.fromInput(props.params), "import"))
  return (
    <div className="flex h-full flex-col">
      <StepsSkeleton />
      <div className="min-h-0 flex-1">
        {opened ? (
          O.match(stepInAddress(props.params), {
            onNone: () => <ReviewStepSkeleton />,
            onSome: (step) =>
              ImportStep.matchOrElse(
                step,
                { upload: () => <UploadStepSkeleton />, review: () => <ReviewStepSkeleton /> },
                () => <TablePageSkeleton line action caption="Rows" columns={someColumns(6)} />
              )
          })
        ) : (
          <UploadStepSkeleton />
        )}
      </div>
    </div>
  )
}

/** What the crumbs read while no import is open: nothing, never asked for. */
const noImport = Atom.make(AsyncResult.initial<never, never>())

/**
 * Where the person is, in the bar beside the sidebar's button: the organization, the page, and the file when an
 * import is open. The organization gives way first on a narrow screen; the sidebar already names it.
 */
function Crumbs(props: { readonly page: AppPage; readonly importId: O.Option<ImportId> }) {
  const { actor } = useAtomValue(sessionView)
  // The same read the import page shows: no second request.
  const opened = useAtomValue(O.match(props.importId, { onNone: () => noImport, onSome: importViewShownOf }))
  const fileName = AsyncResult.isSuccess(opened) ? O.some(opened.value.fileName) : O.none()
  const inImport = AppPath.is["/"](props.page.path) && O.isSome(props.importId)
  // The organization is already named at the top of the sidebar: beside a narrow page the bar keeps its room.
  const short = useAtomValue(contentBelowOf(1024))
  return (
    <Breadcrumb>
      <BreadcrumbList className="flex-nowrap">
        {O.match(
          O.filter(actor, () => !short),
          {
            onNone: () => null,
            onSome: (actor) => (
              <>
                <BreadcrumbItem className="min-w-0">
                  <span className="block truncate">{actor.organizationName}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </>
            )
          }
        )}
        <BreadcrumbItem>
          {inImport ? (
            <BreadcrumbLink asChild>
              <a {...linkTo("/", O.none())}>{props.page.label}</a>
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage>{props.page.label}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {O.match(
          O.filter(fileName, () => inImport),
          {
            onNone: () => null,
            onSome: (fileName) => (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage>
                    <span className="block truncate">{fileName}</span>
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )
          }
        )}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/**
 * What a signed-in member sees: the sidebar with the organization, the pages and who is using it, and the current
 * page beside it. Its own chunk, with the API client and every page's skeleton: the sign-in screen loads without it.
 */
export default function Workspace() {
  const { path, params } = useAtomValue(location)
  // The browser asks before the page is left while an import has rows still to be sent, whatever page is shown.
  useAtomMount(askBeforeLeaving)
  // An address that names no page shows the first one, as before.
  const current = O.orElse(
    A.findFirst(appPages, (page) => page.path === path),
    () => A.head(appPages)
  )
  if (O.isNone(current)) return null
  return <WorkspaceFrame current={current.value} params={params} />
}

/**
 * Who is signed in could not be read again: the page stays as it is, with what is typed in it, and nothing is sent
 * until it is known. It is asked again by itself; the button asks now.
 */
function SessionNotice() {
  const { error } = useAtomValue(sessionView)
  const ask = useAtomRefresh(session)
  const narrow = useAtomValue(isNarrow)
  if (O.isNone(error)) return null
  return (
    <Alert className={narrow ? "mx-4 my-3 w-auto flex-none" : "mx-6 my-4 w-auto flex-none"}>
      <AlertTitle>We could not check that you are still signed in</AlertTitle>
      <AlertDescription>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0">
            {sayError(error.value, { fields: {} }).sentence} Nothing you decide or save is sent until we can. It is
            checked again by itself every half minute, and at once when the connection comes back.
            <ReferenceLine reference={sayError(error.value, { fields: {} }).reference} />
          </p>
          {/* A piece of the page's code that did not load comes back only with a reload: asking again cannot. */}
          {S.is(ChunkNotLoaded)(error.value) ? (
            <Button variant="outline" size="xs" onClick={reloadAction.onClick}>
              {reloadAction.label}
            </Button>
          ) : (
            <Button variant="outline" size="xs" onClick={ask}>
              Check now
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  )
}

function WorkspaceFrame(props: { readonly current: AppPage; readonly params: URLSearchParams }) {
  const { current, params } = props
  return (
    <AppShell
      fill
      title="Inventory import"
      sidebar={<AppSidebar current={current.path} />}
      crumbs={<Crumbs page={current} importId={importInAddress(params).id} />}
    >
      <div className="flex h-full flex-col">
        {/* Whatever page is shown: what became of the person's unsaved decisions while this tab was away. */}
        <KeptNotices />
        <SessionNotice />
        <div className="min-h-0 flex-1">
          <React.Suspense fallback={<PageSkeleton path={current.path} params={params} />}>
            {/* One slot, four pages: each keyed by its path, so a switch starts the other page afresh. */}
            {AppPath.match(current.path, {
              "/": () => <LazyScreen key="/" screen={importPageScreen} props={{}} />,
              "/items": () => <LazyScreen key="/items" screen={itemsPageScreen} props={{}} />,
              "/activity": () => <LazyScreen key="/activity" screen={activityPageScreen} props={{}} />,
              "/people": () => <LazyScreen key="/people" screen={peoplePageScreen} props={{}} />
            })}
          </React.Suspense>
        </div>
      </div>
    </AppShell>
  )
}
