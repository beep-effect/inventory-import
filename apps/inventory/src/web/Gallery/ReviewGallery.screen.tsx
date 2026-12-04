/**
 * The development gallery for the review region, using made-up stock and job records.
 * The one thing a reader must not break: load the gallery and its sample records only in development.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LayoutGridIcon } from "lucide-react"
import { toast } from "sonner"

import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { LoadState, RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { activity } from "@inventory/review/fixtures/fabrication"
import { Button } from "@inventory/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import { AppShell } from "@/Shell/AppShell.component"

import { JobsReview } from "./JobsReview.component.tsx"
import {
  galleryColumns,
  galleryDecisions,
  galleryKinds,
  galleryLooking,
  galleryRecheck,
  galleryRows,
  galleryState,
  leaveItemOut,
  monthDecisions,
  monthKinds,
  monthRecheck,
  monthlyColumns,
  monthlyRows
} from "./ReviewGallery.atoms.ts"
import { replaceState } from "./ReviewGallery.browser.ts"
import { monthItems, monthRows, stateLabel } from "./ReviewGallery.data.ts"
import { GalleryState } from "./values/GalleryState.value.ts"

/**
 * Development only. The review region driven by made-up fabrication-shop stock, one state at a time
 * (`/gallery/review?state=unmatched`), and the shop's jobs with their lines as records with a parent
 * (`?state=parent`). The app loads this page only in development.
 *
 * @category programs
 */
export default function ReviewGallery() {
  const [state, setState] = useAtom(galleryState)
  const rows = useAtomValue(galleryRows)
  const choose = (next: GalleryState) => {
    replaceState(next)
    setState(next)
  }
  return (
    <AppShell
      fill
      title="Review gallery"
      actions={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Gallery state">
              <LayoutGridIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={state}
              onValueChange={(next) => O.map(S.decodeUnknownOption(GalleryState)(next), choose)}
            >
              {A.map(GalleryState.literals, (id) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  {stateLabel(id)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      {GalleryState.matchOrElse(
        state,
        {
          parent: () => <JobsReview />,
          months: () => (
            <ReviewRegion
              title="Review stock by month.csv"
              noun={["record", "records"]}
              columns={monthlyColumns}
              rows={monthlyRows}
              decisions={monthDecisions}
              keepState={monthDecisions}
              problemKinds={monthKinds}
              summary={[`${monthItems.length} rows in the file, ${monthRows.length} records`]}
              recheck={monthRecheck}
              rowAction={leaveItemOut}
              mode={RegionMode.Standalone({
                onImport: (result) =>
                  toast(`Would import ${result.ready.length} records and hold ${result.held.length}`)
              })}
            />
          )
        },
        () => (
          <ReviewRegion
            key={state}
            title="Review items.csv"
            noun={["item", "items"]}
            columns={galleryColumns}
            rows={galleryRows}
            decisions={galleryDecisions}
            keepState={galleryDecisions}
            problemKinds={galleryKinds}
            summary={[]}
            activity={activity(rows.length)}
            recheck={galleryRecheck}
            load={GalleryState.matchOrElse(
              state,
              {
                loading: () => LoadState.Loading(),
                error: () =>
                  LoadState.Failed({
                    error:
                      "The file could not be read: the first sheet has no header row. Check the file and upload it again.",
                    onRetry: O.some(() => choose("default"))
                  })
              },
              () => LoadState.Ready()
            )}
            readOnly={galleryLooking}
            readOnlyNote="View only. An editor can import."
            emptyAction={
              <Button variant="outline" size="sm" onClick={() => choose("default")}>
                Choose another file
              </Button>
            }
            onMatchColumn={dual(2, (columnId: string, source: string): void => {
              toast(`${source} matched to ${columnId}`)
              choose("default")
            })}
            mode={RegionMode.Standalone({
              onImport: (result) => toast(`Would import ${result.ready.length} items and hold ${result.held.length}`),
              importNote: "Each row becomes a new item; nothing already in stock is updated."
            })}
          />
        )
      )}
    </AppShell>
  )
}
