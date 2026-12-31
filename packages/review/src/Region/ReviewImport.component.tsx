/**
 * Import controls, outcome counts and confirmation for the review region.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { DownloadIcon, LoaderCircleIcon } from "lucide-react"
import * as React from "react"

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import { Spinner } from "@inventory/ui/components/spinner"

import { Primary, confirmLine, heldLineFor } from "../Draft/Confirm.rules.ts"
import { filterWord, importSummaryFor } from "../Draft/DraftWords.rules.ts"
import type { Counts } from "../Draft/values/Counts.value.ts"
import type { RowView } from "../Draft/values/RowView.value.ts"
import { PhoneDrawerLazy } from "./PhoneDrawerLazy.component.tsx"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { useControls, useRegionReader } from "./RegionReader.hook.ts"
import type { Total } from "./ReviewRegion.rules.ts"
import { RegionMode } from "./ReviewRegion.rules.ts"
import { ToolButton } from "./ToolButton.component.tsx"
import type { FilterId } from "./values/FilterId.value.ts"
import type { ReviewWords } from "./values/ReviewWords.value.ts"

type HeldDownload = {
  readonly held: number
  readonly downloading: boolean
  readonly saveHeld: () => void
}

function HeldIcon({ downloading }: Pick<HeldDownload, "downloading">) {
  return downloading ? <LoaderCircleIcon aria-hidden className="animate-spin" /> : <DownloadIcon aria-hidden />
}

const useDownloadLabel = ({ downloading, held }: HeldDownload) => {
  const say = useControls()
  const c = RegionControl.cases
  return downloading ? say(c.Downloading.make({})) : say(c.Download.make({ count: held }))
}

type ReviewImportDownloadProps = HeldDownload & { readonly narrow: boolean }

/**
 * Download the rows excluded from the import, with the reason for each one.
 *
 * @category constructors
 */
export function ReviewImportDownload(props: ReviewImportDownloadProps) {
  const say = useControls()
  const label = useDownloadLabel(props)
  const c = RegionControl.cases
  if (props.held === 0 && !props.downloading)
    return (
      <ToolButton
        label={say(c.DownloadEmpty.make({}))}
        tip={say(c.EverythingImported.make({}))}
        narrow={props.narrow}
        disabled
      >
        <DownloadIcon aria-hidden />
      </ToolButton>
    )
  return (
    <ToolButton
      label={label}
      narrow={props.narrow}
      aria-busy={props.downloading}
      disabled={props.downloading}
      onClick={props.saveHeld}
    >
      <HeldIcon downloading={props.downloading} />
    </ToolButton>
  )
}

type ReviewImportActionProps = {
  readonly main: Primary
  readonly needsConfirmation: boolean
  readonly ready: number
  readonly held: number
  readonly importing: boolean
  /** The button waits, though nothing is being written. */
  readonly importHeld: boolean
  readonly narrow: boolean
  readonly waits: boolean
  readonly confirmOpen: boolean
  readonly buttonRef: React.Ref<HTMLButtonElement>
  readonly onPress: () => void
  readonly emptyAction: React.ReactNode
}

const useImportLabel = ({ main, ready, held, importing }: ReviewImportActionProps) => {
  const say = useControls()
  const c = RegionControl.cases
  if (importing) return say(c.Importing.make({ count: ready }))
  if (ready > 0 && held > 0 && Primary.$is("Import")(main))
    return say(c.ImportSkip.make({ count: ready, skipped: held }))
  return main.label
}

/**
 * Show the primary review action or, when the review is finished, its outcome and the caller's next step.
 *
 * @category constructors
 */
export function ReviewImportAction(props: ReviewImportActionProps) {
  if (Primary.$is("Done")(props.main))
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span role="status" className="min-w-0 text-sm leading-tight font-medium">
          {props.main.label}
        </span>
        <span className="flex flex-none">{props.emptyAction}</span>
      </span>
    )
  return <ActiveImportButton {...props} />
}

// When there is no dialog the primary press itself commits the rows.
const directConfirmation = ({ main, needsConfirmation }: ReviewImportActionProps) =>
  !needsConfirmation && Primary.$is("Import")(main) ? main.label : undefined

// Pressing does nothing now: there is nothing to import, an import is being written, or the caller holds it.
const unpressable = ({ main, importing, importHeld }: ReviewImportActionProps): boolean =>
  importing || importHeld || Primary.$is("Idle")(main)

function ActiveImportButton(props: ReviewImportActionProps) {
  const label = useImportLabel(props)
  const idle = Primary.$is("Idle")(props.main)
  return (
    <Button
      ref={props.buttonRef}
      data-import-button=""
      data-agent-confirm={directConfirmation(props)}
      variant={props.waits || idle ? "outline" : "default"}
      size={props.narrow ? "touch" : "sm"}
      className={props.confirmOpen ? "invisible flex-none" : "flex-none"}
      disabled={unpressable(props)}
      onClick={props.onPress}
    >
      {props.importing ? <Spinner /> : null}
      {label}
    </Button>
  )
}

type ReviewImportTallyProps = {
  readonly mode: RegionMode
  readonly counts: Counts
  readonly words: ReviewWords
  readonly readOnly: boolean
  readonly readOnlyNote: string | undefined
  readonly loading: boolean
}

/**
 * Read the held-row count and the caller's totals for the rows ready to import.
 *
 * @category constructors
 */
export function ReviewImportTally({ mode, counts, words, readOnly, readOnlyNote, loading }: ReviewImportTallyProps) {
  if (loading) return ""
  if (readOnly && readOnlyNote !== undefined) return readOnlyNote
  if (RegionMode.$is("Embedded")(mode)) return ""
  return <ImportTotals counts={counts} words={words} totals={mode.totals} />
}

function ImportTotals({
  counts,
  words,
  totals
}: Pick<ReviewImportTallyProps, "counts" | "words"> & {
  readonly totals: ReadonlyArray<Total> | undefined
}) {
  const reader = useRegionReader()
  const heldLine = heldLineFor(reader.words)(counts, words)
  const available = O.filter(O.fromUndefinedOr(totals), A.isReadonlyArrayNonEmpty)
  if (O.isNone(available) || counts.ready === 0) return heldLine
  const readyLine = reader.words.say(regionControls)(
    RegionControl.cases.ReadyTotal.make({
      count: counts.ready,
      totals: A.join(
        A.map(available.value, (total) => `${total.label} ${total.value}`),
        ", "
      )
    })
  )
  return A.join(A.filter([heldLine, readyLine], Str.isNonEmpty), " · ")
}

type ReviewImportConfirmationProps = Pick<ReviewImportActionProps, "main" | "narrow" | "confirmOpen"> &
  Pick<ReviewImportTallyProps, "mode" | "counts" | "words"> & {
    readonly views: ReadonlyArray<RowView>
    readonly noun: readonly [string, string]
    readonly setConfirmOpen: (open: boolean) => void
    /** Where focus goes when the confirm step closes: the import button, which opened it without being its trigger. */
    readonly backToImport: () => HTMLElement | null
    readonly confirm: () => void
    readonly lookAt: (filter: FilterId) => void
    readonly download: HeldDownload
  }

function ImportSummary({
  counts,
  words,
  views,
  narrow,
  lookAt,
  download
}: Pick<ReviewImportConfirmationProps, "counts" | "words" | "views" | "narrow" | "lookAt" | "download">) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { downloading, saveHeld } = download
  const label = useDownloadLabel(download)
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap gap-2">
        {A.map(
          [
            ["Needs", counts.needs],
            ["Cannot", counts.cannot],
            ["Out", counts.out],
            ["Stored", counts.stored],
            ["Ready", counts.ready]
          ] as const,
          ([id, n]) =>
            n === 0 ? null : (
              <Button key={id} variant="outline" size={narrow ? "touch" : "sm"} onClick={() => lookAt(id)}>
                {say(c.ShowFilter.make({ name: filterWord(words, id), count: n }))}
              </Button>
            )
        )}
      </div>
      <ul className="flex flex-col gap-1">
        {A.map(importSummaryFor(reader.words)(views), (line) => (
          <li key={line.label} className="flex justify-between gap-6">
            <span className="text-muted-foreground">{line.label}</span>
            <span className="tabular-nums">{reader.formatters.count(line.count)}</span>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size={narrow ? "touch" : "sm"}
        disabled={downloading}
        aria-busy={downloading}
        onClick={saveHeld}
      >
        <HeldIcon downloading={downloading} />
        {label}
      </Button>
    </div>
  )
}

/**
 * Confirm the import and let the person return to a set of rows before deciding.
 *
 * @category constructors
 */
export function ReviewImportConfirmation(props: ReviewImportConfirmationProps) {
  const { main, narrow, confirmOpen, setConfirmOpen, backToImport, confirm } = props
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const line = confirmLine({ reader: reader.words, counts: props.counts, noun: props.noun, words: props.words })
  const note = RegionMode.$match(props.mode, {
    Embedded: () => O.none(),
    Standalone: (mode) => O.fromUndefinedOr(mode.importNote)
  })
  const confirmDescription = O.match(note, { onNone: () => line, onSome: (text) => `${line} ${text}` })
  const summary = confirmOpen ? (
    <ImportSummary
      counts={props.counts}
      words={props.words}
      views={props.views}
      narrow={narrow}
      lookAt={props.lookAt}
      download={props.download}
    />
  ) : null
  return narrow ? (
    <React.Suspense fallback={null}>
      <PhoneDrawerLazy
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        finalFocus={backToImport}
        title={`${main.label}?`}
        description={confirmDescription}
        footer={
          <>
            <Button size="touch" onClick={confirm} data-agent-confirm={line}>
              {main.label}
            </Button>
            <Button variant="outline" size="touch" onClick={() => setConfirmOpen(false)}>
              {say(c.Keep.make({}))}
            </Button>
          </>
        }
      >
        <div className="px-4">{summary}</div>
      </PhoneDrawerLazy>
    </React.Suspense>
  ) : (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent finalFocus={backToImport}>
        <AlertDialogHeader>
          <AlertDialogTitle>{main.label}?</AlertDialogTitle>
          <AlertDialogDescription>{confirmDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {summary}
        <AlertDialogFooter>
          <AlertDialogClose value="cancel">{say(c.Keep.make({}))}</AlertDialogClose>
          <AlertDialogClose value="confirm" variant="default" action={confirm} data-agent-confirm={line}>
            {main.label}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
