/**
 * The shared tests of the change log, over the migrated D1.
 *
 * @packageDocumentation
 */

import { changeLogContract } from "./support/changeLogContract.ts"
import { feedD1 } from "./support/inventoryD1.ts"

changeLogContract({ name: "on D1", layer: feedD1 })
