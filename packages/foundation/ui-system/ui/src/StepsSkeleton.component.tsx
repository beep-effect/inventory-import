/**
 * The import's step bar while the import page's code is on its way: the same band, 48px, 56 on a phone.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { isNarrow } from "./ContentWidth.atoms.ts"
import { Skeleton } from "./components/skeleton.tsx"

/**
 * The import's step bar while the import page's code is on its way: the same band, 48px, 56 on a phone.
 *
 * @category constructors
 */
export function StepsSkeleton() {
  // On a desk the steps are in the shell's top bar, so the page has no band to hold a place for.
  const narrow = useAtomValue(isNarrow)
  if (!narrow) return null
  return (
    <div className="flex h-14 flex-none items-center gap-4 border-b px-4 sm:px-9 md:h-12">
      <Skeleton className="size-7" />
      <Skeleton className="h-4 w-16" />
      <span className="flex-1" />
    </div>
  )
}
