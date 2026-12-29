/**
 * Which line of the list of owners settles what a run found of a place, one condition at a time. Every folder, remote and
 * session here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import {
  ClientName,
  ClientOwner,
  ListedOwner,
  MineOwner,
  OwnerList,
  PrivateOwner
} from "@beep/agent-record-model/Owner"

import { makeHeldVerdicts, makePrivatePlaces } from "../src/HeldVerdicts.rules.ts"
import { LearntVerdict } from "../src/Learnt.schema.ts"
import type { PathOwners } from "../src/ThreadSigns.rules.ts"
import { Shown } from "../src/ThreadSigns.rules.ts"

const mine = MineOwner.make({})
const hidden = PrivateOwner.make({})
const acme = ClientOwner.make({ name: ClientName.make("acme") })

/** A list with the person's folders, and `x/own` as a remote of theirs. */
const listing = ({
  folders,
  others = []
}: {
  readonly folders: ReadonlyArray<string>
  readonly others?: ReadonlyArray<ListedOwner>
}): OwnerList =>
  OwnerList.make({ listed: [ListedOwner.make({ owner: mine, folders, remotes: ["git.example/x/own"] }), ...others] })

const site = "/w/box/site"
/** A place that was only gone, and nothing is known of it. */
const gone = LearntVerdict.make({
  paths: [site],
  ends: [],
  within: [],
  nameless: [],
  remotes: [],
  mine: [],
  others: [],
  owners: [],
  behind: [],
  unread: [],
  gone: O.some("/w")
})
/** The same where a repository of the person's stood. */
const cloned = Struct.assign(gone, { within: ["/w/box"], remotes: ["git@git.example:x/own.git"] })
/** A place that a run saw standing, and that was nobody's. */
const nobodys = Struct.assign(gone, { gone: O.none() })

const today: PathOwners = {
  owners: [mine],
  unread: [],
  once: [],
  behind: [],
  gone: O.none(),
  repositories: [],
  ends: [],
  within: [],
  nameless: [],
  remotes: [],
  isPlain: false,
  isInStanding: false
}

/** Whether a verdict still holds a session under a list. */
const isHeldBy =
  (list: OwnerList) =>
  (one: LearntVerdict): boolean =>
    makeHeldVerdicts({ list, resolved: list }).hold([one])(() => today)(site) !== today

/** Whether it holds under a list with these folders of the person's. */
const isHeld = (folders: ReadonlyArray<string>) => isHeldBy(listing({ folders }))

describe("a line around a place", () => {
  it("settles one that was only gone, where nothing is known or every remembered remote is the person's", () => {
    deepStrictEqual(A.map([gone, cloned], isHeld(["/w"])), [false, false])
  })

  it("settles nothing of a place that was seen standing", () => {
    deepStrictEqual(A.map([nobodys, nobodys], isHeld(["/w"])), [true, true])
  })

  it("settles nothing where another owner is known", () => {
    const found = [
      Struct.assign(gone, { owners: [hidden] }),
      Struct.assign(gone, { others: ["/w/box"] }),
      Struct.assign(cloned, { owners: [acme] })
    ]
    deepStrictEqual(A.map(found, isHeld(["/w"])), [true, true, true])
  })

  it("settles nothing where something was unread, wherever it lies", () => {
    const found = Struct.assign(gone, { unread: ["/v/shut"] })
    deepStrictEqual([isHeld(["/w"])(found), isHeld([site])(found)], [true, false])
  })

  it("settles nothing where a remembered repository has no remote, and one that lies elsewhere does not matter", () => {
    const found = [
      Struct.assign(cloned, { nameless: ["/w/box"] }),
      Struct.assign(cloned, { remotes: [], nameless: ["/w/box"] }),
      Struct.assign(cloned, { within: ["/w/box", "/v"], nameless: ["/v"] }),
      Struct.assign(gone, { within: ["/v"], nameless: ["/v"] })
    ]
    deepStrictEqual(A.map(found, isHeld(["/w"])), [true, true, false, false])
  })

  it("settles one whose session used a stranger's repository, where that one lies elsewhere", () => {
    const found = Struct.assign(gone, { within: ["/v"], remotes: ["git@git.example:y/other.git"] })
    deepStrictEqual(isHeld(["/w"])(found), false)
  })

  it("settles nothing where one of the remembered remotes is not only the person's", () => {
    const stranger = Struct.assign(cloned, { remotes: [...cloned.remotes, "git@git.example:y/other.git"] })
    // The source it was cloned from lies in the person's folder. What stood behind that one is not known.
    const local = Struct.assign(cloned, { remotes: ["/w/source"] })
    const shared = listing({
      folders: ["/w"],
      others: [ListedOwner.make({ owner: acme, remotes: ["git.example/x/*"] })]
    })
    deepStrictEqual([...A.map([stranger, local], isHeld(["/w"])), isHeldBy(shared)(cloned)], [true, true, true])
  })

  it("settles nothing that it held before", () => {
    deepStrictEqual(isHeld(["/w"])(Struct.assign(gone, { mine: ["/w"] })), true)
  })
})

describe("a line that names a place", () => {
  it("has to go as deep as the repository, the unread place and the other owner's line", () => {
    const found = [
      Struct.assign(nobodys, { within: ["/w", "/w/box"] }),
      Struct.assign(nobodys, { unread: ["/w/box/.git"] }),
      Struct.assign(nobodys, { others: ["/w", "/w/box"] }),
      Struct.assign(nobodys, { others: ["/w/bo*"] })
    ]
    const every = (held: boolean) => A.map(found, () => held)
    deepStrictEqual(A.map(found, isHeld(["/w"])), every(true))
    deepStrictEqual(A.map(found, isHeld(["/w/box"])), every(false))
  })

  it("names no folder whole where it only begins its name", () => {
    const found = Struct.assign(nobodys, { within: ["/w/box"] })
    deepStrictEqual([isHeld(["/w/bo*"])(found), isHeld(["/w/box"])(found)], [true, false])
  })

  it("is asked for of every place that a link led to, and one of them may have it already", () => {
    const led = Struct.assign(nobodys, { ends: ["/w/one", "/v/two"] })
    const named = Struct.assign(led, { mine: ["/w/one"] })
    const around = Struct.assign(led, { gone: O.some("/"), mine: ["/w"] })
    deepStrictEqual(
      [
        isHeld(["/w/one"])(led),
        isHeld(["/w/one", "/v/two"])(led),
        isHeld(["/w/one", "/v/two"])(named),
        isHeld(["/w", "/v/two"])(around)
      ],
      [true, false, false, true]
    )
  })
})

describe("what a run found of a place", () => {
  /** Whether it still counts for another path of the session. */
  const isCovered = ({
    one,
    at,
    look = {},
    list = listing({ folders: [] })
  }: {
    readonly one: LearntVerdict
    readonly at: string
    readonly look?: Partial<PathOwners>
    readonly list?: OwnerList
  }): boolean => {
    const found = { ...today, ...look }
    return makeHeldVerdicts({ list, resolved: list }).hold([one])(() => found)(at) !== found
  }
  const box = "/w/box"
  const judged = Struct.assign(nobodys, { within: [box] })

  it("counts in the whole repository, and nowhere around it", () => {
    deepStrictEqual(
      A.map([`${box}/other`, "/w/boxes", "/w"], (at) => isCovered({ one: judged, at })),
      [true, false, false]
    )
  })

  it("counts under the path itself, also where its link leads elsewhere now", () => {
    const one = Struct.assign(judged, { paths: ["/l"], ends: [site] })
    const look = { ends: ["/v/two"] }
    deepStrictEqual(
      [isCovered({ one, at: "/l", look }), isCovered({ one, at: "/l/a", look }), isCovered({ one, at: "/v/two" })],
      [true, true, false]
    )
  })

  it("does not count in a repository further inside, while that one stands", () => {
    const at = `${box}/inner/a`
    const within = [box, `${box}/inner`]
    deepStrictEqual(
      [
        isCovered({ one: judged, at, look: { within, isInStanding: true } }),
        isCovered({ one: judged, at, look: { within, isInStanding: false } }),
        isCovered({ one: judged, at, look: { within: [box], isInStanding: true } })
      ],
      [false, true, true]
    )
  })

  it("does not count where a line names a folder further inside, but does on the path that was judged", () => {
    const others = [ListedOwner.make({ owner: acme, folders: [`${box}/inner`, site] })]
    const list = listing({ folders: [], others })
    deepStrictEqual(
      A.map([`${box}/inner/a`, `${box}/a`, site], (at) => isCovered({ one: judged, at, list })),
      [false, true, true]
    )
  })
})

/** What is kept of the doubt on a path that a private session opened. */
const doubtOf = ({
  list,
  found,
  resolved = list
}: {
  readonly list: OwnerList
  readonly found: Partial<PathOwners>
  readonly resolved?: OwnerList
}): ReadonlyArray<string> =>
  A.map(
    makePrivatePlaces({ list, resolved }).doubted({
      shown: Struct.assign(Shown.sum([]), { opened: [site] }),
      look: () => ({ ...today, owners: [], gone: O.some({ around: "/w", isFolderGone: true }), ...found })
    }),
    ({ place, depth }) => `${place} ${depth}`
  )

describe("a doubt that a private session leaves", () => {
  it("asks for a line as deep as an ordinary session's does", () => {
    const list = listing({ folders: [] })
    const repository = { within: ["/w/box"], remotes: cloned.remotes }
    deepStrictEqual(
      [
        doubtOf({ list, found: {} }),
        doubtOf({ list, found: repository }),
        doubtOf({ list, found: { ...repository, nameless: ["/w/box"] } })
      ],
      [[`${site} 0`], [`${site} 0`], [`${site} 3`]]
    )
  })

  it("asks for one as deep as another owner's, by the links of that one too", () => {
    const others = [ListedOwner.make({ owner: hidden, folders: ["/w/box"] })]
    const list = listing({ folders: [] })
    const resolved = listing({ folders: [], others })
    deepStrictEqual(
      [doubtOf({ list: resolved, found: {} }), doubtOf({ list, resolved, found: {} })],
      [[`${site} 3`], [`${site} 3`]]
    )
  })

  it("leaves out a place that the list names already, where the path led to another one too", () => {
    const list = listing({ folders: ["/w/one"] })
    deepStrictEqual(doubtOf({ list, found: { ends: ["/w/one", "/v/two"] } }), ["/v/two 0"])
  })
})

describe("what a run keeps of a place", () => {
  it("tells the repositories without a remote", () => {
    const list = listing({ folders: [] })
    const found = { ...today, owners: [], within: ["/w", "/w/box"], nameless: ["/w/box"] }
    const kept = makeHeldVerdicts({ list, resolved: list }).after({
      before: [],
      thread: [],
      shown: { ran: [{ folder: site, lines: 1 }], opened: [], named: [] },
      today: () => found
    })
    deepStrictEqual(
      A.map(kept, ({ nameless }) => nameless),
      [["/w/box"]]
    )
  })

  it("holds what was found in its thread of the paths that it used itself", () => {
    const list = listing({ folders: [] })
    const kept = makeHeldVerdicts({ list, resolved: list }).after({
      before: [],
      thread: [nobodys, Struct.assign(nobodys, { paths: ["/w/unused"] })],
      shown: { ran: [], opened: [site], named: [] },
      today: () => today
    })
    deepStrictEqual(kept, [nobodys])
  })
})
