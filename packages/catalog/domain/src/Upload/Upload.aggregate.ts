/**
 * One upload as its own instance, keyed by the id its import will have: begun by a member, then ended once, by
 * becoming an import, by its starter's cancel, or by its deadline. The pieces of the file are rows of a table and
 * never state: this records only what happened to them. The upload decides its begin, its cancel and its expiry
 * alone; the staging decision records its finish, in one write with the import's staging. The one thing not to break:
 * `ExpireUpload` never rejects and asks for no session, because a deadline sends it and nobody waits for its answer.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.command.ts` decides, the `.event.ts`
 * evolves, the `.transition.ts` rules and the `.state.ts` cases. A case is told by its schema's own guard
 * (`UploadState.guards`); the union is exported from `Upload.state.ts`, because the prover takes a schema from what a
 * file exports. `initial` is built by its case's own `make`.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import * as UploadState from "./Upload.state.ts"
import {
  ABegunUploadStaysBegun,
  AnUploadEndsOnce,
  AnUploadKeepsItsStarter,
  AnUploadNeverChangesOrganization,
  OnlyItsStarterFinishesOrDiscardsIt
} from "./Upload.transition.ts"
import * as BeginUpload from "./commands/BeginUpload.command.ts"
import * as DiscardUpload from "./commands/DiscardUpload.command.ts"
import * as ExpireUpload from "./commands/ExpireUpload.command.ts"
import * as UploadBegun from "./events/UploadBegun.event.ts"
import * as UploadDiscarded from "./events/UploadDiscarded.event.ts"
import * as UploadExpired from "./events/UploadExpired.event.ts"
import * as UploadFinished from "./events/UploadFinished.event.ts"

/**
 * One upload of a file: who began it, and how it ended
 *
 * **Details**
 *
 * `UploadFinished` is listed in `events` because no command of the upload records it: the staging decision does, on
 * the upload and the import together.
 *
 * @category models
 */
export class Upload extends Domain.Aggregate(
  "Upload",
  {
    id: ImportKey,
    state: UploadState.State,
    initial: UploadState.Unbegun.make({}),
    transitions: {
      AnUploadEndsOnce,
      ABegunUploadStaysBegun,
      OnlyItsStarterFinishesOrDiscardsIt,
      AnUploadNeverChangesOrganization,
      AnUploadKeepsItsStarter
    },
    commands: [BeginUpload.Command, DiscardUpload.Command, ExpireUpload.Command],
    events: [UploadFinished.Event],
    keyOf: (cmd) => cmd.uploadId,
    decide: {
      BeginUpload: BeginUpload.decide,
      DiscardUpload: DiscardUpload.decide,
      ExpireUpload: ExpireUpload.decide
    },
    evolve: {
      UploadBegun: UploadBegun.evolve,
      UploadFinished: UploadFinished.evolve,
      UploadDiscarded: UploadDiscarded.evolve,
      UploadExpired: UploadExpired.evolve
    }
  },
  $I.named("Upload", { description: "One upload of a file: who began it, and how it ended" })
) {}
