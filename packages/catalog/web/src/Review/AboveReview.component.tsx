/**
 * Notices scroll above the review so the import button stays in reach.
 *
 * @packageDocumentation
 */

import * as React from "react"

/**
 * The review with the lines that stand above it, in the step's fixed height: however many lines there are, they scroll
 * in their own part of it and the review takes the rest, so Import never leaves the screen.
 *
 * @category models
 */
export type AboveReviewProps = { readonly lines: React.ReactNode; readonly children: React.ReactNode }

/**
 * Show the notices and actions that apply to the review as a whole.
 *
 * @category constructors
 */
export function AboveReview(props: AboveReviewProps) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="max-h-2/5 flex-none overflow-y-auto">{props.lines}</div>
      <div className="min-h-0 flex-1">{props.children}</div>
    </div>
  )
}
