/**
 * The own app behind the mapping guard: a one-click sign-in is a write, refused before it reaches the server, so the
 * person stays signed out and is told the server could not be reached.
 *
 * spec: packages/tooling/tool/app-map/targets/specs/own-app.plan.md
 * seed: packages/tooling/tool/app-map/targets/specs/seed.spec.ts
 *
 * @packageDocumentation
 */

import { expect, test } from "@beep/app-map/playwright"

test.describe("Signed out behind the guard", () => {
  test("A refused sign-in keeps the person signed out", async ({ page }) => {
    const heading = page.getByRole("heading", { name: "Sign in" })
    const dana = page.getByRole("button", { name: "Sign in as Dana Whitfield" })

    // 1. Open http://localhost:5173/
    await page.goto("http://localhost:5173/")
    await expect(heading).toBeVisible()
    await expect(dana).toBeVisible()

    // 2. Click Sign in as Dana Whitfield
    await dana.click()
    await expect(page.getByText("The server could not be reached. Check the connection and try again.")).toBeVisible()
    await expect(heading).toBeVisible()
  })
})
