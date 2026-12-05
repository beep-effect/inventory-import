/**
 * The upload step while its code is on its way: the same title, drop zone and sample row. It imports the kit alone,
 * so the shell can show it before any upload code loads.
 *
 * @packageDocumentation
 */

import { Skeleton } from "@inventory/ui/components/skeleton"

/**
 * The upload screen while its code is on its way: the same title, drop zone and sample row.
 *
 * @category constructors
 */
export function UploadStepSkeleton() {
  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col" aria-busy="true">
      <div className="px-4 pt-5 pb-3 sm:px-9">
        <h1 className="truncate text-xl font-semibold tracking-tight">Import items</h1>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">.csv or .xlsx</p>
      </div>
      <div className="flex flex-col gap-4 px-4 sm:px-9">
        <Skeleton className="min-h-40 w-full" />
        <div className="flex h-8 items-center gap-6">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
    </div>
  )
}
