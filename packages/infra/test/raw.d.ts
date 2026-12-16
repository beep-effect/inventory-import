/**
 * A raw import gives tests the contents of a fixture as a string without filesystem access.
 *
 * @packageDocumentation
 */

declare module "*?raw" {
  const text: string
  export default text
}
