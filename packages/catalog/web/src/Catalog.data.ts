/**
 * The reactivity keys of the catalog screens' reads (`@inventory/client/Api.runtime`). The rule this file protects: every key
 * a catalog write makes stale is named here, so a write asks again exactly what it changed. A read asks again when any
 * one of its keys is said to have changed, so two reads share a key only where one change makes both stale.
 *
 * @packageDocumentation
 */

/**
 * The keys the catalog screens cache under. A confirm changes the items, the changed values, the activity and the
 * open imports; an item edit changes the items, the imports that created them (whether they can be taken back) and
 * the activity.
 *
 * @category constants
 */
export const catalogKeys = {
  /** The imports open for review. Staging, confirming, taking back, reopening or removing a file makes it stale. */
  openImports: ["imports-open"],
  /** The imports confirmed at least once. Confirming, reopening or taking back an import makes it stale. */
  pastImports: ["imports-past"],
  /** Every import at once: what an item edit names. */
  imports: ["import"],
  /**
   * One import, and no other: what a change of that import names. One key of its own, since each part of a list of keys
   * is a key by itself: beside "import" it would ask for every other import again too.
   */
  import: (id: string) => [`import/${id}`] as const,
  /** What a read of one import is kept under: stale when that import changes, and when every import does. */
  importRead: (id: string) => ["import", `import/${id}`] as const,
  /** One staged file's rows: they never change, so they are kept for the page's life. */
  importTable: (id: string | undefined) => ["import-table", id] as const,
  /**
   * Everything about items, read from the catalog's model (`ItemsPage`): the prefix a confirm, a take-back or an edit
   * invalidates, and once more for every import and take-back of the organization that finished, whoever made it.
   */
  items: ["items"],
  /**
   * Its own key, not under "items" (`ItemFacets`): an item edit asks for the facets again without asking for its page
   * twice.
   */
  itemFacets: ["item-facets"],
  /** The values imports wrote that differ from their files. */
  changes: ["changes"],
  /**
   * The audit trail, which is the access screens' to show: named here by its key because a confirm, a take-back and
   * an edit each write a line to it, so each makes it stale.
   */
  activity: ["activity"]
} as const
