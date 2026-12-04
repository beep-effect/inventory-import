/**
 * Reports a builder misuse while a module is being defined.
 *
 * @packageDocumentation
 */

/**
 * Raises the tagged error a builder prepared for an invalid declaration.
 *
 * @category constructors
 */
export const defect = (error: Error & { readonly _tag: string }): never => {
  throw error
}
