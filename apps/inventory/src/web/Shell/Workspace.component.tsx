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
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import { PeopleView } from "@inventory/access-web/People/values/PeopleView.value"
import { OperatorBanner } from "@inventory/access-web/Session/OperatorBanner.component"
import { session, sessionView } from "@inventory/access-web/Session/Session.atoms"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { askBeforeLeaving } from "@inventory/catalog-web/Draft/Leaving.atoms"
import { importInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { importPageViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { KeptNotices } from "@inventory/catalog-web/Notices/KeptNotices.component"
import type { ChunkLoad } from "@inventory/client/Chunk.browser"
import { ChunkNotLoaded, loadChunk, prefetchChunk } from "@inventory/client/Chunk.browser"
import { sayError } from "@inventory/client/SayError.rules"
import { reloadAction } from "@inventory/client/Toast.browser"
import { contentBelowOf, isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { location } from "@inventory/ui/Route.atoms"
import { linkTo, navigate } from "@inventory/ui/Route.browser"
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

import { AppShell } from "./AppShell.component.tsx"
import { AppSidebar } from "./AppSidebar.component.tsx"
import { PageSkeleton } from "./PageSkeleton.component.tsx"
import type { AppPage } from "./Pages.data.ts"
import { Qualification } from "./Qualification.component.tsx"
import { noImport, pageLabel, qualificationView } from "./Shell.atoms.ts"
import { offeredPages } from "./Shell.rules.ts"
import { TeamChannel } from "./TeamChannel.component.tsx"
import { AppPath } from "./values/AppPath.value.ts"

import "@/Runtime/Catalog.runtime"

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
const activityPageScreen = loadChunk(() => import("@/Activity/ActivityPage.screen")).pipe(
  Effect.map((module) => module.ActivityPage)
)
const organizationScreen = loadChunk(() => import("@inventory/access-web/Organization/Organization.screen")).pipe(
  Effect.map((module) => module.Organization)
)
// Only the offline rehearsal has a workspace on this device, so no other build carries the code that reads it.
const deviceDraftScreen =
  import.meta.env.MODE === "offline-rehearsal" && window.location.hostname === "127.0.0.1"
    ? O.some(
        loadChunk(() => import("@/Offline/DeviceDraft.component")).pipe(Effect.map((module) => module.DeviceDraft))
      )
    : O.none()
const showPeopleView = (view: PeopleView) =>
  navigate(PeopleView.is.people(view) ? "/people" : `/people?view=${view}`, { replace: false })

const peoplePageScreen = loadChunk(() => import("@inventory/access-web/People/PeoplePage.screen")).pipe(
  Effect.map((module) => module.PeoplePage)
)
const modelCallsPageScreen = loadChunk(() => import("@/Usage/ModelCallsPage.screen")).pipe(
  Effect.map((module) => module.ModelCallsPage)
)

/**
 * Where the person is, in the bar beside the sidebar's button: the organization, the page, and the file when an
 * import is open. The organization gives way first on a narrow screen; the sidebar already names it.
 */
function Crumbs(props: { readonly page: AppPage; readonly importId: O.Option<ImportId> }) {
  const { actor } = useAtomValue(sessionView)
  const label = useAtomValue(pageLabel)
  // The same read the import page shows: no second request.
  const opened = useAtomValue(O.match(props.importId, { onNone: () => noImport, onSome: importPageViewOf }))
  const fileName = AsyncResult.isSuccess(opened) ? O.some(opened.value.fileName) : O.none()
  const inImport = AppPath.is["/"](props.page.path) && O.isSome(props.importId)
  // The organization is already named at the top of the sidebar: beside a narrow page the bar keeps its room.
  const short = useAtomValue(contentBelowOf(1024))
  return (
    <Breadcrumb>
      <BreadcrumbList className="flex-nowrap">
        {actor.pipe(
          O.filter(() => !short),
          O.match({
            onNone: () => null,
            onSome: (actor) => (
              <>
                <BreadcrumbItem className="min-w-0">
                  <span className="block truncate">{actor.organizationName}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </>
            )
          })
        )}
        <BreadcrumbItem>
          {inImport ? (
            <BreadcrumbLink {...linkTo("/", O.none())}>{label(props.page)}</BreadcrumbLink>
          ) : (
            <BreadcrumbPage>{label(props.page)}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
        {fileName.pipe(
          O.filter(() => inImport),
          O.match({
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
          })
        )}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/**
 * What a signed-in member sees: the sidebar with the organization, the pages and who is using it, and the current
 * page beside it. Its own chunk, with the API client and every page's skeleton: the sign-in screen loads without it.
 *
 * @category constructors
 */
export default function Workspace() {
  const { path, params } = useAtomValue(location)
  const { actor } = useAtomValue(sessionView)
  const { page } = useAtomValue(qualificationView)
  // The browser asks before the page is left while an import has rows still to be sent, whatever page is shown.
  useAtomMount(askBeforeLeaving)
  if (AppPath.is["/qualification"](path) && O.isSome(actor)) {
    return (
      <WorkspaceFrame
        current={{ path: "/qualification", label: page.label, icon: page.icon, role: "viewer" }}
        params={params}
      />
    )
  }
  // An address that names no page, or a page not offered to the member's role, shows the first one.
  const offered = O.map(actor, (member) => member.role).pipe(offeredPages)
  const current = O.orElse(
    A.findFirst(offered, (page) => page.path === path),
    () => A.head(offered)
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
          {ChunkNotLoaded.is(error.value) ? (
            <Button variant="outline" size="xs" onClick={reloadAction.onAction}>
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

/** The choices made offline on this device that the open import does not have. */
function DeviceNotice(props: { readonly importId: O.Option<ImportId> }) {
  const shown = O.all({ screen: deviceDraftScreen, importId: props.importId })
  if (O.isNone(shown)) return null
  const { importId, screen } = shown.value
  return (
    <React.Suspense fallback={null}>
      <LazyScreen screen={screen} props={{ importId }} />
    </React.Suspense>
  )
}

function WorkspaceFrame(props: { readonly current: AppPage; readonly params: URLSearchParams }) {
  const { current, params } = props
  const view = params.get("view")
  return (
    <AppShell
      fill
      title="Inventory import"
      sidebar={<AppSidebar current={current.path} />}
      crumbs={<Crumbs page={current} importId={importInAddress(params).id} />}
    >
      <div className="flex h-full flex-col">
        {/* Whatever page is shown: what became of the person's unsaved decisions while this tab was away. */}
        <OperatorBanner />
        <KeptNotices />
        <SessionNotice />
        <DeviceNotice importId={AppPath.is["/"](current.path) ? importInAddress(params).id : O.none()} />
        <div className="min-h-0 flex-1">
          <React.Suspense fallback={<PageSkeleton path={current.path} params={params} />}>
            {/* Exercise pages share a path so switching between them keeps their desk open. */}
            {AppPath.match(current.path, {
              "/": () => <LazyScreen key="/" screen={importPageScreen} props={{}} />,
              "/items": () => <LazyScreen key="/items" screen={itemsPageScreen} props={{}} />,
              "/activity": () => <LazyScreen key="/activity" screen={activityPageScreen} props={{}} />,
              "/people": () => (
                <LazyScreen
                  key="/people"
                  screen={peoplePageScreen}
                  props={{ view: PeopleView.is(view) ? view : PeopleView.Enum.people, onViewChange: showPeopleView }}
                />
              ),
              "/organization": () => (
                <LazyScreen
                  key="/organization"
                  screen={organizationScreen}
                  props={{ adminSections: (member) => <TeamChannel member={member} /> }}
                />
              ),
              "/model-calls": () => <LazyScreen key="/model-calls" screen={modelCallsPageScreen} props={{}} />,
              "/qualification": () => <Qualification />
            })}
          </React.Suspense>
        </div>
      </div>
    </AppShell>
  )
}
