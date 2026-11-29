/**
 * What each endpoint of the catalog's three API groups does, as the objects the app hands to
 * `handlers.handleAll(...)`. The group's Layer is built in the app, against the assembled `Api`: its prefix and its
 * middleware make the group's type the app's own. Each builder resolves the ports once, when the group is built.
 *
 * @packageDocumentation
 */

export { assistantEndpoints } from "@inventory/catalog-domain/Assistant/Assistant.handler"
export { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
export { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
