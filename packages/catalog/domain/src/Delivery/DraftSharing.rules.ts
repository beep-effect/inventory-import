/**
 * How a draft's file comes to its shared import: what each answer to an upload does to the record, and what pausing
 * does. An answer that belongs to a key the record no longer holds changes nothing.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"

import { SharedDraft } from "./values/SharedDraft.value.ts"
import type { SharingRefusal } from "./values/Sharing.value.ts"
import { Sharing, SharingState } from "./values/Sharing.value.ts"

const withState = ({ draft, state }: { readonly draft: SharedDraft; readonly state: SharingState }): SharedDraft =>
  SharedDraft.make(Struct.assign(draft, { sharing: Sharing.make({ state, paused: draft.sharing.paused }) }))

const withPause = ({ draft, paused }: { readonly draft: SharedDraft; readonly paused: boolean }): SharedDraft =>
  SharedDraft.make(Struct.assign(draft, { sharing: Sharing.make({ state: draft.sharing.state, paused }) }))

/** The draft with the state, where it is uploading under exactly this key, and unchanged otherwise. */
const underKey = (input: {
  readonly draft: SharedDraft
  readonly key: UploadKey
  readonly state: SharingState
}): SharedDraft => {
  const { state } = input.draft.sharing
  return SharingState.guards.Uploading(state) && state.key === input.key ? withState(input) : input.draft
}

/**
 * Starts to share a private draft under a key, which is saved before anything is sent. A draft that is already being
 * shared keeps the key it has.
 *
 * @category converting
 */
export const started = ({ draft, key }: { readonly draft: SharedDraft; readonly key: UploadKey }): SharedDraft =>
  SharingState.guards.Private(draft.sharing.state)
    ? withState({ draft, state: SharingState.cases.Uploading.make({ key, uploadId: O.none() }) })
    : draft

/**
 * The key a file starts again under once its upload has ended. It is made from that upload's id, so a device that lost
 * its last save asks under the same key again and the file never becomes two imports. The first key is the browser's
 * own UUID, which has no such prefix, and no two uploads have one id.
 */
const keyAfter = (ended: ImportId): UploadKey => UploadKey.make(`after-${ended}`)

/**
 * What the answer to a begin does to the draft.
 *
 * **Details**
 *
 * Only an upload that is known to have been discarded or to have expired lets the same file start again, under
 * another key. An upload that finished is the shared import.
 *
 * @category converting
 */
export const begun = (input: {
  readonly draft: SharedDraft
  readonly key: UploadKey
  readonly answer: AttemptAnswer
}): SharedDraft => {
  const { answer, key } = input
  const uploading = () => SharingState.cases.Uploading.make({ key, uploadId: O.some(answer.id) })
  const again = () => SharingState.cases.Uploading.make({ key: keyAfter(answer.id), uploadId: O.none() })
  const state = UploadStanding.match(answer.stands, {
    Bound: uploading,
    Uploading: uploading,
    Finished: () => SharingState.cases.Shared.make({ importId: answer.id }),
    Discarded: again,
    Expired: again
  })
  return underKey({ ...input, state })
}

/**
 * The draft once its upload is an import.
 *
 * @category converting
 */
export const finished = (input: {
  readonly draft: SharedDraft
  readonly key: UploadKey
  readonly importId: ImportId
}): SharedDraft => underKey({ ...input, state: SharingState.cases.Shared.make({ importId: input.importId }) })

/**
 * The draft once the server said it will not take the file.
 *
 * @category converting
 */
export const notTaken = (input: {
  readonly draft: SharedDraft
  readonly key: UploadKey
  readonly reason: SharingRefusal
}): SharedDraft => underKey({ ...input, state: SharingState.cases.Refused.make({ reason: input.reason }) })

/**
 * Stops every send of the draft and leaves each part of it where it stands.
 *
 * @category converting
 */
export const paused = (draft: SharedDraft): SharedDraft => withPause({ draft, paused: true })

/**
 * Lets the draft be sent again. Only the person's own choice to resume calls for it.
 *
 * @category converting
 */
export const resumed = (draft: SharedDraft): SharedDraft => withPause({ draft, paused: false })
