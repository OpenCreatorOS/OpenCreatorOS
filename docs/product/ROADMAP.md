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

状态：**进行中**。技术 Walking Skeleton 已完成；真实人工业务走查尚未完成。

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

这些证据只证明 Agent 预制的中性记录能够通过固定验收工具。虚构编辑身份、
模拟回执和模拟信号不能被称为真实人工审核、真实业务闭环、真实发布或真实
运营反馈；也不能用技术校验器替代对实际流程卡点的观察。

## V1-P2：接入第一个真实设计伙伴

状态：**候选；须等待 V1-P1 出口**。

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

当前继续完成 V1-P1，不进入 V1-P2：

1. 评审并固定当前中性夹具与只读校验器，作为技术走查候选；
2. 让真实参与者在不接真实平台的前提下，按同一中性场景实际完成 Planning、Content、Decision、模拟 Gateway、Operations 和下一轮 Planning；
3. 记录每次交接的输入、输出、耗时、歧义、等待和人工介入，不用预制结果代替过程；
4. 根据真实走查删减或修正夹具中被证明不必要的细节，再关闭 V1-P1；
5. 关闭 V1-P1 后，才由真实设计伙伴通过 Adoption Decision 决定是否进入 V1-P2。

在 V1-P1 真实走查和后续 Adoption Decision 之前，不读取 OpenCreatorOS 自有实例、不启动真实平台、自动发布、数据仓库或完整编排系统。
