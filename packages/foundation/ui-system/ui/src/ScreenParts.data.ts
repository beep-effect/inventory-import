/**
 * Theme bindings for the kit's screen parts. The descriptions carry keys and words only.
 *
 * @packageDocumentation
 */

import { contentPart, kitPart } from "./KitPart.rules.ts"

/**
 * The screen parts and their treatments in the current theme.
 *
 * @category constants
 */
export const screenParts = {
  Views: kitPart("Views")({ Base: "flex flex-wrap gap-1 px-4 pb-2 sm:px-8" }),
  AgentRun: kitPart("AgentRun")({ Base: "flex flex-col gap-2" }),
  CardsSkeleton: kitPart("CardsSkeleton")({ Base: "relative min-h-0 flex-1 overflow-hidden border-y" }),
  Code: kitPart("Code")({ Base: "font-mono" }),
  ListBody: kitPart("ListBody")({ Base: "flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9" }),
  ListCards: kitPart("ListCards")({ Base: "flex min-h-0 flex-1 flex-col" }),
  NotSet: contentPart("NotSet")("Not set")({ Base: "text-muted-foreground" }),
  PageHeader: kitPart("PageHeader")({
    Base: "flex flex-wrap items-start justify-between gap-4 px-4 pt-5 pb-3 sm:px-9"
  }),
  PageHeaderActions: kitPart("PageHeaderActions")({ Base: "flex flex-wrap items-center gap-2" }),
  PageHeaderContent: kitPart("PageHeaderContent")({ Base: "min-w-0 flex-1 basis-60" }),
  PageHeaderLine: kitPart("PageHeaderLine")({ Base: "mt-0.5 flex h-5 items-center" }),
  PageHeaderSkeleton: kitPart("PageHeaderSkeleton")({ Base: "flex h-7 items-center" }),
  PageHeaderTitle: kitPart("PageHeaderTitle")({ Base: "truncate text-xl font-semibold tracking-tight" }),
  ProposedValue: kitPart("ProposedValue")({ Base: "size-3 shrink-0 text-muted-foreground" }),
  ProposedValueChip: kitPart("ProposedValueChip")({
    Base: "inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-chip bg-success px-1.5 font-medium text-success-foreground"
  }),
  ProposedValueSource: kitPart("ProposedValueSource")({ Base: "sr-only" }),
  ReadFailed: kitPart("ReadFailed")({ Base: "px-4 sm:px-9" }),
  ReferenceLine: kitPart("ReferenceLine")({ Base: "block" }),
  StepsSkeleton: kitPart("StepsSkeleton")({
    Base: "flex h-14 flex-none items-center gap-4 border-b px-4 sm:px-9 md:h-12"
  }),
  TablePageSkeleton: kitPart("TablePageSkeleton")({ Base: "flex h-full flex-col" }),
  ThemeToggle: kitPart("ThemeToggle")({ Base: "hidden", Dark: "dark:block" }),
  ViewsSkeleton: kitPart("ViewsSkeleton")({ Base: "h-8 w-24" })
} as const
