-- Child rows are copied aside before any parent is rebuilt. Dropping a parent with foreign keys on cascades into its children, including a child already copied into its new table.
CREATE TABLE `__keep_oauthAccessToken` AS SELECT * FROM `oauthAccessToken`;--> statement-breakpoint
CREATE TABLE `__keep_oauthClientResource` AS SELECT * FROM `oauthClientResource`;--> statement-breakpoint
CREATE TABLE `__keep_oauthConsent` AS SELECT * FROM `oauthConsent`;--> statement-breakpoint
CREATE TABLE `__keep_oauthRefreshToken` AS SELECT * FROM `oauthRefreshToken`;--> statement-breakpoint
CREATE TABLE `__keep_teamMember` AS SELECT * FROM `teamMember`;--> statement-breakpoint
CREATE TABLE `__new_jwks` (
	`id` text PRIMARY KEY NOT NULL,
	`publicKey` text NOT NULL,
	`privateKey` text NOT NULL,
	`createdAt` date NOT NULL,
	`expiresAt` date,
	`alg` text,
	`crv` text,
	CONSTRAINT "jwks_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "jwks_publicKey_text" CHECK("publicKey" IS NULL OR typeof("publicKey") = 'text'),
	CONSTRAINT "jwks_privateKey_text" CHECK("privateKey" IS NULL OR typeof("privateKey") = 'text'),
	CONSTRAINT "jwks_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "jwks_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt"),
	CONSTRAINT "jwks_alg_text" CHECK("alg" IS NULL OR typeof("alg") = 'text'),
	CONSTRAINT "jwks_crv_text" CHECK("crv" IS NULL OR typeof("crv") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_jwks`(`id`, `publicKey`, `privateKey`, `createdAt`, `expiresAt`, `alg`, `crv`) SELECT `id`, `publicKey`, `privateKey`, `createdAt`, `expiresAt`, `alg`, `crv` FROM `jwks`;--> statement-breakpoint
DROP TABLE `jwks`;--> statement-breakpoint
ALTER TABLE `__new_jwks` RENAME TO `jwks`;--> statement-breakpoint
CREATE TABLE `__new_oauthAccessToken` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL UNIQUE,
	`clientId` text NOT NULL,
	`sessionId` text,
	`userId` text,
	`referenceId` text,
	`authorizationCodeId` text,
	`resources` text,
	`requestedUserInfoClaims` text,
	`refreshId` text,
	`expiresAt` date NOT NULL,
	`createdAt` date NOT NULL,
	`revoked` date,
	`confirmation` text,
	`scopes` text NOT NULL,
	CONSTRAINT `fk_oauthAccessToken_clientId_oauthClient_clientId_fk` FOREIGN KEY (`clientId`) REFERENCES `oauthClient`(`clientId`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauthAccessToken_sessionId_session_id_fk` FOREIGN KEY (`sessionId`) REFERENCES `session`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_oauthAccessToken_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauthAccessToken_refreshId_oauthRefreshToken_id_fk` FOREIGN KEY (`refreshId`) REFERENCES `oauthRefreshToken`(`id`) ON DELETE CASCADE,
	CONSTRAINT "oauthAccessToken_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthAccessToken_token_text" CHECK("token" IS NULL OR typeof("token") = 'text'),
	CONSTRAINT "oauthAccessToken_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "oauthAccessToken_sessionId_text" CHECK("sessionId" IS NULL OR typeof("sessionId") = 'text'),
	CONSTRAINT "oauthAccessToken_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "oauthAccessToken_referenceId_text" CHECK("referenceId" IS NULL OR typeof("referenceId") = 'text'),
	CONSTRAINT "oauthAccessToken_authorizationCodeId_text" CHECK("authorizationCodeId" IS NULL OR typeof("authorizationCodeId") = 'text'),
	CONSTRAINT "oauthAccessToken_resources_text" CHECK("resources" IS NULL OR typeof("resources") = 'text'),
	CONSTRAINT "oauthAccessToken_requestedUserInfoClaims_text" CHECK("requestedUserInfoClaims" IS NULL OR typeof("requestedUserInfoClaims") = 'text'),
	CONSTRAINT "oauthAccessToken_refreshId_text" CHECK("refreshId" IS NULL OR typeof("refreshId") = 'text'),
	CONSTRAINT "oauthAccessToken_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt"),
	CONSTRAINT "oauthAccessToken_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "oauthAccessToken_revoked_instant" CHECK("revoked" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "revoked", '+0 days') IS "revoked"),
	CONSTRAINT "oauthAccessToken_confirmation_text" CHECK("confirmation" IS NULL OR typeof("confirmation") = 'text'),
	CONSTRAINT "oauthAccessToken_scopes_text" CHECK("scopes" IS NULL OR typeof("scopes") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_oauthAccessToken`(`id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `refreshId`, `expiresAt`, `createdAt`, `revoked`, `confirmation`, `scopes`) SELECT `id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `refreshId`, `expiresAt`, `createdAt`, `revoked`, `confirmation`, `scopes` FROM `oauthAccessToken`;--> statement-breakpoint
DROP TABLE `oauthAccessToken`;--> statement-breakpoint
ALTER TABLE `__new_oauthAccessToken` RENAME TO `oauthAccessToken`;--> statement-breakpoint
CREATE TABLE `__new_oauthClient` (
	`id` text PRIMARY KEY NOT NULL,
	`clientId` text NOT NULL UNIQUE,
	`clientSecret` text,
	`clientDiscoveryId` text,
	`disabled` integer,
	`skipConsent` integer,
	`enableEndSession` integer,
	`subjectType` text,
	`scopes` text,
	`clientCredentialsScopes` text,
	`userId` text,
	`createdAt` date,
	`updatedAt` date,
	`name` text,
	`uri` text,
	`icon` text,
	`contacts` text,
	`tos` text,
	`policy` text,
	`softwareId` text,
	`softwareVersion` text,
	`softwareStatement` text,
	`redirectUris` text NOT NULL,
	`postLogoutRedirectUris` text,
	`backchannelLogoutUri` text,
	`backchannelLogoutSessionRequired` integer,
	`tokenEndpointAuthMethod` text,
	`applicationType` text,
	`jwks` text,
	`jwksUri` text,
	`grantTypes` text,
	`responseTypes` text,
	`requirePKCE` integer,
	`dpopBoundAccessTokens` integer,
	`referenceId` text,
	`metadata` text,
	CONSTRAINT `fk_oauthClient_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "oauthClient_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthClient_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "oauthClient_clientSecret_text" CHECK("clientSecret" IS NULL OR typeof("clientSecret") = 'text'),
	CONSTRAINT "oauthClient_clientDiscoveryId_text" CHECK("clientDiscoveryId" IS NULL OR typeof("clientDiscoveryId") = 'text'),
	CONSTRAINT "oauthClient_disabled_integer" CHECK("disabled" IS NULL OR typeof("disabled") = 'integer'),
	CONSTRAINT "oauthClient_skipConsent_integer" CHECK("skipConsent" IS NULL OR typeof("skipConsent") = 'integer'),
	CONSTRAINT "oauthClient_enableEndSession_integer" CHECK("enableEndSession" IS NULL OR typeof("enableEndSession") = 'integer'),
	CONSTRAINT "oauthClient_subjectType_text" CHECK("subjectType" IS NULL OR typeof("subjectType") = 'text'),
	CONSTRAINT "oauthClient_scopes_text" CHECK("scopes" IS NULL OR typeof("scopes") = 'text'),
	CONSTRAINT "oauthClient_clientCredentialsScopes_text" CHECK("clientCredentialsScopes" IS NULL OR typeof("clientCredentialsScopes") = 'text'),
	CONSTRAINT "oauthClient_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "oauthClient_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "oauthClient_updatedAt_instant" CHECK("updatedAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt"),
	CONSTRAINT "oauthClient_name_text" CHECK("name" IS NULL OR typeof("name") = 'text'),
	CONSTRAINT "oauthClient_uri_text" CHECK("uri" IS NULL OR typeof("uri") = 'text'),
	CONSTRAINT "oauthClient_icon_text" CHECK("icon" IS NULL OR typeof("icon") = 'text'),
	CONSTRAINT "oauthClient_contacts_text" CHECK("contacts" IS NULL OR typeof("contacts") = 'text'),
	CONSTRAINT "oauthClient_tos_text" CHECK("tos" IS NULL OR typeof("tos") = 'text'),
	CONSTRAINT "oauthClient_policy_text" CHECK("policy" IS NULL OR typeof("policy") = 'text'),
	CONSTRAINT "oauthClient_softwareId_text" CHECK("softwareId" IS NULL OR typeof("softwareId") = 'text'),
	CONSTRAINT "oauthClient_softwareVersion_text" CHECK("softwareVersion" IS NULL OR typeof("softwareVersion") = 'text'),
	CONSTRAINT "oauthClient_softwareStatement_text" CHECK("softwareStatement" IS NULL OR typeof("softwareStatement") = 'text'),
	CONSTRAINT "oauthClient_redirectUris_text" CHECK("redirectUris" IS NULL OR typeof("redirectUris") = 'text'),
	CONSTRAINT "oauthClient_postLogoutRedirectUris_text" CHECK("postLogoutRedirectUris" IS NULL OR typeof("postLogoutRedirectUris") = 'text'),
	CONSTRAINT "oauthClient_backchannelLogoutUri_text" CHECK("backchannelLogoutUri" IS NULL OR typeof("backchannelLogoutUri") = 'text'),
	CONSTRAINT "oauthClient_backchannelLogoutSessionRequired_integer" CHECK("backchannelLogoutSessionRequired" IS NULL OR typeof("backchannelLogoutSessionRequired") = 'integer'),
	CONSTRAINT "oauthClient_tokenEndpointAuthMethod_text" CHECK("tokenEndpointAuthMethod" IS NULL OR typeof("tokenEndpointAuthMethod") = 'text'),
	CONSTRAINT "oauthClient_applicationType_text" CHECK("applicationType" IS NULL OR typeof("applicationType") = 'text'),
	CONSTRAINT "oauthClient_jwks_text" CHECK("jwks" IS NULL OR typeof("jwks") = 'text'),
	CONSTRAINT "oauthClient_jwksUri_text" CHECK("jwksUri" IS NULL OR typeof("jwksUri") = 'text'),
	CONSTRAINT "oauthClient_grantTypes_text" CHECK("grantTypes" IS NULL OR typeof("grantTypes") = 'text'),
	CONSTRAINT "oauthClient_responseTypes_text" CHECK("responseTypes" IS NULL OR typeof("responseTypes") = 'text'),
	CONSTRAINT "oauthClient_requirePKCE_integer" CHECK("requirePKCE" IS NULL OR typeof("requirePKCE") = 'integer'),
	CONSTRAINT "oauthClient_dpopBoundAccessTokens_integer" CHECK("dpopBoundAccessTokens" IS NULL OR typeof("dpopBoundAccessTokens") = 'integer'),
	CONSTRAINT "oauthClient_referenceId_text" CHECK("referenceId" IS NULL OR typeof("referenceId") = 'text'),
	CONSTRAINT "oauthClient_metadata_text" CHECK("metadata" IS NULL OR typeof("metadata") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_oauthClient`(`id`, `clientId`, `clientSecret`, `clientDiscoveryId`, `disabled`, `skipConsent`, `enableEndSession`, `subjectType`, `scopes`, `clientCredentialsScopes`, `userId`, `createdAt`, `updatedAt`, `name`, `uri`, `icon`, `contacts`, `tos`, `policy`, `softwareId`, `softwareVersion`, `softwareStatement`, `redirectUris`, `postLogoutRedirectUris`, `backchannelLogoutUri`, `backchannelLogoutSessionRequired`, `tokenEndpointAuthMethod`, `applicationType`, `jwks`, `jwksUri`, `grantTypes`, `responseTypes`, `requirePKCE`, `dpopBoundAccessTokens`, `referenceId`, `metadata`) SELECT `id`, `clientId`, `clientSecret`, `clientDiscoveryId`, `disabled`, `skipConsent`, `enableEndSession`, `subjectType`, `scopes`, `clientCredentialsScopes`, `userId`, `createdAt`, `updatedAt`, `name`, `uri`, `icon`, `contacts`, `tos`, `policy`, `softwareId`, `softwareVersion`, `softwareStatement`, `redirectUris`, `postLogoutRedirectUris`, `backchannelLogoutUri`, `backchannelLogoutSessionRequired`, `tokenEndpointAuthMethod`, `applicationType`, `jwks`, `jwksUri`, `grantTypes`, `responseTypes`, `requirePKCE`, `dpopBoundAccessTokens`, `referenceId`, `metadata` FROM `oauthClient`;--> statement-breakpoint
DROP TABLE `oauthClient`;--> statement-breakpoint
ALTER TABLE `__new_oauthClient` RENAME TO `oauthClient`;--> statement-breakpoint
CREATE TABLE `__new_oauthClientAssertion` (
	`id` text PRIMARY KEY NOT NULL,
	`expiresAt` date NOT NULL,
	CONSTRAINT "oauthClientAssertion_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthClientAssertion_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt")
);
--> statement-breakpoint
INSERT INTO `__new_oauthClientAssertion`(`id`, `expiresAt`) SELECT `id`, `expiresAt` FROM `oauthClientAssertion`;--> statement-breakpoint
DROP TABLE `oauthClientAssertion`;--> statement-breakpoint
ALTER TABLE `__new_oauthClientAssertion` RENAME TO `oauthClientAssertion`;--> statement-breakpoint
CREATE TABLE `__new_oauthClientResource` (
	`id` text PRIMARY KEY NOT NULL,
	`clientId` text NOT NULL,
	`resourceId` text NOT NULL,
	`metadata` text,
	`createdAt` date,
	CONSTRAINT `fk_oauthClientResource_clientId_oauthClient_clientId_fk` FOREIGN KEY (`clientId`) REFERENCES `oauthClient`(`clientId`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauthClientResource_resourceId_oauthResource_identifier_fk` FOREIGN KEY (`resourceId`) REFERENCES `oauthResource`(`identifier`) ON DELETE CASCADE,
	CONSTRAINT "oauthClientResource_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthClientResource_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "oauthClientResource_resourceId_text" CHECK("resourceId" IS NULL OR typeof("resourceId") = 'text'),
	CONSTRAINT "oauthClientResource_metadata_text" CHECK("metadata" IS NULL OR typeof("metadata") = 'text'),
	CONSTRAINT "oauthClientResource_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt")
);
--> statement-breakpoint
INSERT INTO `__new_oauthClientResource`(`id`, `clientId`, `resourceId`, `metadata`, `createdAt`) SELECT `id`, `clientId`, `resourceId`, `metadata`, `createdAt` FROM `oauthClientResource`;--> statement-breakpoint
DROP TABLE `oauthClientResource`;--> statement-breakpoint
ALTER TABLE `__new_oauthClientResource` RENAME TO `oauthClientResource`;--> statement-breakpoint
CREATE TABLE `__new_oauthConsent` (
	`id` text PRIMARY KEY NOT NULL,
	`clientId` text NOT NULL,
	`userId` text,
	`referenceId` text,
	`resources` text,
	`requestedUserInfoClaims` text,
	`scopes` text NOT NULL,
	`createdAt` date NOT NULL,
	`updatedAt` date NOT NULL,
	CONSTRAINT `fk_oauthConsent_clientId_oauthClient_clientId_fk` FOREIGN KEY (`clientId`) REFERENCES `oauthClient`(`clientId`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauthConsent_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "oauthConsent_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthConsent_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "oauthConsent_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "oauthConsent_referenceId_text" CHECK("referenceId" IS NULL OR typeof("referenceId") = 'text'),
	CONSTRAINT "oauthConsent_resources_text" CHECK("resources" IS NULL OR typeof("resources") = 'text'),
	CONSTRAINT "oauthConsent_requestedUserInfoClaims_text" CHECK("requestedUserInfoClaims" IS NULL OR typeof("requestedUserInfoClaims") = 'text'),
	CONSTRAINT "oauthConsent_scopes_text" CHECK("scopes" IS NULL OR typeof("scopes") = 'text'),
	CONSTRAINT "oauthConsent_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "oauthConsent_updatedAt_instant" CHECK("updatedAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")
);
--> statement-breakpoint
INSERT INTO `__new_oauthConsent`(`id`, `clientId`, `userId`, `referenceId`, `resources`, `requestedUserInfoClaims`, `scopes`, `createdAt`, `updatedAt`) SELECT `id`, `clientId`, `userId`, `referenceId`, `resources`, `requestedUserInfoClaims`, `scopes`, `createdAt`, `updatedAt` FROM `oauthConsent`;--> statement-breakpoint
DROP TABLE `oauthConsent`;--> statement-breakpoint
ALTER TABLE `__new_oauthConsent` RENAME TO `oauthConsent`;--> statement-breakpoint
CREATE TABLE `__new_oauthRefreshToken` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL UNIQUE,
	`clientId` text NOT NULL,
	`sessionId` text,
	`userId` text NOT NULL,
	`referenceId` text,
	`authorizationCodeId` text,
	`resources` text,
	`requestedUserInfoClaims` text,
	`expiresAt` date NOT NULL,
	`createdAt` date NOT NULL,
	`revoked` date,
	`rotatedAt` date,
	`rotationReplayResponse` text,
	`rotationReplayExpiresAt` date,
	`authTime` date,
	`confirmation` text,
	`scopes` text NOT NULL,
	CONSTRAINT `fk_oauthRefreshToken_clientId_oauthClient_clientId_fk` FOREIGN KEY (`clientId`) REFERENCES `oauthClient`(`clientId`) ON DELETE CASCADE,
	CONSTRAINT `fk_oauthRefreshToken_sessionId_session_id_fk` FOREIGN KEY (`sessionId`) REFERENCES `session`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_oauthRefreshToken_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "oauthRefreshToken_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthRefreshToken_token_text" CHECK("token" IS NULL OR typeof("token") = 'text'),
	CONSTRAINT "oauthRefreshToken_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "oauthRefreshToken_sessionId_text" CHECK("sessionId" IS NULL OR typeof("sessionId") = 'text'),
	CONSTRAINT "oauthRefreshToken_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "oauthRefreshToken_referenceId_text" CHECK("referenceId" IS NULL OR typeof("referenceId") = 'text'),
	CONSTRAINT "oauthRefreshToken_authorizationCodeId_text" CHECK("authorizationCodeId" IS NULL OR typeof("authorizationCodeId") = 'text'),
	CONSTRAINT "oauthRefreshToken_resources_text" CHECK("resources" IS NULL OR typeof("resources") = 'text'),
	CONSTRAINT "oauthRefreshToken_requestedUserInfoClaims_text" CHECK("requestedUserInfoClaims" IS NULL OR typeof("requestedUserInfoClaims") = 'text'),
	CONSTRAINT "oauthRefreshToken_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt"),
	CONSTRAINT "oauthRefreshToken_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "oauthRefreshToken_revoked_instant" CHECK("revoked" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "revoked", '+0 days') IS "revoked"),
	CONSTRAINT "oauthRefreshToken_rotatedAt_instant" CHECK("rotatedAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "rotatedAt", '+0 days') IS "rotatedAt"),
	CONSTRAINT "oauthRefreshToken_rotationReplayResponse_text" CHECK("rotationReplayResponse" IS NULL OR typeof("rotationReplayResponse") = 'text'),
	CONSTRAINT "oauthRefreshToken_rotationReplayExpiresAt_instant" CHECK("rotationReplayExpiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "rotationReplayExpiresAt", '+0 days') IS "rotationReplayExpiresAt"),
	CONSTRAINT "oauthRefreshToken_authTime_instant" CHECK("authTime" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "authTime", '+0 days') IS "authTime"),
	CONSTRAINT "oauthRefreshToken_confirmation_text" CHECK("confirmation" IS NULL OR typeof("confirmation") = 'text'),
	CONSTRAINT "oauthRefreshToken_scopes_text" CHECK("scopes" IS NULL OR typeof("scopes") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_oauthRefreshToken`(`id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `expiresAt`, `createdAt`, `revoked`, `rotatedAt`, `rotationReplayResponse`, `rotationReplayExpiresAt`, `authTime`, `confirmation`, `scopes`) SELECT `id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `expiresAt`, `createdAt`, `revoked`, `rotatedAt`, `rotationReplayResponse`, `rotationReplayExpiresAt`, `authTime`, `confirmation`, `scopes` FROM `oauthRefreshToken`;--> statement-breakpoint
DROP TABLE `oauthRefreshToken`;--> statement-breakpoint
ALTER TABLE `__new_oauthRefreshToken` RENAME TO `oauthRefreshToken`;--> statement-breakpoint
CREATE TABLE `__new_oauthResource` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL UNIQUE,
	`name` text NOT NULL,
	`accessTokenTtl` integer,
	`refreshTokenTtl` integer,
	`signingAlgorithm` text,
	`signingKeyId` text,
	`allowedScopes` text,
	`customClaims` text,
	`dpopBoundAccessTokensRequired` integer,
	`disabled` integer,
	`createdAt` date,
	`updatedAt` date,
	`policyVersion` integer,
	`metadata` text,
	CONSTRAINT "oauthResource_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "oauthResource_identifier_text" CHECK("identifier" IS NULL OR typeof("identifier") = 'text'),
	CONSTRAINT "oauthResource_name_text" CHECK("name" IS NULL OR typeof("name") = 'text'),
	CONSTRAINT "oauthResource_accessTokenTtl_integer" CHECK("accessTokenTtl" IS NULL OR typeof("accessTokenTtl") = 'integer'),
	CONSTRAINT "oauthResource_refreshTokenTtl_integer" CHECK("refreshTokenTtl" IS NULL OR typeof("refreshTokenTtl") = 'integer'),
	CONSTRAINT "oauthResource_signingAlgorithm_text" CHECK("signingAlgorithm" IS NULL OR typeof("signingAlgorithm") = 'text'),
	CONSTRAINT "oauthResource_signingKeyId_text" CHECK("signingKeyId" IS NULL OR typeof("signingKeyId") = 'text'),
	CONSTRAINT "oauthResource_allowedScopes_text" CHECK("allowedScopes" IS NULL OR typeof("allowedScopes") = 'text'),
	CONSTRAINT "oauthResource_customClaims_text" CHECK("customClaims" IS NULL OR typeof("customClaims") = 'text'),
	CONSTRAINT "oauthResource_dpopBoundAccessTokensRequired_integer" CHECK("dpopBoundAccessTokensRequired" IS NULL OR typeof("dpopBoundAccessTokensRequired") = 'integer'),
	CONSTRAINT "oauthResource_disabled_integer" CHECK("disabled" IS NULL OR typeof("disabled") = 'integer'),
	CONSTRAINT "oauthResource_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "oauthResource_updatedAt_instant" CHECK("updatedAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt"),
	CONSTRAINT "oauthResource_policyVersion_integer" CHECK("policyVersion" IS NULL OR typeof("policyVersion") = 'integer'),
	CONSTRAINT "oauthResource_metadata_text" CHECK("metadata" IS NULL OR typeof("metadata") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_oauthResource`(`id`, `identifier`, `name`, `accessTokenTtl`, `refreshTokenTtl`, `signingAlgorithm`, `signingKeyId`, `allowedScopes`, `customClaims`, `dpopBoundAccessTokensRequired`, `disabled`, `createdAt`, `updatedAt`, `policyVersion`, `metadata`) SELECT `id`, `identifier`, `name`, `accessTokenTtl`, `refreshTokenTtl`, `signingAlgorithm`, `signingKeyId`, `allowedScopes`, `customClaims`, `dpopBoundAccessTokensRequired`, `disabled`, `createdAt`, `updatedAt`, `policyVersion`, `metadata` FROM `oauthResource`;--> statement-breakpoint
DROP TABLE `oauthResource`;--> statement-breakpoint
ALTER TABLE `__new_oauthResource` RENAME TO `oauthResource`;--> statement-breakpoint
CREATE TABLE `__new_teamMember` (
	`id` text PRIMARY KEY NOT NULL,
	`teamId` text NOT NULL,
	`userId` text NOT NULL,
	`membershipKey` text UNIQUE,
	`createdAt` date NOT NULL,
	CONSTRAINT `fk_teamMember_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_teamMember_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "teamMember_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "teamMember_teamId_encoded" CHECK(typeof("teamId") = 'text'),
	CONSTRAINT "teamMember_userId_encoded" CHECK((typeof("userId") = 'text') AND ("userId" IS NULL OR (length("userId") BETWEEN 1 AND 64 AND instr("userId", char(0)) = 0 AND "userId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "teamMember_membershipKey_encoded" CHECK("membershipKey" IS NULL OR typeof("membershipKey") = 'text'),
	CONSTRAINT "teamMember_createdAt_encoded" CHECK(("createdAt" IS NULL OR typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt")))
);
--> statement-breakpoint
-- A missing createdAt becomes the team's creation time. A timestamp that was stored is kept.
INSERT INTO `__new_teamMember`(`id`, `teamId`, `userId`, `membershipKey`, `createdAt`) SELECT `tm`.`id`, `tm`.`teamId`, `tm`.`userId`, `tm`.`membershipKey`, COALESCE(`tm`.`createdAt`, `t`.`createdAt`) FROM `teamMember` AS `tm` LEFT JOIN `team` AS `t` ON `t`.`id` = `tm`.`teamId`;--> statement-breakpoint
DROP TABLE `teamMember`;--> statement-breakpoint
ALTER TABLE `__new_teamMember` RENAME TO `teamMember`;--> statement-breakpoint
CREATE INDEX `oauthAccessToken_clientId_idx` ON `oauthAccessToken` (`clientId`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_sessionId_idx` ON `oauthAccessToken` (`sessionId`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_userId_idx` ON `oauthAccessToken` (`userId`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_authorizationCodeId_idx` ON `oauthAccessToken` (`authorizationCodeId`);--> statement-breakpoint
CREATE INDEX `oauthAccessToken_refreshId_idx` ON `oauthAccessToken` (`refreshId`);--> statement-breakpoint
CREATE INDEX `oauthClient_userId_idx` ON `oauthClient` (`userId`);--> statement-breakpoint
CREATE INDEX `oauthClientResource_clientId_idx` ON `oauthClientResource` (`clientId`);--> statement-breakpoint
CREATE INDEX `oauthClientResource_resourceId_idx` ON `oauthClientResource` (`resourceId`);--> statement-breakpoint
CREATE UNIQUE INDEX `oauthClientResource_clientId_resourceId_uidx` ON `oauthClientResource` (`clientId`,`resourceId`);--> statement-breakpoint
CREATE INDEX `oauthConsent_clientId_idx` ON `oauthConsent` (`clientId`);--> statement-breakpoint
CREATE INDEX `oauthConsent_userId_idx` ON `oauthConsent` (`userId`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_clientId_idx` ON `oauthRefreshToken` (`clientId`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_sessionId_idx` ON `oauthRefreshToken` (`sessionId`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_userId_idx` ON `oauthRefreshToken` (`userId`);--> statement-breakpoint
CREATE INDEX `oauthRefreshToken_authorizationCodeId_idx` ON `oauthRefreshToken` (`authorizationCodeId`);--> statement-breakpoint
CREATE INDEX `teamMember_teamId_idx` ON `teamMember` (`teamId`);--> statement-breakpoint
CREATE INDEX `teamMember_userId_idx` ON `teamMember` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `teamMember_teamId_userId_uidx` ON `teamMember` (`teamId`,`userId`);--> statement-breakpoint
CREATE TABLE `__new_organizationRole` (
	`id` text PRIMARY KEY NOT NULL,
	`organizationId` text NOT NULL,
	`role` text NOT NULL,
	`permission` text NOT NULL,
	`base` text NOT NULL,
	`createdAt` date DEFAULT ((strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) NOT NULL,
	`updatedAt` date,
	CONSTRAINT `fk_organizationRole_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "organizationRole_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "organizationRole_organizationId_encoded" CHECK((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "organizationRole_role_encoded" CHECK(typeof("role") = 'text'),
	CONSTRAINT "organizationRole_permission_encoded" CHECK(typeof("permission") = 'text'),
	CONSTRAINT "organizationRole_base_encoded" CHECK(typeof("base") = 'text' AND "base" IN ('viewer', 'editor', 'admin')),
	CONSTRAINT "organizationRole_createdAt_encoded" CHECK((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
	CONSTRAINT "organizationRole_updatedAt_encoded" CHECK(("updatedAt" IS NULL OR typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);
--> statement-breakpoint
INSERT INTO `__new_organizationRole`(`id`, `organizationId`, `role`, `permission`, `base`, `createdAt`, `updatedAt`) SELECT `id`, `organizationId`, `role`, `permission`, `base`, `createdAt`, `updatedAt` FROM `organizationRole`;--> statement-breakpoint
DROP TABLE `organizationRole`;--> statement-breakpoint
ALTER TABLE `__new_organizationRole` RENAME TO `organizationRole`;--> statement-breakpoint
CREATE INDEX `organizationRole_organizationId_idx` ON `organizationRole` (`organizationId`);--> statement-breakpoint
CREATE INDEX `organizationRole_role_idx` ON `organizationRole` (`role`);--> statement-breakpoint
CREATE UNIQUE INDEX `organizationRole_organizationId_role_uidx` ON `organizationRole` (`organizationId`,`role`);--> statement-breakpoint
CREATE TABLE `__new_team` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`memberCount` integer DEFAULT 0 NOT NULL,
	`organizationId` text NOT NULL,
	`createdAt` date NOT NULL,
	`updatedAt` date,
	CONSTRAINT `fk_team_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "team_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "team_name_encoded" CHECK(typeof("name") = 'text'),
	CONSTRAINT "team_memberCount_encoded" CHECK(typeof("memberCount") = 'integer' AND "memberCount" >= 0),
	CONSTRAINT "team_organizationId_encoded" CHECK((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "team_createdAt_encoded" CHECK((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
	CONSTRAINT "team_updatedAt_encoded" CHECK(("updatedAt" IS NULL OR typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);
--> statement-breakpoint
INSERT INTO `__new_team`(`id`, `name`, `memberCount`, `organizationId`, `createdAt`, `updatedAt`) SELECT `id`, `name`, `memberCount`, `organizationId`, `createdAt`, `updatedAt` FROM `team`;--> statement-breakpoint
DROP TABLE `team`;--> statement-breakpoint
ALTER TABLE `__new_team` RENAME TO `team`;--> statement-breakpoint
CREATE INDEX `team_organizationId_idx` ON `team` (`organizationId`);--> statement-breakpoint
DELETE FROM `oauthAccessToken`;--> statement-breakpoint
DELETE FROM `oauthClientResource`;--> statement-breakpoint
DELETE FROM `oauthConsent`;--> statement-breakpoint
DELETE FROM `teamMember`;--> statement-breakpoint
DELETE FROM `oauthRefreshToken`;--> statement-breakpoint
INSERT INTO `oauthRefreshToken`(`id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `expiresAt`, `createdAt`, `revoked`, `rotatedAt`, `rotationReplayResponse`, `rotationReplayExpiresAt`, `authTime`, `confirmation`, `scopes`) SELECT `id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `expiresAt`, `createdAt`, `revoked`, `rotatedAt`, `rotationReplayResponse`, `rotationReplayExpiresAt`, `authTime`, `confirmation`, `scopes` FROM `__keep_oauthRefreshToken`;--> statement-breakpoint
INSERT INTO `oauthConsent`(`id`, `clientId`, `userId`, `referenceId`, `resources`, `requestedUserInfoClaims`, `scopes`, `createdAt`, `updatedAt`) SELECT `id`, `clientId`, `userId`, `referenceId`, `resources`, `requestedUserInfoClaims`, `scopes`, `createdAt`, `updatedAt` FROM `__keep_oauthConsent`;--> statement-breakpoint
INSERT INTO `oauthClientResource`(`id`, `clientId`, `resourceId`, `metadata`, `createdAt`) SELECT `id`, `clientId`, `resourceId`, `metadata`, `createdAt` FROM `__keep_oauthClientResource`;--> statement-breakpoint
INSERT INTO `oauthAccessToken`(`id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `refreshId`, `expiresAt`, `createdAt`, `revoked`, `confirmation`, `scopes`) SELECT `id`, `token`, `clientId`, `sessionId`, `userId`, `referenceId`, `authorizationCodeId`, `resources`, `requestedUserInfoClaims`, `refreshId`, `expiresAt`, `createdAt`, `revoked`, `confirmation`, `scopes` FROM `__keep_oauthAccessToken`;--> statement-breakpoint
INSERT INTO `teamMember`(`id`, `teamId`, `userId`, `membershipKey`, `createdAt`) SELECT `tm`.`id`, `tm`.`teamId`, `tm`.`userId`, `tm`.`membershipKey`, COALESCE(`tm`.`createdAt`, `t`.`createdAt`) FROM `__keep_teamMember` AS `tm` LEFT JOIN `team` AS `t` ON `t`.`id` = `tm`.`teamId`;--> statement-breakpoint
DROP TABLE `__keep_oauthAccessToken`;--> statement-breakpoint
DROP TABLE `__keep_oauthClientResource`;--> statement-breakpoint
DROP TABLE `__keep_oauthConsent`;--> statement-breakpoint
DROP TABLE `__keep_oauthRefreshToken`;--> statement-breakpoint
DROP TABLE `__keep_teamMember`;