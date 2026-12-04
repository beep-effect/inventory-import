/**
 * The upload's progress for the page, kept across routes while the file is still on its way.
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { keptOfMember } from "@inventory/client/Member.atoms"

import * as UploadState from "./Upload.state.ts"

/**
 * The latest upload state, scoped to the member who started it.
 * @category constants
 */
export const uploadState = keptOfMember((): UploadState.State => UploadState.initial)

/**
 * Whether this tab has a file on its way, even before IndexedDB has committed it.
 * @category constants
 */
export const uploadInProgress = Atom.map(uploadState, UploadState.isBusy)
