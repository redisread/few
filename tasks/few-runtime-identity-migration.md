# Few runtime identity migration plan

This plan moves the remaining runtime identity from `palette` to `few`. The target names are proposed until the resource and provider availability checks in [few-runtime-inventory.md](./few-runtime-inventory.md) are independently reviewed. Preparation is limited to read-only inventory, local evidence, dry-runs, and migration scripts; production writes require separate approval.

## Target identity

- Worker: `few`.
- D1: a new database named `few`; the target UUID is assigned only after creation is approved.
- R2: `few-images`.
- Main host and `APP_URL`: `https://few.jiahongw.com`.
- Sender: `noreply@few.jiahongw.com` after Resend verification.
- Protocol headers: `X-Few-*`.
- Android and iOS bundle/package identifiers: `com.jiahongw.few.*`.
- Native host methods, test IDs, cookies, cache keys, broadcast channels and local proxy paths: `few` namespaces.
- Environment and test variables: `FEW_*`.

## Required phases

### 1. Inventory and approval

Record current Worker versions/routes, D1 metadata and table counts, R2 settings and object manifest, DNS/TLS records, Resend status, CI variables, and Apple/Google signing availability. Mark every target resource as `proposed` until the provider confirms it is available. Do not create target resources or change DNS in this phase.

### 2. Backup and dry-run

- Export the current remote D1 database with Wrangler and record the SQL SHA-256, table counts, foreign-key checks, and migration journal.
- Generate a read-only R2 object manifest containing key, size, ETag, upload time, and provider checksum where available.
- Save DNS/route/config metadata without secrets.
- Run the migration planner and target build/config checks with no resource creation or writes.
- Keep evidence outside Git when it contains live data or provider metadata.

### 3. Code and configuration release

Update Worker, Web, NSH Web, Android and iOS together. The release changes the protocol headers, hostnames, mail callbacks, native bundle/package IDs, native host method names, cookies, cache keys, broadcast channels, local proxy paths, and test environment names to Few. There is no legacy header or storage fallback in the target release. The old runtime identity remains available only as the rollback artifact until acceptance is complete.

The deployment configuration must point to the approved Few Worker, D1 UUID, R2 bucket, custom domain, `APP_URL`, email transport, and sender. A target config with an unknown D1 UUID must not be deployed.

### 4. Resource preparation

After approval, create the Few Worker/D1/R2 resources and verify their settings. Import the D1 export and copy R2 objects from the recorded manifest. The copy is repeatable and must be followed by table-count, foreign-key, object-count, total-byte, key-set, checksum/sample, and image readback checks. The old resources remain unchanged and available for rollback.

### 5. Staging and release validation

Run typecheck, architecture checks, Web tests, NSH Web tests, native contract tests, auth flows, account switching, private image reads, uploads, mail verification/reset callbacks, cron health and D1/R2 readbacks against the target resources. Verify that clients emit only Few protocol headers and namespaces.

### 6. Production cutover

Steve must independently approve the evidence and cutover order before any production write. The planned order is:

1. Deploy the Few Worker version with approved Few bindings and secrets.
2. Verify the target Worker through its non-production or explicitly approved route.
3. Switch the D1/R2 bindings only after their import/readback passes.
4. Attach and verify `few.jiahongw.com`, TLS and DNS.
5. Update `APP_URL`, mail sender and callback configuration after Resend verification.
6. Release signed Few Android/iOS artifacts and the Web/NSH client together.
7. Run the production acceptance matrix: health, sign-in, verification/reset mail, session restore, account switch, private image read, upload, outfit/item mutations, cron, and logs.

### 7. Rollback and cleanup

During the approved rollback window, restore the previous Worker version and bindings, route/DNS, `APP_URL`, sender configuration, and signed client artifacts as one coordinated release. Do not delete old D1/R2 resources or old namespaces during cutover. After acceptance and an explicit cleanup approval, remove the old route, secrets, resources and compatibility artifacts in a separate change with a final backup and readback.

## Preparation tooling

`scripts/few-runtime-migration.mjs` provides:

- `inventory`: prints the current and proposed identity without contacting providers.
- `dry-run`: prints the ordered non-writing commands and prohibited actions.
- `d1-backup`: exports the current remote D1 and writes a SHA-256 manifest.
- `d1-counts`: runs the read-only table-count query against a selected D1.
- `r2-manifest`: writes a read-only R2 object manifest using `CLOUDFLARE_API_TOKEN` without printing the token.
- `r2-copy`: prints a copy plan by default; writes only with `--execute --confirm COPY-R2` after independent approval.

The script never creates resources, changes DNS/mail, deletes data, or performs a cutover by default.
