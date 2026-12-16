/**
 * Take the food sample once, using the Upload step's own saved-progress and upload paths.
 *
 * @packageDocumentation
 */

import { RegistryContext, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { member, memberKey, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import { sameMemberKey } from "@inventory/kernel/Member"
import { hasRole } from "@inventory/kernel/Role"
import { progressOf } from "@inventory/review/SavedProgress/SavedProgress.atoms"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { openImports } from "../Import/Imports.atoms.ts"
import { claimDemoSample, demoSampleFor } from "./DemoSample.atoms.ts"
import { demoSample } from "./DemoSample.data.ts"
import { type UploadStart, uploadProblem } from "./Upload.atoms.ts"
import * as UploadState from "./Upload.state.ts"
import { uploadState } from "./UploadProgress.atoms.ts"
import { sendFile, takeSample } from "./UploadStep.runtime.ts"

const emptyUploadAddress = () =>
  window.location.pathname === "/" && !new URLSearchParams(window.location.search).has("import")

/**
 * Claim the sample after the drafts list is known. Check again when the file arrives, since the person may have
 * chosen another file or navigated while the sample was loading.
 *
 * @category programs
 */
export function useDemoSample({
  scope,
  progress,
  imports,
  start
}: {
  readonly scope: O.Option<ProgressScope>
  readonly progress: Parameters<typeof sendFile>[0]["progress"]
  readonly imports: Atom.Type<typeof openImports>
  readonly start: (upload: UploadStart) => void
}) {
  const registry = React.useContext(RegistryContext)
  const offered = useAtomValue(demoSampleFor)
  const checking = useAtomValue(whoIsSignedInAsked)
  React.useEffect(() => {
    if (O.isNone(offered) || checking || imports.waiting || !AsyncResult.isSuccess(imports) || O.isNone(scope)) return

    const mayTake = () => {
      const drafts = registry.get(openImports)
      return (
        emptyUploadAddress() &&
        sameMemberKey(offered, registry.get(memberKey)) &&
        !registry.get(whoIsSignedInAsked) &&
        O.exists(registry.get(member), (actor) => hasRole(actor.role, "editor")) &&
        !UploadState.isBusy(registry.get(uploadState)) &&
        O.isNone(registry.get(progressOf(scope))) &&
        AsyncResult.isSuccess(drafts) &&
        !drafts.waiting &&
        A.isReadonlyArrayEmpty(drafts.value.views) &&
        drafts.value.older === 0
      )
    }

    // Consume the offer even with an existing draft, so clearing a draft later cannot trigger an automatic upload.
    if (!claimDemoSample({ registry, member: offered.value }) || !mayTake()) return
    takeSample({
      sample: demoSample,
      send: (file) => {
        if (!mayTake()) return
        sendFile({
          progress,
          file,
          start: (upload) => start({ ...upload, mayOpen: emptyUploadAddress })
        })
      },
      sayProblem: (problem) => {
        if (mayTake()) registry.set(uploadProblem, problem)
      }
    })
  }, [checking, imports, offered, progress, registry, scope, start])
}
