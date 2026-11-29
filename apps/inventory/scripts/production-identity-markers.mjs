/**
 * What the production identity check (check-production-identity.mjs) looks for in the Worker's bundle, apart from the
 * script so a test can hold it without a build. Each marker is a string a test-only Layer carries when it runs, so it
 * is still there after minifying.
 *
 * @packageDocumentation
 */

// The test identity's own refusal sentence, and the header it reads; the drivers' test layers (@beep/d1/D1Test starts
// wrangler's platform proxy, @beep/openrouter/OpenRouterTest plays scripted replies); and the models' test sessions:
// the log annotation of a session given outright (`sessionAs` in packages/catalog/domain/test/session.ts, `sessionOf`
// in packages/usage/domain/test/inProcess.ts) and the header the usage model's `SessionTest` reads. None belongs in
// what is deployed.
export const markers = [
  "The test identity names no member",
  "x-acting-as",
  "getPlatformProxy",
  "wrangler.d1-test.jsonc",
  "The script has no replies",
  "session given by a test, with no sign-in",
  "x-test-person"
]

/** The markers `text` holds, in the list's order: none for a bundle file that may be deployed. */
export const markersIn = (text) => markers.filter((marker) => text.includes(marker))
