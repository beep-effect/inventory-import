/**
 * The Items table constructs its editor and viewer columns once.
 *
 * @packageDocumentation
 */

import { buildColumns } from "./ItemColumns.rules.ts"

/** The columns for an editor and for a viewer, made once: nothing in them comes from an answer. */
export const editorColumns = buildColumns(true)
export const viewerColumns = buildColumns(false)
