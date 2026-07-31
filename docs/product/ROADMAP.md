# 产品路线图：先验证通用闭环，再自动化瓶颈

> 状态：**CURRENT_PRODUCT_DIRECTION**。本路线图描述产品验证顺序，不描述任何具体自媒体的内容排期。默认 CLI 仍是 v0 legacy 原型；独立 v1 入口只实现 V1-P1 的中性夹具契约回放。

## 路线图原则

- 每个阶段验证一个端到端产品结果，不按文档、数据库或服务数量推进；
- 中性实例先于 OpenCreatorOS 自有实例，防止自举逻辑进入通用核心；
- 实例可以手工执行模块步骤，自动化程度不改变业务契约；
- 产品阶段完成不授权任何实例发布、付费、登录或外发数据；
- 产品能力必须经过确定代码、测试和发布提交才能称为已实现。

## V1-P0：固定产品边界

状态：**已完成（2026-07-30）**。

目标：

- 固定 Planning、Content、Operations、Platform Gateway 和 Human Decision；
- 固定 `MediaInstance` 隔离；
- 固定 `ContentBrief`、`MaterialBundle`、`OperationStrategy`；
- 固定平台命令/回执和人工决定协议；
- 用中性实例和跨实例反例检查依赖方向。

公共 `v1/` 现在包含统一对象标识、版本引用、实例隔离、人工授权和模拟平台边界的最小实现与反例测试。它仍只是契约校验，不是自动化模块。

## V1-P1：中性实例手工闭环

状态：**已完成（2026-07-31）**。技术 Walking Skeleton、首次真实参与者
中性走查和 `MaterialBundle` 前置修正走查均已完成。

选择一个与 OpenCreatorOS 自身无关的测试自媒体，手工完成：

```text
内容大纲 + 当前进度 + OperationStrategy
→ ContentBrief
→ MaterialBundle + Content
→ ContentArtifact / PublishPackage
→ 模拟 PlatformReceipt / PlatformSignal
→ OperationStrategy
→ 下一份 ContentBrief
```

完成条件：

- 全链路携带同一个 `media_instance_id`；
- 不读取 OpenCreatorOS 项目目录、commit 或自有账号数据；
- 人工决定绑定确定对象版本、内容摘要和范围；
- 形成一份可重复的手工运行记录；
- 至少一名真实参与者实际阅读 `DecisionRequest`、作出决定，并记录歧义、等待与介入点；
- 不执行真实平台副作用。

当前已完成的技术子项：

- [`v1/examples/neutral-garden/manual-run.json`](../../v1/examples/neutral-garden/manual-run.json)：14 个确定版本对象和七步预制交接；
- [`v1/examples/neutral-garden/RUN.md`](../../v1/examples/neutral-garden/RUN.md)：夹具构造方式、事实边界和技术卡点；
- [`v1/manual-run.js`](../../v1/manual-run.js)：只读契约、文件哈希、内容/决定摘要、授权与零副作用校验；
- [`v1/test/`](../../v1/test/)：正常回放、跨实例、断裂引用、过期/错版本授权、真实副作用和无写入反例；
- `npm run demo:v1:neutral`：可重复的确定性回放入口。

真实参与者走查证据：

- [`v1/walkthroughs/WT-DESK-001/WORKLOG.md`](../../v1/walkthroughs/WT-DESK-001/WORKLOG.md)：Planning、Content、真实 Human Decision、模拟 Gateway、Operations 和下一轮 Planning 的实际时间线；
- [`v1/walkthroughs/WT-DESK-001/DECISION.md`](../../v1/walkthroughs/WT-DESK-001/DECISION.md)：真实参与者对确定内容包作出的 `approve_simulation_only`；
- [`v1/walkthroughs/WT-DESK-001/RESULT.md`](../../v1/walkthroughs/WT-DESK-001/RESULT.md)：产品开发复盘、契约保留/修改结论和明确不泛化的夹具细节；
- [`v1/walkthroughs/WT-TRAVEL-001/MATERIAL_BUNDLE.md`](../../v1/walkthroughs/WT-TRAVEL-001/MATERIAL_BUNDLE.md)：在 Content 开始前冻结的只读素材包、版本和文件哈希；
- [`v1/walkthroughs/WT-TRAVEL-001/DECISION.md`](../../v1/walkthroughs/WT-TRAVEL-001/DECISION.md)：真实参与者对绑定素材包与内容包的本地模拟决定；
- [`v1/walkthroughs/WT-TRAVEL-001/RESULT.md`](../../v1/walkthroughs/WT-TRAVEL-001/RESULT.md)：修正顺序验证、空理由原样记录和 V1-P1 出口判断；
- [`v1/walkthroughs/README.md`](../../v1/walkthroughs/README.md)：修正后的走查顺序与运行/开发责任边界。

预制夹具仍只证明 Agent 构造的记录能够通过固定验收工具。虚构编辑身份、
模拟回执和模拟信号不能被称为真实人工审核、真实业务闭环、真实发布或真实
运营反馈。两次真实走查证明人能参与确定范围的模拟闭环，并验证
`ContentBrief → MaterialBundle → Content` 顺序，但不证明内容效果或真实
运营反馈。

V1-P1 固定两个产品结论：`MaterialBundle` 必须在 Content 开始前冻结；
运行时 `Human Decision` 不能被复用于产品开发复盘或里程碑审批。具体主题、
模拟指标、对象数量和空理由处理不自动升级为通用契约。

## V1-P2：接入第一个真实设计伙伴

状态：**候选；V1-P1 出口已满足，等待真实设计伙伴 Adoption Decision**。

以 V1-P1 真实走查确认的最小对象关系为基线，由 OpenCreatorOS 自有实例自行决定是否采用产品版本，并通过只读项目素材适配器提供 `MaterialBundle`。固定夹具中的对象数量、步骤、actor 和 `mock_feed` 细节不自动成为通用契约。

产品完成条件：

- 不为自有实例添加核心分支；
- 通用 Content 不知道素材来自产品开发过程；
- 私有状态、素材和公开代码保持仓库隔离；
- 实例可以拒绝或推迟升级。

## V1-P3：自动化一个真实瓶颈

比较 V1-P1 和 V1-P2 的人工过程，只选择一个重复、成本明确的步骤自动化。没有重复证据的步骤继续手工完成。

## V1-P4：接入一个真实平台

只实现一个平台的最小发布、回执和必要信号读取。身份、账号、首批发布、敏感互动和异常处理继续由实例获得人工决定。

## V1-P5：数据运营闭环

在已经获得真实、可解释的平台数据后，实现：

```text
PlatformSignal
→ Operations 分析
→ OperationStrategy
→ Planning
→ 下一份 ContentBrief
```

## 当前产品下一步

V1-P1 已收口。当前不自动进入 V1-P2：

1. 固定两次真实走查和 V1-P1 完成提交；
2. 保持 `opencreatoros-v1` 为中性只读契约回放，不为自有实例加核心分支；
3. 由候选设计伙伴在自己的实例侧作 `Adoption Decision`，可以采用、推迟或拒绝；
4. 只有采用后，才通过只读适配器提供该实例的 `MaterialBundle`；
5. 下一次若自然出现 `revise` 或 `defer`，记录其信息需求，不为了覆盖分支伪造人的决定。

在后续 Adoption Decision 之前，不读取任何候选实例素材；无论是否采用，都不
自动启动真实平台、自动发布、数据仓库或完整编排系统。
