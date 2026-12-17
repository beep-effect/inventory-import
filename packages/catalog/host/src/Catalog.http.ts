/**
 * What each endpoint of the catalog's three API groups does, as the objects the app hands to
 * `handlers.handleAll(...)`. The group's Layer is built in the app, against the assembled `Api`: its prefix and its
 * middleware make the group's type the app's own. Each builder resolves the ports once, when the group is built.
 *
 * @packageDocumentation
 */

/**
 * Build the assistant endpoint that changes the requesting member’s view.
 *
 * @category programs
 */
export { assistantEndpoints } from "@inventory/catalog-domain/Assistant/Assistant.handler"
/**
 * Build the endpoints for staging, reading, and confirming imports.
 *
 * @category programs
 */
export { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
/**
 * Build the item endpoints scoped to the signed-in member’s organization.
 *
 * @category programs
 */
export { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
/**
 * Build the admin endpoints for the organization's team channel.
 *
 * @category programs
 */
export { teamChannelEndpoints } from "@inventory/catalog-domain/Import/TeamChannel.handler"
