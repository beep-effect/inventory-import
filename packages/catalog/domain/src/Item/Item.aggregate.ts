/**
 * One inventory item of one organization as its own instance, keyed by the organization and the key of its SKU, so "one
 * item per SKU" holds because the SKU is the instance. It holds the item's whole record as one text and the version:
 * the id of the change that made the record, never a counter. An import's confirm creates it, or replaces it on the
 * version its plan saw; a take-back removes what it created and puts back what it replaced, each only while the item is
 * on the version that import left, so take-backs in turn walk back through any number of replaces, latest first. An
 * item changed since, or not stored any more, is kept as it is: the command is accepted, records nothing and answers
 * `Kept`, so the take-back can name it. A person's edit by hand changes it only on the version the person saw, and
 * gives it a version no import made, so the import that created or replaced it keeps it at its take-back. The item
 * keeps no history: the event of a replace carries what it put aside. The model's sagas send an import's four
 * commands and the server sends the edit; no Api a browser reaches lists any of them.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.command.ts` decides, the `.event.ts`
 * evolves and the `.transition.ts` rules. A case is told by its schema's own guard (`ItemState.guards`,
 * `ItemCommand.guards`, `ItemEvent.guards`) and a state is built by its case's own `make`. The one thing not to
 * break: a version is compared for equality only, and every rule is one comparison the prover reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import * as ItemState from "./Item.state.ts"
import {
  ARemovalIsOnlyOfAnUnchangedItem,
  AReplaceIsOnlyOfAStoredItemOnTheVersionItNames,
  AReplaceKeepsWhatItPutAside,
  ARestoreIsOnlyOfAnUnchangedItemAndExact,
  ASecondCreateChangesNothing,
  AViewerChangesNothing,
  AnEditIsOnlyOfAStoredItemOnTheVersionItNames,
  AnEditOnAnotherVersionChangesNothing,
  AnEditOnTheVersionItNamesStoresWhatItSays,
  AnEditThatChangesNothingRecordsNothing,
  AnItemIsOfTheOrganizationItsKeyNames,
  AnItemKeepsWhoCreatedIt,
  AnItemNeverChangesOrganization,
  OnlyACreateBringsBackARemovedItem,
  OnlyACreateRecordsOnAnItemNotStored,
  OnlyAnEditChangesTheAisleLabel,
  OnlyItsOwnOrganizationChangesIt
} from "./Item.transition.ts"
import { itemKeyOf } from "./ItemText.schema.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"
import * as EditItem from "./commands/EditItem.command.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import * as ReplaceItem from "./commands/ReplaceItem.command.ts"
import * as RestoreItem from "./commands/RestoreItem.command.ts"
import * as ItemCreated from "./events/ItemCreated.event.ts"
import * as ItemEdited from "./events/ItemEdited.event.ts"
import * as ItemRemoved from "./events/ItemRemoved.event.ts"
import * as ItemReplaced from "./events/ItemReplaced.event.ts"
import * as ItemRestored from "./events/ItemRestored.event.ts"

/**
 * One inventory item of one organization: its record, and the version every change of it names
 *
 * **Details**
 *
 * An item is created, replaced, restored, removed and edited, each only on the version its command names. Its id is
 * its organization's id and its SKU's key with a `/` between (`itemKeyOf`).
 *
 * @category models
 */
export class Item extends Domain.Aggregate(
  "Item",
  {
    id: S.String,
    state: ItemState.State,
    initial: ItemState.Absent.make({ status: "Absent" }),
    transitions: {
      ASecondCreateChangesNothing,
      AReplaceIsOnlyOfAStoredItemOnTheVersionItNames,
      AReplaceKeepsWhatItPutAside,
      ARestoreIsOnlyOfAnUnchangedItemAndExact,
      ARemovalIsOnlyOfAnUnchangedItem,
      OnlyACreateBringsBackARemovedItem,
      OnlyACreateRecordsOnAnItemNotStored,
      AnItemKeepsWhoCreatedIt,
      AnItemNeverChangesOrganization,
      AnItemIsOfTheOrganizationItsKeyNames,
      OnlyItsOwnOrganizationChangesIt,
      AViewerChangesNothing,
      AnEditIsOnlyOfAStoredItemOnTheVersionItNames,
      AnEditOnTheVersionItNamesStoresWhatItSays,
      AnEditOnAnotherVersionChangesNothing,
      AnEditThatChangesNothingRecordsNothing,
      OnlyAnEditChangesTheAisleLabel
    },
    commands: [CreateItem.Command, ReplaceItem.Command, RestoreItem.Command, RemoveItem.Command, EditItem.Command],
    keyOf: (cmd) => itemKeyOf(cmd),
    decide: {
      CreateItem: CreateItem.decide,
      ReplaceItem: ReplaceItem.decide,
      RestoreItem: RestoreItem.decide,
      RemoveItem: RemoveItem.decide,
      EditItem: EditItem.decide
    },
    evolve: {
      ItemCreated: ItemCreated.evolve,
      ItemReplaced: ItemReplaced.evolve,
      ItemRestored: ItemRestored.evolve,
      ItemRemoved: ItemRemoved.evolve,
      ItemEdited: ItemEdited.evolve
    },
    reply: {
      CreateItem: CreateItem.reply,
      RestoreItem: RestoreItem.reply,
      RemoveItem: RemoveItem.reply
    }
  },
  $I.named("Item", {
    description: "One inventory item of one organization: its record, and the version every change of it names"
  })
) {}
