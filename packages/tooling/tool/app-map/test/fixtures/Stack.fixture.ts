/**
 * A small hand-made capture of this repository's own app, one of its bundles, and rule fixtures in the formats of
 * the pinned fingerprint rules and library signatures. No secret, and no real host: the app is served here from
 * reserved `.test` names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"

/** The app's own hosts in the fixture. */
export const ownHosts = ["inventory.example.test", "api.inventory.example.test"] as const

/** The saved capture: the page, its script and one API call. */
export const capture = {
  log: {
    version: "1.2",
    creator: { name: "fixture", version: "1" },
    entries: [
      {
        startedDateTime: "2026-12-05T10:00:00.000Z",
        request: { method: "GET", url: "https://inventory.example.test/", headers: [] },
        response: {
          status: 200,
          headers: [
            { name: "Content-Type", value: "text/html; charset=utf-8" },
            { name: "Server", value: "fixture-edge" },
            { name: "Set-Cookie", value: "session=never-read; HttpOnly" }
          ],
          cookies: [{ name: "session", value: "never-read" }],
          content: {
            mimeType: "text/html",
            text: A.join(
              [
                "<!doctype html>",
                '<html lang="en"><head><meta charset="UTF-8" />',
                '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
                "<title>Inventory import</title>",
                '<script type="module" crossorigin src="/assets/index-4f2a9c.js"></script>',
                '</head><body><div id="root"></div></body></html>'
              ],
              "\n"
            )
          }
        },
        _resourceType: "document"
      },
      {
        startedDateTime: "2026-12-05T10:00:00.100Z",
        request: { method: "GET", url: "https://inventory.example.test/assets/index-4f2a9c.js", headers: [] },
        response: {
          status: 200,
          headers: [{ name: "Content-Type", value: "text/javascript" }],
          cookies: [],
          content: { mimeType: "text/javascript" }
        },
        _resourceType: "script"
      },
      {
        startedDateTime: "2026-12-05T10:00:00.400Z",
        request: { method: "GET", url: "https://api.inventory.example.test/api/v1/items", headers: [] },
        response: {
          status: 200,
          headers: [{ name: "Content-Type", value: "application/json" }],
          cookies: [],
          content: { mimeType: "application/json", text: '{"items":[]}' }
        },
        _resourceType: "fetch"
      }
    ]
  }
}

/** The saved bundle the page loaded: a React build banner and a publishable key that names its host. */
export const bundle = {
  file: "index-4f2a9c.js",
  text: A.join(
    [
      "/** @license React v19.2.0",
      " * react-dom.production.js",
      " */",
      'var publishable="pk_test_YXV0aC5leGFtcGxlLnRlc3Qk";',
      "export{publishable as p};"
    ],
    "\n"
  )
}

/** The TXT answer of the app's apex. */
export const txt = "v=spf1 include:_spf.mail.example.test ~all"

/** Rules files in the fingerprint rules' format, by path under the pinned address; every other file is empty. */
export const rules: { readonly [path: string]: unknown } = {
  "categories.json": {
    "12": { name: "JavaScript frameworks", priority: 1, groups: [9] },
    "19": { name: "Miscellaneous", priority: 1, groups: [] },
    "75": { name: "Email", priority: 1, groups: [] }
  },
  "technologies/r.json": {
    React: { cats: [12], scripts: ["react-dom\\.production\\.js"], website: "https://example.test" }
  },
  "technologies/v.json": {
    Vite: {
      cats: [19],
      html: ['<script type="module" crossorigin src="/assets/index-[\\w-]+\\.js"'],
      implies: "Node.js",
      website: "https://example.test"
    }
  },
  "technologies/f.json": {
    "Fixture Edge": { cats: [19], headers: R.singleton("Server", "^fixture-edge$"), website: "https://example.test" },
    "Fixture Mail": {
      cats: [75],
      dns: { TXT: ["include:_spf\\.mail\\.example\\.test"] },
      website: "https://example.test"
    },
    "Fixture Session": { cats: [19], cookies: { session: "" }, website: "https://example.test" }
  }
}

/** Library signatures in the signatures' format, with their version placeholder. */
export const signatures = {
  react: {
    extractors: { filecontent: ["/\\*\\* @license React v(§§version§§)"] },
    vulnerabilities: [
      {
        below: "19.3.0",
        atOrAbove: "19.0.0",
        severity: "low",
        cwe: [],
        identifiers: { CVE: ["CVE-0000-0001"], summary: "A fixture vulnerability" },
        info: []
      },
      {
        below: "18.0.0",
        severity: "low",
        cwe: [],
        identifiers: { summary: "Fixed before this version" },
        info: []
      }
    ]
  }
}
