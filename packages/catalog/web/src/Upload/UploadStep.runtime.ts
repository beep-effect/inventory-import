/**
 * The first screen's two ways of sending a file: the one the person chose or dropped, kept in this browser until the
 * server has it all, and a sample fetched from the app's own files, which goes through the same code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { request } from "@inventory/client/Http.browser"
import type { useSavedProgress } from "@inventory/review/SavedProgress/SavedProgress.hook"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

import { catalogRuntime } from "../Catalog.runtime.ts"
import type { UploadStart } from "./Upload.atoms.ts"
import { UploadEnd } from "./values/UploadEnd.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * The saved progress of the first screen: what keeps the file and the step, and lets them go.
 *
 * @category models
 */
type Progress = Pick<ReturnType<typeof useSavedProgress>, "keepFile" | "save" | "file" | "clear">

/**
 * Keeps the file until the upload ends and starts it. Arrived or cancelled, nothing is left to continue; a file that
 * cannot be staged (its own problem) or a save the server refused for good is not worth sending again; a save that
 * failed (the network, a server error) can be continued.
 *
 * @category programs
 */
export const sendFile = (input: {
  readonly progress: Omit<Progress, "file">
  readonly start: (start: UploadStart) => void
  readonly file: File
  /** The sheet the person picked; none lets the reader choose. */
  readonly sheet: O.Option<string>
}): void => {
  const { progress, file, sheet } = input
  progress.keepFile(file)
  progress.save({
    step: "upload",
    file: StoredFile.decodeOption({
      name: file.name,
      size: file.size,
      lastModified: file.lastModified,
      sheet: null
    }).pipe(O.flatMap((stored) => StoredFile.makeOption(Struct.assign(stored, { sheet }))))
  })
  const clear = () => progress.clear()
  input.start({
    file,
    sheet,
    // A save that failed keeps the file, for Continue; any other ending lets it go.
    onEnd: (end) =>
      UploadEnd.match(end, {
        Arrived: clear,
        Cancelled: clear,
        // Kept while another sheet can be picked: after a refresh, Continue reads it again and asks again.
        Refused: ({ asks }) => {
          if (!asks) clear()
        },
        // Refused for good by the server: Continue would only be refused again.
        Rejected: clear,
        Failed: ({ step }) => {
          if (UploadFailureStep.is.Read(step)) clear()
        },
        // Kept: after the reload, Continue reads it again from this browser.
        Outdated: () => {}
      })
  })
}

/**
 * Reads a file kept in this browser again, from the sheet that was being read. Says so where it is no longer kept.
 *
 * @category programs
 */
export const continueFile = (input: {
  readonly progress: Progress
  readonly start: (start: UploadStart) => void
  readonly stopped: StoredFile
  readonly sayProblem: (problem: O.Option<string>) => void
}): void => {
  const { progress, start, stopped } = input
  progress.file((file) =>
    O.match(file, {
      onSome: (file) => sendFile({ progress, start, file, sheet: stopped.sheet }),
      onNone: () => {
        progress.clear()
        input.sayProblem(O.some(`${stopped.name} is no longer kept in this browser. Choose it again.`))
      }
    })
  )
}

/**
 * Fetches a sample and sends it as a chosen file. An answer that is not the file, or no answer at all, says the same:
 * the link beside it still works.
 *
 * @category programs
 */
export const takeSample = (input: {
  readonly sample: { readonly name: string; readonly href: string }
  readonly send: (file: File) => void
  readonly sayProblem: (problem: O.Option<string>) => void
}): void => {
  const { sample } = input
  input.sayProblem(O.none())
  const unloaded = () =>
    input.sayProblem(
      O.some(`The sample ${sample.name} could not be loaded. Download it with the link beside it and choose it.`)
    )
  catalogRuntime().runFork(
    request(sample.href).pipe(
      Effect.flatMap((response) =>
        response.ok
          ? Effect.map(HttpClientResponse.fromWeb(HttpClientRequest.get(sample.href), response).arrayBuffer, (bytes) =>
              input.send(new File([bytes], sample.name))
            )
          : Effect.sync(unloaded)
      ),
      Effect.catch(() => Effect.sync(unloaded))
    )
  )
}
