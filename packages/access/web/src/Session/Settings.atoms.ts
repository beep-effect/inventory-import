/**
 * Translated account navigation and browser actions.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { readerWording } from "@inventory/client/Reader.atoms"

import { settingsBook } from "./Settings.catalog.ts"

/**
 * The settings labels in the current reader's language.
 *
 * @category getters
 */
export const settingsLabels = Atom.map(readerWording, (words) => words.say(settingsBook))
