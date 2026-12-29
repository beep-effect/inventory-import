/**
 * A press on Import whose page was loaded again before it was answered: its id is kept in the tab, and the page loaded
 * after it asks the server what became of it, beside the reads of the import, which wait while an import is written.
 * The one thing not to break: the press is asked about and never sent again.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"
import { tabStorage } from "@beep/browser/Storage"

import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { member } from "@inventory/client/Member.atoms"

import { call } from "../Catalog.runtime.ts"
import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { importViewOf } from "./ImportView.atoms.ts"
import { pressFoundOf, pressKey } from "./PressBefore.rules.ts"
import { PressFound } from "./values/PressFound.value.ts"

/** How often the press is asked about while its request may still be on its way. */
const askedEvery = Duration.seconds(2)

/** How often after that. */
const askedLaterEvery = Duration.seconds(30)

/**
 * How long after the page was loaded the request of the page before may still arrive: a browser keeps a request that
 * outlives its page for about half a minute.
 */
const mayArriveFor = Duration.seconds(35)

/** Where the member signed in now keeps the press: none while nobody is known to be signed in. */
const pressKeyOf = perKey((id: ImportId) =>
  Atom.readable((get) => O.map(get(member), (who) => pressKey({ actor: MemberRef.of(who), id })))
)

/**
 * Whether there is nothing to say of a press before this page: this page pressed itself, or that press is settled.
 */
const pressOverOf = perKey((_id: ImportId) => Atom.make(false).pipe(Atom.keepAlive))

/** The press the tab kept from before this page, read once for each member. */
const pressKeptOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.flatMap(get(pressKeyOf(id)), (key) => O.flatMap(tabStorage.read(key), ConfirmId.decodeOption))
  ).pipe(Atom.keepAlive)
)

const foundOf = perKey((_id: ImportId) => Atom.make<PressFound>(PressFound.Enum.Checking).pipe(Atom.keepAlive))

type PressOn = { readonly registry: AtomRegistry.AtomRegistry; readonly id: ImportId }

/** Lets go of what the tab kept, and says nothing more of a press before this page. */
const settled = ({ registry, id }: PressOn): void => {
  registry.set(pressOverOf(id), true)
  O.map(registry.get(pressKeyOf(id)), tabStorage.remove)
}

/**
 * Kept as a press leaves, so that a page loaded again before its answer can ask what became of it.
 *
 * @category programs
 */
export const keepPress = (input: PressOn & { readonly commandId: ConfirmId }): void => {
  const { registry, id, commandId } = input
  registry.set(pressOverOf(id), true)
  O.map(registry.get(pressKeyOf(id)), (key) => tabStorage.write(key, commandId))
}

/**
 * Let go of once the server answered the press, whatever it answered.
 *
 * @category programs
 */
export const pressAnswered: (press: PressOn) => void = settled

/** Asks once, says what was found, and answers how long to wait before asking again. */
const askedOnce = Effect.fnUntraced(function* (
  input: PressOn & { readonly commandId: ConfirmId; readonly since: number }
): Effect.fn.Return<Duration.Duration> {
  const { registry, id, commandId, since } = input
  const now = yield* Clock.currentTimeMillis
  const late = Duration.isGreaterThanOrEqualTo(Duration.millis(now - since), mayArriveFor)
  const standing = yield* call((api) => api.imports.press({ params: { id, commandId } })).pipe(Effect.option)
  const viewed = importViewOf(id).peek(registry)
  const open = O.exists(viewed, (view) => ImportStatus.is.Open(view.status))
  registry.update(foundOf(id), (before) => pressFoundOf({ before, standing, late, open }))
  // The import on screen was read before the press reached it.
  const arrived = O.exists(standing, (now) => !PressStanding.is.NotReceived(now))
  if (arrived && open && !registry.get(importViewOf(id)).waiting) importViewOf(id).askAgain(registry, O.none())
  // Recorded, and the import open: it was opened again since, and there is nothing left to say of the press.
  if (open && O.exists(standing, PressStanding.is.Recorded)) settled({ registry, id })
  return late ? askedLaterEvery : askedEvery
})

const askedOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) => {
    const kept = get(pressOverOf(id)) ? O.none<ConfirmId>() : get(pressKeptOf(id))
    if (O.isNone(kept)) return Effect.void
    const registry = get.registry
    return Clock.currentTimeMillis.pipe(
      Effect.flatMap((since) =>
        askedOnce({ registry, id, commandId: kept.value, since }).pipe(Effect.flatMap(Effect.sleep), Effect.forever)
      )
    )
  })
)

/**
 * Mounted by the page while the address names an import: a press made before the page was loaded again is asked about
 * until the import is read closed or the person presses again.
 *
 * @category constructors
 */
export const followPressOf = perKey((id: ImportId) =>
  Atom.readable((get): void => {
    const registry = get.registry
    get.mount(askedOf(id))
    get.subscribe(
      importViewOf(id),
      (read) => {
        const closed = read.pipe(
          AsyncResult.value,
          O.exists((view) => !ImportStatus.is.Open(view.status))
        )
        if (closed && !registry.get(pressOverOf(id))) settled({ registry, id })
      },
      { immediate: true }
    )
  })
)

/**
 * What was found of the press made before this page was loaded: none where there was none, and once it is settled.
 *
 * @category getters
 */
export const pressBeforeOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<PressFound> =>
    get(pressOverOf(id)) ? O.none() : O.map(get(pressKeptOf(id)), () => get(foundOf(id)))
  )
)
