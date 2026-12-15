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

import { controlParts } from "@inventory/ui/ControlParts.data"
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
      className={cn(buttonVariants({ variant: buttonVariant }), controlParts.CalendarPrevious.className, className)}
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
      className={cn(buttonVariants({ variant: buttonVariant }), controlParts.CalendarNext.className, className)}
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
  return <CalendarHeadingPart className={cn(controlParts.CalendarHeading.className, className)} {...props} />
}

const selectClasses = controlParts.CalendarSelect.className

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
  return <CalendarGridPart className={cn(controlParts.CalendarGrid.className, className)} {...props} />
}

function CalendarWeekdays({ className, ...props }: React.ComponentProps<typeof CalendarWeekdaysPart>) {
  return <CalendarWeekdaysPart className={cn(controlParts.CalendarWeekdays.className, className)} {...props} />
}

function CalendarWeekday({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CalendarWeekdayPart>, "className"> & { readonly className?: string }) {
  return <CalendarWeekdayPart className={cn(controlParts.CalendarWeekday.className, className)} {...props} />
}

function CalendarWeeks({ className, ...props }: React.ComponentProps<typeof CalendarWeeksPart>) {
  return <CalendarWeeksPart className={cn(controlParts.CalendarWeeks.className, className)} {...props} />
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
        controlParts.CalendarDay.className,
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
      className={cn(controlParts.Calendar.className, className)}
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
