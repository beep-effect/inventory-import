/**
 * The work list shows problem kinds as a rail or a row of chips, with each kind's remaining count.
 * Pressing the active kind again keeps it selected.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { viewport } from "@beep/browser/Dom"

import { Button } from "@inventory/ui/components/button"
import { ScrollArea } from "@inventory/ui/components/scroll-area"
import { Toggle, ToggleGroup } from "@inventory/ui/components/toggle"

import type { WorkItem } from "../Draft/values/WorkItem.value.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { ReaderScope } from "./RegionReader.atoms.ts"
import { useControls } from "./RegionReader.hook.ts"
import { StripScope } from "./WorkList.atoms.ts"
import { ListMode } from "./values/ListMode.value.ts"

/**
 * What the work list is given: the kinds with their counts, the kind on screen, and how it stands.
 *
 * @category models
 */
export type WorkListProps = {
  readonly items: ReadonlyArray<WorkItem>
  /** The kind the table is showing; none while it shows another view (Ready, All). */
  readonly active: O.Option<string>
  readonly onPick: (kindId: string) => void
  readonly mode: ListMode
}

/**
 * The problem kinds as a work list: the person picks the kind to work on, sees how many of each are left, and a tick
 * once a kind is done. One component in two shapes: a narrow `Rail` beside the table where there is room for it, one
 * row of toggle chips above the table where there is not. The arrow keys move along it (a toggle group).
 *
 * @category constructors
 */
export function WorkList(props: WorkListProps) {
  const reader = useAtomValue(ReaderScope.use())
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const items = A.map(props.items, (item) => (
    <Toggle
      key={item.kind.id}
      value={item.kind.id}
      aria-label={say(
        item.done ? c.Done.make({ label: item.kind.label }) : c.Left.make({ label: item.kind.label, count: item.left })
      )}
      className={ListMode.is.Rail(props.mode) ? "w-full justify-between" : ""}
    >
      <span className="truncate">{item.kind.label}</span>
      {item.done ? (
        <CheckIcon aria-hidden className="text-muted-foreground" />
      ) : (
        <span className="text-muted-foreground tabular-nums">{reader.formatters.count(item.left)}</span>
      )}
    </Toggle>
  ))
  // Pressing the kind on screen again keeps it (`deselectable={false}`): the table always shows one kind while the
  // person is deciding.
  const onValueChange = (next: ReadonlyArray<string>) => O.map(A.head(next), props.onPick)
  if (ListMode.is.Rail(props.mode)) {
    return (
      <nav aria-label={say(c.Problems.make({}))} className="flex w-44 flex-none flex-col border-r">
        <ScrollArea aria-label={say(c.Problems.make({}))} className="min-h-0 flex-1">
          <div className="p-2">
            <ToggleGroup
              aria-label={say(c.Problems.make({}))}
              deselectable={false}
              orientation="vertical"
              size="sm"
              spacing={1}
              value={O.toArray(props.active)}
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
    <Strip label={say(c.Problems.make({}))}>
      <ToggleGroup
        aria-label={say(c.Problems.make({}))}
        deselectable={false}
        variant="outline"
        size="sm"
        spacing={1}
        value={O.toArray(props.active)}
        onValueChange={onValueChange}
      >
        {items}
      </ToggleGroup>
    </Strip>
  )
}

/**
 * One line of chips that scrolls sideways with no bar drawn: by wheel, by touch, by the arrow keys (focus brings a
 * chip into view), and by a round button over a fade at each edge that has more behind it.
 */
function Strip(props: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <StripScope.Provider>
      <StripBody label={props.label}>{props.children}</StripBody>
    </StripScope.Provider>
  )
}

function StripBody(props: { readonly label: string; readonly children: React.ReactNode }) {
  const say = useControls()
  const strip = useAtomValue(StripScope.use())
  const more = useAtomValue(strip.more)
  const move: {
    (by: number): (target: HTMLElement) => void
    (target: HTMLElement, by: number): void
  } = dual(2, (target: HTMLElement, by: number): void => {
    const element = viewport(target.closest("nav"))
    O.map(element, (element) => element.scrollBy({ left: by * element.clientWidth * 0.8, behavior: "smooth" }))
  })
  return (
    <nav ref={strip.follow} aria-label={props.label} className="relative flex-none border-b">
      {/* The horizontal scrollbar is mounted so the line scrolls sideways; it is never drawn. */}
      <ScrollArea aria-label={props.label} className="w-full" scrollbars="horizontal" scrollbarClassName="hidden">
        <div className="w-max px-3 py-2">{props.children}</div>
      </ScrollArea>
      {more.left ? (
        <span className="absolute inset-y-0 left-0 flex items-center bg-linear-to-r from-background from-60% to-transparent pr-6 pl-2">
          <Button
            variant="outline"
            size="icon-xs"
            aria-label={say(RegionControl.cases.PreviousProblems.make({}))}
            onClick={(event) => move(event.currentTarget, -1)}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
        </span>
      ) : null}
      {more.right ? (
        <span className="absolute inset-y-0 right-0 flex items-center bg-linear-to-l from-background from-60% to-transparent pr-2 pl-6">
          <Button
            variant="outline"
            size="icon-xs"
            aria-label={say(RegionControl.cases.MoreProblems.make({}))}
            onClick={(event) => move(event.currentTarget, 1)}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </span>
      ) : null}
    </nav>
  )
}
