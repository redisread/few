# Palette 使用 Corepack 的适用性调研

调研日期：2026-10-30；代码基线：`c356541`。归属根工具链与开发文档，消费者为本地开发、GitHub Actions 和 Workers Builds。本文只读取代码、既有验证记录和官方资料；没有安装工具、修改配置、执行构建或重新核验线上状态。结论属于工程判断，不代表已实施。

## 结论

**使用 Corepack 是合理选择，但不是使用 pnpm 工作区的必要条件，也不意味着必须把 Corepack 自身锁死在 0.35.0。** 对现有 Palette，建议保留 `packageManager` 中的精确 pnpm 版本和哈希、冻结锁文件安装，以及不覆盖全局 pnpm 的显式入口；优先简化工具引导和维护规则，而非再次整体切换。

严格固定 Corepack 0.35.0 是项目此前主动选择的政策。若继续要求开发、CI 和平台三端使用完全相同的引导器，现有 Cloudflare 临时安装方案有理由保留；若需求只是“实际使用 pnpm 12.15.0 且拒绝错误内容”，则没有证据表明必须拒绝所有其他 Corepack 版本。不能把历史上版本预检拒绝 0.36.0，解释成 0.36.0 已被证明与 pnpm 不兼容。

## 当前实现及证据

| 当前事实 | 评价 |
| --- | --- |
| [.node-version](../../.node-version) 固定 Node 24.19.0；[package.json](../../package.json) 的 `engines.node` 为 `>=24.19.0 <25` | [toolchain.mjs](../../scripts/toolchain.mjs) 实际要求精确相等，比 engines 范围严格。范围表达兼容性、文件表达基线可以共存，但应说明这种差别。 |
| [.corepack-version](../../.corepack-version) 固定 0.35.0 | 这不是 Corepack 自动识别的标准版本文件，是项目脚本读取的约定。Node v24.19.0 官方源码确实包含 Corepack 0.35.0，因此当前匹配有依据。[Node 固定版本源码](https://github.com/nodejs/node/blob/v24.19.0/deps/corepack/package.json) |
| `packageManager` 固定 pnpm 12.15.0 并包含 SHA-512；[pnpm-lock.yaml](../../pnpm-lock.yaml) 也有 `packageManagerDependencies` 与平台包完整性 | 已有包管理器版本和内容约束，不能把全部价值归给 Corepack。pnpm 12 自身也会记录包管理器解析信息。[pnpm manifest 文档](https://pnpm.io/package_json#devenginespackagemanager) |
| [CI](../../.github/workflows/ci.yml) setup-node 后直接预检；脚本、Playwright 与测试子进程显式调用 Corepack | 不依赖用户全局 pnpm，但依赖 PATH 中确实存在可用 Corepack。Corepack 缺失时现有 `execFileSync` 会抛错，尚无完整引导路径。 |
| [部署指南](../deployment.md) 在构建、部署两阶段分别 `npm exec --package=corepack@…` | 同时满足平台版本覆盖和不改全局 shim；npm 的临时 PATH 只作用于被调用进程，两阶段各自包装有实际意义。[npm exec](https://docs.npmjs.com/cli/v11/commands/npm-exec/) |
| [既有证据](../../tasks/evidence.md) 记录 Cloudflare 提供 0.36.0、预检拒绝，包装后构建成功 | 这是历史运行记录，本次没有重新触发构建或查询控制台；不能当作平台今天永远提供 0.36.0 的保证。 |

## 区分版本、完整性与引导

Corepack 负责按项目声明选择、下载并执行包管理器；`packageManager` 的哈希用于校验该包管理器内容。`corepack pnpm` 是受支持的显式调用方式，使用它不要求先执行 `corepack enable`；后者会创建 shim。对“不覆盖本机全局 pnpm”的要求，当前入口是合适的。[Corepack 0.35 使用说明](https://github.com/nodejs/corepack/blob/v0.35.0/README.md#utility-commands)、[版本与哈希](https://github.com/nodejs/corepack/blob/v0.35.0/README.md#when-authoring-packages)

项目依赖解析与完整性仍由锁文件和 pnpm 安装规则约束；`--frozen-lockfile` 拒绝需要更新的锁文件。[pnpm install](https://pnpm.io/cli/install#--frozen-lockfile) 工程上，操作系统、架构、原生依赖、生命周期脚本、环境变量和外部服务仍可能影响结果。因此这里能说“减少工具版本漂移”，不能说“Corepack 单独保证构建产物可复现”。

`npm exec` 是引导 Corepack 的另一层：指定版本包安装到 npm 缓存，并加入子进程 PATH，而非安装进业务依赖。[npm exec 机制](https://docs.npmjs.com/cli/v11/commands/npm-exec/) 但当前仓库只固定其版本字符串，没有将这次临时 Corepack 下载的预期哈希纳入项目锁文件；pnpm 的哈希不能反向证明 Corepack 或 npm 引导层的内容。固定引导器版本与固定引导器内容也应分开描述。

Node 25 起不再随官方 Node 分发 Corepack。即使当前继续使用 Node 24，平台也可能覆盖它；不能把“切换 Node 就一定得到所需 Corepack”写成长期通用安装方案。[Corepack 分发范围](https://github.com/nodejs/corepack#default-installs) 当前 CI 依赖 Node 24 分发的做法可用，但升级 Node 主版本时必须单独处理引导。

## pnpm 自管理是否更简单

当前 pnpm 文档用 `pmOnFail` 控制版本不匹配后的行为，默认 `download`：按项目声明下载并运行指定 pnpm。旧的 `managePackageManagerVersions`、`packageManagerStrictVersion` 和 `packageManagerStrict` 已移除；不要把 pnpm 10 的配置原样搬到本仓库的 pnpm 12。[当前 CLI 配置](https://pnpm.io/settings/cli#pmonfail)、[官方迁移说明](https://pnpm.io/migration)

| 方案 | 优点 | 成本与边界 |
| --- | --- | --- |
| 保留并简化 Corepack | 沿用现有入口和哈希校验，不碰全局 pnpm，迁移最少 | Corepack 自身仍须可取得；精确固定引导器会继续带来额外维护。 |
| 本地 pnpm 自管理，CI 使用 `pnpm/action-setup` | `packageManager` 仍是版本来源；CI 可省略重复的 version 配置；无需 CI 再固定 Corepack | 本地必须先有支持该机制的 pnpm；同样需要首次引导。现有嵌套命令和测试子进程都要迁移。不能仅凭“支持 packageManager”就声称与当前哈希验证等价。 |

`pnpm/action-setup` 官方支持 pnpm 12，但不负责安装 Node，仍可搭配 `actions/setup-node`；官方也提供可同时安装运行时的 `pnpm/setup`。本次未执行这两种替代方案的干净环境验证，不指定未经检查的 Action 提交或承诺性能收益。[官方 Action 文档](https://github.com/pnpm/action-setup#readme)

Cloudflare 官方已说明 Workers Builds 经 Corepack 调用 pnpm，优先读取 `packageManager`，再考虑其他来源；`.node-version` 和跳过自动安装也属于支持的配置。[Workers Builds 构建镜像](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) 因此只把 GitHub Actions 换成 pnpm Action，并不等于整个发布链已经去掉 Corepack。完全移除它还要自行控制 Cloudflare 的安装与部署引导，未必更简单。

## 按 codebase-design 评估

把根工具链视为一个 Module，其 Interface 不仅是命令名，还包括三个版本声明、PATH 要求、先引导后预检再安装的顺序，以及 Cloudflare 两阶段包装。目前这些知识分散在脚本、CI、README 和控制台配置，Locality 有改善空间。真正有用的 Seam 是进入项目安装/构建命令的位置；平台差异可由该处的 Adapter 处理，不应要求每个业务调用点都理解引导细节。

删除测试需要分两层：删除 Corepack 后，选择、取得并校验 pnpm 的责任会转移到 pnpm 自管理或平台工具，这部分能力有 Leverage；删除“Corepack 必须精确等于 0.35.0”的比较，则主要消除我们自加的维护政策，不能与删除 pnpm 版本和内容约束混为一谈。当前包装的 Depth 不高，改善方向是减少调用者需要知道的配置和顺序，避免再新增一个通用 `packages/toolchain` 来转发命令。

当前 `scripts/toolchain.test.mjs` 的四项测试只调用 `validateVersions`，可以证明字符串比较政策，但没有跨过用户实际运行的 CLI Interface：无法独立覆盖缺少可执行文件、PATH 选择、首次下载和哈希拒绝。后续改造应针对真实入口补充隔离环境测试；既有手动错误哈希实验是有效证据，但尚不等于持续回归覆盖。

## 建议的后续决策

1. **短期保留现有可用配置。** 精确固定 0.35.0 已是明确项目要求，本次研究不擅自放宽；将它描述为维护政策，而非 pnpm 工作区的技术前提。
2. **如要简化，先决定是否还要求引导器精确同版。** 若仍要求，优先把控制台中的长包装命令收敛到一个受版本控制的入口，并补充缺失 Corepack 的引导说明。若不要求，再以实际 pnpm 版本、哈希拒绝和冻结安装为验收条件，验证可接受的 Corepack 版本；不要直接删除预检后宣称兼容。
3. **暂不同时启用另一套版本管理政策。** pnpm 已有自管理能力；没有必要为了“更保险”再叠加旧配置或多个相互覆盖的版本来源。更换方案必须确认 pnpm 12 平台包、锁文件与哈希处理，尤其是首次启动、缓存命中和错误哈希场景。

后续实施的最低验收入口：隔离缓存的首次安装、既有缓存安装、错误 pnpm 哈希拒绝、缺失/不匹配引导器、锁文件零意外变化，以及原有 `check`、E2E、GitHub CI、Workers Builds 和部署阶段工具链日志。线上只读验收独立于本地测试。此处列的是待实施验证，本文没有运行它们。


## 用户确认后的实施方向

用户已确认保留 Corepack，放宽为经过验证的兼容版本名单；本地 Node 遵循 engines，CI/生产固定基线。上文保留调研时的代码快照，现行入口与运维要求以 [部署指南](../deployment.md#corepack-工具链) 为准，实际执行证据记录于 tasks/evidence.md。
