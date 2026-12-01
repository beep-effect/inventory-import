/**
 * A separate screen module for the test that interrupts a suspended React render.
 *
 * @packageDocumentation
 */

/** A screen whose module React loads only after the render starts. */
export default function LazyTestScreen(): string {
  return "Match the columns"
}
