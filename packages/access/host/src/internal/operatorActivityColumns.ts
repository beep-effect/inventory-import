/**
 * The `operatorActivity` columns both stores share. Each store passes its own `text` and its instant column.
 *
 * @packageDocumentation
 */

/**
 * Who did the action, who it was about, and the instant the store records.
 *
 * @category constructors
 */
export const operatorActivityFields = <Id, Required, Instant>(
  text: (name: string) => { readonly primaryKey: () => Id; readonly notNull: () => Required },
  createdAt: Instant
) => ({
  id: text("id").primaryKey(),
  operatorId: text("operatorId").notNull(),
  operatorName: text("operatorName").notNull(),
  memberId: text("memberId").notNull(),
  memberName: text("memberName").notNull(),
  action: text("action").notNull(),
  createdAt
})
