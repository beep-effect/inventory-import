/**
 * Raw imports give the test runner the contents of a fixture as text without filesystem access.
 *
 * @packageDocumentation
 */

declare module "*?raw" {
  const text: string
  export default text
}
