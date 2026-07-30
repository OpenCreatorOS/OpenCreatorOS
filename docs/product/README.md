# OpenCreatorOS 当前产品方向

> 状态：**CURRENT_PRODUCT_DIRECTION**。本目录定义 OpenCreatorOS 未来要解决什么问题、为谁服务以及按什么顺序验证；它不表示相关代码已经实现。

公共仓库同时承载两种不同时间尺度的事实：

- 根目录现有代码和原有 `docs/*.md`：已发布 v0 本地治理原型，状态为 `LEGACY_PROTOTYPE`；
- `docs/product/`：当前产品战略和下一阶段路线图，状态为 `CURRENT_PRODUCT_DIRECTION`。
- `v1/`：已经完成的中性夹具契约回放，状态为 `CONTRACT_REPLAY_WALKING_SKELETON`。

三者不能混用。产品战略可以领先于实现；当前 v1 只证明预制对象链可以校验和回放，不表示 Planning、Content、Operations、Platform Gateway 或 Human Decision 已经自动化，也不满足 V1-P1 的真实人工走查出口。

## 权威文件

- [产品战略](STRATEGY.md)：产品服务对象、价值、战略触发和优先级规则；
- [产品路线图](ROADMAP.md)：产品验证顺序、当前阶段和完成条件；
- [仓库协作](REPOSITORY_COLLABORATION.md)：产品需求晋升、实例采用和双仓边界；
- [决策 0001](../decisions/0001-product-and-instance-strategy-authority.md)：本次战略权威拆分的背景、决定与后果；
- [V1-P1 技术实现边界](../../v1/README.md)：当前可执行的固定夹具只读回放。

具体自媒体账号的定位、内容大纲、运营节奏、平台数据和采用决定不属于本目录。它们由各自隔离的 `MediaInstance` 管理。
