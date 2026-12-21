/**
 * Finds a short browser and platform label in a session's reported user agent with {@link sessionDevice}.
 * {@link listLabels} reads the labels shared by sessions and connected apps.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { AccountSessionsCopy } from "./AccountSessions.catalog.ts"
import type { ConnectedAppsCopy } from "./ConnectedApps.catalog.ts"

const browsers = [
  { pattern: /(?:Edg|EdgA|EdgiOS)\//, label: "Microsoft Edge" },
  { pattern: /(?:OPR|OPT)\//, label: "Opera" },
  { pattern: /SamsungBrowser\//, label: "Samsung Internet" },
  { pattern: /(?:Firefox|FxiOS)\//, label: "Firefox" },
  { pattern: /(?:Chrome|CriOS|Chromium)\//, label: "Chrome" },
  { pattern: /Safari\//, label: "Safari" }
]
const platforms = [
  { pattern: /iPhone/, label: "iPhone" },
  { pattern: /iPad|Macintosh.*Mobile\//, label: "iPad" },
  { pattern: /Android/, label: "Android" },
  { pattern: /Windows/, label: "Windows" },
  { pattern: /CrOS/, label: "ChromeOS" },
  { pattern: /Macintosh/, label: "macOS" },
  { pattern: /Linux/, label: "Linux" }
]

/**
 * The browser and platform a user agent identifies, when recognized.
 * {@link AccountSessionsCopy} provides the BrowserAndPlatform and UnknownDevice messages.
 * @category programs
 */
export const sessionDevice = (agent: string) => ({
  browser: O.map(
    A.findFirst(browsers, ({ pattern }) => pattern.test(agent)),
    ({ label }) => label
  ),
  platform: O.map(
    A.findFirst(platforms, ({ pattern }) => pattern.test(agent)),
    ({ label }) => label
  )
})

/**
 * Read the actions and outcomes shared by sessions ({@link AccountSessionsCopy}) and app permissions
 * ({@link ConnectedAppsCopy}) from the panel's own catalogue.
 *
 * @category constructors
 */
export const listLabels = (say: (message: Extract<AccountSessionsCopy, ConnectedAppsCopy>) => string) => ({
  loading: say(AccountSessionsCopy.cases.Loading.make({})),
  empty: say(AccountSessionsCopy.cases.Empty.make({})),
  loadFailed: say(AccountSessionsCopy.cases.LoadFailed.make({})),
  retry: say(AccountSessionsCopy.cases.Retry.make({})),
  remove: say(AccountSessionsCopy.cases.Remove.make({})),
  removing: say(AccountSessionsCopy.cases.Removing.make({})),
  cancel: say(AccountSessionsCopy.cases.Cancel.make({})),
  removed: say(AccountSessionsCopy.cases.Removed.make({})),
  removeFailed: say(AccountSessionsCopy.cases.RemoveFailed.make({}))
})
