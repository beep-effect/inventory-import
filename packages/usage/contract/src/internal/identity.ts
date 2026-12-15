/**
 * Names declarations from the usage contract in the app's Effect runtime.
 *
 * @packageDocumentation
 */

/** Compose the package-qualified name of a contract declaration. */
export const $I = {
  id: (name: string) => `@outside-grade/usage-contract/${name}`
}
