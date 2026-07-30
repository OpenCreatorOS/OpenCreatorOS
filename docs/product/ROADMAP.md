# 产品路线图：先验证通用闭环，再自动化瓶颈

> 状态：**CURRENT_PRODUCT_DIRECTION**。本路线图描述产品验证顺序，不描述任何具体自媒体的内容排期。当前公开代码仍是 v0 legacy 原型。

## 路线图原则

- 每个阶段验证一个端到端产品结果，不按文档、数据库或服务数量推进；
- 中性实例先于 OpenCreatorOS 自有实例，防止自举逻辑进入通用核心；
- 实例可以手工执行模块步骤，自动化程度不改变业务契约；
- 产品阶段完成不授权任何实例发布、付费、登录或外发数据；
- 产品能力必须经过确定代码、测试和发布提交才能称为已实现。

## V1-P0：固定产品边界

状态：**设计验证完成，公共实现未开始**。

目标：

- 固定 Planning、Content、Operations、Platform Gateway 和 Human Decision；
- 固定 `MediaInstance` 隔离；
- 固定 `ContentBrief`、`MaterialBundle`、`OperationStrategy`；
- 固定平台命令/回执和人工决定协议；
- 用中性实例与自有实例的同构静态夹具检查依赖方向。

内部静态设计验证不能替代公共代码、公开测试或实际运行。

## V1-P1：中性实例手工闭环

状态：**下一阶段，尚未开始**。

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
- 人工决定绑定确定对象版本和范围；
- 形成一份可重复的手工运行记录；
- 不执行真实平台副作用。

## V1-P2：接入第一个真实设计伙伴

状态：**候选**。

保持 V1-P1 契约不变，由 OpenCreatorOS 自有实例自行决定是否采用产品版本，并通过只读项目素材适配器提供 `MaterialBundle`。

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

当前只推进 V1-P1：

1. 为 v1 建立与 v0 legacy 原型隔离的最小运行入口；
2. 选择中性测试实例；
3. 手工跑通一次完整闭环；
4. 根据实际卡点决定第一项代码增量。

不同时启动自有实例接入、真实平台、自动发布、数据仓库或完整编排系统。
