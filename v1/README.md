# V1-P1 技术底座：中性夹具契约回放

> 实现状态：**CONTRACT_REPLAY_WALKING_SKELETON**。固定 CLI 只实现夹具的只读校验与确定性回放；V1-P1 的两次真实参与者中性走查已完成，但尚未自动化任何模块。

本实现是 `neutral-garden` 场景专用的验收工具，不是五模块通用核心。
它有意固定 14 个对象、七次记录性交接、虚构编辑身份、`mock_feed`
和两阶段 Strategy，用来暴露对象缺口与安全边界；这些夹具细节不能直接
升级为后续产品契约。

## 真实走查结论

[`walkthroughs/WT-DESK-001`](walkthroughs/WT-DESK-001/RESULT.md) 已由真实
参与者阅读 `DecisionRequest` 并批准确定内容包只进入本地模拟，随后形成
模拟回执、模拟信号、`OperationStrategy` 和下一份 `ContentBrief`。

首次走查同时发现：

- Content 开始前没有先形成确定的 `MaterialBundle`；
- 运行中的 `Human Decision` 与走查后的产品开发评审曾被混用，两者必须
  分开。

[`walkthroughs/WT-TRAVEL-001`](walkthroughs/WT-TRAVEL-001/RESULT.md) 随后
在 Content 开始前冻结只读、带哈希的 `MaterialBundle`，完成真实
`Human Decision`、模拟 Gateway、Operations 和下一轮 Planning，验证了修正
后的交接顺序。V1-P1 因此完成；这不表示模块已自动化或自有实例已经采用。

走查的依赖顺序和两层人工责任见
[`walkthroughs/README.md`](walkthroughs/README.md)。

## 能做什么

- 用一个与 OpenCreatorOS 自有媒体无关的中性夹具记录完整对象链；
- 校验 `MediaInstance`、两轮 Planning、Content、Human Decision、模拟 Platform Gateway 和 Operations 的引用；
- 校验素材与草稿文件 SHA-256、实例隔离、授权对象摘要、决定摘要、范围和有效期；
- 对授权链和平台对象使用封闭字段契约，拒绝未声明的执行字段；
- 证据文件必须位于对应真实目录、是常规文件且不超过 1 MiB；
- 确保素材只读、平台命令仅为 `simulated_only`，副作用计数为零；
- 以固定顺序输出一份确定性校验摘要。

## 不能做什么

- 不生成 `ContentBrief`、内容或运营策略；
- 不实际执行 Planning、Content、Operations 或人工交接；
- 固定 CLI 本身不收集真实参与者的判断、耗时、歧义或介入点；
- 不执行记录中的 `PlatformCommand`；
- 不访问网络、真实平台、私有仓库或账号数据；
- 不创建 workspace、数据库、事件存储或工作流；
- 不表示 OpenCreatorOS 自有实例已经采用 v1。

## 信任边界

校验器会重新计算发布对象摘要，并检查 `DecisionRequest`、`Decision`
和 `PlatformCommand` 是否绑定相同内容；它也会检查命令绑定的决定摘要。
这可以发现同一记录中的部分修改或意外漂移，但不是数字签名，也不证明决定
来自真实的人、没有被整体重写，或曾在某个历史时刻存在。当前技术子项的
历史锚点是评审后固定的 Git commit；需要防恶意重写时，应在后续阶段增加
签名或不可变审计存储。

## 运行

需要 Node.js 20 或更高版本，无第三方依赖：

```bash
npm run demo:v1:neutral
```

或直接运行：

```bash
node ./bin/opencreatoros-v1.js replay \
  ./v1/examples/neutral-garden/manual-run.json \
  --json
```

示例的夹具构造过程、限制和实际技术卡点见
[`examples/neutral-garden/RUN.md`](examples/neutral-garden/RUN.md)。
