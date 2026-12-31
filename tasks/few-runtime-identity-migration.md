# Few runtime identity migration plan

This plan records runtime identifiers that still contain the historical `palette` identity after the source, package, fixture and documentation cleanup. They stay unchanged in the cleanup PR until each migration step has a readback and rollback path.

## Production resources and domains

- Cloudflare Worker service name `palette` and the generated deploy config name.
- D1 database name/ID and R2 bucket name/ID.
- `palette.jiahongw.com` and related API/media origins in deployment and client configuration.
- Email sender domains and Better Auth callback URLs tied to the historical domain.

Migration order: provision the Few Worker/resource aliases and DNS/TLS first; deploy a version that accepts both old and new hostnames; verify health, auth, media, uploads, and database bindings; switch DNS and `APP_URL`; observe the old route during a compatibility window; then remove the old route only after an explicit rollback window. Rollback is DNS/route reversal to the old Worker and `APP_URL`; D1/R2 are never renamed in place without a verified backup and readback.

## Native package and bundle identity

- Android namespace/application IDs and iOS bundle/target/module identifiers.
- Keychain/Keystore service names and native data directories.
- Existing app install/update identity and deep-link schemes.

Migration order: ship a native build that reads the old namespace and writes the new namespace during one migration window; verify session restore, sign-in/out, photo picker, uploads and app upgrade on both platforms; retain old-key reads until adoption is complete; then remove the old read path. Rollback keeps the old-key read path enabled and republishes the prior app identity if needed.

## Protocol and storage namespaces

- `X-Palette-*` request headers used between clients and Worker.
- Stored cookie/keychain/storage prefixes and database fields that contain the old identity.
- Historical asset URLs and cache keys.

Migration order: accept both header names and both storage keys, prefer Few on writes, dual-read old values, instrument old-path usage, migrate stored records, then remove the old read path after the compatibility window. Rollback re-enables the old write/read path; no destructive rename happens before usage reaches zero and a backup/readback is recorded.

The current cleanup changes source-visible branding, package scopes, internal code names, tests and documentation while leaving these runtime boundaries intact. Each boundary needs a separate release and production acceptance before removal.
