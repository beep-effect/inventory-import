/**
 * The shared tests of the whole feed, with its inventory and change log on the migrated D1.
 *
 * @packageDocumentation
 */

import { comparisonFeedContract } from "./support/comparisonFeedContract.ts"
import { feedD1 } from "./support/inventoryD1.ts"

comparisonFeedContract({ name: "from D1", layer: feedD1 })
