/**
 * A file read as text by the test runner (`import text from "name?raw"`), where `node:fs` is refused.
 *
 * @packageDocumentation
 */

declare module "*?raw" {
  const text: string
  export default text
}
