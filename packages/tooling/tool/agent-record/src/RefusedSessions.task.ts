/**
 * Read a store's list of erased sessions from 1Password, and keep this machine's copy of it. A list that is set up and
 * cannot be read stops the work that needs it, so an erased session never comes back because 1Password was away.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { storeName } from "./KeptEvidence.task.ts"
import { readReference } from "./OnePassword.task.ts"
import { savePrivateFile } from "./PrivateFile.task.ts"
import { withKnown } from "./RefusedSessions.rules.ts"
import type { SecretReference } from "./RefusedSessions.schema.ts"
import { RefusedCopy, RefusedSessions } from "./RefusedSessions.schema.ts"

const stop = (reason: string) => RefusalsStopped.make({ reason })

type Failure = Config.ConfigError | PlatformError.PlatformError | RefusalsStopped

/** The file with this machine's copy of one store's list. An address with no host has no file of its own. */
const copyFile = Effect.fn("agents.refusedCopyFile")(function* (
  url: string
): Effect.fn.Return<string, Config.ConfigError | RefusalsStopped, Path.Path> {
  const path = yield* Path.Path
  if (!URL.canParse(url) || Str.isEmpty(new URL(url).host))
    return yield* stop(
      `The Worker's address "${url}" is not one that starts with https://. Correct it in the enrollment.`
    )
  const home = yield* Config.String("HOME")
  return path.join(home, ".config", "agent-record", "refused", `${storeName(url)}.json`)
})

/**
 * This machine's copy of a store's list, or nothing when no list is set up here for that store.
 *
 * **Details**
 *
 * A copy that is there and cannot be read stops, since reading it as "none" would let every erased session back in.
 *
 * @category programs
 */
export const heldRefusals = Effect.fn("agents.heldRefusals")(function* (
  url: string
): Effect.fn.Return<O.Option<RefusedCopy>, Failure, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const file = yield* copyFile(url)
  const text = yield* fs.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
  )
  return yield* pipe(
    text,
    O.map(RefusedCopy.FromJson.decodeEffect),
    Effect.transposeOption,
    Effect.mapError(() =>
      stop(`The copy of the list of erased sessions at ${file} cannot be read. Set it up again with --reference.`)
    )
  )
})

/** The list as 1Password has it now. The text never reaches a message. */
const readList = Effect.fn("agents.readRefusedList")(function* (
  reference: SecretReference
): Effect.fn.Return<RefusedSessions, RefusalsStopped, ChildProcessSpawner.ChildProcessSpawner> {
  const unread = stop("The list of erased sessions could not be read from 1Password.")
  const text = yield* readReference({ reference, latest: true }).pipe(Effect.mapError(() => unread))
  return yield* O.match(text, {
    onNone: () => Effect.fail(unread),
    onSome: (json) =>
      RefusedSessions.FromJson.decodeEffect(json).pipe(
        Effect.mapError(() =>
          stop(
            "The 1Password field does not hold a list of erased sessions, or an entry in it is wrong. A sessionId has no path and no file ending."
          )
        )
      )
  })
})

/**
 * Read a store's list from the place given, and keep it with everything this machine already knew.
 *
 * **Details**
 *
 * A copy that cannot be read is replaced, so naming the place again is what repairs one.
 *
 * @category programs
 */
export const adoptRefusals = Effect.fn("agents.adoptRefusals")(function* (input: {
  readonly url: string
  readonly reference: SecretReference
}): Effect.fn.Return<
  RefusedSessions,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(input.url).pipe(Effect.catchTag("RefusalsStopped", () => Effect.succeedNone))
  const read = yield* readList(input.reference)
  const list = O.match(held, {
    onNone: () => read,
    onSome: (copy) => withKnown({ read, held: copy.list })
  })
  const text = yield* RefusedCopy.FromJson.encodeEffect(RefusedCopy.make({ reference: input.reference, list })).pipe(
    Effect.mapError(() => stop("The list of erased sessions could not be written as text."))
  )
  yield* savePrivateFile({ file: yield* copyFile(input.url), text })
  return list
})

/**
 * Read a store's list again from the place its copy names, or give nothing when no list is set up here.
 *
 * @category programs
 */
export const pullRefusals = Effect.fn("agents.pullRefusals")(function* (
  url: string
): Effect.fn.Return<
  O.Option<RefusedSessions>,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(url)
  return yield* held.pipe(
    O.map((copy) => adoptRefusals({ url, reference: copy.reference })),
    Effect.transposeOption
  )
})

/**
 * A store's list for a rebuild: read again when that works, and else this machine's copy with a warning.
 *
 * **Details**
 *
 * A rebuild only hides what is refused, so an older list is better than no rebuild. Sending needs the newest list and
 * uses `pullRefusals`.
 *
 * @category programs
 */
export const refusalsAtHand = Effect.fn("agents.refusalsAtHand")(function* (
  url: string
): Effect.fn.Return<
  O.Option<Pick<RefusedSessions, "entries" | "holds">>,
  Failure,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const held = yield* heldRefusals(url)
  return yield* pullRefusals(url).pipe(
    Effect.catchTag("RefusalsStopped", ({ reason }) =>
      Effect.logWarning(`${reason} This rebuild uses the copy on this machine.`).pipe(
        Effect.as(O.map(held, (copy) => copy.list))
      )
    )
  )
})
