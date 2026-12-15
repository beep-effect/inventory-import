/**
 * The admin's page "Model calls today" while its code or its first count is on its way, drawn in the page's own boxes
 * so nothing moves when the count arrives.
 *
 * @packageDocumentation
 */

import { PageHeaderSkeleton } from "@inventory/ui/PageHeader.component"
import { Skeleton } from "@inventory/ui/components/skeleton"

/**
 * The page's header with its title and its grey line loading, and a box for each of the two counts.
 *
 * @category constructors
 */
export function ModelCallsSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <PageHeaderSkeleton title="Model calls today" line />
      <div className="flex gap-12 px-4 sm:px-9">
        <Skeleton className="h-16 w-28" />
        <Skeleton className="h-16 w-28" />
      </div>
    </div>
  )
}
