/**
 * The addresses of the inventory feed, for the server that answers there and the page and the command that ask.
 *
 * @packageDocumentation
 */

/**
 * Where the feed answers. `relay` is for the relay command alone.
 *
 * @category constants
 */
export const feedPaths = {
  available: "/api/inventory-comparison/available",
  shape: "/api/inventory-comparison/shape",
  head: "/api/inventory-comparison/head",
  relay: "/api/inventory-comparison/relay"
} as const
