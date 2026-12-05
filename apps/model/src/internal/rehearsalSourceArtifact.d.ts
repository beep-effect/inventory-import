/**
 * Types the two native classes required from the artifact aliased by the source rehearsal bundle.
 * @packageDocumentation
 */

declare module "rehearsal-original-model-worker" {
  type NativeModelClass = Parameters<typeof import("./rehearsalEntrypoints.ts").withRehearsalCapture>[0]["base"]

  const CatalogDomain: NativeModelClass
  const UsageDomain: NativeModelClass
  const originalWorker: unknown

  export { CatalogDomain as "Catalog.Domain", UsageDomain as "Usage.Domain" }
  export default originalWorker
}
