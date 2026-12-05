# 架构迁移任务

## 迁移期间停止旧 Expo 自动 CI

- [x] 根 CI 停止 Expo 专属导出、类型检查和 APK 作业；保留本地手动命令与旧端源码。Worker/Web 的质量、审计和浏览器回归不变，CI 单独运行 NSH 客户端契约测试。

## NSH 客户端统一与 Worker 拆分

目标：Web、iOS、Android 使用 NSH 客户端；保持既有单 Worker、HTTP 契约、数据与迁移历史。桌面按需求启用，不是首版门槛。

- [x] 服务端从旧 Web 客户端独立；通过应用边界检查、类型、现有接口测试、构建与本地 Worker dry-run。
- [ ] `apps/client` 对测试后端打通登录、相册/拍照、裁剪旋转、部分上传重试、保存衣物、重启与换账号私图隔离；记录浏览器、模拟器和真机各自实际覆盖。
- [ ] 分批迁移穿搭、清理/部分恢复、统计与账户；Web 保留现有 URL、PWA 安装和断网保留输入行为。
- [ ] 核对三端功能与发布验收后，才退役旧页面、依赖、脚本与过时占位。未验收的链路不删除参照实现。

## 1 数据库连接（中）
归属 packages/db；消费者 Web 产品提交和认证。抽取 SQL 编译/连接，产品 schema 以已迁移包为准，revision 守卫留应用。
- [x] SQL 绑定行为与真实 D1 batch 测试通过。
验证：pnpm exec vitest run tests/revision.test.ts tests/items.test.ts；依赖已迁移 schema。文件 db/connection、server/db/commit、包配置。

## 2 认证装配（中）
归属 packages/auth；产品邮箱模板、demo 插件和密码策略由 Web 注入。
- [x] 真实登录/验证/找回/权限行为保持，本地使用隔离 D1。
验证：auth/demo 测试；依赖1。文件 auth 包、Web auth、包配置。

## 检查点 A
- [x] 类型、数据库与认证测试通过。

## 3 存储适配（中）
归属 packages/storage；产品上传认领与 GC 留 Web。
- [x] R2 与本地 adapter 同契约，原图/ETag/删除失败语义保持。
验证：assets/asset-gc 测试；依赖无。文件 storage 包、assets、asset-gc、包配置。

## 4 配置与邮件（中）
归属 packages/config、email；Web 选择生产/本地，默认无远程调用。
- [x] 模式校验、生产缺配置失败、本地确定性成功/失败通过。
验证：local-email/email 测试；依赖无。文件 config、email、Web email。

## 检查点 B
- [x] 相关集成测试及生产构建通过。

## 5 任务执行（中）
归属 packages/jobs；产品重置/GC 留 Web。
- [x] 调度与本地执行共享契约，失败仍执行后续补偿。
验证：jobs/demo-reset/asset-gc；文件 jobs、Worker index。

## 6 日志出口（中）
归属 packages/observability；事件含义留应用。
- [x] 结构化出口与本地记录适配，不输出秘密或原始用户内容。
验证：observability 测试及现有 Worker 测试；文件包与当前日志调用点。

## 7 类型与依赖约束（中）
归属根检查工具、各共享包。
- [x] 包不反向依赖应用，浏览器不可达服务端，纯契约独立类型检查；违例变异可捕获。
验证：pnpm check:architecture / typecheck；依赖1–6。文件 scripts、tsconfig、package.json。

## 8 文档与未启用能力（中）
归属 docs、README、各目录 README。
- [x] 明确11包实际状态、Expo/Tauri未启动、默认本地循环和部署命令；旧路径更新。
验证：文档链接与路径检查；依赖1–7。

## 最终检查点
- [x] pnpm check、完整 E2E、依赖审计和变异通过。
- [x] Standards/Spec 独立审查，所有阻塞修复并复审。
- [x] 提交完整变更并创建单个 PR，附测试与未启用范围：[PR #15](https://github.com/redisread/palette/pull/15)。

## 修复多包部署入口
归属根部署工具与 docs/deployment，消费者 Workers Builds 和本地发布；无应用行为/数据变化。
- [x] 干净重定向环境复现默认 deploy dry-run 失败。
- [x] 显式产物配置部署，pnpm check 增加 dry-run；更新控制台命令。
- [x] 验证、独立审查、修复 PR/CI、发布与线上只读验收。

## Corepack 统一工具链
归属根工具链与 CI/部署配置；消费者本地开发、GitHub Actions、Workers Builds；不改应用或依赖版本，不覆盖本机全局 pnpm。
- [x] 固定 Corepack 0.35.0，保留 Node/pnpm 版本，添加 pnpm 官方完整性哈希及版本校验。
- [x] 本地脚本、E2E 子进程、CI 和 Cloudflare 命令统一经 Corepack。
- [x] 校验失败测试、完整 check/E2E、独立审查和 PR；核验远程 CI/发布状态。

## Corepack 兼容策略与统一引导
归属根 scripts、CI 与部署文档；消费者本地开发、GitHub Actions、Workers Builds。保留 pnpm/业务依赖版本、锁文件及全局 pnpm；不新增共享包。
- [x] CLI 测试先行：本地 Node 范围、CI 精确版本、兼容 Corepack、缺失/未知版本引导、错误哈希与失败停止。
- [x] 根命令集中引导与 Cloudflare build/deploy 流程；更新 CI/文档。
- [x] 隔离缓存验证 Corepack 0.35/0.36，冻结安装、check、E2E、变异检查。
- [x] 独立 Standards/Spec 审查、修复；本地全套验收通过。
- [x] 创建 [PR #19](https://github.com/redisread/palette/pull/19)，原提交 quality CI 成功；用户现已授权按 PR 创建后双轴复审结果自动合并，平台短命令在合并后切换。

## PR 创建后审查与自动合并规则
归属 AGENTS.md 与任务记录；消费者后续开发代理。沿用 PR #19，比较基线 c356541，规格见 docs/research/corepack-fit.md 和用户本轮指示。
- [x] 写入 PR 创建后自动调用 code-review、双轴复审循环、最终提交 CI 和安全自动合并规则。
- [x] 对 PR #19 最终提交 72ff58e 执行独立 Standards/Spec，两轴均无有效问题。
- [x] 最终 HEAD CI 成功后自动合并为 2d3b79c，切换平台短命令并完成生产验收。

## Expo 第一步：可运行的原生骨架
归属 apps/mobile；消费者 iOS/Android，根工具仅增加移动端验证入口。此次无认证/API/生产数据写入，不新增共享包。原生路由、StyleSheet 主题与本地示例页面；后续依次接入认证、衣物读取、拍照添加。
- [x] 创建最小 Expo Router 应用与衣谱风格首页、示例详情，明确本地示例状态。
- [x] 独立原生类型环境、工作区依赖、架构检查及运行指南。
- [x] iOS/Android 打包、iOS 模拟器体验、现有 Web 检查；Android 原生与真机未验收，限制见 evidence。
- [x] 独立审查、PR 后 code-review、最终 CI 通过；PR #20 自动合并，Cloudflare 发布与线上只读验收通过。

## Expo 第二步：邮箱登录与安全会话
归属：packages/auth 的 Expo 服务端适配；apps/mobile 的认证客户端、SecureStore 装配和界面；apps/web 组合可信 scheme。消费者 iOS/Android 与既有 Web。客户端适配暂由唯一原生应用拥有，不新增跨平台导出。
- [x] 先验证原生登录、未验证拒绝、退出撤销、恶意 Web Origin 拒绝。
- [x] 实现邮箱登录、会话恢复/网络失败重试和退出；本地后端为默认，显式配置生产地址；登录后保留示例说明。
- [x] 两平台导出、iOS 实测、Web 回归、条件变异与双轴审查。
- [x] PR 后 code-review、最终 CI、风险评估合并及发布验证；PR #21 已合并，Cloudflare和线上只读验收通过。

## 原生注册闭环与第三步真实衣橱
归属：apps/mobile 负责认证表单、读取状态与原生界面；packages/api 维护可验证的衣物读取契约；Web API 保持现有鉴权与数据语义。消费者 iOS/Android，Web 继续使用现有契约；不增加原生业务写入、相机或离线编辑。
- [x] 应用内注册、验证提示/重发/返回登录、忘记密码发送邮件；邮箱中的验证与重置页面继续用可信 Web 地址。
- [x] 真实衣橱分页列表、搜索、下拉刷新、详情和私有图片；空态/错误/重试/会话失效，账号切换清理显示与请求。
- [x] 测试先行覆盖认证状态/错误、请求鉴权/分页竞态/隔离；iOS实测、两平台导出、Web回归与变异验证。
- [x] 独立 Standards/Spec、PR后code-review、CI、合并发布与只读验收；PR #22已合并，Cloudflare发布和线上只读验收通过。

## 完整移动端（用户授权夜间自主交付）
归属与完整规格：tasks/plan.md。基线d28a4d4，消费者iOS/Android；保持Web服务端与数据库协议。
- [x] M1 传输和共享读取契约：取消/超时/Origin/Cookie/409，真实原生写入边界测试。验证Node+Worker集成。依赖无；mobile/data、api契约。
- [x] M2 图片选择上传：系统权限拒绝/取消、裁剪旋转、限额、主图/移除，失败可重试。验证纯转换+本地R2+iOS。依赖M1；mobile/media、app配置。
- [x] M3 衣物编辑：完整字段、场景新增、创建/编辑、类型冲突批量确认。验证保存/并发/表单保留。依赖M1/M2；mobile/wardrobe。
- [x] M4 衣物清理删除复制：影响预览确认、历史恢复。验证生命周期服务集成+iOS。依赖M3；mobile/lifecycle。
- [x] M5 回收站：分页批次、单个/整批恢复、阻塞依赖和部分成功。验证真实恢复+iOS。依赖M4；mobile/lifecycle。
- [x] M6 穿搭列表详情：分页筛选、状态/收藏、图片和组合。验证读取与状态变化。依赖M1；mobile/outfits。
- [x] M7 穿搭编辑：衣物分页选择/分区、草稿、效果图、保存编辑复制删除。验证完整业务闭环。依赖M2/M6；mobile/outfits。
- [x] M8 导航统计账户：三主导航、日期统计与口径、昵称/退出/回收站。验证个人资料与统计。依赖M1/M4/M6；mobile/account、stats、app路由。
- [x] M9 完整原生构建/模拟器验收、两平台导出、Web回归、审计和变异；明确真机限制。
- [x] M10 独立审查修复、PR后双轴复审、最终CI、合并和线上只读验收，交付运行指南与证据。

## 移动端布局舒适度（2026-11-01）
归属 apps/mobile，消费者 iOS/Android；用户确认方案见 tasks/plan.md。
- [x] L1 公共布局、按钮层级、安全区与键盘固定操作栏。
- [x] L2 衣橱首屏与详情图集、操作层级。
- [x] L3 衣物分组表单、错误展开定位、固定保存。
- [x] L4 穿搭整卡浏览、详情操作、独立选衣与草稿保留。
- [x] L5 个人中心/统计/认证/生命周期视觉统一。
- [x] L6 验证、独立审查、PR后双轴复审、CI与安全合并发布。PR #24已合并，生产构建及线上只读验收通过。

## 季节多选筛选（2026-11-01）
归属：packages/api 查询契约；apps/web 服务端筛选与 Web 界面；apps/mobile 原生界面。消费者 Web/iOS/Android 衣橱和穿搭选衣。
- [x] S1 测试先行：任一季节匹配、交叉条件、去重分页、兼容旧单选与非法值。
- [x] S2 四处多选按钮、单独清空季节、分页重置及共享 API 查询。
- [x] S3 本地验证、条件变异、独立审查、PR 与最终 CI、安全合并及线上验收。

## PWA 安装体验（2026-11-01）
归属与验收见 tasks/plan.md；仅apps/web，保持联网和私有数据边界。
- [x] P1 图标、manifest和安装元信息回归与实现。
- [x] P2 安全区、键盘可见区域、断网提示及返回路径验收。
- [x] P3 独立审查、PR/CI、安全合并与生产安装验收。PR #26合并，Cloudflare及iPhone模拟器生产安装验收通过。

## 衣物详情紧凑布局
归属、确认范围与验证入口见 tasks/plan.md。
- [x] D1 回归先红，详情与占位布局实现。
- [x] D2 浏览器/长内容/小屏验证、条件变异、完整检查。
- [x] D3 独立审查、PR/CI、合并与生产只读验收。

## 原生衣物详情同步优化
归属 apps/mobile 详情与既有生命周期入口，消费者 iOS/Android；保持 API 与业务规则。
- [x] N1 属性空值/价格/适配测试先行，紧凑概览、两列属性、图片浏览与直接操作。
- [x] N2 移动端检查、条件变异、iOS验证；双轴审查、PR、最终CI与合并。

## 三个主页精简
归属与验收见 tasks/plan.md。
- [x] H1 回归先红，Web/PWA 与原生去重复标题并收紧布局。
- [x] H2 浏览器与原生验证、条件变异、完整检查。
- [x] H3 独立审查、PR 最终 CI、合并与生产验收。

## 衣物详情标签与颜色
- [x] C1 兼容回归先红，两端展示实现。
- [x] C2 布局、构建、条件变异与独立审查。
- [x] C3 PR 后双轴审查、最终 CI、合并与生产验收。

## 衣架品牌图标重设计
- [x] I1 矢量精修、素材生成与白边/裁切回归。
- [x] I2 Web/PWA/Expo配置、视觉与构建验证。
- [x] I3 独立审查、PR、最终CI、合并及生产核验。

## 清理与删除用途提示
- [x] T1 回归先红，Web/PWA及原生文案和布局实现。
- [x] T2 本地验证、零关联条件变异、独立审查。
- [ ] T3 PR双轴审查、CI、合并和生产只读验收。

## 演示衣物样例图（2026-11-08）
- [x] E1 核对种子、两端占位与R2/重置/回收机制，确认风格与24件范围。
- [x] E2 完整方案确认后生成与检查24张图片，准备R2上传及素材映射。
- [x] E3 回归先行，实现持久演示素材关联、重置与回收保护。
- [ ] E4 两端验证、独立审查、PR复审、CI与生产发布验收。

## iOS衣橱快速筛选（2026-11-08）
- [x] F1 核对现有部位/类型筛选，确认iOS范围、两级标签及组合规则。
- [x] F2 方案确认后补回归并实现iOS快速筛选。
- [ ] F3 原生验收、独立审查、PR复审与CI合并，交付iOS构建。

## Issue #34 我的独立 Tab
- [x] P1 确认两端范围、第四项名称与子页面返回。
- [x] P2 回归先行，实现导航与个人中心分组。
- [ ] P3 界面验收、独立审查、PR双轴复审及CI。
- [ ] P4 合并、生产验证与原生交付。

## NSH 穿搭客户端
归属 apps/client，消费者 NSH Web、iOS、Android。复用 packages/api 和 packages/domain。Worker 在既有授权入口拒绝不匹配当前会话的请求。
- [x] HTTP 列表、状态与收藏筛选、分页和详情。
- [x] 按部位选择在用衣物，支持草稿和失效替换、效果图和版本冲突。
- [ ] 独立浏览器与模拟器验证、条件变异、双轴审查和单独 PR。

## NSH 衣物清理与回收站
- [x] 衣物清理、清理历史、软删除及影响确认。
- [x] 回收站单项和批次恢复、部分成功提示、依赖恢复后重试。
- [ ] 版本冲突、换号隔离、浏览器和两个模拟器证据、独立复审及 CI。

## NSH「我的」

归属 apps/client，供 NSH Web、iOS、Android 共用；Worker 为资料、统计和恢复的授权来源。

- [x] 显示与保存账户资料、演示资料只读、数据一览。
- [x] 衣橱和穿搭进入「我的」，回收站和退出登录集中至此。
- [ ] 本地三端验证、独立复审与 PR 质量检查。

## NSH 统计与主导航

归属 apps/client，供 NSH Web、iOS、Android 共用；复用 Worker 统计与共享日期契约。

- [x] 统计分布、价格覆盖、清理日期和穿搭状态与现有口径一致。
- [x] 四个主入口、历史和草稿保护在 Web 与两个原生宿主验证。

## NSH 衣物编辑

归属 apps/client，Web、iOS 与 Android 共用。复用现有衣物更新、类型影响、场景和私图 API。

- [x] 从衣物详情编辑字段与照片，检查改类型对穿搭的影响。
- [x] 保存回详情读回，冲突时核对远端改动、保留草稿，换号隔离。
- [x] 清理历史中的已清理衣物可打开详情和编辑。
- [x] 录入和编辑衣物时新增场景并选用。
- [x] 录入和编辑衣物时调整照片比例、放大和位置。

## NSH 找回密码

归属 apps/client，Web、iOS 与 Android 共用登录入口。三个宿主仅向现有 Worker 发送重置邮件申请，邮件继续由可信 Web 页面设置新密码。

- [x] 申请只收邮箱，账号存在与否使用同一提示。
- [x] 用隔离邮件验证网页重置、无效链接、旧密码失效及原衣物读回。
