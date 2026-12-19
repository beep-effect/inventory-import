/**
 * Reads a signed-out view from the address and writes the address of a view, carrying where the person was going.
 * The one thing not to break: a return address is followed only when {@link isSafeReturn} accepts it as a path of
 * this site, never another origin.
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
 * The {@link SignInView} an address opens: the match in {@link signInPaths}, or the password form anywhere else.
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
 * The {@link ShownForm} an address opens: making an account at {@link signUpPath}, signing in anywhere else.
 *
 * @category getters
 */
export const formOfPath = (path: string): ShownForm =>
  path === signUpPath ? ShownForm.Enum.SignUp : ShownForm.Enum.SignIn

const returnOrigin = "https://inventory.invalid"

/**
 * True for a return address the page may follow: a path of this site outside the routes listed in {@link signedOutPrefixes}. `//host` and `/\host` are another origin to a browser, so they are refused with every
 * address that does not start with one `/`.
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
 * On a path matching {@link signedOutPrefixes}, return to the address under {@link returnKey} after sign-in.
 * On other pages, keep the current path and query. Fall back to `/` if the return address is missing or
 * {@link isSafeReturn} rejects the return address or current path.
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

/** A signed-out path carries the result of {@link returnAddressOf} under {@link returnKey} unless it
 * points to the first page. */
const carrying = ({ path, at }: { readonly path: string; readonly at: At }): string => {
  const to = returnAddressOf(at)
  return to === "/" ? path : `${path}?${new URLSearchParams([[returnKey, to]]).toString()}`
}

/**
 * The address that opens a {@link SignInView} from the current page. The password form uses {@link returnAddressOf}
 * and other views use their paths in {@link signInPaths}. Those paths carry the return address in the
 * {@link returnKey} query parameter unless the destination is `/`.
 *
 * @category getters
 */
export const addressOfView = ({ view, at }: { readonly view: SignInView; readonly at: At }): string =>
  SignInView.matchOrElse(view, { Password: () => returnAddressOf(at) }, (other) =>
    carrying({ path: signInPaths[other], at })
  )

/**
 * The address that shows a {@link ShownForm} from where the page is. Signing in uses {@link returnAddressOf} and
 * making an account uses {@link signUpPath}. The sign-up URL includes the return address under
 * {@link returnKey} unless the destination is `/`.
 *
 * @category getters
 */
export const addressOfForm = ({ form, at }: { readonly form: ShownForm; readonly at: At }): string =>
  ShownForm.match(form, { SignIn: () => returnAddressOf(at), SignUp: () => carrying({ path: signUpPath, at }) })

/**
 * After sign-in, use {@link returnAddressOf} when the current path matches a prefix in {@link signedOutPrefixes}
 * or lies below it. Otherwise there is no redirect.
 *
 * @category getters
 */
export const leavingSignIn = (at: At): O.Option<string> =>
  isSignedOutPath(at.path) ? O.some(returnAddressOf(at)) : O.none()
