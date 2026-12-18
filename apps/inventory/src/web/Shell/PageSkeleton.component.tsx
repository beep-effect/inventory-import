/**
 * The loading view for each workspace page.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as UrlParams from "effect/http/UrlParams"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { settingsLabels } from "@inventory/access-web/Session/Settings.atoms"
import { stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { ImportStep } from "@inventory/catalog-web/Import/values/ImportStep.value"
import { ReviewStepSkeleton } from "@inventory/catalog-web/Review/ReviewStepSkeleton.component"
import { UploadStepSkeleton } from "@inventory/catalog-web/Upload/UploadStepSkeleton.component"
import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"
import { StepsSkeleton } from "@inventory/ui/StepsSkeleton.component"
import { TablePageSkeleton } from "@inventory/ui/TablePageSkeleton.component"
import { someColumns } from "@inventory/ui/TableSkeleton.rules"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { ModelCallsSkeleton } from "@/Usage/ModelCallsSkeleton.component"

import { AppPath } from "./values/AppPath.value.ts"

/**
 * The path and search parameters of the page being loaded.
 *
 * @category models
 */
export type PageSkeletonProps = { readonly path: AppPath; readonly params: URLSearchParams }

/**
 * What shows for the moment a page's code is on its way: a skeleton of that page, in its own boxes, so nothing moves
 * when the page arrives. The import page's depends on its step.
 *
 * @category constructors
 */
export function PageSkeleton(props: PageSkeletonProps) {
  const { path, params } = props
  const say = useAtomValue(settingsLabels)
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
    "/organization": () => <Skeleton aria-label={say("Organization")} className="mx-4 mt-6 h-48 sm:mx-9" />,
    "/people": () => (
      <TablePageSkeleton
        title={say("People")}
        line
        action={may("admin")}
        caption={say("People")}
        columns={someColumns(4)}
      />
    ),
    "/model-calls": () => <ModelCallsSkeleton />,
    "/qualification": () => <Skeleton aria-label="Loading supplier qualification" className="mx-4 mt-6 h-80 sm:mx-9" />
  })
}

/** The import page's skeleton, by its step. */
function ImportPageSkeleton(props: { readonly params: URLSearchParams }) {
  // No import named: the upload. One named: the step the address names, the review when it names none.
  const opened = UrlParams.fromInput(props.params).pipe(UrlParams.getFirst("import"), O.isSome)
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
