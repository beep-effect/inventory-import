/** The screen: the design system's components (`@inventory/ui`) over the atoms beside it. */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { Button } from "@inventory/ui/components/button"
import { counted, said } from "./DataTable.atoms.ts"

export const DataTableScreen = () => {
  const words = useAtomValue(said)
  const setCounted = useAtomSet(counted)
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-8">
      <h1 className="text-lg font-semibold">data-table</h1>
      <p className="tabular-nums">{words}</p>
      <div className="flex gap-2">
        <Button onClick={() => setCounted((count) => count + 1)}>Count one</Button>
        <Button variant="outline" onClick={() => setCounted(0)}>
          Start again
        </Button>
      </div>
    </main>
  )
}
