/**
 * Toast stubs shared by the page fixture: `toast` and its variants answer an id and show nothing, and `Toaster` draws
 * nothing. App and package code reach the toast through the kit (`@inventory/ui/components/toast`); the client's
 * `Toast.browser.ts` and the kit's data grid import ui-sdk's own, so both modules get the same stub. A test that reads
 * what was toasted stubs it itself.
 *
 * @packageDocumentation
 */

import { vi } from "vitest"

const stub = vi.hoisted(() => ({
  toast: Object.assign(() => "1", {
    success: () => "1",
    info: () => "1",
    warning: () => "1",
    error: () => "1",
    loading: () => "1",
    promise: () => "1",
    update: () => true,
    dismiss: () => undefined,
    toasts: () => []
  })
}))

vi.mock("@inventory/ui/components/toast", () => ({ Toaster: () => null, toast: stub.toast }))

vi.mock("@ui-sdk/react/toast", () => ({ toast: stub.toast }))
