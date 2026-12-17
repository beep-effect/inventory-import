/** Find the named input on the mounted form. @packageDocumentation */

import { expect } from "vitest"

export const input = (name: string) => {
  const field = document.querySelector(`input[name="${name}"]`)
  expect.assert(field instanceof HTMLInputElement)
  return field
}
