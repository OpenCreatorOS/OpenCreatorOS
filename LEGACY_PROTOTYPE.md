# v0 本地治理原型

> 架构状态：**LEGACY_PROTOTYPE**。本仓库当前代码保留已发布的 v0 本地治理闭环，用于复现和兼容；它不是下一版五模块架构的实现基础。

当前产品战略和产品路线图已经独立维护在 [`docs/product/`](docs/product/README.md)。产品方向领先于实现不代表 v0 已具备相应能力。

本文件只描述默认 `opencreatoros` CLI。与它隔离的
[`opencreatoros-v1` 契约回放入口](v1/README.md)已经实现固定中性夹具校验，公共仓库也已记录两次真实参与者走查并完成 V1-P1；这些都没有修改或扩展下面的 v0 对象。

## v0 实际实现

当前 CLI 只实现：

```text
创建 ContentTask
→ 生成人工决策包
→ 记录 approve / revise / reject
→ 从追加事件归约状态
```

它验证了本地原子写入、幂等、审计事件、显式人工决定和损坏检测，但没有实现通用自媒体运营闭环。

## 未实现的现行边界

v0 没有：

- `MediaInstance` 隔离；
- Planning、Content、Operations、Platform Gateway 和 Human Decision 五模块契约；
- `ContentBrief`、`MaterialBundle`、`ContentArtifact` 或 `PublishPackage`；
- `PlatformCommand`、`PlatformReceipt` 或 `PlatformSignal`；
- `OperationStrategy`；
- 带实例、对象版本和精确授权范围的通用 `DecisionRequest` / `Decision`。

因此不能把 v0 的 `ContentTask`、`MOD-*` 或旧 M0 状态继续扩展为新系统。

## 后续迁移规则

1. 保留当前命令、测试和发布提交用于历史复现。
2. 新运行入口直接从 `MediaInstance` 与五模块契约开始，不修改旧对象来伪装兼容。
3. 可复用的存储、幂等和审计实现只能作为技术工具抽取，不能携带旧业务字段。
4. V1-P1 中性夹具回放、两次真实参与者走查和前置 `MaterialBundle` 修正已形成证据；实例采用、旧 CLI 兼容期和退役方式仍须分别决定。
5. 在迁移完成并发布前，README、旧架构文档和包元数据必须保留 `LEGACY_PROTOTYPE` 标记。
