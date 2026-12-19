/**
 * The signed-out card follows the current reader's language.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { readerWording } from "@inventory/client/Reader.atoms"

import { signInBook } from "./SignInWords.catalog.ts"

/**
 * Word a sign-in label from {@link signInBook} with {@link readerWording} for the current reader.
 *
 * @category constants
 */
export const signInLabels = Atom.map(readerWording, (words) => words.say(signInBook))
