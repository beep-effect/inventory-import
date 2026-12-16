/**
 * The default Alchemy entry point deploys the inventory application. Supply an explicit stage because the stack
 * refuses the generated user stage. Repository settings have a separate GitHub stack entry point.
 *
 * @packageDocumentation
 */

export { default } from "./packages/infra/src/Inventory.stack.ts"
