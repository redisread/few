# Standards 审查

基线：`65cc07b2d51de1f78065986c2ab7c40320935bd7`；受审提交：`c262ee1`。命令：`git diff 65cc07b...c262ee1`、`git log 65cc07b..c262ee1 --oneline`。本报告审查该固定版本，不代表随后修复已经复核。

## 硬规则问题

1. **[P2] 将成员校验绑定到服务端实际读取的 revision。** `src/server/services/outfits.ts:61–72` 的新建分支不读取/核对成员快照版本，仅最终 CAS 信任客户端版本。可发送未来 `N+1`，在成员验证读取到版本 N 的在用衣物之后，让另一请求清理、删除或改类型并推进到 N+1，再放行创建：CAS 成功，穿搭可引用已删除/清理衣物或超过部位数量。`outfits.ts:115–118` 收藏分支也没有比较 `source.revision`，同一调度能修改刚删除的穿搭。违反 `CODING_STANDARDS.md:11` 的“按技术方案使用 revision 守卫”与技术方案§6.1的前置条件保护。修复：成员与 revision 同批读取并比较；收藏核对已读版本；用暂停读取结果的 gate 测试该调度。此项为静态控制流确认，审查未增加测试文件。

2. **[P2] 为可增长的场景集合建立实际读取上限。** `src/server/services/bootstrap.ts:34–38` 返回用户全部场景，`src/server/services/scenes.ts:19–21` 也没有总量限制；每次 bootstrap/父 loader 重验证均全量读取。用户持续创建场景后，初始化响应、选择器 DOM 和 D1 读取持续增长。违反 `技术方案.md:480,612` 的有界列表/页大小要求。修复：使用分页场景选择器，或明确一个合理技术容量并在 guarded batch 中原子约束；不能只截断返回而令已关联场景不可见。

## 审查范围与限制

核对了归属复合外键、guarded batch、图片 ready 触发器、上传认领、GC/迟到 PUT 补偿、认证入口及前后端边界；未发现其他可确认阻塞问题。没有把命名/重复形状等启发性 smell 当成硬规则，也未重复报告格式工具问题。已有46项测试和16项浏览器证据不能证明上述未来版本调度。CI、邮件域名和生产部署尚未执行，是已知后续任务，不计为本次代码缺陷。

结论：2项硬规则问题，最严重为并发前置条件与版本未绑定；修复后需要复核。

## 复核：5506168（2026-10-25）

仅复核上述两项及其修复，相关文件与固定 HEAD `5506168d178b4bf0e508cd80b4bf2918a57c3c73` 一致。

- **并发版本问题已关闭。** `validateMembers` 将成员状态与 wardrobe revision 放在同一 D1 batch 快照中，先验证读取版本等于请求版本；后续提交仍受原 CAS 守卫约束。验证后发生变化会令 CAS 失败，提前填写未来版本也无法通过快照比较。空组合仍读取版本；收藏增加 `source.revision` 比对，覆盖刚删除后继续修改收藏的窗口。新增未来版本回归对修复前的成功路径形成有效约束。
- **场景容量问题已关闭。** 0006 的 AFTER INSERT 触发器以同事务计数拒绝第101条，`RAISE(ABORT)` 使 guarded batch 连同 revision 回滚；初始化 `ON CONFLICT DO NOTHING` 不触发实际新增，满额重试仍幂等。读取只取101条用于异常检测，不静默截断。100条容量已写入技术方案与共享契约，未发现此修复引入的并发越界路径。

独立执行 `pnpm exec vitest run tests/outfit-concurrency.test.ts tests/scene-capacity.test.ts tests/outfits.test.ts`：3个文件、5项全部通过。代码检查与这组运行结果共同支持关闭原2项问题；本次没有新阻塞发现，不把该结论扩展为 CI、生产邮件或部署已验证。Standards 本轮复核通过。

## 增量复核：Resend 与图片等待（2026-10-25）

固定范围 `git diff 90ca0af...01239ac`，唯一提交 `01239ac feat: switch transactional email to scoped Resend delivery`。重新读取 AGENTS.md、CODING_STANDARDS.md，并按 Standards 轴与 smell baseline 检查。结论：本次无可确认的硬规则违规或阻塞问题，也无需要单独提出的判断性 smell。

- 邮件适配器限于服务端，固定 HTTPS 目标，密钥通过请求头使用；默认及 production 均声明必需 Secret，移除旧邮件绑定。未读取 `.secrets`、未查看或输出凭据；实际密钥权限／上传状态来自已有证据，不冒充本次独立验证。
- 请求格式与 [Resend 官方发送接口](https://resend.com/docs/api-reference/emails/send-email) 一致。await 发送、10 秒 AbortSignal、HTTP 成功与 Zod 非空 ID 检查共同约束成功路径；网络错误及供应商错误转为固定消息，不拼接原始响应、收件人或认证链接。每次请求的发送失败标记仍隔离；注册保留账户并支持重发，密码找回维持原公开响应策略。
- E2E 仅将立即读取图片宽度改为有界等待 `naturalWidth === 2`；保留图片可见与原宽度断言，没有拦截图片 API 或弱化成功标准。该变化覆盖浏览器图片解码的异步时序。

独立执行 `pnpm exec vitest run tests/email.test.ts tests/auth.test.ts tests/items-api.test.ts`：3 个文件、12 项通过，覆盖邮件接口约定、缺少密钥、429 与无 ID 响应，以及验证、重发、密码重置、会话和衣物 API 集成。未独立重跑完整 E2E。CI 复验与真实邮件投递仍待验证；供应商接受邮件不等于用户收到。

## 增量复核：Workers Builds（2026-10-25）

固定范围 `01239ac...e1a570b`，仅审查工作流与部署文档，未发现新增阻塞问题。GitHub deploy job 与生产 token 引用已完整移除，quality 的测试、审计和 E2E 保留；独立使用 Ruby `YAML.parse` 解析固定提交工作流成功。

文档的构建命令先冻结安装、执行 `pnpm check` 与 audit，成功后才运行迁移及部署；迁移用 `&&` 阻断失败后的上传。`check` 最后构建 production 产物，不执行会覆盖产物的本地 E2E。认证及邮件密钥保留 Worker 运行时 Secrets，不要求复制到构建环境，符合 [Workers Builds 构建与运行时配置边界](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)。

文档明确 Cloudflare 不等待 GitHub Actions；合并门禁为核对当前 PR 提交的 quality 与审查结果，未假称私有仓库已有平台分支保护。首次构建保持禁用、合并后启用及真实日志验收的流程一致。此结论替代旧部署报告中“GitHub deploy job”等已过时设计描述。

未读取凭据或验证控制台实际权限。已有 Workers Builds 凭据是否支持 D1 迁移、工具版本自动选择、首次实际构建和部署仍需从真实执行结果确认；不能因可复用凭据便假定其权限充分。没有业务改动，本轮未重复业务测试。

## 2026-10-25 UI 原稿对齐

基线 main（36157d3），审查本轮客户端与图标变更。独立 Standards 审查发现1024px长用户名挤出操作区，已用受限宽度和截断修复；100字符名称在320/375/720/768/1024px复核无溢出。筛选取消、重开、应用已独立浏览器验证。其余未发现阻塞；测试的嵌套label定位改为可访问combobox角色。

## Motion 导航（基线 dbe1d65）

独立子代理审查组件边界、依赖、语义和性能。发现链接独立层叠上下文可能使移动胶囊覆盖邻近标签，已将隔离移到导航容器、胶囊z0、标签z1，并移除hover实体背景。复核无剩余阻塞。AppShell动态导入复核通过；直接认证路由避开Motion，访客先访问根路由时懒加载仍可能与认证检查并行。
