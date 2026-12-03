/**
 * The Activity line for a staged upload, shared by both writers.
 *
 * @packageDocumentation
 */

/**
 * The words recorded in Activity when the upload becomes a draft.
 *
 * @category formatting
 * @since 0.0.0
 */
export const uploadedLine = (input: { readonly fileName: string; readonly rowCount: number }) => ({
  action: "Uploaded a file" as const,
  detail: `${input.fileName}: ${input.rowCount} rows staged, nothing imported yet`
})
