/**
 * The seed the planner and generator skills start from: the own app's first screen, opened behind the guard.
 *
 * @packageDocumentation
 */

import { test } from "@beep/app-map/playwright"

test.describe("Own app", () => {
  test("seed", async ({ page }) => {
    await page.goto("http://localhost:5173/")
  })
})
