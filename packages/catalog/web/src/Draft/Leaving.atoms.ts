/**
 * The question the browser asks before the page is left while rows wait to be sent, kept for the page by the
 * workspace. A file of its own so that it reads the draft's atoms and its runtime and neither of them reads it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { sharedStorage } from "@beep/browser/Storage.browser"
import { browserWindow } from "@beep/browser/Window.browser"

import { member } from "@inventory/client/Member.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { leavingApp } from "@inventory/ui/Route.data"

import { entriesToSend } from "./Draft.atoms.ts"
import { entriesOfThisTab, forgetIfRemoved } from "./Draft.runtime.ts"
import { tabHasReviewActs } from "./ReviewActStorage.rules.ts"
import { MemberRef } from "./values/MemberRef.value.ts"

/**
 * The browser asks before the page is left while any import has rows still to be sent, wherever the person is in the
 * app: kept for the page by the workspace. Rows left over by a closed import are only to be named, and never sent,
 * so they ask nothing; nor do rows of an import removed meanwhile. A page the app leaves on purpose (a sign-out, a
 * sign-in as somebody else) asks nothing either: the session is ended by then, and the rows stay kept in this browser
 * for that person's next visit. This tab's rows are counted once its id is its own (a copied tab counts none of the
 * original's), and again when somebody else is signed in: what the last one's entries still have to send stays counted.
 */
export const askBeforeLeaving = Atom.readable((get) => {
  const browser = browserWindow()
  if (O.isNone(browser)) return
  const window = browser.value
  const registry = get.registry
  // Rows this tab kept before a reload wait to be sent wherever the person is, whether or not their import's step is
  // opened again: they count from the start.
  O.map(O.all({ actor: get(member), tab: get(thisTab) }), ({ actor, tab }) => {
    const found = entriesOfThisTab({ registry, actor: MemberRef.of(actor), tab })
    const sending = A.map(
      A.filter(found, (entry) => entry.sends),
      (entry) => entry.key
    )
    registry.update(entriesToSend, (now) => HashSet.union(now, HashSet.fromIterable(sending)))
    for (const { id, own } of found) {
      if (own) forgetIfRemoved({ registry, id, of: MemberRef.of(actor) })
    }
  })
  const ask = (event: BeforeUnloadEvent) => {
    if (
      HashSet.size(registry.get(entriesToSend)) > 0 ||
      O.exists(registry.get(thisTab), (tab) => tabHasReviewActs({ tab, storage: sharedStorage }))
    )
      event.preventDefault()
  }
  const onPurpose = () => window.removeEventListener("beforeunload", ask)
  window.addEventListener("beforeunload", ask)
  window.addEventListener(leavingApp, onPurpose)
  get.addFinalizer(() => {
    window.removeEventListener("beforeunload", ask)
    window.removeEventListener(leavingApp, onPurpose)
  })
})
