/**
 * The sample files: use one, which goes through the same code as a chosen file, or download it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { Button } from "@inventory/ui/components/button"

/**
 * One of the app's sample files.
 *
 * @category models
 */
export type UploadSample = { readonly name: string; readonly href: string }

const samples: ReadonlyArray<UploadSample> = [
  { name: "items_messy.csv", href: "/samples/items_messy.csv" },
  { name: "items_clean.csv", href: "/samples/items_clean.csv" }
]

/**
 * Whether the reader only looks, whether a file can be taken now, and what taking a sample does.
 *
 * @category models
 */
export type UploadSamplesProps = {
  readonly viewOnly: boolean
  readonly takes: boolean
  readonly onTake: (sample: UploadSample) => void
}

/**
 * Each sample with Use (not for a viewer) and a download link.
 *
 * @category constructors
 */
export function UploadSamples(props: UploadSamplesProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <span className="text-muted-foreground max-sm:w-full">Sample files</span>
      {A.map(samples, (sample) => (
        <span key={sample.name} className="flex items-center gap-2">
          {props.viewOnly ? null : (
            <Button variant="outline" size="sm" disabled={!props.takes} onClick={() => props.onTake(sample)}>
              Use {sample.name}
            </Button>
          )}
          <Button variant="link" size="sm" asChild>
            <a href={sample.href} download>
              Download
              {/* With no "Use" button beside it, the link has to name its file itself. */}
              <span className={props.viewOnly ? undefined : "sr-only"}> {sample.name}</span>
            </a>
          </Button>
        </span>
      ))}
    </div>
  )
}
