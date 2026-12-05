/** The same two field replacements, with and without the schema constructor. */
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import { create, type Draft } from "mutative"

import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"

const spread = (site: SignInFeatures) => ({
  ...site,
  signUp: SignUpOffer.Enum.Closed,
  testAccounts: O.none<TestAccountsOffer>()
})

const transforms = {
  signUp: () => SignUpOffer.Enum.Closed,
  testAccounts: () => O.none<TestAccountsOffer>()
}
const evolve = (site: SignInFeatures) => Struct.evolve(site, transforms)

const closeSignUp = (draft: Draft<SignInFeatures>) => {
  draft.signUp = SignUpOffer.Enum.Closed
  draft.testAccounts = O.none<never>()
}
const mutative = (site: SignInFeatures) => create(site, closeSignUp)

export const cases = [
  { name: "spread", update: spread },
  { name: "evolve", update: evolve },
  { name: "mutative", update: mutative },
  { name: "spread + make", update: (site: SignInFeatures) => SignInFeatures.make(spread(site)) },
  { name: "evolve + make", update: (site: SignInFeatures) => SignInFeatures.make(evolve(site)) },
  { name: "mutative + make", update: (site: SignInFeatures) => SignInFeatures.make(mutative(site)) }
]
