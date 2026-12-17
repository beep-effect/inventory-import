/**
 * Reads a signed-out view from the address and writes the address of a view, carrying where the person was going. The
 * one thing not to break: a return address is followed only when it is a path of this site, never another origin.
 *
 * **Details**
 *
 * decision: 2026-12-16-each-signed-out-view-has-its-own-address
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/effect-ui/src/auth-view-paths.ts#L1

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { returnKey, signInPaths, signUpPath, signedOutPrefixes } from "./SignInAddress.data.ts"
import { ShownForm } from "./values/ShownForm.value.ts"
import { SignInView } from "./values/SignInView.value.ts"

/**
 * Where the page is: its path and its query.
 *
 * @category models
 */
export type At = { readonly path: string; readonly params: URLSearchParams }

const isSignedOutPath = (path: string) =>
  A.some(signedOutPrefixes, (prefix) => path === prefix || Str.startsWith(`${prefix}/`)(path))

/**
 * The view an address opens: the one whose path it is, or the password form anywhere else.
 *
 * @category getters
 */
export const viewOfPath = (path: string): SignInView =>
  R.findFirst(signInPaths, (viewPath) => viewPath === path).pipe(
    O.match({
      onNone: () => SignInView.Enum.Password,
      onSome: ([view]) => (SignInView.is(view) ? view : SignInView.Enum.Password)
    })
  )

/**
 * The form an address opens: making an account at its path, signing in anywhere else.
 *
 * @category getters
 */
export const formOfPath = (path: string): ShownForm =>
  path === signUpPath ? ShownForm.Enum.SignUp : ShownForm.Enum.SignIn

const returnOrigin = "https://inventory.invalid"

/**
 * True for a return address the page may follow: a path of this site that is no signed-out view. `//host` and
 * `/\host` are another origin to a browser, so they are refused with every address that does not start with one `/`.
 *
 * @category predicates
 */
export const isSafeReturn = (to: string): boolean =>
  Str.startsWith("/")(to) &&
  !Str.startsWith("//")(to) &&
  !Str.startsWith("/\\")(to) &&
  !/[\t\r\n]/.test(to) &&
  !isSignedOutPath(new URL(to, returnOrigin).pathname)

/**
 * Where the person goes once signed in: where they were, when that is no signed-out view; else the return address the
 * view carries; else the first page.
 *
 * @category getters
 */
export const returnAddressOf = (at: At): string => {
  if (!isSignedOutPath(at.path)) {
    const query = at.params.toString()
    if (!isSafeReturn(at.path)) return "/"
    return Str.isEmpty(query) ? at.path : `${at.path}?${query}`
  }
  return O.fromNullishOr(at.params.get(returnKey)).pipe(
    O.match({ onNone: () => "/", onSome: (to) => (isSafeReturn(to) ? to : "/") })
  )
}

/** A signed-out path with the return address it carries, which is left out when it is the first page. */
const carrying = ({ path, at }: { readonly path: string; readonly at: At }): string => {
  const to = returnAddressOf(at)
  return to === "/" ? path : `${path}?${new URLSearchParams([[returnKey, to]]).toString()}`
}

/**
 * The address that opens a view from where the page is: the password form goes back to where the person was going.
 *
 * @category getters
 */
export const addressOfView = ({ view, at }: { readonly view: SignInView; readonly at: At }): string =>
  SignInView.matchOrElse(view, { Password: () => returnAddressOf(at) }, (other) =>
    carrying({ path: signInPaths[other], at })
  )

/**
 * The address that shows a form from where the page is.
 *
 * @category getters
 */
export const addressOfForm = ({ form, at }: { readonly form: ShownForm; readonly at: At }): string =>
  ShownForm.match(form, { SignIn: () => returnAddressOf(at), SignUp: () => carrying({ path: signUpPath, at }) })

/**
 * Where a page that has just been signed in goes: none when it is not on a signed-out view.
 *
 * @category getters
 */
export const leavingSignIn = (at: At): O.Option<string> =>
  isSignedOutPath(at.path) ? O.some(returnAddressOf(at)) : O.none()
