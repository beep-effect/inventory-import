import { CheckIcon } from "lucide-react"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { WorkItem } from "./logic.ts"

const whole = new Intl.NumberFormat("en-US")

/**
 * The problem kinds as a work list: the person picks the kind to work on, sees how many of each are left, and a tick
 * once a kind is done. One component in two shapes: a narrow `rail` beside the table where there is room for it, one
 * row of toggle chips above the table where there is not. The arrow keys move along it (a toggle group).
 */
export function WorkList(props: {
  items: ReadonlyArray<WorkItem>
  /** The kind the table is showing; undefined while it shows another view (Ready, All). */
  active: string | undefined
  onPick: (kindId: string) => void
  mode: "rail" | "chips"
}) {
  const items = props.items.map((item) => (
    <ToggleGroupItem
      key={item.kind.id}
      value={item.kind.id}
      aria-label={`${item.kind.label}: ${item.done ? "done" : `${whole.format(item.left)} left`}`}
      className={props.mode === "rail" ? "w-full justify-between" : undefined}
    >
      <span className="truncate">{item.kind.label}</span>
      {item.done ? (
        <CheckIcon aria-hidden className="text-muted-foreground" />
      ) : (
        <span className="text-muted-foreground tabular-nums">{whole.format(item.left)}</span>
      )}
    </ToggleGroupItem>
  ))
  // Pressing the kind on screen again keeps it: the table always shows one kind while the person is deciding.
  const onValueChange = (next: string) => {
    if (next !== "") props.onPick(next)
  }
  if (props.mode === "rail") {
    return (
      <nav aria-label="Problems to settle" className="flex w-44 flex-none flex-col border-r">
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-2">
            <ToggleGroup
              type="single"
              orientation="vertical"
              size="sm"
              spacing={1}
              value={props.active ?? ""}
              onValueChange={onValueChange}
              className="w-full flex-col items-stretch"
            >
              {items}
            </ToggleGroup>
          </div>
        </ScrollArea>
      </nav>
    )
  }
  return (
    <nav aria-label="Problems to settle" className="flex-none border-b">
      <ScrollArea className="w-full">
        <div className="w-max px-3 py-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={1}
            value={props.active ?? ""}
            onValueChange={onValueChange}
          >
            {items}
          </ToggleGroup>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </nav>
  )
}
