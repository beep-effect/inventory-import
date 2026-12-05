/**
 * Toast stubs shared by the page fixture: `toast` and its variants
 * answer and show nothing, and `Toaster` draws nothing. A test that reads what was toasted stubs it itself.
 *
 * @packageDocumentation
 */

import { vi } from "vitest"

vi.mock("sonner", () => ({
  Toaster: () => null,
  toast: Object.assign(() => 0, { dismiss: () => undefined, error: () => 0, loading: () => 0, success: () => 0 })
}))
