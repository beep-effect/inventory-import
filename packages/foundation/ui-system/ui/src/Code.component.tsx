/**
 * Displays identifiers in the mono face.
 * Keep similar characters distinct so a person can compare a code one character at a time.
 *
 * @packageDocumentation
 */

import type * as React from "react"

/**
 * What `Code` takes: the identifier to show.
 *
 * @category models
 */
export type CodeProps = { readonly children: React.ReactNode }

/**
 * An identifier a person compares character by character (a SKU, a supplier's part number, a barcode), in the mono
 * face, whose 0 and O, 1, l and I never look alike. Names, quantities and prices stay in the text face.
 *
 * @category constructors
 */
export function Code(props: CodeProps) {
  return <span className="font-mono">{props.children}</span>
}
