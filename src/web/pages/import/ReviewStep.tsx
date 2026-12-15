import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Equal } from "effect"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ReviewSkeleton } from "@/components/app/Skeletons"
import { type Activity, type Problem, ReviewRegion, type ReviewRow } from "@/components/review"
import { Button } from "@/components/ui/button"
import { useActor } from "@/lib/actor"
import { call } from "@/lib/api"
import { useDecisionSaver } from "@/lib/draft"
import { importViewQuery, useImportCache } from "@/lib/imports"
import { importAddress, navigate } from "@/lib/route"
import { restoredDecisions, storedReview, useSavedProgress } from "@/lib/saved-progress"
import type { ImportView } from "../../../api/v1/Api.ts"
import {
  dollars,
  type Field,
  fields,
  recheckRow,
  review,
  rowId,
  ruleFixes,
  type SavedDecisions,
  type StagedTable
} from "../../../domain/RecordImport.ts"
import { reviewStepWords } from "./format.tsx"
import { regionColumns, regionKinds, toRegionProblem, toRegionRows, unitCounts } from "./reviewAdapter.ts"
import { toastError } from "@/lib/errors"
import { queryKeys } from "@/lib/queries"

const quantityText = (quantity: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(quantity)

/**
 * False for the first frame, then true. Working out a review of 50,000 rows takes the browser most of a second in
 * one go; drawing the skeleton first means the person sees what is coming instead of the last screen standing still.
 */
function usePainted() {
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    let timer = 0
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setPainted(true))
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [])
  return painted
}

/**
 * The review: every row that needs the person, what the rules propose for it, and one button that says what it
 * will import. The rows and proposals come from the same pure review the server runs at the confirm.
 */
export function ReviewStep(props: { view: ImportView; table: StagedTable; canImport: boolean }) {
  const painted = usePainted()
  return painted ? <ReviewBody {...props} /> : <ReviewSkeleton title={`Review ${props.view.fileName}`} />
}

function ReviewBody(props: { view: ImportView; table: StagedTable; canImport: boolean }) {
  const { view, table } = props
  const cache = useImportCache()
  const queryClient = useQueryClient()
  const input = useMemo(
    () => ({
      table,
      choices: view.choices,
      storedCodeKeys: view.storedCodeKeys,
      // A server from before records had parts sends only the row numbers: each row was then one record.
      createdIds: view.createdIds ?? view.createdRows.map((rowNumber) => rowId({ rowNumber }))
    }),
    [table, view.choices, view.storedCodeKeys, view.createdIds, view.createdRows]
  )
  // The decisions are the server's; the undo history behind them is kept in this browser, per person and import, so
  // a refresh brings "Undo last step" back too. It is used only while it ends at the decisions the server holds: a
  // change made on another screen since starts a new history from the server's.
  const { actor } = useActor()
  const progress = useSavedProgress(
    actor === undefined
      ? undefined
      : { organizationId: actor.organizationId, memberId: actor.id, screen: `import:${view.id}` }
  )
  const kept = progress.saved?.review ?? null
  // Where the person starts: the draft the server holds, with its undo history when this browser kept it.
  const [start, setStart] = useState<SavedDecisions>(() =>
    kept !== null && Equal.equals(kept.decisions, view.decisions) ? restoredDecisions(kept) : view.decisions
  )
  const [decisions, setDecisions] = useState<SavedDecisions>(view.decisions)
  // The draft's revision as far as this screen has caught up with it, and a count that remounts the region.
  const known = useRef(view.revision)
  const typedCodes = useRef("")
  const [epoch, setEpoch] = useState(0)
  // Set once the saver exists (below): the region starts again from the decisions the server holds.
  const putBack = useRef<(server: { decisions: SavedDecisions; revision: number }) => void>(() => undefined)
  const setServerDecisions = (server: { decisions: SavedDecisions; revision: number }) => putBack.current(server)
  const saver = useDecisionSaver({
    importId: view.id,
    start: view.decisions,
    onSaved: useCallback(
      (revision: number, saved: SavedDecisions) => {
        // A jump of more than one means someone else saved in between: fetch their decisions too.
        const alone = revision === known.current + 1
        known.current = revision
        // A code the person typed may belong to a record that is already there: ask the server which are.
        const typed = Object.values(saved)
          .map((decision) => decision.edits?.code ?? "")
          .join("|")
        const retyped = typed !== typedCodes.current
        typedCodes.current = typed
        queryClient.setQueryData<ImportView>(queryKeys.import(view.id), (old) =>
          old === undefined ? old : { ...old, decisions: saved, revision }
        )
        if (!alone || retyped) void queryClient.invalidateQueries({ queryKey: queryKeys.import(view.id) })
      },
      [queryClient, view.id]
    ),
    // Refused: the screen goes back to the decisions the server holds, and the toast says why.
    onRefused: useCallback(
      (error: unknown) => {
        toastError(error, { lead: "Your last decision was not saved, so the review shows what was saved." })
        void queryClient.fetchQuery({ ...importViewQuery(view.id), staleTime: 0 }).then(
          (now) => setServerDecisions({ decisions: now.decisions, revision: now.revision }),
          () => undefined
        )
      },
      [queryClient, view.id]
    )
  })
  // True between a match made on this screen and the new view it returns, so the update is not announced as
  // someone else's.
  const matching = useRef(false)
  const { reset, change } = saver
  putBack.current = (server) => {
    known.current = server.revision
    reset(server.decisions)
    setStart(server.decisions)
    setDecisions(server.decisions)
    setEpoch((count) => count + 1)
  }
  const { save, clear } = progress
  // Stable on purpose: the region calls this from an effect that lists it as a dependency, so a new function on
  // every render would make it call again, and again.
  const decided = useCallback(
    (next: SavedDecisions) => {
      setDecisions(next)
      change(next)
      save({ step: "review", review: storedReview(next), decided: Object.keys(next).length })
    },
    [change, save]
  )
  // The draft moved on somewhere else (another tab, another person): show their decisions with ours.
  useEffect(() => {
    if (view.revision <= known.current) return
    known.current = view.revision
    reset(view.decisions)
    setStart(view.decisions)
    setDecisions(view.decisions)
    setEpoch((count) => count + 1)
    if (!matching.current) toast("Updated with what changed on another screen")
    matching.current = false
  }, [view.revision, view.decisions, reset])
  const current = useMemo(() => review({ ...input, decisions }), [input, decisions])
  // The file's own units, the evidence behind a suggested unit. Kept in a ref so the check below stays one function.
  const fileUnits = useMemo(() => unitCounts(current), [current])
  const unitsSeen = useRef(fileUnits)
  unitsSeen.current = fileUnits
  const rows = useMemo(() => toRegionRows(current, decisions, fileUnits), [current, decisions, fileUnits])
  const columns = useMemo(
    () => regionColumns(current.mapping, current.unusedColumns, table),
    [current.mapping, current.unusedColumns, table]
  )
  // The person picked a file column for a field the headings left without one, from inside the review.
  const match = useMutation({
    mutationFn: (pick: { field: Field; column: number }) =>
      call((api) => api.imports.match({ params: { id: view.id }, payload: pick })),
    // The draft's revision moves with the match; the effect below then starts the region from the new columns.
    onSuccess: (next) => cache.setView(next),
    onError: (error) => toastError(error)
  })
  const recheck = useMemo(() => {
    const check = recheckRow(input)
    return (asked: { row: ReviewRow; cells: Readonly<Record<string, string>> }): Problem | undefined => {
      const problem = check({ id: asked.row.id, values: asked.cells })
      return problem === undefined ? undefined : toRegionProblem(problem, { units: unitsSeen.current })
    }
  }, [input])

  const commit = useMutation({
    mutationFn: () =>
      call((api) => api.imports.commit({ params: { id: view.id }, payload: { set: decisions, clear: [] } })),
    onSuccess: (done) => {
      // The confirm saved this screen's own decisions: not a change made somewhere else. Confirm ends the undo
      // history: nothing of it comes back on the next visit.
      known.current = done.revision
      clear()
      cache.setView(done)
      void queryClient.invalidateQueries({ queryKey: queryKeys.records })
      void queryClient.invalidateQueries({ queryKey: queryKeys.changes })
      void queryClient.invalidateQueries({ queryKey: queryKeys.activity })
      void queryClient.invalidateQueries({ queryKey: queryKeys.openImports })
      navigate(importAddress(done.id, "result"))
    },
    onError: (error) => {
      toastError(error)
      // Someone else confirmed it meanwhile: fetch what happened, which moves this screen to the result.
      void queryClient.invalidateQueries({ queryKey: queryKeys.import(view.id) })
    }
  })

  const { sums, counts } = current
  // The file's own total row against the sum of its rows. A match is a fact in the activity; only a difference
  // takes words on the screen.
  const totals =
    sums.totalRowPriceCents === null ? undefined : sums.totalRowPriceCents === sums.filePriceCents ? "match" : "differ"
  // How many are already there is the region's to say (its tag and its count, in `importWords`), once.
  // Rows are what the person finds in the file, records what they decide on: two counts when a row holds several.
  const read =
    counts.rows === counts.fileRows
      ? `${counts.rows} rows read`
      : `${counts.fileRows} rows in the file, ${counts.rows} records`
  const summary = [read, ...(totals === "differ" ? ["Totals differ"] : [])]
  const activity: Activity = {
    steps: table.notes.map((note, index) => ({ id: `note-${index}`, by: "read" as const, label: note.message })),
    allowed: [
      "Read the file: its headings, rows and notes",
      "Propose a reading of a value: a listed unit, a date, a number, spaces taken off",
      "Save each decision as you make it",
      "Never import a row you have not settled"
    ],
    facts: [
      { label: "File", value: view.fileName },
      ...(table.sheet === null ? [] : [{ label: "Sheet", value: table.sheet }]),
      { label: "Uploaded by", value: view.startedBy },
      { label: "Prepared by", value: "The fixed rules" },
      { label: "Price total", value: dollars({ cents: sums.filePriceCents }) },
      ...(totals === undefined
        ? []
        : [{ label: "File's total row", value: totals === "match" ? "Matches the rows" : "Differs from the rows" }])
    ]
  }

  return (
    <>
      <ReviewRegion
        key={`${view.id}:${epoch}`}
        title={`Review ${view.fileName}`}
        noun={["record", "records"]}
        columns={columns}
        rows={rows}
        problemKinds={regionKinds}
        words={reviewStepWords}
        summary={summary}
        // The sums of the rows that will be imported, as the domain reads them from the digits: the price, and each
        // unit's quantity on its own (quantities in different units are never added). The file's own sums and its
        // total row are in the activity.
        totals={[
          { label: "Price", value: dollars({ cents: sums.readyPriceCents }) },
          ...sums.readyQuantities.map((total) => ({ label: total.unit, value: quantityText(total.quantity) }))
        ]}
        activity={activity}
        recheck={recheck}
        ruleFixes={ruleFixes}
        savedDecisions={start}
        onDecisionsChange={decided}
        readOnly={!props.canImport}
        readOnlyNote="View only. An editor can import."
        importNote="Each row becomes a new record. A code that is already there is skipped, not updated."
        // Reopened after it created its items: with nothing more to add, the person can still close it again.
        {...(view.createdRows.length > 0 ? { closingLabel: "Close this import" } : {})}
        importing={commit.isPending}
        onMatchColumn={(columnId, source) => {
          const column = table.columns.find((candidate) => candidate.label === source)
          const field = fields.find((candidate) => candidate === columnId)
          if (column === undefined || field === undefined) return
          matching.current = true
          // The server decides what a new match drops (the accepts of that field): it says so while
          // it works, and the review starts again from its answer.
          const working = toast.loading(`Matching ${column.label}`)
          match.mutate({ field, column: column.index }, { onSettled: () => toast.dismiss(working) })
        }}
        emptyAction={
          <Button variant="outline" size="sm" onClick={() => navigate(importAddress(view.id, "upload"))}>
            Choose another file
          </Button>
        }
        onImport={() => commit.mutate()}
      />
    </>
  )
}
