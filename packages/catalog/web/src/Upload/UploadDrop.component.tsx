/**
 * The cover over the first screen while a file is held above the page.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { fileOverPage } from "./Upload.atoms.ts"

/**
 * Whether a file can be taken now: the reader may import and no upload is under way.
 *
 * @category models
 */
export type UploadDropProps = { readonly takes: boolean }

/**
 * Over the whole page while a file is held above it. It takes no pointer events: the drop lands on the page.
 *
 * @category constructors
 */
export function UploadDrop(props: UploadDropProps) {
  const over = useAtomValue(fileOverPage)
  return over && props.takes ? (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-background/90"
    >
      <span className="text-base font-medium">Drop the file to load it</span>
    </div>
  ) : null
}
