---
type: Decision
title: "The confirmer receives the import correction"
date: 2026-12-23
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
governs:
  - packages/catalog/domain/src/Import/ImportNoticeRecipient.view.ts#ImportNoticeRecipient
  - packages/catalog/domain/src/Import/MailOnConfirm.policy.ts#MailOnConfirm
options:
  - "The person who confirmed"
  - "The person who took it back"
  - "Both of them"
recommended: "The person who confirmed"
answer: "The person who confirmed"
---

**Question.** Who gets the correction when an import is taken back?

**Answer.** I chose the person who confirmed. The agent recommended the same. Both messages give the final
counts shown on the Result step. Wait for the item writes and the take-back walk to finish before sending
their respective messages. Use the test mailer only. The sender and wording still need my approval.

**Why.** The person who received the original result needs the correction even when someone else takes
the import back. Sending it only to the person who took it back could leave the original recipient with
a stale result. Sending it to both would add a recipient who may already have seen the take-back result.
