/**
 * The development gallery for the review region, using made-up stock and job records.
 * The one thing a reader must not break: load the gallery and its sample records only in development.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { LayoutGridIcon } from "lucide-react"
import { toast } from "sonner"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { proposing } from "@inventory/review/Draft/DraftStart.rules"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { LoadState, RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import {
  activity,
  columns,
  columnsUnmatched,
  guessedNameKind,
  makeRows,
  problemKinds,
  recheck,
  weakNameRows
} from "@inventory/review/fixtures/fabrication"
import { Button } from "@inventory/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import { AppShell } from "@/components/app/AppShell.component"

import { $I } from "../../internal/identity.ts"
import { JobsReview } from "./gallery/JobsReview.screen.tsx"

/** The gallery's cases, one at a time in the region. */
// literal-case: the state query parameter in bookmarked gallery URLs.
const GalleryState = LiteralKit([
  "default",
  "stored",
  "elsewhere",
  "settled",
  "unmatched",
  "readonly",
  "loading",
  "empty",
  "clear",
  "error",
  "big",
  "parent",
  "months",
  "weak"
]).annotate({ description: "A case of the review gallery" })

/** One of the gallery's cases. */
type GalleryState = typeof GalleryState.Type

/** Each case as the menu names it. */
const stateLabel = GalleryState.match({
  default: () => "Default: 178 rows",
  stored: () => "Some already there",
  elsewhere: () => "Some can't be fixed here",
  settled: () => "Every row already there",
  unmatched: () => "A column to match",
  readonly: () => "Read only",
  loading: () => "Loading",
  empty: () => "Empty file",
  clear: () => "All clear",
  error: () => "Error",
  big: () => "5,000 rows",
  parent: () => "Records with a parent",
  months: () => "One line, several records",
  weak: () => "A weak name guess"
})

/** The selected gallery case, including the existing starting view for an absent or unknown URL state. */
class GallerySelection extends S.Opaque<GallerySelection, { readonly brand: unique symbol }>()(
  S.Struct({
    state: GalleryState.pipe(
      S.annotateKey({ description: "The gallery case selected by its address" }),
      S.withConstructorDefault(Effect.succeed<GalleryState>("default"))
    )
  }).pipe($I.annotate("GallerySelection", { description: "The gallery's selected example" }))
) {}

const readState = (): GalleryState =>
  GallerySelection.make(
    R.getSomes({
      state: S.decodeUnknownOption(GalleryState)(new URLSearchParams(window.location.search).get("state"))
    })
  ).state

/** Rows whose items are in stock already: nothing is written for them and nothing is asked. */
const storedRows: ReadonlyArray<ReviewRow> = [
  ReviewRow.make({
    id: "stored-1",
    line: 180,
    cells: { name: "Hex bolt M8 × 30", sku: "HB-M8-30", unit: "pcs", onHand: "400" },
    standing: { kind: "Stored" }
  }),
  ReviewRow.make({
    id: "stored-2",
    line: 181,
    cells: { name: "Flat bar 40 × 5", sku: "FB-40-5", unit: "m", onHand: "60" },
    standing: { kind: "Stored" }
  }),
  ReviewRow.make({
    id: "stored-3",
    line: 182,
    cells: { name: "Weld wire 0.9 mm", sku: "WW-09", unit: "kg", onHand: "15" },
    standing: { kind: "Stored" }
  })
]

/**
 * A kind of problem nothing on the review can settle: the supplier is not in the shop's supplier list yet, and only
 * that list can add one. Its rows are counted apart, say why, and hold nothing back.
 */
const newSupplier: ProblemKind = ProblemKind.make({
  id: "supplier",
  label: "New supplier",
  tone: "Blocker",
  help: O.some("Add the supplier to your supplier list, then load the file again."),
  fixable: false
})
const elsewhereKinds: ReadonlyArray<ProblemKind> = [...problemKinds, newSupplier]

/** Every supplier example supplies its name, SKU and supplier. */
const elsewhereItems: ReadonlyArray<readonly [string, string, string]> = [
  ["Square tube 40 × 40", "ST-40-2", "Ridgeline Metals"],
  ["Angle iron 30 × 3", "AI-30-3", "Ridgeline Metals"],
  ["Cutting disc 125 mm", "CD-125", "Sample Abrasives"]
]

/** Rows whose supplier is not in the list yet, each with its own reason. */
const elsewhereRows: ReadonlyArray<ReviewRow> = A.map(elsewhereItems, ([name, sku, supplier], index) =>
  ReviewRow.make({
    id: `elsewhere-${index + 1}`,
    line: 183 + index,
    cells: { name, sku, unit: "pcs", onHand: "10", supplier },
    standing: ReviewRow.standingOf(
      O.some(
        Problem.make({
          kind: newSupplier.id,
          answer: { kind: "Type", column: "supplier" },
          reason: O.some(`Supplier ${supplier} is not in your supplier list yet.`)
        })
      )
    )
  })
)

/**
 * A file with a line per item and a count per month: each month is its own record, so two rows share a line. The
 * Month column tells them apart on every row, and each row's label names it in the region's sentences ("Leave row
 * 3 · Feb out").
 */
const monthColumns: ReadonlyArray<ReviewColumn> = [
  ReviewColumn.make({ display: identity, id: "name", label: "Item", size: "Fill", width: O.some(200), core: true }),
  ReviewColumn.make({ display: identity, id: "sku", label: "SKU", code: true, search: true, core: true, under: true }),
  ReviewColumn.make({ display: identity, id: "month", label: "Month", core: true, context: true, facet: true }),
  ReviewColumn.make({ display: identity, id: "unit", label: "Unit", core: true }),
  ReviewColumn.make({
    display: identity,
    id: "onHand",
    label: "On hand",
    align: O.some("right"),
    core: true,
    context: true
  })
]

const monthItems = [
  { name: "Flat bar 40 × 5", sku: "FB-40-5", unit: "m", counts: ["120", "96"] },
  { name: "Hex bolt M8 × 30", sku: "HB-M8-30", unit: "pcs", counts: ["400", "-20"] },
  { name: "Weld wire 0.9 mm", sku: "WW-09", unit: "kg", counts: ["15", "12"] }
]

/** Comparison text only: the reviewed cell keeps its original spelling in the row and its reason. */
const MonthComparison = S.Trim.annotate({ description: "Whitespace-insensitive comparison of a monthly stock cell" })
const readMonthComparison = S.decodeOption(MonthComparison)

/** The monthly recheck's two cells; missing sparse input retains the gallery's existing empty-cell policy. */
class MonthCheck extends S.Opaque<MonthCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    month: S.String.pipe(
      S.annotateKey({ description: "Month supplied by the recheck, empty when absent" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    onHand: S.String.pipe(
      S.annotateKey({ description: "New stock cell, otherwise the row's stock cell, empty when both are absent" }),
      S.withConstructorDefault(Effect.succeed(""))
    )
  }).pipe($I.annotate("MonthCheck", { description: "The complete monthly stock comparison requested by the review" }))
) {}

const belowZero: {
  (month: string): (onHand: string) => O.Option<Problem>
  (onHand: string, month: string): O.Option<Problem>
} = dual(2, (onHand: string, month: string): O.Option<Problem> =>
  O.exists(readMonthComparison(onHand), Str.startsWith("-"))
    ? Problem.makeOption({
        kind: "below",
        answer: { kind: "Type", column: "onHand" },
        reason: O.some(`On hand "${onHand}" for ${month} is below zero.`)
      })
    : O.none()
)

const monthRows: ReadonlyArray<ReviewRow> = A.flatMap(monthItems, (item, index) =>
  A.map(item.counts, (onHand, part) => {
    const line = index + 2
    const month = part === 0 ? "Jan" : "Feb"
    const problem = belowZero(onHand, month)
    return ReviewRow.make({
      id: `line-${line}.${part + 1}`,
      line,
      label: O.some(`${line} · ${month}`),
      cells: { name: item.name, sku: item.sku, month, unit: item.unit, onHand },
      standing: ReviewRow.standingOf(problem)
    })
  })
)

/** The item's own answer on each of its months: every record of its line goes. An atom, as the region takes it. */
const leaveItemOut = Atom.make(
  O.some((row: ReviewRow) =>
    O.some({
      label: O.match(R.get(row.cells, "name"), {
        onNone: () => "Leave the item out, every month",
        onSome: (name) => `Leave ${name} out, every month`
      }),
      onSelect: () => toast(`Would leave every month of line ${row.line} out`)
    })
  )
)

/** Which state the gallery shows, first from the address (`?state=`). */
const galleryState = Atom.make<GalleryState>(readState())

/** The made-up rows of the state shown, made once per state. */
const galleryRows = Atom.map(galleryState, (state): ReadonlyArray<ReviewRow> =>
  GalleryState.matchOrElse(
    state,
    {
      empty: () => [],
      loading: () => [],
      error: () => [],
      parent: () => [],
      months: () => [],
      settled: () => storedRows,
      // Twelve clean rows and two with no name, each with a model's guess its guard rated low: typed, guess offered.
      weak: () => [...makeRows({ size: 12, clean: true }), ...weakNameRows]
    },
    () => [
      ...makeRows({
        size: GalleryState.is.big(state) ? 5000 : 178,
        clean: GalleryState.is.clear(state),
        withoutUnit: GalleryState.is.unmatched(state)
      }),
      ...(GalleryState.is.stored(state) ? storedRows : []),
      ...(GalleryState.is.elsewhere(state) ? elsewhereRows : [])
    ]
  )
)

// What the regions are given, as the atoms they follow.
const galleryColumns = Atom.map(galleryState, (state) =>
  GalleryState.is.unmatched(state) ? columnsUnmatched : columns
)
const galleryRecheck = Atom.make(O.some(recheck))
const galleryKinds = Atom.map(galleryState, (state): ReadonlyArray<ProblemKind> =>
  GalleryState.matchOrElse(
    state,
    { elsewhere: () => elsewhereKinds, weak: () => [...problemKinds, guessedNameKind] },
    () => problemKinds
  )
)
const monthKinds = Atom.make<ReadonlyArray<ProblemKind>>(problemKinds)
const galleryLooking = Atom.map(galleryState, GalleryState.is.readonly)
const monthColumnsAtom = Atom.make(monthColumns)
const monthRowsAtom = Atom.make(monthRows)
const monthRecheck = Atom.make(
  O.some((asked: { readonly row: ReviewRow; readonly cells: Readonly<Record<string, string>> }) => {
    const check = MonthCheck.make(
      R.getSomes({
        month: R.get(asked.cells, "month"),
        onHand: O.orElse(R.get(asked.cells, "onHand"), () => R.get(asked.row.cells, "onHand"))
      })
    )
    return belowZero(check.onHand, check.month)
  })
)
const monthDecisions = Atom.make(proposing(monthRows))

/** The decisions of the state shown: each state starts from its own rows' proposals, and keeps what was decided. */
const galleryHeld = Atom.make<O.Option<{ readonly of: GalleryState; readonly state: ReviewState }>>(O.none())
const galleryStart = Atom.map(galleryRows, proposing)
const galleryDecisions = Atom.writable(
  (get): ReviewState => {
    const of = get(galleryState)
    const held = get(galleryHeld)
    return O.isSome(held) && held.value.of === of ? held.value.state : get(galleryStart)
  },
  (ctx, next: ReviewState) => ctx.set(galleryHeld, O.some({ of: ctx.get(galleryState), state: next }))
)

/**
 * Development only. The review region driven by made-up fabrication-shop stock, one state at a time
 * (`/gallery/review?state=unmatched`), and the shop's jobs with their lines as records with a parent
 * (`?state=parent`). `App.component.tsx` loads this page only when `import.meta.env.DEV`.
 */
export default function ReviewGallery() {
  const [state, setState] = useAtom(galleryState)
  const rows = useAtomValue(galleryRows)
  const choose = (next: GalleryState) => {
    window.history.replaceState(null, "", `?state=${next}`)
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
              columns={monthColumnsAtom}
              rows={monthRowsAtom}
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
