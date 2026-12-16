/**
 * The one `throw` statement the repository writes (`bun run beep laws throw` names this file and reads every other). A
 * test double sometimes has to fail the way the code it stands for does: a browser's `localStorage` that refuses with
 * a `SecurityError`, a `fetch` that fails at once, a callback that throws. Such a double calls `throwInTest` with what
 * the platform throws; the law refuses this package named by any file that is no test.
 *
 * @packageDocumentation
 */

/**
 * Throws `error`, as the platform a test double stands for would. Only a test calls it.
 *
 * **Example** (A storage double throws the browser's original refusal)
 *
 * ```ts
 * import { throws } from "node:assert/strict"
 * import { throwInTest } from "@beep/test-throw"
 *
 * const refused = new DOMException("The operation is insecure.", "SecurityError")
 * const readStorage = () => throwInTest(refused)
 *
 * throws(readStorage, (error) => error === refused)
 * ```
 *
 * @category programs
 */
export const throwInTest = (error: Error): never => {
  throw error
}
