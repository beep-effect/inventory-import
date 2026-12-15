/**
 * An upload becoming an import, decided across the two records: the upload is finished and the import staged in one
 * write, or neither is. Only the member who began the upload stages it, in the organization it was begun in, while
 * the upload is on its way, and an import is staged once. The stored rows of the file are a second write, after this
 * one: a batch on D1 and this commit are never one transaction. The one thing not to break: every check in
 * `StageImport.decide` (`StageImport.command.ts`) that refuses a staging has its rule in `Staging.transition.ts`.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Import } from "../Import/Import.aggregate.ts"
import * as StageImport from "../Import/commands/StageImport.command.ts"
import { Upload } from "../Upload/Upload.aggregate.ts"
import { $I } from "../internal/identity.ts"
import {
  AViewerStagesNothing,
  AnImportIsStagedOnlyFromAnUploadOnItsWay,
  AnUploadIsFinishedAndItsImportStagedTogether,
  EveryEventOfAStagingSaysWhose,
  OnlyItsStarterStagesAnUpload,
  TheImportHoldsWhatItsStagingSays,
  TheImportIsStagedInItsUploadsOrganization
} from "./Staging.transition.ts"

/**
 * An upload becoming an import, recorded on the upload and on the import, or on neither
 *
 * **Details**
 *
 * It reads the upload and the import the command names. Both are keyed by the same id: an upload's id is the id its
 * import has.
 *
 * @category models
 */
export class Staging extends Domain.Decision(
  StageImport.Command,
  {
    // The import is read first, so a staging's receipt names the import's stream first, as it did as the import's own
    // command: a caller that waits on `receipt.stream` waits on the import.
    reads: { life: Import, upload: Upload },
    keyOf: (cmd: StageImport.Command) => ({ life: cmd.importId, upload: cmd.importId }),
    decide: StageImport.decide,
    transitions: {
      AnImportIsStagedOnlyFromAnUploadOnItsWay,
      OnlyItsStarterStagesAnUpload,
      AnUploadIsFinishedAndItsImportStagedTogether,
      TheImportIsStagedInItsUploadsOrganization,
      TheImportHoldsWhatItsStagingSays,
      EveryEventOfAStagingSaysWhose,
      AViewerStagesNothing
    }
  },
  $I.named("Staging", {
    description: "An upload becoming an import, recorded on the upload and on the import, or on neither"
  })
) {}
