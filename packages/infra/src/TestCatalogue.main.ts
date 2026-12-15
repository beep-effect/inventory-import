/**
 * Private service with one synthetic action and no backing store.
 *
 * @packageDocumentation
 */

/**
 * Serves the synthetic catalogue read and refuses every other request.
 *
 * @category constants
 */
export default {
  fetch(request: Request) {
    if (request.method !== "GET" || request.url !== "https://catalogue.test/read") {
      return new Response("Refused", { status: 403 })
    }
    return new Response("Test item")
  }
}
