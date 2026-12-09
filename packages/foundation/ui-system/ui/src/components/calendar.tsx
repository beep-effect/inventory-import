/**
 * Renders a month grid of days, with month navigation, ISO date strings for values and range styling. Without
 * children it draws the default calendar: a header (the month's name, or month and year selects) between Previous
 * and Next, and one grid per month shown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import {
  CalendarDay as CalendarDayPart,
  CalendarGrid as CalendarGridPart,
  CalendarHeading as CalendarHeadingPart,
  CalendarMonthSelect as CalendarMonthSelectPart,
  CalendarNext as CalendarNextPart,
  Calendar as CalendarPart,
  CalendarPrevious as CalendarPreviousPart,
  CalendarWeekday as CalendarWeekdayPart,
  CalendarWeekdays as CalendarWeekdaysPart,
  CalendarWeeks as CalendarWeeksPart,
  CalendarYearSelect as CalendarYearSelectPart
} from "@ui-sdk/react/calendar"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import type * as React from "react"

import { buttonVariants } from "@inventory/ui/components/button"

// ui-sdk's Calendar: values are ISO strings ("YYYY-MM-DD"; a month is "YYYY-MM"), a single date or `null`, a sorted
// list with `mode="multiple"`, `[start, end]` or `null` with `mode="range"`. Focus moves to the active day by itself.
// Each part writes its own `data-slot` (`calendar`, `calendar-day`, ...) and a day writes `data-selected`,
// `data-today`, `data-outside`, `data-disabled`, `data-unavailable`, `data-range-start`, `data-range-middle`,
// `data-range-end` and `data-preview`.

type ButtonVariant = VariantProps<typeof buttonVariants>["variant"]

function CalendarPrevious({
  className,
  children,
  buttonVariant = "ghost",
  ...props
}: Omit<React.ComponentProps<typeof CalendarPreviousPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly buttonVariant?: ButtonVariant
}) {
  return (
    <CalendarPreviousPart
      className={cn(
        buttonVariants({ variant: buttonVariant }),
        "size-(--cell-size) p-0 select-none data-disabled:opacity-50 rtl:[&>svg]:rotate-180",
        className
      )}
      {...props}
    >
      {children ?? <ChevronLeftIcon className="size-4" aria-hidden="true" />}
    </CalendarPreviousPart>
  )
}

function CalendarNext({
  className,
  children,
  buttonVariant = "ghost",
  ...props
}: Omit<React.ComponentProps<typeof CalendarNextPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
  readonly buttonVariant?: ButtonVariant
}) {
  return (
    <CalendarNextPart
      className={cn(
        buttonVariants({ variant: buttonVariant }),
        "size-(--cell-size) p-0 select-none data-disabled:opacity-50 rtl:[&>svg]:rotate-180",
        className
      )}
      {...props}
    >
      {children ?? <ChevronRightIcon className="size-4" aria-hidden="true" />}
    </CalendarNextPart>
  )
}

function CalendarHeading({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarHeadingPart>, "className"> & { readonly className?: string }) {
  return <CalendarHeadingPart className={cn("text-sm font-medium select-none", className)} {...props} />
}

const selectClasses =
  "h-8 rounded-md border border-input bg-transparent px-2 text-sm font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-disabled:opacity-50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground"

function CalendarMonthSelect({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarMonthSelectPart>, "className"> & { readonly className?: string }) {
  return <CalendarMonthSelectPart className={cn(selectClasses, className)} {...props} />
}

function CalendarYearSelect({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarYearSelectPart>, "className"> & { readonly className?: string }) {
  return <CalendarYearSelectPart className={cn(selectClasses, className)} {...props} />
}

function CalendarGrid({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarGridPart>, "className"> & { readonly className?: string }) {
  return <CalendarGridPart className={cn("w-full border-collapse", className)} {...props} />
}

function CalendarWeekdays({ className, ...props }: React.ComponentProps<typeof CalendarWeekdaysPart>) {
  return <CalendarWeekdaysPart className={cn("[&>tr]:flex", className)} {...props} />
}

function CalendarWeekday({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarWeekdayPart>, "className"> & { readonly className?: string }) {
  return (
    <CalendarWeekdayPart
      className={cn("flex-1 rounded-md text-[0.8rem] font-normal text-muted-foreground select-none", className)}
      {...props}
    />
  )
}

function CalendarWeeks({ className, ...props }: React.ComponentProps<typeof CalendarWeeksPart>) {
  return (
    <CalendarWeeksPart
      className={cn("[&>tr]:mt-2 [&>tr]:flex [&>tr]:w-full [&>tr>td]:flex-1 [&>tr>td]:p-0", className)}
      {...props}
    />
  )
}

// A range draws its ends filled and the days between in the accent colour; a single selected day is filled. Today is
// marked while it is not selected, and the days of the months around fade.
function CalendarDay({
  className,
  buttonVariant = "ghost",
  ...props
}: Omit<React.ComponentProps<typeof CalendarDayPart>, "className"> & {
  readonly className?: string
  readonly buttonVariant?: ButtonVariant
}) {
  return (
    <CalendarDayPart
      className={cn(
        buttonVariants({ variant: buttonVariant, size: "icon" }),
        "relative flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 leading-none font-normal select-none focus-visible:z-10 data-disabled:text-muted-foreground data-disabled:opacity-50 data-outside:not-data-selected:text-muted-foreground data-preview:not-data-range-start:not-data-range-end:rounded-none data-preview:not-data-range-start:not-data-range-end:bg-accent data-range-end:rounded-l-none data-range-end:bg-primary data-range-end:text-primary-foreground data-range-middle:rounded-none data-range-middle:bg-accent data-range-middle:text-accent-foreground data-range-start:rounded-r-none data-range-start:bg-primary data-range-start:text-primary-foreground data-range-start:data-range-end:rounded-md data-selected:not-data-range-middle:bg-primary data-selected:not-data-range-middle:text-primary-foreground data-today:not-data-selected:bg-accent data-today:not-data-selected:text-accent-foreground data-unavailable:text-muted-foreground data-unavailable:line-through dark:hover:text-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

type CalendarProps = Omit<React.ComponentProps<typeof CalendarPart>, "className"> & {
  readonly className?: string
  /** `"label"` names the month shown; `"dropdown"` shows a month select and a year select in its place. */
  readonly captionLayout?: "label" | "dropdown"
  /** The look of Previous, Next and the days, from `buttonVariants`. */
  readonly buttonVariant?: ButtonVariant
}

function Calendar({
  className,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  months = 1,
  children,
  ...props
}: CalendarProps) {
  return (
    <CalendarPart
      showOutsideDays={showOutsideDays}
      months={months}
      className={cn(
        "group/calendar flex w-fit flex-col gap-4 bg-background p-3 [--cell-size:--spacing(8)] [[data-slot=card-content]_&]:bg-transparent [[data-slot=popover-content]_&]:bg-transparent",
        className
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex h-(--cell-size) w-full items-center justify-between gap-1">
            <CalendarPrevious buttonVariant={buttonVariant} />
            {captionLayout === "dropdown" ? (
              <div className="flex items-center justify-center gap-1.5">
                {/* The grid is named by the heading, so it stays for screen readers. */}
                <CalendarHeading className="sr-only" />
                <CalendarMonthSelect />
                <CalendarYearSelect />
              </div>
            ) : (
              <CalendarHeading />
            )}
            <CalendarNext buttonVariant={buttonVariant} />
          </div>
          <div className="relative flex flex-col gap-4 md:flex-row">
            {A.makeBy(months, (offset) => (
              <CalendarGrid key={offset} offset={offset}>
                <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
                <CalendarWeeks>
                  {(cell) => <CalendarDay value={cell.date} buttonVariant={buttonVariant} />}
                </CalendarWeeks>
              </CalendarGrid>
            ))}
          </div>
        </>
      )}
    </CalendarPart>
  )
}

export {
  /**
   * Browse the displayed months and select dates, as ISO strings, according to the calendar's selection mode.
   *
   * @category constructors
   */
  Calendar,
  /**
   * Move keyboard focus to a day and select it within the calendar.
   *
   * @category constructors
   */
  CalendarDay,
  /**
   * Read one month's days, a week to a row.
   *
   * @category constructors
   */
  CalendarGrid,
  /**
   * Read the name of the months shown.
   *
   * @category constructors
   */
  CalendarHeading,
  /**
   * Jump to a month of the year shown.
   *
   * @category constructors
   */
  CalendarMonthSelect,
  /**
   * Show the next month.
   *
   * @category constructors
   */
  CalendarNext,
  /**
   * Show the previous month.
   *
   * @category constructors
   */
  CalendarPrevious,
  /**
   * Read one weekday's name at the top of its column.
   *
   * @category constructors
   */
  CalendarWeekday,
  /**
   * Read the row of weekday names.
   *
   * @category constructors
   */
  CalendarWeekdays,
  /**
   * Read the month's weeks, a row each.
   *
   * @category constructors
   */
  CalendarWeeks,
  /**
   * Jump to a year.
   *
   * @category constructors
   */
  CalendarYearSelect
}
