/**
 * Which signed-out view ({@link SignInView}) and which form ({@link ShownForm}) the sign-in card shows. On the
 * signed-out page they are read from the address and opened by going to theirs; in the dialog that adds an account
 * to a signed-in page they are held in memory, so the page behind keeps its address.
 *
 * **Details**
 *
 * decision: 2026-12-16-each-signed-out-view-has-its-own-address
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/effect-ui/src/auth-view-paths.ts#L1

import * as P from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"

import { location } from "@inventory/ui/Route.atoms"
import { navigate } from "@inventory/ui/Route.browser"

import { sessionView } from "../Session/Session.atoms.ts"
import { SessionView } from "../Session/values/SessionView.value.ts"
import { addressOfForm, addressOfView, formOfPath, viewOfPath } from "./SignInAddress.rules.ts"
import { ShownForm } from "./values/ShownForm.value.ts"
import { SignInView } from "./values/SignInView.value.ts"

const signedOut = SessionView.isAnyOf(["Loading", "SignedOut"])

/** Nobody is signed in on this page yet, so the address is the sign-in card's; with no page (a test), memory is. */
const onSignedOutPage = (view: SessionView) => !P.isUndefined(globalThis.window) && signedOut(view)

const heldView = Atom.make<SignInView>(SignInView.Enum.Password)

const heldForm = Atom.make<ShownForm>(ShownForm.Enum.SignIn)

/**
 * The view shown: the result of {@link viewOfPath} on the signed-out page, else the one opened in the dialog.
 * Setting it goes to the address built by {@link addressOfView}, carrying where the person was going.
 *
 * @category constants
 */
export const signInView: Atom.Writable<SignInView, SignInView> = Atom.writable(
  (get) => (onSignedOutPage(get(sessionView)) ? viewOfPath(get(location).path) : get(heldView)),
  (context, view: SignInView) => {
    if (onSignedOutPage(context.get(sessionView)))
      return navigate(addressOfView({ view, at: context.get(location) }), { replace: false })
    context.set(heldView, view)
  }
)

/**
 * The form shown for signing in or making an account follows the same rules as {@link signInView}. On a signed-out
 * page, {@link formOfPath} reads the form from the path and {@link addressOfForm} builds the path to visit on a change.
 * In a dialog, the selection stays local.
 *
 * @category constants
 */
export const shownForm: Atom.Writable<ShownForm, ShownForm> = Atom.writable(
  (get) => (onSignedOutPage(get(sessionView)) ? formOfPath(get(location).path) : get(heldForm)),
  (context, form: ShownForm) => {
    if (onSignedOutPage(context.get(sessionView)))
      return navigate(addressOfForm({ form, at: context.get(location) }), { replace: false })
    context.set(heldForm, form)
  }
)
