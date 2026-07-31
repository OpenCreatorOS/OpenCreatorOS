# V1 人工走查边界

本目录保存中性 `MediaInstance` 的人工运行证据。走查用于观察真实交接和
人工卡点，不是自动化模块，也不是 OpenCreatorOS 自有实例采用记录。

## 运行闭环

一次走查至少按下面的依赖顺序进行：

```text
MediaInstance + 当前进度 + OperationStrategy
→ Planning
→ ContentBrief
→ 只读、确定版本的 MaterialBundle
→ Content
→ ContentArtifact + PublishPackage + DecisionRequest
→ 真实参与者 Human Decision
→ 获准的 PlatformCommand
→ 模拟 PlatformReceipt + PlatformSignal
→ Operations
→ OperationStrategy
→ Planning
→ 下一份 ContentBrief
```

`MaterialBundle` 必须在 Content 开始前存在。不能在草稿完成后补写一个
对象，冒充 Content 当时已经收到了确定素材。

## 两种人工责任

- 运行中的 `Human Decision` 只决定某个确定 `PublishPackage` 是否可以在
  给定范围内产生 `PlatformCommand`；
- 走查后的缺口分析、里程碑判断、代码修改、提交和发布属于产品开发。

运行闭环在下一份 `ContentBrief` 形成时结束。产品开发复盘可以引用运行
证据，但不得要求参与者再用运行时 Decision 格式“批准复盘”。

## 当前记录

- [`WT-DESK-001`](WT-DESK-001/RESULT.md)：首次真实参与者中性走查；业务
  闭环完成，发现 Content 前缺少 `MaterialBundle` 交接，以及运行决定与
  产品开发评审容易混淆。
- [`WT-TRAVEL-001`](WT-TRAVEL-001/RESULT.md)：第二次定点走查；已在
  Content 开始前冻结 `MaterialBundle`，完成唯一一次运行态
  `Human Decision`、模拟 Gateway、Operations 和下一轮 Planning，没有
  外部副作用。该证据关闭了首次走查发现的交接缺口。
