# Few｜极简衣橱架构

Few 使用一个代码仓库、一个 Cloudflare Worker。本文说明当前实现的运行边界、代码归属、数据模型和关键机制；实现细节以源码、`package.json` 与 `wrangler.jsonc` 为准。

## 1. 运行边界

同一个 Cloudflare Worker 托管 React SPA 静态资源与 Hono API，并绑定 D1、私有 R2、定时任务和认证配置。`wrangler.jsonc` 的 `main` 指向 Worker 入口 `apps/worker/src/index.ts`；静态资源由 Workers Static Assets 提供，`run_worker_first` 把 `/api/*` 交给 Worker，其余路径按单页应用回退。

```text
Browser / PWA
  └─ same-origin HTTP: HTML/assets + /api/*
                         │
                         ▼
                 Few Cloudflare Worker
                 ├─ Static Assets / React SPA
                 ├─ Hono API / Better Auth
                 ├─ D1（关系数据）
                 ├─ private R2（用户图片）
                 └─ scheduled handler（Cron */5 * * * *）
```

- 浏览器只访问公开的同源 HTTP URL，不会直接调用 Worker 内部 RPC、binding 对象或 D1/R2。
- Worker 内部的装配适配属于部署实现细节，不是浏览器协议，也不暴露为公开接口。
- iOS/Android 客户端通过同一份公开 API 契约访问 Worker，不复制后端、不直连 D1/R2，也不假定内部 binding 可用。
- 未知 `/api/*` 路径返回 JSON 404，不回退到 SPA HTML。

## 2. 代码归属

```text
apps/
  web/       React SPA：页面、组件、样式、PWA 静态资源；Vite 根目录
  worker/    Cloudflare Worker：Hono 入口、认证装配、HTTP 路由、服务端用例、演示模式、定时任务
  client/    NSH iOS/Android 原生宿主与 TSX 页面
  desktop/   Tauri 外壳预留目录，尚无实现
packages/
  api/       共享 Zod 请求/响应契约、字典与 HTTP 协议常量
  domain/    纯业务规则（穿搭部位、完整性、状态；场景名称规范化）
  db/        Drizzle 表定义、D1 连接与 SQL 编译
  auth/      Better Auth 与 D1 的认证装配
  email/     事务邮件契约、Resend adapter 与本地内存收件箱
  config/    邮件/提供商装配模式校验
  storage/   对象存储契约、R2 adapter 与内存 adapter
  jobs/      顺序任务执行与失败后继续补偿
  observability/ 结构化日志出口
  ai/ billing/ i18n/ 保留边界，尚未启用
scripts/     工具链、架构边界、图标生成和演示图上传脚本
tests/       Worker 集成测试与 Playwright 浏览器回归
design/      品牌源、演示图片与视觉原型
docs/        架构、产品设计与开发/部署文档
```

- Web 页面与产品交互逻辑归 `apps/web`，按功能目录组织（`wardrobe`、`outfits`、`stats`、`trash`、`account`、`auth`、`media`、`pwa`）；通用 UI 不访问业务 API。
- Hono 路由、认证上下文、服务端用例与定时任务归 `apps/worker`；D1 迁移文件位于 `apps/web/drizzle`。
- 表定义和可跨客户端消费的契约放 `packages/`；纯业务判定放 `packages/domain`，服务端始终重新校验。
- 移动端只通过 `@few/api` 契约消费服务，不携带服务器秘密，不复制数据库逻辑。
- 依赖方向：浏览器与原生端只导入运行环境兼容的代码；前端禁止导入 Worker 服务端代码。`scripts/nsh-boundary.test.mjs`、`scripts/worker-boundary.test.mjs`、`scripts/native-cookie-contract.test.mjs` 与 `scripts/check-architecture.mjs` 在质量检查中强制这些边界。

## 3. API 边界

| 接口组 | 主要操作 |
| --- | --- |
| `/api/auth/*` | Better Auth 原生接口；`/api/auth/sign-in/demo` 为演示入口，`/api/auth/update-user` 经资料校验包装 |
| `GET /api/health` | 健康检查，返回 `{ status: "ok", service: "few" }` |
| `GET /api/me` | 当前会话用户与演示标记 |
| `POST /api/bootstrap`、`GET/POST /api/scenes` | 幂等初始化用户业务状态与预设场景；场景列表与新增 |
| `/api/items`、`/api/items/:id` | 游标列表、新增、详情、编辑（含改类型冲突处理） |
| `POST /api/items/:id/copy` | 复制衣物及其图片关联 |
| `POST /api/items/:id/clearance`、`.../clearance/restore` | 清理及当前清理恢复 |
| `GET /api/items/:id/impact`、`POST /api/items/:id/delete` | 普通/联动删除影响清单与提交 |
| `GET /api/items/:id/type-change` | 新类型影响与冲突预览 |
| `GET /api/clearances` | 当前清理历史列表 |
| `/api/outfits`、`/api/outfits/:id` | 穿搭列表、详情、新增、编辑、收藏、复制、软删除 |
| `GET /api/trash`、`/api/trash/batches`、`.../preview`、`POST /api/trash/:kind/:id/restore` | 回收站列表、批次、恢复预览与单项/整批恢复 |
| `POST /api/assets`、`PUT/GET /api/assets/:id/content` | 申请上传槽位、上传文件、鉴权读取图片 |
| `GET /api/stats` | 按约定口径统计 |

- 业务响应统一携带 `requestId`（响应头 `X-Request-Id`）。
- 错误至少区分：401 未登录或归属不符、403 未验证邮箱/来源或演示限制、404 不存在或不属于当前用户、409 revision 冲突或图片不可用、413 超过请求体限额、422 字段/业务校验失败。
- 业务写入接口要求同源 `Origin`；客户端可携带 `X-Few-Expected-Owner` 期望用户 ID，与当前会话不符时返回 401，资源归属始终取自服务端会话。
- 列表使用游标分页并设明确上限；按穿搭状态筛选在数据库完成后再分页。

## 4. 数据模型

D1 保存关系数据，共 21 张表；迁移文件按序位于 `apps/web/drizzle`，由 Drizzle 生成并通过 Wrangler 应用。

| 分组 | 表 | 职责 |
| --- | --- | --- |
| 认证 | `user`、`session`、`account`、`verification`、`rate_limit` | Better Auth 管理与会话限流 |
| 字典 | `garment_types`、`scenes` | 28 个固定衣物类型 seed；每用户场景（4 个预设 + 自定义，最多 100 个） |
| 衣物 | `items`、`item_seasons`、`item_scenes` | 衣物主体及多选季节、场景关系 |
| 清理历史 | `item_clearances` | 每次清理与恢复记录 |
| 穿搭 | `outfits`、`outfit_items` | 穿搭主体及衣物组合关系 |
| 图片 | `assets`、`item_images`、`outfit_images` | 不可变文件登记及与衣物/穿搭的关联 |
| 回收站 | `deletion_batches`、`item_deletions`、`outfit_deletions` | 删除批次、成员与恢复时间 |
| 并发控制 | `wardrobe_revisions` | 每用户一行的乐观并发游标 |
| 演示 | `demo_state` | 公开演示日界线与重置 token |

通用约定：

- 业务主键为服务端生成的 UUID；所有用户实体带 `user_id`，关联表使用 `(user_id, id)` 复合外键保证两侧同属一个用户，查询始终限定当前会话用户。
- 操作时间为 UTC 毫秒整数；购入/清理日期为 `YYYY-MM-DD` 日历日期；价格 `price_fen` 为非负整数分，未填写为 `NULL`，与 0 元不同。
- 状态由记录推导，不重复存储：衣物“已清理”= 存在未恢复的清理记录；“已删除”= 存在未恢复的删除成员；穿搭状态由组合与成员清理状态实时推导。
- `outfits` 不保存 `status`；收藏 `is_favorite` 是独立布尔值，状态变化不改变收藏。
- 衣物或穿搭主体不物理删除，外键默认 `RESTRICT`；仅在编辑关系时物理移除关联行。

### 4.1 乐观并发与 D1 批写

衣橱的业务写入（衣物、穿搭、清理、删除/恢复、场景、图片关联）都经过 `apps/worker/src/db/commit.ts` 的 `commitWardrobeChange`：

1. 客户端在确认或提交时携带读取到的 `revision`。
2. 服务端生成一次性 token，D1 `batch()` 第一条语句仅在 `user_id` 与期望 `revision` 匹配时递增版本并写入该 token。
3. 同批次所有后续 DML 都带 `EXISTS (wardrobe_revisions ... last_mutation_token = token)` 守卫；版本不匹配时整批无操作并返回 409，由客户端刷新后重新确认。
4. 任意外键、唯一、CHECK 或图片触发器失败则整批回滚，包括版本递增，不产生部分提交。

每用户版本的代价是同用户的无关修改也可能使旧确认页过期，但比逐对象锁更简单，适合个人私密衣橱的低写入量。演示重置和图片 GC 使用各自的条件认领；演示重置仍递增业务版本使旧表单失效。

### 4.2 不可变图片与 R2

- `assets` 登记上传文件（owner、R2 key `users/{userId}/assets/{assetId}`、状态、MIME、字节数、像素尺寸、上传有效期 `upload_expires_at`），真正字节存放在私有 R2 桶。文件不进入公开域名或跨用户公共缓存。
- 状态机：`pending → uploading → ready`，以及过期或不再引用的 `deleting → deleted`。`ready` 后内容不可覆写；裁剪、旋转、换主图或换效果图都会生成新 asset 再替换关联。
- 上传流程：申请槽位（每用户每小时最多 100 个，有效期 15 分钟）→ 条件更新认领 `pending → uploading` → 流式写入 R2（单文件上限 8 MiB）→ 校验真实文件内容与像素后置为 `ready`。服务端只接受解码验证通过的 JPEG/PNG/WebP。
- `item_images` 用 `position` 0..4 表示 1 张主图 + 最多 4 张补充图；`outfit_images` 每套穿搭最多 1 张上身效果图；位置连续性和数量由服务端批写保证。
- 复制衣物或穿搭只新增关联，多个对象可共享同一不可变 asset；后续编辑只影响自身关联。
- 数据库触发器要求图片关联只能指向同一用户且 `status='ready'` 的 asset，否则整批回滚；图片 GC 在同一条条件更新中检查两类引用是否均不存在，从而与关联写入互斥。
- 回收站中的衣物和穿搭仍保留图片关联，属于有效引用，不能回收。
- Worker 的 scheduled handler 每 5 分钟分批处理过期 `pending/uploading`、24 小时未关联的 `ready` 与待重试的 `deleting`；删除成功后保留 `deleted` 墓碑并持续巡检，补偿迟到写入的 PUT。
- 读取图片先校验会话、owner 与 `ready`，再流式返回 R2 对象；使用私有缓存策略（`private`、`Vary: Cookie`、R2 `httpEtag` 与 `If-None-Match`）和 `X-Content-Type-Options: nosniff`。

### 4.3 清理、软删除与回收站生命周期

- **清理**：每次清理在 `item_clearances` 新增一行（清理日期、去向 `sold/donated/discarded/other`、可选原因）；恢复只结束当前未恢复记录并写入 `restored_at` 与来源 `clearance_restore`，再次清理生成新行，历史不覆盖。部分唯一索引保证一件衣物最多一条未结束清理记录。
- **失效穿搭**：未删除穿搭只要包含任一已清理衣物即为 `invalid`，优先于草稿；替换或移除问题衣物、或恢复衣物后自动重新判断，不缓存状态。
- **普通删除与联动删除**：普通单件删除仅在该衣物没有被未删除穿搭引用时允许。联动删除在一个 `deletion_batches`（`item_only` / `item_with_outfits` / `outfit_only`）中写入目标衣物及所有当前未删除且引用它的穿搭成员；此前已删除的对象不纳入本批次。单独删除穿搭不删除衣物。
- **恢复**：整批恢复只处理指定批次中尚未恢复的成员，先恢复衣物，再恢复依赖已满足的穿搭；衣物统一恢复为在用，同时结束仍开放的清理记录（来源 `trash_restore`），清理历史保留。穿搭若仍引用其他已删除衣物则阻塞并返回原因；引用已清理衣物不阻塞，恢复后为失效。可恢复部分在同一批次原子成功，其余留在回收站，响应列出已恢复与阻塞清单。
- 旧批次不会触及后来重新删除的对象；衣物和穿搭的当前状态始终从开放的清理/删除记录推导。

## 5. 认证与邮件

- Better Auth 负责邮箱密码注册、登录、邮箱验证、密码重置、会话与限流。启用邮件验证：未验证邮箱不能访问业务接口（403）；密码长度 10–128；密码重置撤销已有会话；限流存储使用 D1 `rate_limit` 表（60 秒窗口、30 次）。
- Web 使用同源 Secure、HttpOnly Cookie；`trustedOrigins` 与业务写入的 Origin 校验只信任 `APP_URL` 来源。认证邮件链接必须是 `APP_URL` 同源回调，不接受任意跳转域名。
- `/api/auth/*` 交由 Better Auth handler；`GET /api/me` 与需要登录的接口同时校验会话与邮箱验证状态。
- 生产邮件提供商为 Resend：Worker 通过 HTTPS 调用 Resend API，`RESEND_API_KEY` 与 `BETTER_AUTH_SECRET` 只保存在 Worker Secrets；生产发信地址为 `Few 极简衣橱 <noreply@few.jiahongw.com>`。`packages/config` 强制非本地 `APP_URL` 必须显式配置 `EMAIL_TRANSPORT=resend`，避免生产回退到本地适配器。
- 本地开发与测试使用内存收件箱，不向日志写邮件内容，也不需要生产凭据。找回密码请求始终保持同一公开结果以避免账户枚举；其他认证邮件发送失败返回 503，不删除已创建的账户。

## 6. 公开演示模式

- 登录页提供「进入演示」，所有访客共享同一份演示衣橱（固定 `DEMO_USER_ID`，身份不信任客户端传入的邮箱或 ID）。演示会话由 Better Auth 自定义插件创建，沿用 Cookie 签名、来源校验、有效期和数据库限流；账号只设置邮箱已验证，没有密码或通用认证绕过。
- 已登录个人账号时进入演示会返回冲突，不会静默替换当前会话。演示会话可读取自身、退出并调用业务接口；账号资料、密码、邮箱修改及其他认证操作被拒绝，普通注册也不接受该演示邮箱。
- 演示数据由 `apps/worker/src/demo/fixture.ts` 定义：24 件衣物、6 套穿搭、4 个预设场景、2 套收藏与清理记录；24 张演示样例图作为不可变种子资产登记在 `apps/worker/src/demo/images.json`，由 `scripts/upload-demo-images.mjs` 校验并上传。
- `demo_state` 记录已处理的日界线与重置 token。每 5 分钟运行的 Cron 在北京时间 04:00 到达新日界线时重建一次（漏触发时下一轮补偿；首次演示登录也可触发）。重置在单个 D1 batch 中重建演示 owner 的业务数据并更新对象 UUID、递增业务版本；保留账号与会话，保留种子图片资产，访客上传的图片标记为 `deleting` 交给现有 GC 回收并保留墓碑。
- 演示数据是共享的，访客仍遵守现有 revision 冲突规则；界面明示共享与每日重置，并提示不要上传私人信息。演示账号与普通用户的数据完全隔离，普通用户仍需验证邮箱。

## 7. 定时任务与可观测性

- `wrangler.jsonc` 配置 `*/5 * * * *` Cron；scheduled handler 通过 `@few/jobs` 顺序执行 `resetDemoIfDue`（演示重置）与 `collectAssets`（图片 GC），单个任务失败不影响后续任务。
- 开启 Workers observability 日志与 traces（采样）；`packages/observability` 只记录结构化标量字段，不记录密码、token、Cookie、邮件正文或图片内容。

## 8. 工程约束

- TypeScript strict；外部输入一律由 Zod 校验；不用 `any` 或双重断言掩盖绑定契约问题；Worker `Env` 类型由 `wrangler types` 生成到 `worker-configuration.d.ts`。
- 数据库迁移由 Drizzle 生成并纳入版本管理，可复现；不用生产手工改表完成功能。多对象写入使用 revision 守卫和 D1 batch，事务失败必须零部分提交。
- 共享业务规则保持纯函数，服务端再次校验，不信任客户端计算出的状态或归属。
- 图片 `ready` 后不可覆盖；私有 R2 只经 Worker 鉴权读取；回收站引用也属于有效引用。
- 测试覆盖权限、并发、失败回滚和用户可观察行为；浏览器回归使用真实本地 Worker 与隔离的 D1/R2。开发、验证与提交规范见 [开发指引](development.md)。

## 9. 延伸阅读

- 产品定位、业务规则与视觉设计原则：[docs/design.md](design.md)
- 本地开发、测试与提交：[docs/development.md](development.md)
- 部署、运维、回滚与 D1 恢复：[docs/deployment.md](deployment.md)
- PWA 安装与图标：[docs/pwa.md](pwa.md)
- 移动端 NSH 客户端：[apps/client/README.md](../apps/client/README.md)
