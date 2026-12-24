---
type: Decision
title: "A departed member gets no import mail"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
governs:
  - packages/catalog/domain/src/Import/MailOnConfirm.policy.ts#MailOnConfirm
  - packages/access/host/src/NoticeRecipients.adapter.ts#NoticeRecipientsD1
options:
  - "Send nothing"
  - "Send it to who took it back"
  - "Send it to them anyway"
recommended: "Send nothing"
answer: "Send nothing"
---

**Question.** Who gets the import mail when the person who confirmed the import has since left the organization?

**Answer.** I chose to send nothing. The agent recommended the same. A person who left the organization gets
neither the result nor the correction, and nobody else gets it in their place. The Result step still shows the
take-back. Anyone else who confirmed part of the same import and is still a member gets their own mail.

This adds to [the confirmer receives the import correction](2026-12-23-the-confirmer-receives-the-import-correction.md).
