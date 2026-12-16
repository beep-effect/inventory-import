/**
 * A value inside a line of text: a code in its face, anything else as plain text.
 *
 * @packageDocumentation
 */

import * as React from "react"

import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"

/**
 * What `ColumnText` is given.
 *
 * @category models
 */
export type ColumnTextProps = { readonly column: ReviewColumn | undefined; readonly children: React.ReactNode }

/**
 * A value inside a line of text: a code in its face, anything else as plain text with no element of its own, so a
 * truncated line holds nothing that reaches past its edge.
 *
 * @category constructors
 */
export function ColumnText(props: ColumnTextProps) {
  return props.column?.code === true ? <span className="font-mono">{props.children}</span> : props.children
}
