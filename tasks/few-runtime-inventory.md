# Few runtime identity migration inventory

Status: plan and dry-run preparation only. No Cloudflare resource, DNS, mail, D1, R2, native signing, or production write was performed.

## Target matrix

The target names are proposed until Cloudflare, DNS/TLS, Resend, Apple, and Google availability is independently confirmed.

| Surface | Current value | Proposed Few value | Dependency | Backup / checksum | Dry-run | Cutover | Readback | Rollback |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Worker | `palette` | `few` | Worker name available; bindings and secrets verified | Export current config and deployment metadata; SHA-256 the files | `wrangler deploy --dry-run` against a target config template | Deploy target Worker, then attach route | `GET https://few.jiahongw.com/api/health` returns service `few` | Reattach the old route and deploy the last known-good version |
| D1 | `palette`, ID `f49b1de6-dd2f-49be-a31f-5bf05e37f59a` | New database named `few`, ID TBD | New D1 database must be approved and created; schema/data compatibility | `wrangler d1 export palette --remote`; SHA-256 SQL; table counts and FK checks | Generate target config and run SQL/import validation locally only | Create target D1, import verified export, bind Worker | Compare table counts, FK checks, representative row hashes, and migration journal | Rebind Worker to the old database; do not delete either database |
| R2 | `palette-images` | New bucket `few-images` | Bucket name availability, jurisdiction, CORS/lifecycle settings | Read-only object manifest with key, size, ETag, upload time and SHA-256 where available | Compare source manifest to planned target keys without writes | Create target bucket, copy objects, verify manifest, then switch binding | Object count, total bytes, key set, ETag/SHA-256 sample and image readback | Rebind Worker to `palette-images`; keep source bucket immutable during window |
| Primary host | `palette.jiahongw.com` | `few.jiahongw.com` | DNS record, certificate, Worker custom-domain route | Export DNS records and current Worker route metadata | Resolve both hosts; TLS and health checks only | Attach target custom domain and update DNS/APP_URL | DNS answers, certificate SAN, health/auth/media checks | Restore old DNS/route and APP_URL |
| Email | `noreply@palette.jiahongw.com` | `noreply@few.jiahongw.com` | Resend domain/DKIM/CNAME verification and sender approval | Record current sender config; never store API keys in repository | Render callback URLs and run local mailbox tests | Verify Few sender, then update Worker secret/config | Receive verification/reset mail; verify exact callback host and token behavior | Restore old sender/APP_URL and secret reference |
| Protocol headers | `X-Palette-*` | `X-Few-*` | Worker, Web, NSH Web, iOS and Android must ship atomically | Capture request contract tests and old/new release artifacts | Run contract tests against a local target Worker | Release all clients and Worker together | Assert only Few headers are emitted/accepted and owner checks still work | Republish the previous coordinated release |
| Android identity | `com.jiahongw.palette.dev`, `com.jiahongw.palette.nsh*` | `com.jiahongw.few.dev`, `com.jiahongw.few.nsh*` | Google Play/package availability and signing ownership | Export package/build metadata; preserve signed old artifact outside repo | Gradle assemble and package collision checks | Publish/install Few package; migrate or intentionally clear secure storage | Install, session, sign-in/out, camera, upload and upgrade checks | Reinstall prior signed package and use the previous Worker release |
| iOS identity | `com.jiahongw.palette.nsh*` | `com.jiahongw.few.nsh*` | Apple bundle ID, provisioning and signing availability | Export Xcode project/build settings and signed artifact metadata | XcodeGen/build and bundle collision checks | Register/sign/install Few bundle | Session, sign-in/out, photo, upload and upgrade checks | Reinstall prior signed bundle and use previous Worker release |
| Native host methods | `palette.config/http/photo/camera` | `few.config/http/photo/camera` | Web client and both native hosts must update in one release | Contract test output and old artifact | Run NSH/native contract tests locally | Publish coordinated client release | Assert no legacy host method is called or accepted | Republish previous coordinated client release |
| Web/NSH origin and proxy | `palette-nsh.localhost`, `/__palette_nsh_api` | `few-nsh.localhost`, `/__few_nsh_api` | Local certificate/test fixtures and host allowlists | Save test fixture output | Run NSH Web smoke and proxy tests | Release new host/proxy | Login, image, upload, account switch and logout checks | Restore previous client artifact |
| Cookie/cache/storage | `palette_nsh_*`, `palette-*`, `palette-session`, `palette-private-*` | `few_nsh_*`, `few-*`, `few-session`, `few-private-*` | All Web/native code must change atomically; decide migration vs clean start | Export only non-secret metadata and test namespace inventory | Verify cold-start and explicit migration/clear behavior | Ship namespace change with release | No new legacy keys; session and image behavior verified | Restore prior client release; old keys remain untouched until approved cleanup |
| Environment/test names | `PALETTE_*`, palette test worker/bucket names | `FEW_*`, few test worker/bucket names | CI secrets/variables and local operator environments | Record variable names only; never values | CI configuration lint and isolated test-worker dry-run | Rename CI variables and test resources after approval | Registration, mail, native and Web CI green | Restore prior CI variable names and test config |

## Current values confirmed from repository

- Worker: `palette`.
- D1: `palette` / `f49b1de6-dd2f-49be-a31f-5bf05e37f59a`.
- R2: `palette-images`.
- Production host: `palette.jiahongw.com`.
- Current email sender: `Few 极简衣橱 <noreply@palette.jiahongw.com>`.
- Current protocol owner header: `x-palette-expected-owner`; Web client header: `X-Palette-Web-Client`.
- Current native package/bundle and secure-storage identifiers are under `com.jiahongw.palette.*` and `palette-*`.

The connected Cloudflare API session was checked read-only during preparation but did not have `workers-scripts.read` or `zone.read`, so live Worker/DNS/R2/D1 listings still require an operator session with the required read scopes. The repository values above are configuration evidence, not a substitute for that live readback.

## Required migration order

1. Review this inventory and approve proposed target names. Confirm `few.jiahongw.com`, `noreply@few.jiahongw.com`, and `com.jiahongw.few.*` availability before creating anything.
2. Perform read-only inventory of Worker versions/routes, DNS/TLS, Resend domain status, D1 tables/counts, R2 bucket settings/object manifest, CI variables, and native signing records.
3. Export the current D1 database and object manifest; record SHA-256, counts, foreign-key checks, and representative object hashes in an evidence directory outside Git.
4. Generate target config and migration commands in dry-run mode. Do not create resources, change DNS, upload mail keys, or delete old namespaces.
5. Prepare the code/config/contract migration PR. Worker, Web, NSH Web, Android and iOS must change protocol, host, package and namespace identifiers as one release.
6. Provision approved target resources, import/copy data, and validate target bindings without changing the production route.
7. Run staging/local full checks: typecheck, architecture, Web tests, NSH tests, native contract tests, auth, image, upload, mail callback and account-switch flows.
8. After independent review, deploy the target Worker and coordinated clients, switch bindings and then DNS/APP_URL/mail in the approved order.
9. Read back health, auth, mail, media, upload, cron, D1 and R2 behavior. Keep the old resources immutable through the agreed rollback window.
10. Only after acceptance and explicit cleanup approval, remove old routes, secrets, namespaces and resources. Deletion is a separate action and is not part of the preparation PR.

## Safety rules

- No production writes, resource creation, DNS changes, email changes, native signing changes, or resource deletion are performed by the preparation scripts unless an operator explicitly passes the execution flag after independent approval.
- Secrets are read from the operator environment and are never printed, committed, or written into evidence.
- Rollback is a binding/route/config reversal first. Old data is not deleted as part of a rollback.
