-- Bind each member's upload key to the one upload it began, so a begin sent again is always answered that upload.
--   uploadAttempt: one row a key of one member, the upload's id and the digest of the start it was first sent with.
-- A row outlives its pending upload and the import it became. Only the organization's departure removes it.
CREATE TABLE `uploadAttempt` (
	`organizationId` text NOT NULL,
	`memberId` text NOT NULL,
	`key` text NOT NULL,
	`uploadId` text NOT NULL,
	`digest` text NOT NULL,
	CONSTRAINT `uploadAttempt_pk` PRIMARY KEY(`organizationId`, `memberId`, `key`),
	CONSTRAINT `fk_uploadAttempt_organizationId_memberId_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`memberId`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_uploadAttempt_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "uploadAttempt_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "uploadAttempt_memberId_encoded" CHECK(typeof("memberId") = 'text'),
	CONSTRAINT "uploadAttempt_key_encoded" CHECK(typeof("key") = 'text' AND "key" <> '' AND length("key") <= 64),
	CONSTRAINT "uploadAttempt_uploadId_encoded" CHECK(typeof("uploadId") = 'text'),
	CONSTRAINT "uploadAttempt_digest_encoded" CHECK(typeof("digest") = 'text')
);
