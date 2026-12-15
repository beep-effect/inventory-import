/**
 * Names declarations from the usage domain in the app's Effect runtime.
 *
 * @packageDocumentation
 */

/** Compose the package-qualified name of a domain declaration. */
export const $I = {
  id: (name: string) => `@outside-grade/usage-domain/${name}`
}
