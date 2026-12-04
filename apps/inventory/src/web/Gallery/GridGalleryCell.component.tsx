/**
 * Display for the gallery columns with their own cell.
 *
 * @packageDocumentation
 */

/**
 * The stored value of the column shown before editing.
 *
 * @category models
 */
export type GridGalleryCellProps = { readonly value: unknown }

/**
 * The custom cell shown until typing opens the editor.
 *
 * @category programs
 */
export function GridGalleryCell(props: GridGalleryCellProps) {
  return <span data-shown>{`${String(props.value)} (shown)`}</span>
}
