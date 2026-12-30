/**
 * The offline page has its own registry. It starts no session, model, analytics or upload service.
 * Retiring a page closes its candidate and invalidates every outstanding callback before redrawing.
 *
 * @packageDocumentation
 */

import { scheduleTask } from "@effect/atom-react/RegistryContext"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { changedKey } from "@inventory/access-web/Session/Session.data"
import type { Enrollment } from "@inventory/catalog-local/Draft"
import { Command, Draft } from "@inventory/catalog-local/Draft"
import type { Comparison } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import { comparedKeys } from "@inventory/catalog-web/Review/OfflineComparison.rules"

import { enrollmentRefusal, selected } from "./Access.rules.ts"
import { disable, resumeCleanup } from "./Cleanup.browser.ts"
import { comparisonPace } from "./Comparing.data.ts"
import { compareRound } from "./Comparing.rules.ts"
import { recheck } from "./Enrollment.browser.ts"
import { record, restore } from "./Files.browser.ts"
import { indexKey } from "./Index.data.ts"
import type { Operation, Owner } from "./Owner.browser.ts"
import { connect, operation } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { authorize } from "./Permission.browser.ts"
import { OfflineIndex } from "./values/OfflineIndex.value.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

export type View = Data.TaggedEnum<{
  readonly Opening: {}
  readonly Locked: { readonly problem: OfflineRefusal }
  readonly Workspace: {
    readonly access: Access
    readonly draft: O.Option<Draft>
    readonly busy: boolean
    readonly message: O.Option<string>
    readonly retry: O.Option<Operation>
  }
}>
/**
 * Constructors and guards for the mutually exclusive states of the offline page.
 *
 * @category constructors
 */
export const View = Data.taggedEnum<View>()

/**
 * The private page's entire visible state, including the value of a failed press while Retry is available.
 *
 * @category constants
 */
export const view = Atom.make<View>(View.Opening()).pipe(Atom.keepAlive)

/**
 * What this browser's copy of the inventory last answered for the draft on screen. None where the server offers no
 * inventory feed, and until a first answer.
 *
 * @category constants
 */
export const comparison = Atom.make<O.Option<Comparison>>(O.none()).pipe(Atom.keepAlive)

/**
 * A single local registry with none of the online application's mounted reads.
 *
 * @category constants
 */
export const localRegistry = AtomRegistry.make({ scheduleTask, defaultIdleTTL: 400 })
const show = (next: View) => localRegistry.set(view, next)
const workspace = () => O.filter(O.some(localRegistry.get(view)), View.$is("Workspace"))
const run = (program: Effect.Effect<void>) => {
  pageRuntime().runFork(program)
}

let live = O.none<Owner>()
let watching = O.none<Enrollment>()
// Never put an unsaved command in the locked view or persistent storage.
let waiting = O.none<{ readonly scope: string; readonly action: Operation }>()
let notified = O.none<number>()
let takeover = false
let generation = 0
let comparing = false
let comparedScope = O.none<string>()
let keyed = O.none<{ readonly id: string; readonly revision: number; readonly keys: ReadonlyArray<string> }>()
const retire = () => {
  generation++
  comparing = false
  watching = O.none()
  notified = O.none()
  takeover = false
  O.map(live, (owner) => owner.close())
  live = O.none()
}
// Stored costs and vendors leave the page with the access that showed them.
const forgetComparison = () => {
  comparedScope = O.none()
  keyed = O.none()
  localRegistry.set(comparison, O.none())
}
const remember = () => {
  O.map(workspace(), ({ access, retry }) => {
    waiting = O.map(retry, (action) => ({ scope: access.row.enrollment.scope, action }))
  })
}
const hide = (problem: OfflineRefusal) => {
  remember()
  if (
    problem.reason === "Removed" ||
    problem.reason === "Changed" ||
    problem.reason === "Cleanup" ||
    problem.reason === "Unprepared"
  )
    waiting = O.none()
  retire()
  forgetComparison()
  show(View.Locked({ problem }))
}
const changed = () => hide(OfflineRefusal.make({ reason: "Changed" }))
const fatal = () => hide(OfflineRefusal.make({ reason: "Storage" }))

interface Comparable {
  readonly owner: Owner
  readonly keys: ReadonlyArray<string>
}

/** The keys of one revision, worked out once: a long file takes a whole review to read. */
const keysOf = (draft: Draft): ReadonlyArray<string> => {
  const { revision, source } = draft
  const known = O.filter(keyed, (last) => last.id === source.id && last.revision === revision)
  if (O.isSome(known)) return known.value.keys
  const keys = comparedKeys(Draft.inputs(draft))
  keyed = O.some({ id: source.id, revision, keys })
  return keys
}

/** The review on screen and whom to ask about it. None during a round, and where the server offers no feed. */
const comparable = (): O.Option<Comparable> => {
  if (comparing) return O.none()
  const held = workspace()
  if (O.isNone(held) || O.isNone(live) || !held.value.access.feed) return O.none()
  const owner = live.value
  return held.value.draft.pipe(
    O.filter((draft) => draft.reviewing),
    O.map((draft) => ({ owner, keys: keysOf(draft) }))
  )
}

// One round at a time, beside the page's own work. Its answer may belong to an older draft, so the keys are looked at
// once more when it ends.
const compare = ({ keys, owner }: Comparable): void => {
  comparing = true
  const token = generation
  run(
    compareRound({ keys, last: localRegistry.get(comparison), ask: owner.compare }).pipe(
      Effect.map((next) => {
        if (token !== generation) return
        comparing = false
        localRegistry.set(comparison, next)
        comparable().pipe(
          O.filter((now) => !Eq.equals(now.keys, keys)),
          O.map(compare)
        )
      })
    )
  )
}

/** Ask at once about a SKU the last answer does not cover. */
const compareNew = () => {
  const asked = O.map(localRegistry.get(comparison), (last) => last.asked)
  comparable().pipe(
    O.filter(({ keys }) => O.isNone(asked) || !A.every(keys, (key) => HashSet.has(asked.value, key))),
    O.map(compare)
  )
}

/** The worker does not say when its copy changed, so ask again while someone can see the review. */
const compareAgain = (page: Window) => {
  if (page.document.visibilityState === "visible") O.map(comparable(), compare)
}

const publish = (input: {
  readonly access: Access
  readonly draft: O.Option<Draft>
  readonly message: O.Option<string>
}) => {
  show(View.Workspace({ ...input, busy: false, retry: O.none() }))
  refresh()
  compareNew()
}

/**
 * Keep a validation refusal beside the file picker without opening any file.
 *
 * @category programs
 */
export const say = (message: string) => {
  O.map(workspace(), (state) => show(View.Workspace({ ...state, message: O.some(message) })))
}

const read = (input: {
  readonly owner: Owner
  readonly access: Access
  readonly file: O.Option<File>
  readonly retry: O.Option<Operation>
}) => {
  const token = generation
  const { access } = input
  const progress = (rows: number) => {
    if (token === generation) say("Reading rows on this device · " + rows)
  }
  return restore({ ...input, progress }).pipe(
    Effect.match({
      onFailure: (error) => {
        if (token !== generation) return
        if ("problem" in error) {
          publish({ access, draft: O.none(), message: O.some(error.problem + " " + error.todo) })
        } else hide(error)
      },
      onSuccess: (draft) => {
        if (token !== generation) return
        // A reconnect may have interrupted a press or followed a quota refusal. Never repeat it.
        // A fresh durable revision wins, including a press that committed before its reply was lost.
        const retry = O.filter(
          input.retry,
          ({ command }) =>
            !Command.guards.Read(command) &&
            !Command.guards.Stage(command) &&
            O.exists(draft, (saved) => saved.source.id === command.id && saved.revision === command.revision)
        )
        waiting = O.none()
        const message = O.map(retry, () => "Not saved. Your last change is still in this tab.")
        show(View.Workspace({ access, draft, message, busy: false, retry }))
        refresh()
        compareNew()
      }
    })
  )
}

// Re-read through the owner after takeover or a later revision. A notification alone cannot put a row on screen.
const refresh = (): void => {
  const held = workspace()
  if (O.isNone(held) || held.value.busy || O.isSome(held.value.retry) || O.isNone(live)) return
  const { draft, access } = held.value
  const newer = O.exists(notified, (revision) => !O.exists(draft, (own) => own.revision >= revision))
  notified = O.none()
  if (!takeover && !newer) return
  takeover = false
  show(View.Workspace({ ...held.value, busy: true }))
  run(read({ owner: live.value, access, file: O.none(), retry: O.none() }))
}

const notice = (revision: number) => {
  if (!O.exists(notified, (seen) => seen >= revision)) notified = O.some(revision)
  refresh()
}

/**
 * On a connected launch, verify the session before showing a previously eligible draft. A sticky lock
 * still needs an explicit check. A disconnected launch never tries the network.
 *
 * @category programs
 */
export const openWorkspace = (mode: "Local" | "OnlineEntry" | "Recheck") => {
  if (mode === "Recheck") remember()
  // Reopen last save is the explicit discard action on an unlocked workspace.
  if (mode === "Local" && O.isSome(workspace())) waiting = O.none()
  retire()
  show(View.Opening())
  const token = generation
  const denied = (problem: OfflineRefusal) => {
    if (generation === token) hide(problem)
  }
  const opening = Effect.gen(function* () {
    const local = resumeCleanup(O.none()).pipe(Effect.andThen(authorize({ expected: O.none(), write: false })))
    const access = yield* mode === "Recheck"
      ? recheck
      : mode === "OnlineEntry"
        ? local.pipe(Effect.andThen(recheck))
        : local
    if (token !== generation) return
    watching = O.some(access.row.enrollment)
    // The last answer outlives a reconnect of the same membership, and nothing else.
    const { scope } = access.row.enrollment
    if (!access.feed || !O.contains(comparedScope, scope)) forgetComparison()
    comparedScope = O.some(scope)
    const owner = yield* connect({
      enrollment: access.row.enrollment,
      feed: access.feed,
      denied,
      takeover: () => {
        if (token !== generation) return
        takeover = true
        refresh()
      },
      changed: (draft) => {
        if (token !== generation || O.isNone(draft)) return
        notice(draft.value.revision)
      }
    })
    if (token !== generation) return owner.close()
    live = O.some(owner)
    const retry = waiting.pipe(
      O.filter((prior) => prior.scope === access.row.enrollment.scope),
      O.map((prior) => prior.action)
    )
    yield* read({ owner, access, file: O.none(), retry })
  })
  run(
    opening.pipe(
      Effect.catch((error) => Effect.sync(() => denied(error))),
      Effect.catchCause(() =>
        Effect.sync(() => {
          if (generation === token) fatal()
        })
      )
    )
  )
}

/**
 * Keep the file and start the same CSV reader used online.
 *
 * @category programs
 */
export const chooseFile = (file: File) => {
  const held = workspace()
  if (O.isNone(held) || O.isNone(live) || held.value.busy || !held.value.access.editable || O.isSome(held.value.draft))
    return
  show(View.Workspace({ ...held.value, busy: true, message: O.none() }))
  run(read({ owner: live.value, access: held.value.access, file: O.some(file), retry: O.none() }))
}

/**
 * A refusal keeps the editor mounted. Retry keeps its id and revision and cannot duplicate a committed press.
 *
 * @category programs
 */
export const send = (action: Operation) => {
  const held = workspace()
  if (O.isNone(held) || O.isNone(live) || held.value.busy || !held.value.access.editable) return
  const { access, draft } = held.value
  if (O.isNone(draft)) return
  const owner = live.value
  const token = generation
  show(View.Workspace({ ...held.value, busy: true, message: O.none(), retry: O.some(action) }))
  const accept = Effect.fnUntraced(function* ({
    saved,
    message
  }: {
    readonly saved: O.Option<Draft>
    readonly message: O.Option<string>
  }): Effect.fn.Return<void, OfflineRefusal> {
    if (O.isNone(saved)) return yield* OfflineRefusal.make({ reason: "Storage" })
    yield* record({ expected: access.row.enrollment, draft: saved.value })
    if (generation === token) publish({ access, draft: saved, message })
  })
  const recover = Effect.fnUntraced(function* (failure: OfflineRefusal): Effect.fn.Return<void, OfflineRefusal> {
    if (failure.reason !== "Save" && failure.reason !== "Busy") return yield* failure
    const durable = yield* owner.send(operation(Command.cases.Read.make({})))
    if (token !== generation) return
    if (O.exists(durable, (saved) => saved.revision === draft.value.revision)) {
      show(
        View.Workspace({
          access,
          draft,
          busy: false,
          message: failure.pipe(OfflineRefusal.explain, O.some),
          retry: O.some(action)
        })
      )
      return
    }
    yield* accept({ saved: durable, message: O.some("Reopened the latest save on this device.") })
  })
  const save = Effect.gen(function* () {
    const result = yield* owner.send(action).pipe(Effect.result)
    if (token !== generation) return
    if (Result.isFailure(result)) return yield* recover(result.failure)
    yield* accept({ saved: result.success, message: O.none() })
  })
  run(
    save.pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          if (generation === token) hide(error)
        })
      )
    )
  )
}

/**
 * Revoke the displayed grant only after the operator has accepted the warning.
 *
 * @category programs
 */
export const forgetWorkspace = () => {
  const held = workspace()
  if (O.isNone(held)) return
  const { enrollment } = held.value.access.row
  retire()
  forgetComparison()
  show(View.Opening())
  const token = generation
  run(
    disable(enrollment).pipe(
      Effect.match({
        onFailure: (problem) => {
          if (generation === token) hide(problem)
        },
        onSuccess: () => {
          if (generation === token) hide(OfflineRefusal.make({ reason: "Unprepared" }))
        }
      })
    )
  )
}

/**
 * Retry a locked page under the same connection policy as a fresh navigation.
 *
 * @category programs
 */
export const enterWorkspace = (page: Window) => openWorkspace(page.navigator.onLine ? "OnlineEntry" : "Local")

const observeIndex = (value: O.Option<string>) => {
  const latest = O.flatMap(value, OfflineIndex.Text.decodeOption)
  const same = O.flatMap(latest, selected)
  if (O.isNone(watching)) {
    waiting = O.filter(waiting, (pending) =>
      O.exists(same, (row) => !row.clearing && row.enrollment.scope === pending.scope)
    )
    return
  }
  const problem = enrollmentRefusal({ saved: same, expected: watching.value })
  if (O.isSome(problem)) return hide(problem.value)
  same.pipe(
    O.flatMap((row) => row.revision),
    O.map(notice)
  )
}

/**
 * Recheck on wake, deadline and every change of the browser's signed-in identity.
 *
 * @category programs
 */
export const startPage = (page: Window) => {
  const inspect = (force: boolean) => {
    const held = workspace()
    if (O.isNone(held)) return
    const token = generation
    const { access } = held.value
    run(
      Effect.gen(function* () {
        const now = yield* DateTime.now
        if (
          !force &&
          DateTime.isLessThan(now, access.deadline) &&
          !DateTime.isLessThan(now, access.row.observed) &&
          DateTime.isLessThan(now, DateTime.addDuration(access.row.observed, "30 seconds"))
        )
          return
        const result = yield* authorize({ expected: O.some(access.row.enrollment), write: false }).pipe(Effect.result)
        if (token !== generation) return
        if (Result.isFailure(result)) return hide(result.failure)
        O.map(workspace(), (state) => show(View.Workspace({ ...state, access: result.success })))
      })
    )
  }
  page.addEventListener("storage", (event) => {
    if (event.key === changedKey || P.isNull(event.key)) return changed()
    if (event.key !== indexKey) return
    observeIndex(O.fromNullOr(event.newValue))
  })
  page.addEventListener("beforeunload", (event) => {
    if (O.isSome(waiting) || O.exists(workspace(), (state) => state.busy || O.isSome(state.retry)))
      event.preventDefault()
  })
  page.addEventListener("pagehide", () => {
    retire()
    forgetComparison()
    show(View.Opening())
  })
  const enter = () => enterWorkspace(page)
  page.addEventListener("pageshow", (event) => {
    if (event.persisted) enter()
  })
  page.addEventListener("online", () => {
    if (O.isSome(workspace())) openWorkspace("Recheck")
  })
  page.document.addEventListener("visibilitychange", () => {
    inspect(true)
    compareAgain(page)
  })
  page.addEventListener("focus", () => inspect(true))
  page.setInterval(() => inspect(false), 500)
  page.setInterval(() => compareAgain(page), comparisonPace)
  enter()
}
