/**
 * Private service with one synthetic action and no backing store.
 *
 * @packageDocumentation
 */

export default {
  fetch(request: Request) {
    if (request.method !== "GET" || request.url !== "https://catalogue.test/read") {
      return new Response("Refused", { status: 403 })
    }
    return new Response("Test item")
  }
}
