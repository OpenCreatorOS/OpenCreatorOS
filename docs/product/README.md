# OpenCreatorOS 当前产品方向

> 状态：**CURRENT_PRODUCT_DIRECTION**。本目录定义 OpenCreatorOS 未来要解决什么问题、为谁服务以及按什么顺序验证；它不表示相关代码已经实现。

公共仓库同时承载两种不同时间尺度的事实：

- 根目录现有代码和原有 `docs/*.md`：已发布 v0 本地治理原型，状态为 `LEGACY_PROTOTYPE`；
- `docs/product/`：当前产品战略和下一阶段路线图，状态为 `CURRENT_PRODUCT_DIRECTION`。
- `v1/`：中性夹具契约回放实现与两次真实参与者走查证据；CLI 状态为 `CONTRACT_REPLAY_WALKING_SKELETON`。

三者不能混用。产品战略可以领先于实现；当前 v1 证明预制对象链可以校验和
回放，并以两次真实参与者中性模拟闭环验证了 V1-P1 的最小交接顺序。V1-P2
另由第一个真实设计伙伴在私有实例中完成只读接入验证，没有新增公共核心分支。
这些结果不表示 Planning、Content、Operations、Platform Gateway 或
Human Decision 已经自动化，也不证明内容效果或真实运营反馈。

## 权威文件

- [产品战略](STRATEGY.md)：产品服务对象、价值、战略触发和优先级规则；
- [产品路线图](ROADMAP.md)：产品验证顺序、当前阶段和完成条件；
- [仓库协作](REPOSITORY_COLLABORATION.md)：产品需求晋升、实例采用和双仓边界；
- [决策 0001](../decisions/0001-product-and-instance-strategy-authority.md)：本次战略权威拆分的背景、决定与后果；
- [V1-P1 实现与走查边界](../../v1/README.md)：固定夹具只读回放、真实走查证据和完成边界。
- [V1-P2 公开验证结论](V1-P2-RESULT.md)：第一个真实设计伙伴的去敏接入结果、
  未证明事项和 V1-P3 输入。

具体自媒体账号的定位、内容大纲、运营节奏、平台数据和采用决定不属于本目录。它们由各自隔离的 `MediaInstance` 管理。
