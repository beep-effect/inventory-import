/**
 * The plain and custom-cell columns of the gallery typing example.
 *
 * @packageDocumentation
 */

import { createColumnHelper } from "@tanstack/react-table"

import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"

import { GridGalleryCell } from "./GridGalleryCell.component.tsx"
import type { GridRow } from "./values/GridRow.value.ts"

const col = createColumnHelper<DataGridFeatures, GridRow>()

/**
 * Editors for short text, numbers, URLs and long text, with and without custom display cells.
 *
 * @category constants
 */
export const columns = col.columns([
  col.accessor("text", { id: "text", header: "Text", meta: { label: "Text", variant: "text" } }),
  col.accessor("number", { id: "number", header: "Number", meta: { label: "Number", variant: "number" } }),
  col.accessor("url", { id: "url", header: "Url", meta: { label: "Url", variant: "url" } }),
  col.accessor("long", { id: "long", header: "Long text", meta: { label: "Long text", variant: "long-text" } }),
  col.accessor("textShown", {
    id: "textShown",
    header: "Text, own cell",
    meta: { label: "Text, own cell", variant: "text" },
    cell: ({ row: { original } }) => GridGalleryCell({ value: original.textShown })
  }),
  col.accessor("numberShown", {
    id: "numberShown",
    header: "Number, own cell",
    meta: { label: "Number, own cell", variant: "number" },
    cell: ({ row: { original } }) => GridGalleryCell({ value: original.numberShown })
  }),
  col.accessor("urlShown", {
    id: "urlShown",
    header: "Url, own cell",
    meta: { label: "Url, own cell", variant: "url" },
    cell: ({ row: { original } }) => GridGalleryCell({ value: original.urlShown })
  }),
  col.accessor("longShown", {
    id: "longShown",
    header: "Long text, own cell",
    meta: { label: "Long text, own cell", variant: "long-text" },
    cell: ({ row: { original } }) => GridGalleryCell({ value: original.longShown })
  })
])
