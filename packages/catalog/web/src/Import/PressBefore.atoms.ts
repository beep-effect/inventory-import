/**
 * A press on Import whose page was loaded again before it was answered: it is kept in the tab, and the page loaded
 * after it asks the server what became of it, for ten minutes at a time, beside the reads of the import, which wait while
 * an import is written.
 * The one thing not to break: the press is asked about and never sent again.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"
import { tabStorage } from "@beep/browser/Storage"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { apiNow, apiRuntime } from "@inventory/client/Api.runtime"
import { member } from "@inventory/client/Member.atoms"

import { call } from "../Catalog.runtime.ts"
import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { importViewOf } from "./ImportView.atoms.ts"
import {
  askedAgainIn,
  askingAfter,
  firstFoundOf,
  foundAsAskingBegins,
  foundAsAskingEnds,
  isLate,
  isReadFor,
  isStillAsked,
  pressFoundOf,
  pressKey
} from "./PressBefore.rules.ts"
import { readAgainByItself } from "./ReadAgain.rules.ts"
import { KeptPress } from "./values/KeptPress.value.ts"
import { PressFound } from "./values/PressFound.value.ts"

/** Where the member signed in now keeps the press: none while nobody is known to be signed in. */
const pressKeyOf = perKey((id: ImportId) =>
  Atom.readable((get) => O.map(get(member), (who) => pressKey({ actor: MemberRef.of(who), id })))
)

/**
 * Whether there is nothing to say of a press before this page: this page pressed itself, or that press is settled. Each
 * state here is held by the key the press is kept under, so one member's press is never settled for another.
 */
const pressOverOf = perKey((_key: string) => Atom.make(false).pipe(Atom.keepAlive))

/** The press the tab kept from before this page, and when this page read it: once, as it is loaded. */
const pressKeptOf = perKey((key: string) =>
  Atom.readable((get) =>
    tabStorage.read(key).pipe(
      O.flatMap(KeptPress.FromJson.decodeOption),
      O.map(({ commandId, at }) => ({ commandId, at, loaded: apiNow(get.registry) }))
    )
  ).pipe(Atom.keepAlive)
)

/** What was found of the kept press: what its age says until the server's answers say more. */
const foundOf = perKey((key: string) =>
  Atom.writable<O.Option<PressFound>, O.Option<PressFound>>(
    (get) => O.map(get(pressKeptOf(key)), firstFoundOf),
    (ctx, found) => ctx.setSelf(found)
  ).pipe(Atom.keepAlive)
)

/** The server's last answer about the press that the import was read again for. */
const readForOf = perKey((_key: string) => Atom.make(O.none<PressStanding>()).pipe(Atom.keepAlive))

type PressKept = { readonly commandId: ConfirmId; readonly at: DateTime.Utc; readonly loaded: DateTime.Utc }

/** The key a press is kept under, on the page that asks. */
type PressAt = { readonly registry: AtomRegistry.AtomRegistry; readonly key: string }

type PressOn = PressAt & { readonly id: ImportId }

/** Lets go of what the tab kept, and says nothing more of a press before this page. */
const settled = ({ registry, key }: PressAt): void => {
  registry.set(pressOverOf(key), true)
  tabStorage.remove(key)
}

/**
 * Kept as a press leaves, so that a page loaded again before its answer can ask what became of it. Answers the key it
 * is kept under, for the member signed in as it leaves: whoever is signed in when the answer comes, that press is the
 * one let go of.
 *
 * @category programs
 */
export const keepPress = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly commandId: ConfirmId
}): O.Option<string> => {
  const { registry, id, commandId } = input
  const key = registry.get(pressKeyOf(id))
  const text = KeptPress.FromJson.encodeOption(KeptPress.make({ commandId, at: apiNow(registry) }))
  O.map(key, (key) => registry.set(pressOverOf(key), true))
  O.map(O.all({ key, text }), ({ key, text }) => tabStorage.write(key, text))
  return key
}

/**
 * Let go of once the server answered the press, whatever it answered.
 *
 * @category programs
 */
export const pressAnswered = (press: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly key: O.Option<string>
}): void => {
  O.map(press.key, (key) => settled({ registry: press.registry, key }))
}

/** Found, and nothing more to come by itself: said on this page, and not again on the next. */
const saidOnce = PressFound.pick(["Lost", "Unknown"]).is

/** The import as last read, where that read answered, none is out, and the import is open. */
const readOpen = (read: Atom.Type<ReturnType<typeof importViewOf>>): boolean =>
  AsyncResult.isSuccess(read) && !read.waiting && ImportStatus.is.Open(read.value.status)

/** Reads the import again for what the server says of the press now. */
const readFor = (input: PressOn & { readonly standing: PressStanding }): void => {
  const { registry, id, key, standing } = input
  registry.set(readForOf(key), O.some(standing))
  importViewOf(id).askAgain(registry, O.none())
}

/**
 * What the server says of the press: none where the question is worth asking again, one it left unanswered for half a
 * minute too, and a failure where it is not.
 */
const standingOf = ({ id, commandId }: PressOn & PressKept) =>
  call((api) => api.imports.press({ params: { id, commandId } })).pipe(
    Effect.asSome,
    Effect.timeoutOrElse({ duration: "30 seconds", orElse: () => Effect.succeedNone }),
    Effect.catchIf(readAgainByItself, () => Effect.succeedNone)
  )

/** Asks once, says what was found, and answers how long to wait before asking again. Fails where asking again is no use. */
const askedOnce = Effect.fnUntraced(function* (
  input: PressOn & PressKept
): Effect.fn.Return<Duration.Duration, Effect.Error<ReturnType<typeof standingOf>>> {
  const { registry, id, key, loaded } = input
  const asked = yield* DateTime.now
  const standing = yield* standingOf(input)
  const late = isLate({ loaded, asked })
  const read = registry.get(importViewOf(id))
  const open = readOpen(read)
  const since = O.exists(O.all([standing, registry.get(readForOf(key))]), ([now, last]) => now === last)
  const found = O.map(registry.get(foundOf(key)), (before) => pressFoundOf({ before, standing, late, open, since }))
  registry.set(foundOf(key), found)
  if (O.exists(found, saidOnce)) tabStorage.remove(key)
  const unread = O.filter(standing, (standing) => isReadFor({ standing, late, open, since }))
  O.map(unread, (standing) => readFor({ registry, id, key, standing }))
  return askedAgainIn({ standing, late, failed: AsyncResult.isFailure(read), found })
})

/** Asks once, waits until the press is to be asked about again, and answers how the asking stands then. */
const askedThenWaited = Effect.fnUntraced(function* (
  input: PressOn & PressKept & { readonly began: DateTime.Utc }
): Effect.fn.Return<Parameters<typeof isStillAsked>[0], Effect.Error<ReturnType<typeof askedOnce>>> {
  const asked = yield* DateTime.now
  const wait = yield* askedOnce(input)
  yield* Effect.sleep(wait)
  const now = yield* DateTime.now
  return askingAfter({ began: input.began, due: DateTime.addDuration(asked, wait), now })
})

/** Asks until this asking is over, and then says no more than is known without another answer. */
const askedInTime = Effect.fnUntraced(function* (
  press: PressOn & PressKept
): Effect.fn.Return<void, Effect.Error<ReturnType<typeof askedOnce>>> {
  const { registry, id, key } = press
  registry.set(foundOf(key), O.map(registry.get(foundOf(key)), foundAsAskingBegins))
  const started = yield* Effect.flatMap(DateTime.now, Ref.make)
  yield* Ref.get(started).pipe(
    Effect.flatMap((began) => askedThenWaited({ ...press, began })),
    Effect.tap(({ began }) => Ref.set(started, began)),
    Effect.repeat({ while: isStillAsked })
  )
  const open = readOpen(registry.get(importViewOf(id)))
  const found = O.map(registry.get(foundOf(key)), (before) => foundAsAskingEnds({ before, open }))
  registry.set(foundOf(key), found)
  if (O.exists(found, saidOnce)) tabStorage.remove(key)
})

/**
 * The server will not answer about the press: a removed import has none, and after any other failure this page says
 * nothing more, and the next one loaded asks again.
 */
const unanswerable =
  (press: PressAt) =>
  (error: unknown): Effect.Effect<void> =>
    Effect.sync(() => (ImportNotFound.is(error) ? settled(press) : press.registry.set(pressOverOf(press.key), true)))

const askedOf = perKey((id: ImportId) =>
  apiRuntime.atom((get) => {
    const { registry } = get
    const asking = get(pressKeyOf(id)).pipe(
      O.filter((key) => !get(pressOverOf(key))),
      O.flatMap((key) => O.map(get(pressKeptOf(key)), (kept) => ({ registry, id, key, ...kept })))
    )
    return O.match(asking, {
      onNone: () => Effect.void,
      onSome: (press) => askedInTime(press).pipe(Effect.catch(unanswerable(press)))
    })
  })
)

/**
 * Mounted by the page while the address names an import: a press made before the page was loaded again is asked about
 * until the import is read closed, the person presses again or ten minutes of asking are over: ten from each time the
 * person comes to the import, and from each time the computer wakes. The line then says no more than is known, and an
 * import read closed after that still ends it.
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
        const asked = registry.get(pressKeyOf(id)).pipe(O.filter((key) => !registry.get(pressOverOf(key))))
        const over = O.filter(
          asked,
          (key) => closed || (O.exists(registry.get(readForOf(key)), PressStanding.is.Recorded) && readOpen(read))
        )
        O.map(over, (key) => settled({ registry, key }))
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
    get(pressKeyOf(id)).pipe(
      O.filter((key) => !get(pressOverOf(key))),
      O.flatMap((key) => get(foundOf(key)))
    )
  )
)
