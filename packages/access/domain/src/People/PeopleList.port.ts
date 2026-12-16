/**
 * Where the access model's `People` query reads an organization's people: the members who are in, by name, as the
 * People page shows them. The one thing not to break: a list names one organization, and nothing of another is read.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * What {@link PeopleList} does.
 *
 * @category services
 */
export interface PeopleListShape {
  /** Everyone in the organization now, by name, then by member id: a removed member is not listed. */
  readonly list: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Person>, StorageUnavailable>
}

/**
 * An organization's people, as the `People` query answers them
 *
 * **Details**
 *
 * On D1 it reads the rows `MemberRows` writes and the names of their accounts through Better Auth's adapter, the same
 * read the People page makes today, so the page and the query answer alike. In memory it reads the rows the
 * projection's twin keeps.
 *
 * **Gotchas**
 *
 * It fails only when storage is unreachable. It does not check who asks: the query's handler names the organization
 * from the session.
 *
 * @see {@link PeopleListShape} for the organization-scoped lookup a store must implement
 * @category services
 */
export class PeopleList extends Context.Service<PeopleList, PeopleListShape>()($I.id("PeopleList")) {}
