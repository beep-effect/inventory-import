import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"

import { cases } from "./SpreadVsEvolve.ts"

const offeredAccounts = O.some(TestAccountsOffer.make({ accounts: [], password: "example" }))
const siteWithCheck = (pwnedPasswordCheck: boolean) =>
  SignInFeatures.make({ signUp: SignUpOffer.Enum.Open, testAccounts: offeredAccounts, pwnedPasswordCheck })
const first = siteWithCheck(true)
const second = siteWithCheck(false)

it("copies both replacements, preserves the third field and leaves the source intact", () => {
  for (const site of [first, second]) {
    const originalAccounts = site.testAccounts
    const originalCheck = site.pwnedPasswordCheck
    expect(Object.getPrototypeOf(site)).toBe(Object.prototype)
    for (const { update } of cases) {
      const result = update(site)
      expect(result).not.toBe(site)
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
      expect(result).toStrictEqual({
        signUp: SignUpOffer.Enum.Closed,
        testAccounts: O.none(),
        pwnedPasswordCheck: originalCheck
      })
      expect(site.signUp).toBe(SignUpOffer.Enum.Open)
      expect(site.testAccounts).toBe(originalAccounts)
      expect(site.pwnedPasswordCheck).toBe(originalCheck)
    }
  }
})

it("reports median nanoseconds per update", () => {
  const retained: Array<Pick<SignInFeatures, "signUp" | "testAccounts" | "pwnedPasswordCheck">> = Array(256).fill(first)
  const measurements = A.map(cases, (variant) => ({ ...variant, samples: new Array<number>() }))
  const iterations = 100_000

  // Rotate the first case each round. Retain recent outputs so the allocation escapes the loop.
  for (let round = 0; round < 12; round++) {
    const offset = round % measurements.length
    for (const { update, samples } of [...measurements.slice(offset), ...measurements.slice(0, offset)]) {
      const start = performance.now()
      for (let i = 0; i < iterations; i++) {
        retained[i % retained.length] = update(i % 2 === 0 ? first : second)
      }
      const elapsed = performance.now() - start
      if (round >= 4) samples.push((elapsed * 1e6) / iterations)
      expect(A.every(retained, (row, i) => row.pwnedPasswordCheck === (i % 2 === 0))).toBe(true)
    }
  }

  process.stdout.write(`Node ${process.version}, V8 ${process.versions.v8}, ${iterations} updates/sample\n`)
  for (const { name, samples } of measurements) {
    const sorted = A.sort(samples, Order.Number)
    const median = (A.getUnsafe(sorted, 3) + A.getUnsafe(sorted, 4)) / 2
    process.stdout.write(
      `${name}: ${median.toFixed(1)} ns/op median (range ${Math.min(...samples).toFixed(1)}–${Math.max(...samples).toFixed(1)})\n`
    )
  }
})
