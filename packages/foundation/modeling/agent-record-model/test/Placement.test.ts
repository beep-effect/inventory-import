/**
 * Whose a thread is by where its lines ran and what it opened. Every client here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { ClientName } from "@beep/agent-record-model/Owner"
import { OwnerSigns, Placement } from "@beep/agent-record-model/Placement"

type Ran = Partial<Omit<OwnerSigns["ran"], "brand">>

const ranIn = (ran: Ran): OwnerSigns => OwnerSigns.make({ ran })
/** The rule that places a thread of these sessions, the first of which is the source of the others. */
const ruleOf = (sessions: A.NonEmptyReadonlyArray<Ran>) =>
  Placement.decide([OwnerSigns.ofThread(A.map(sessions, ranIn))]).rule

describe("a thread that ran in several folders", () => {
  it("is the person's only when more of it ran in their folders than in nobody's", () => {
    deepStrictEqual(
      [
        ruleOf([{ mine: 3, elsewhere: 2 }]),
        ruleOf([{ mine: 2, elsewhere: 2 }]),
        ruleOf([{ mine: 1, elsewhere: 2 }]),
        ruleOf([{}])
      ],
      ["OwnFolder", "NoOwner", "NoOwner", "NoOwner"]
    )
  })

  it("is private by one line in a folder listed private, however many ran at home", () => {
    deepStrictEqual(ruleOf([{ mine: 99, listedPrivate: 1 }]), "ListedPrivate")
  })

  it("is private by one such line of any of its sessions, also where a longer one has none", () => {
    deepStrictEqual(
      [ruleOf([{ mine: 2, listedPrivate: 1 }, { mine: 9 }]), ruleOf([{ mine: 9 }, { mine: 2, listedPrivate: 1 }])],
      ["ListedPrivate", "ListedPrivate"]
    )
  })

  it("is judged by its longest session where none ran in a folder listed private", () => {
    deepStrictEqual(
      [ruleOf([{ elsewhere: 2 }, { elsewhere: 2, mine: 3 }]), ruleOf([{ mine: 2 }, { mine: 2, elsewhere: 3 }])],
      ["OwnFolder", "NoOwner"]
    )
  })

  it("is nobody's where two of its sessions are as long and one ran in nobody's folder, in either order", () => {
    deepStrictEqual(
      [ruleOf([{ mine: 2 }, { elsewhere: 2 }]), ruleOf([{ elsewhere: 2 }, { mine: 2 }])],
      ["NoOwner", "NoOwner"]
    )
  })
})

describe("a thread that opened a file in a place listed private", () => {
  const reader = (signs: Parameters<typeof OwnerSigns.make>[0]): OwnerSigns =>
    OwnerSigns.make({ hasOpenedPrivate: true, ...signs })
  const home = OwnerSigns.make({ ran: { mine: 9 } })
  const placed = (sessions: A.NonEmptyReadonlyArray<OwnerSigns>) => {
    const { owner, rule } = Placement.decide([OwnerSigns.ofThread(sessions)])
    return [owner.kind, rule]
  }

  it("is private by one such file of any of its sessions, however many lines ran at home", () => {
    const opener = reader({ ran: { mine: 9 } })
    deepStrictEqual(
      [placed([home]), placed([opener]), placed([home, opener]), placed([opener, home])],
      [["Mine", "OwnFolder"], ...A.replicate(["Private", "OpenedPrivate"], 3)]
    )
  })

  it("is private by one such file of a thread further up its line", () => {
    deepStrictEqual(Placement.decide([home, reader({ ran: { mine: 1 } })]).rule, "OpenedPrivate")
  })

  it("keeps the rule that places it where it would not be the person's own", () => {
    const acme = ClientName.make("acme")
    deepStrictEqual(
      [
        placed([reader({ ran: { mine: 9 }, clients: [acme] })]),
        placed([reader({ ran: { mine: 9 }, doubts: ["ClientHidden"] })]),
        placed([reader({ ran: { mine: 9, listedPrivate: 1 } })]),
        placed([reader({ ran: { elsewhere: 1 } })])
      ],
      [
        ["Client", "ClientFiles"],
        ["Private", "ClientHidden"],
        ["Private", "ListedPrivate"],
        ["Private", "NoOwner"]
      ]
    )
  })
})
