/** The screen: the design system's components over the atoms beside it. */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"

import { sampleRows, selectedSample } from "./DataTable.atoms.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"

export const DataTableScreen = () => {
  const sample = useAtomValue(selectedSample)
  const setSample = useAtomSet(selectedSample)
  const rows = useAtomValue(sampleRows)
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <h1 className="text-lg font-semibold">Data table</h1>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sample file">
        {A.map(ItemSample.literals, (option) => (
          <Button
            key={option}
            aria-pressed={sample === option}
            variant={sample === option ? "default" : "outline"}
            onClick={() => setSample(option)}
          >
            {option === ItemSample.Enum.Messy ? "items_messy.csv" : "items_clean.csv"}
          </Button>
        ))}
      </div>
      {AsyncResult.match(rows, {
        onInitial: () => <p role="status">Loading rows…</p>,
        onFailure: () => <p role="alert">Could not load the sample rows.</p>,
        onSuccess: ({ value }) => (
          <>
            <p className="tabular-nums" role="status">
              {value.length} rows
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {A.map(A.take(value, 10), (row) => (
                <li key={row.id}>
                  {row.sku} · {row.name}
                </li>
              ))}
            </ul>
          </>
        )
      })}
    </main>
  )
}
