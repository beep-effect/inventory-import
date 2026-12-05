/** The same two field replacements, with and without the schema constructor. */
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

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

export const cases = [
  { name: "spread", update: spread },
  { name: "evolve", update: evolve },
  { name: "spread + make", update: (site: SignInFeatures) => SignInFeatures.make(spread(site)) },
  { name: "evolve + make", update: (site: SignInFeatures) => SignInFeatures.make(evolve(site)) }
]
