# OpenCreatorOS

> 实现状态：默认 `opencreatoros` CLI 仍是 **LEGACY_PROTOTYPE**；独立 `opencreatoros-v1` 入口已经支持 **V1-P1 CONTRACT_REPLAY_WALKING_SKELETON**。两者都不是生产系统，也没有真实平台副作用。

**OpenCreatorOS｜自运转实验室**

OpenCreatorOS 是一个开源、可审计的 AI 创作者运营系统实验。我们从运营自己的技术媒体账号开始，公开验证内容生产、视频生成、平台发布、数据回收、粉丝互动和人工审批能否组成可靠闭环，再把有效模块抽象成其他创作者可以复用的系统。

仓库实现状态：`v0 legacy CLI + V1-P1 中性夹具契约回放`

> 这是早期实验项目。当前只提供无需账号和密钥的本地治理原型、预制夹具回放和公开人工走查证据，不适用于生产环境。

## 产品方向与实现状态

当前产品方向已经与 v0 发布实现分开：

- [当前产品战略](docs/product/STRATEGY.md)：定义未来产品为谁服务、解决什么问题；
- [当前产品路线图](docs/product/ROADMAP.md)：先完成 Content、单平台、真实数据和
  Planning 回接组成的窄闭环，再逐步自动化和泛化；
- [V1-P1 中性验证](v1/README.md)：固定验收夹具、只读回放和两次真实参与者走查证据；
- [V1-P2 公开验证结论](docs/product/V1-P2-RESULT.md)：第一个真实设计伙伴的去敏
  只读接入结果，不包含私有素材或运行对象；
- [v0 本地治理原型](LEGACY_PROTOTYPE.md)：默认 `opencreatoros` CLI 的实际能力。

产品战略可以领先于实现。只有 `v1/README.md` 明确列出的夹具校验/回放能力
已经进入公共代码；V1-P2 证明一个私有实例可以独立采用该基线并通过只读适配器
接入，但适配器和实例证据仍留在私有仓库。这些结果不表示五个模块已经自动化、
内容效果已经验证或真实平台已经接入。

## 运行 V1-P1 中性夹具契约回放

要求：Node.js 20 或更高版本，无第三方依赖。

```bash
npm run demo:v1:neutral
```

该命令读取公开的虚构“阳台花园”预制记录，校验素材哈希、实例隔离、对象引用、批准内容摘要、决定摘要、范围与有效期，然后确定性检查七次已记录的模块交接。它不实际组织这些交接，只写 stdout/stderr，不生成内容、不写 workspace、不执行 `PlatformCommand`、不访问网络。

完整边界和证据见 [V1-P1 说明](v1/README.md)、[预制夹具记录](v1/examples/neutral-garden/RUN.md)与[真实走查索引](v1/walkthroughs/README.md)。

## 运行 v0 legacy 原型

要求：Node.js 20 或更高版本。首个闭环没有第三方依赖，不需要 `npm install`、平台账号、模型密钥或网络访问。

```bash
node --version
npm run demo
```

`npm run demo` 会：

1. 在系统临时目录创建隔离工作区；
2. 把示例主题转换为结构化内容任务；
3. 在终端展示完整决策包；
4. 等待你输入 `approve`、`revise` 或 `reject`；
5. 从追加式事件日志归约最终状态。

预期的关键状态变化：

```text
WAITING_HUMAN
→ APPROVED / REVISION_REQUESTED / REJECTED
```

也可以直接使用 CLI：

```bash
node ./bin/opencreatoros.js create \
  --topic "AI 如何运营一个技术账号？" \
  --idempotency-key "first-topic" \
  --workspace .

node ./bin/opencreatoros.js decide TASK-YYYYMMDD-xxxxxxxx \
  --decision approve \
  --workspace .

node ./bin/opencreatoros.js status TASK-YYYYMMDD-xxxxxxxx \
  --workspace .
```

创建命令会打印实际任务 ID 和决策包路径。复制该任务 ID 到后续命令即可。

## v0 当前实现

```text
内容主题
→ 不可变任务定义
→ 人工决策包
→ 显式人工决定
→ 追加式 JSONL 审计事件
→ 从事件归约状态
```

设计保证：

- 不回复时保持 `WAITING_HUMAN`，不自动执行；
- `task.json` 和决策请求创建后保持不可变；
- `events.jsonl` 是状态的唯一事实源；
- 相同创建幂等键只保存 SHA-256 哈希；
- 重复相同决定不会产生重复事件；
- 冲突决定和损坏日志会明确报错；
- 没有遥测，也不会发起网络请求。

本地运行数据使用明文文件，可能包含未发布主题和审核理由。系统把它们统一保存在所选工作区下的 `.opencreatoros/`，并仅为这个专属目录追加 Git 忽略规则；请把它视为私有数据。

## 为什么做这个项目

AI 可以快速生成内容和局部优化指标，但这不代表内容有人需要，也不代表整个项目会产生长期价值。OpenCreatorOS 关注的不只是“自动生成”，而是：

- 内容是否来自真实代码、实验、日志和数据；
- 自动化是否可追踪、可暂停、可恢复；
- 人应该在哪些位置保留审核与决策权；
- 系统能否通过真实反馈持续改进；
- 模块能否被其他创作者安全复用。

## v0 历史模块划分

下面七项只描述 v0 发布时的能力地图，不是当前产品目标架构：

1. 内容与知识
2. 视频与视觉生产
3. 平台与账号运营
4. 数据与实验
5. 粉丝互动与转化
6. 自动化基础设施与治理
7. 人工介入与决策

详细说明见 [七模块架构](docs/ARCHITECTURE.md)。

## 项目原则

- 真实运行优先于泛化表达。
- 质量优先于产量。
- 官方接口优先。
- 默认记录人和 AI 分别完成的工作。
- 高风险或不可逆操作必须由人批准。
- 开源与生态优先，商业化延后。
- 播放量和粉丝数不是唯一成功指标。

## 仓库边界

本仓库只包含计划公开的代码、文档、模板、示例数据和脱敏实验结果。账号安全状态、原始运营数据、未发布内容和详细人工介入记录保存在独立私有运营仓库中，两者不共享 Git 历史。

## 当前产品方向

- [产品方向索引](docs/product/README.md)
- [产品战略](docs/product/STRATEGY.md)
- [产品路线图](docs/product/ROADMAP.md)
- [V1-P1 技术实现与边界](v1/README.md)
- [V1-P2 公开验证结论](docs/product/V1-P2-RESULT.md)

## v0 发布文档

- [项目章程](docs/PROJECT_CHARTER.md)
- [七模块架构](docs/ARCHITECTURE.md)
- [路线图](docs/ROADMAP.md)
- [人工介入与决策治理](docs/HUMAN_IN_THE_LOOP.md)
- [首个本地闭环设计](docs/LOCAL_GOVERNANCE_LOOP.md)
- [贡献指南](CONTRIBUTING.md)

## 许可证

项目代码采用 [Apache License 2.0](LICENSE)。项目名称、商标、视频、图片、数据集和第三方素材不因代码许可证而自动获得相同授权；相应资产会单独标注许可方式。
