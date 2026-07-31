# WT-DESK-001 产品开发复盘

> 状态：`RUNTIME_WALKTHROUGH_COMPLETED`
> 收口时间：`2026-07-31T01:51:56Z`
> 外部副作用：`0`

本文是 OpenCreatorOS 产品开发对运行证据的复盘，不是自媒体运行对象，也不
需要再创建一次 `Human Decision`。本轮自媒体业务闭环已经在形成
`CB-DESK-002@1` 时结束。

## 实际完成的闭环

```text
实例方向 + 当前进度 + bootstrap Strategy
→ Agent Planning
→ CB-DESK-001@1
→ Agent Content
→ CA-DESK-001@1 / PP-DESK-001@1 / DR-DESK-001@1
→ 真实参与者批准 simulation_only
→ PC-DESK-001@1
→ 本地模拟 Receipt / Signal
→ OS-DESK-001@1
→ Agent Planning
→ CB-DESK-002@1
```

本轮没有真实发布、网络访问、账号数据或自有实例输入。

## 可核验事实

- 冻结初始输入：`2026-07-31T00:54:01Z`；
- 提交人工决定请求：`2026-07-31T00:56:12Z`；
- 收到真实参与者决定：`2026-07-31T01:49:20Z`；
- 人工等待约 53 分钟，参与者选择 `approve_simulation_only`；
- 参与者理由实际引用“虚构边界”和“零外部副作用”；
- 参与者没有提出问题或阻塞；
- 决定后到下一份 Brief 约 2 分钟；
- 全过程外部副作用计数为零。

这些时间只描述本轮会话，不是性能基准。

## 真实发现的流程缺口

Content 开始时直接读取了两份素材文件，没有在草稿形成前先创建独立、确定
版本的 `MaterialBundle`。素材哈希直到 `PublishPackage` 阶段才被冻结。

这意味着当前流程可以证明“最终批准包用了哪些素材”，但不能充分证明
“Content 开始工作时收到的素材集合是什么”。不能事后补写一个
`MaterialBundle` 冒充当时已经存在；它应成为下一次走查的前置交接。

## 真实发现的层级混淆

运行闭环完成后，Agent 曾要求参与者用 `result_review: confirm / revise`
再次确认本复盘。这把两种不同责任混在了一起：

- 对 `PublishPackage` 的 `approve_simulation_only` 是实例运行中的
  `Human Decision`；
- 分析卡点、判断里程碑、修改文档和提交代码是产品开发工作。

参与者直接询问“这是自媒体闭环的一部分，还是正常开发”，暴露了界面没有
标明层级。后续运行记录必须在下一份 `ContentBrief` 处结束；产品开发复盘
使用普通开发审查，不复用运行时 Decision 协议。

## 契约结论

### 保留

- 所有运行对象携带 `media_instance_id`；
- Planning 输出 `ContentBrief`，且下一轮只消费实例状态和 `OperationStrategy`；
- 决定请求绑定确定内容、范围、默认行为和有效期；
- `Decision` 与 `PlatformCommand` 分离；
- Command 只做 payload、authorization 和 scope 的机械转换；
- PlatformSignal 必须保留来源、simulation 标记和限制；
- Operations 必须区分“字段能流转”和“结果能证明效果”。

### 修改候选

- 在 Content 开始前形成只读、带哈希的 `MaterialBundle`；
- 决定请求继续保留虚构边界和外部副作用摘要，因为它们实际参与了人的判断；
- 数值信号没有解释上下文时，不应单独驱动 Planning；
- 文本反馈可以驱动下一轮方向，但必须携带真实性和强度限制。

### 不升级为通用契约

- 固定 14 个对象；
- 固定七次交接；
- `fixture_human_decision` actor 名称；
- `mock_feed` 平台名；
- `bootstrap` / `feedback` 恰好两阶段；
- 本轮具体的桌面内容字段和模拟指标值。

## 关于自动化

本轮只出现一次真实人工决定，不足以证明应该自动化哪一步。哈希计算和
Command 转换表现为机械步骤，但在至少再观察一次 `revise` 或 `defer`
路径前，不把它们升级为新的自动化里程碑。

## V1-P1 后续开发动作

1. 为下一次走查把 `MaterialBundle` 前移到 Content 输入；
2. 在走查说明中分开“运行 Human Decision”和“产品开发复盘”；
3. 公共路线图只记录上述真实结论，不宣称已验证内容效果或真实运营反馈；
4. 通过仓库检查并固定本次走查提交；
5. 由产品开发流程决定 V1-P1 是否收口，不要求参与者作第二次运行决定。
