/**
 * The columns of a team, a team membership and a defined role, shared by the D1 tables and the PostgreSQL trial
 * schema. Each database passes its own column builders.
 *
 * @packageDocumentation
 */

interface Referencing<T> {
  references(column: () => unknown, actions: { readonly onDelete: "cascade" }): T
}

interface TextColumn<T> {
  primaryKey(): T
  notNull(): T & Referencing<T>
  unique(): T
}

interface IntegerColumn<T> {
  notNull(): { default(value: number): T }
}

interface TimeColumn<T> {
  notNull(): T
}

/**
 * Columns of `team`.
 *
 * @category constructors
 */
export const teamColumns = <T, I, Built extends { notNull(): Stored }, Stored>(
  text: (name: string) => TextColumn<T>,
  integer: (name: string) => IntegerColumn<I>,
  at: (name: string) => Built,
  organization: { readonly id: unknown }
) => ({
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  memberCount: integer("memberCount").notNull().default(0),
  organizationId: text("organizationId")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  createdAt: at("createdAt").notNull(),
  updatedAt: at("updatedAt")
})

/**
 * Columns of `teamMember`.
 *
 * @category constructors
 */
export const teamMemberColumns = <T, D>(
  text: (name: string) => TextColumn<T>,
  at: (name: string) => TimeColumn<D>,
  team: { readonly id: unknown },
  user: { readonly id: unknown }
) => ({
  id: text("id").primaryKey(),
  teamId: text("teamId")
    .notNull()
    .references(() => team.id, { onDelete: "cascade" }),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  membershipKey: text("membershipKey").unique(),
  createdAt: at("createdAt").notNull()
})

/**
 * Columns of `organizationRole`. `createdAt` differs by database, so the caller supplies it.
 *
 * @category constructors
 */
export const organizationRoleColumns = <T, C>(
  text: (name: string) => TextColumn<T>,
  organization: { readonly id: unknown },
  createdAt: C,
  updatedAt: C
) => ({
  id: text("id").primaryKey(),
  organizationId: text("organizationId")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  permission: text("permission").notNull(),
  base: text("base").notNull(),
  createdAt,
  updatedAt
})
