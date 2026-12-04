/**
 * Who is signed in, for the app's shell: the access screens' session (`@inventory/access-web/Session/Session.runtime`),
 * told once where this app asks for the session and what it starts for a signed-in member, as this module loads. It
 * exports nothing: the shell imports it for that one call. This module is in the first download: it brings neither the
 * API client nor the contract.
 *
 * @packageDocumentation
 */

import { configureSession } from "@inventory/access-web/Session/Session.runtime"
import { startProgressWrites } from "@inventory/review/SavedProgress/ProgressWrites.browser"

import { preload } from "@/Shell/Preload.browser"

import { sessionPath } from "../../api/v1/Version.data.ts"

// The workspace's code and the first screen's data are asked for the moment someone is known to be signed in.
configureSession({ sessionPath, onSignedIn: preload, onSettledMember: startProgressWrites })
