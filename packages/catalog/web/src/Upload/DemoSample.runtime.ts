/**
 * Take the demo sample once through the Upload step's ordinary saved-progress and upload paths.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { member, memberKey, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import type { MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"
import { hasRole } from "@inventory/kernel/Role"
import { progressOf } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { openImports } from "../Import/Imports.atoms.ts"
import { claimDemoSample, demoSampleFor } from "./DemoSample.atoms.ts"
import { demoSample } from "./DemoSample.data.ts"
import type { UploadStart } from "./Upload.atoms.ts"
import { uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { sendFile, takeSample } from "./UploadStep.runtime.ts"

/**
 * The workspace and upload controls for a single sample offer.
 *
 * @category models
 */
export type UploadOffer = {
  readonly scope: ProgressScope
  readonly progress: Parameters<typeof sendFile>[0]["progress"]
  readonly start: (upload: UploadStart) => void
}

const emptyUploadAddress = () =>
  window.location.pathname === "/" && !new URLSearchParams(window.location.search).has("import")

const emptyDrafts = (drafts: Atom.Type<typeof openImports>) =>
  AsyncResult.isSuccess(drafts) &&
  !drafts.waiting &&
  A.isReadonlyArrayEmpty(drafts.value.imports) &&
  drafts.value.older === 0

const ownUpload = ({
  registry,
  scope
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly scope: ProgressScope
}) =>
  O.exists(
    registry.get(member),
    (actor) =>
      actor.id === scope.memberId && actor.organizationId === scope.organizationId && hasRole(actor.role, "editor")
  )

/**
 * Wait for the user's drafts to arrive, including when there are drafts that should cancel the offer.
 *
 * @category constants
 */
export const demoSampleReady = Atom.readable((get) => {
  const offered = get(demoSampleFor)
  if (O.isNone(offered) || get(whoIsSignedInAsked)) return O.none<MemberKey>()
  const drafts = get(openImports)
  return AsyncResult.isSuccess(drafts) && !drafts.waiting ? offered : O.none<MemberKey>()
})

const sampleReceiver = (input: UploadOffer & { readonly registry: AtomRegistry.AtomRegistry }) => {
  const { registry, progress, scope, start } = input
  return (offered: O.Option<MemberKey>) => {
    if (O.isNone(offered) || !sameMemberKey(offered, registry.get(memberKey))) return
    // Consume the offer even with a draft. Clearing a draft later must never trigger an automatic upload.
    if (!claimDemoSample({ registry, member: offered.value })) return
    const mayTake = () =>
      emptyUploadAddress() &&
      ownUpload(input) &&
      !registry.get(whoIsSignedInAsked) &&
      !UploadState.isBusy(registry.get(uploadState)) &&
      O.isNone(registry.get(progressOf(O.some(scope)))) &&
      emptyDrafts(registry.get(openImports))

    if (!mayTake()) return
    takeSample({
      sample: demoSample,
      send: (file) => {
        // The user may have navigated or picked another file while the sample was in flight.
        if (!mayTake()) return
        sendFile({
          progress,
          file,
          sheet: O.none(),
          start: (upload) => start({ ...upload, mayOpen: emptyUploadAddress })
        })
      },
      sayProblem: (problem) => {
        if (mayTake()) registry.set(uploadProblem, problem)
      }
    })
  }
}

/**
 * One receiver per workspace, with this screen's saved file and upload actions.
 *
 * @category constants
 */
export const DemoSampleScope = ScopedAtom.make((input: UploadOffer) =>
  Atom.readable(({ registry }) => sampleReceiver({ registry, ...input }))
)
