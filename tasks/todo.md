# 实现任务清单

状态只在获得对应验证证据后勾选。每个任务内部按小步提交，通配路径表示同一功能切片，超过5个主要文件时继续拆子任务。

## [x] 01 工程可构建

固定 pnpm 和基础栈；保留原型，初始化 Vite/Worker 及 CI 质量脚本。

验收：
- [x] 安装锁文件可复现
- [x] 类型检查和构建通过

验证：pnpm typecheck；pnpm build。
依赖：无。
主要文件：package.json、vite.config.ts、wrangler.jsonc、tsconfig.json、index.html。
范围：中；超过5文件的切片实施前细分。

## [x] 02 数据库提交基础

建立 Drizzle 认证基础、revision 提交器与本地迁移。

验收：
- [x] 迁移可应用
- [x] 同版本竞争只有一个成功
- [x] 失败整批回滚

验证：pnpm test -- revision。
依赖：1。
主要文件：src/server/db/*、drizzle/*、tests/revision.test.ts。
范围：中；超过5文件的切片实施前细分。

## [x] 03 邮箱密码注册与验证

Better Auth/Hono 端点、注册页和验证引导接 Resend 邮件。

验收：
- [x] 未验证禁止业务访问
- [x] 重复注册可恢复
- [x] 邮件失败可重发

验证：认证集成测试和注册浏览器流程。
依赖：2。
主要文件：src/server/auth.ts、src/client/features/auth/*。
范围：中；超过5文件的切片实施前细分。

## [x] 04 登录与密码重置

会话登录退出、密码重置页面与回调。

验收：
- [x] 登录可刷新
- [x] 退出撤销会话
- [x] 过期重置链接拒绝

验证：认证测试及浏览器走查。
依赖：3。
主要文件：src/server/auth.ts、src/client/features/auth/*。
范围：中；超过5文件的切片实施前细分。

### 检查点

- [x] 相关测试及构建通过，证据已写入 evidence.md，未完成项保持未勾选。

## [x] 05 衣物新增与查看

单品字典、属性关系、列表、详情、表单真实数据读写。

验收：
- [x] 名称类型必填
- [x] 价格空值与0区分
- [x] 多用户隔离

验证：衣物API集成测试；手机录入走查。
依赖：4。
主要文件：src/shared/*、src/server/services/items.ts、src/client/features/wardrobe/*。
范围：中；超过5文件的切片实施前细分。

## [x] 06 衣物筛选与场景

搜索、类型季节场景筛选、用户场景新增与分页。

验收：
- [x] 筛选可分享URL
- [x] 场景去重且隔离
- [x] 列表有界

验证：筛选API测试及前端导航。
依赖：5。
主要文件：src/server/routes/items.ts、src/client/features/wardrobe/*。
范围：中；超过5文件的切片实施前细分。

## [x] 07 私有图片上传与访问

assets状态机、R2上传验证和鉴权读取。

验收：
- [x] 不接受伪造文件
- [x] 跨用户不可读
- [x] 失败可重试

验证：上传集成测试与真实R2验证。
依赖：5。
主要文件：src/server/services/assets.ts、src/server/routes/assets.ts、tests/assets.test.ts。
范围：中；超过5文件的切片实施前细分。

## [x] 08 图片编辑与衣物复制

最多5图、主图排序、裁剪旋转及复制独立关联。

验收：
- [x] 5图上限
- [x] 副本换图不影响原件
- [x] 失败保留输入

验证：图片UI走查和引用测试。
依赖：7。
主要文件：src/client/features/media/*、src/server/services/items.ts。
范围：中；超过5文件的切片实施前细分。

## [x] 09 图片回收补偿

同一Worker定时回收无引用文件。

验收：
- [x] 回收站图片保留
- [x] 关联与GC竞争安全
- [x] 迟到PUT可回收

验证：GC并发/失败测试。
依赖：8。
主要文件：src/server/services/asset-gc.ts、src/server/index.ts、tests/assets.test.ts。
范围：中；超过5文件的切片实施前细分。

### 检查点

- [x] 相关测试及构建通过，证据已写入 evidence.md，未完成项保持未勾选。

## [x] 10 穿搭创建与编辑

部位选择、图片预览和完整性规则。

验收：
- [x] 上装3件及其他上限
- [x] 空组合草稿
- [x] 选衣同用户

验证：组合规则和编辑API/浏览器测试。
依赖：6,8。
主要文件：src/shared/outfit-rules.ts、src/server/services/outfits.ts、src/client/features/outfits/*。
范围：中；超过5文件的切片实施前细分。

## [x] 11 穿搭列表与收藏复制

状态筛选、效果图、收藏与复制。

验收：
- [x] 状态先筛选再分页
- [x] 复制独立图片关联
- [x] 失效仍收藏

验证：穿搭列表API及浏览器测试。
依赖：10。
主要文件：src/server/routes/outfits.ts、src/client/features/outfits/*。
范围：中；超过5文件的切片实施前细分。

## [x] 12 衣物清理与历史恢复

清理影响确认和多次历史事件。

验收：
- [x] 清理使组合失效
- [x] 恢复重算
- [x] 历史保留

验证：清理生命周期集成测试。
依赖：11。
主要文件：src/server/services/clearances.ts、src/client/features/wardrobe/*。
范围：中；超过5文件的切片实施前细分。

## [x] 13 删除批次与联动删除

普通/联动删除和实际成员记录。

验收：
- [x] 旧删除不纳入
- [x] 其他衣物不动
- [x] 旧预览409

验证：删除与并发测试。
依赖：12。
主要文件：src/server/services/deletions.ts、src/client/features/trash/*。
范围：中；超过5文件的切片实施前细分。

## [x] 14 回收站恢复

单项和整批部分恢复。

验收：
- [x] 衣物统一在用
- [x] 依赖阻塞明确
- [x] 旧批次不碰新删除

验证：恢复生命周期测试与浏览器走查。
依赖：13。
主要文件：src/server/services/restorations.ts、src/client/features/trash/*。
范围：中；超过5文件的切片实施前细分。

## [x] 15 类型冲突统一处理

预览所有穿搭冲突，选择保留集合后一键原子更新。

验收：
- [x] 超量必须解决
- [x] 不删除衣物
- [x] 旧版本全批不写

验证：类型变更并发测试及浏览器走查。
依赖：14。
主要文件：src/server/services/type-changes.ts、src/client/features/wardrobe/*。
范围：中；超过5文件的切片实施前细分。

## [x] 16 统计与账户

按需求聚合数量、价格、清理、状态；账户资料入口。

验收：
- [x] 无当前衣物仍有清理统计
- [x] 多选不重复金额
- [x] 资料可保存

验证：统计API测试及桌面/手机走查。
依赖：15。
主要文件：src/server/services/stats.ts、src/client/features/stats/*、src/client/features/account/*。
范围：中；超过5文件的切片实施前细分。

### 检查点

- [x] 相关测试及构建通过，证据已写入 evidence.md，未完成项保持未勾选。

## [x] 17 体验与完整回归

原型视觉校准、响应式、错误/空态、键盘路径。

验收：
- [x] 所有需求走查可复现
- [x] 无溢出
- [x] 失败不丢输入

验证：pnpm check；pnpm test:e2e；截图。
依赖：16。
主要文件：src/client/styles/*、tests/e2e/*、tasks/evidence.md。
范围：中；超过5文件的切片实施前细分。

## [x] 18 独立双轴审查

固定基线，子代理分别检查规范与需求，修复并复核。

验收：
- [x] 两个审查报告
- [x] 阻塞问题清零
- [x] 变异实验证明测试有效

验证：复核报告和完整测试。
依赖：17。
主要文件：docs/reviews/*、受审查指出的具体文件。
范围：中；超过5文件的切片实施前细分。

## [x] 19 GitHub与自动部署

用gh创建私有仓库与PR，配置 Actions 质量检查及 Cloudflare Workers Builds 原生自动部署。

验收：
- [x] 远程提交存在
- [x] PR附加当前chat
- [x] CI与部署实际成功

验证：gh pr checks；Actions日志。
依赖：18。
主要文件：README.md、.github/workflows/*、tasks/evidence.md。
范围：中；超过5文件的切片实施前细分。

## [x] 20 Cloudflare生产资源与验收

用Wrangler创建专用D1/R2、邮件域名配置、迁移和部署。

验收：
- [x] 真实邮件投递
- [x] 生产核心用户流程正确
- [x] GC与日志正常

验证：线上浏览器/API走查；wrangler状态。
依赖：19。
主要文件：wrangler.jsonc、docs/deployment.md、tasks/evidence.md。
范围：中；超过5文件的切片实施前细分。

### 检查点

- [x] 相关测试及构建通过，证据已写入 evidence.md，未完成项保持未勾选。


## UI 稿对齐与品牌图标

- [x] 切片 A：顶栏／移动导航、品牌 SVG、导航等待反馈。
- [x] 切片 B：卡片密度、穿搭预览、表单与弹层动效，遵循减少动态效果设置。
- [x] 切片 C：桌面／手机验证、独立 Standards + Spec 审查、创建 PR；合并发布由现有 Workers Builds 执行。

## Motion 导航胶囊

- [x] 切片 A：测试先行，Motion依赖与共享导航组件，保持栏目和路由状态一致。
- [x] 切片 B：连续切换、慢网络、响应式及减少动态效果验证；独立审查和PR。

## 全面 UI 原稿对齐

- [x] 核查衣物、穿搭、统计、账户、历史、回收站的结构与交互差异。
- [x] 衣物/穿搭路由弹窗、固定操作栏、图片/颜色/选衣控件、列表与筛选。
- [x] 补充真实计数和回收站按批次读取；统计、账户、历史列表对齐。
- [x] 完整回归、桌面手机目视检查、变异实验与独立审查。
- [x] 创建 PR，检查当前提交 CI 后决定合并，验证原生发布。

## 公开共享演示账号

- [x] 确认共享权限、每日04点重置、原稿数据及无密码入口。
- [x] 实现认证插件、身份限制、原稿fixture及原子重置。
- [x] 完整测试、变异验证与双轴审查。
- [ ] PR当前提交CI、合并与生产部署验收。
