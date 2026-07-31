# 模拟 PlatformSignal

> 记录时间：`2026-07-31T02:37:30Z`
> 来源：`PR-TRAVEL-001@1`
> `media_instance_id`: `MI-TRAVEL-001`

以下数值和文本专门为字段流转走查手工设定，不是内容表现或用户反馈。

## `PS-TRAVEL-001@1`

- signal_type: `completion_rate`
- value: `0.58`
- unit: `simulated_ratio`
- source_locator: `sim://mock-feed/MI-TRAVEL-001/PUB-001/signals/completion-rate`
- simulation: `true`

## `PS-TRAVEL-002@1`

- signal_type: `frequent_question`
- value: `多台设备的电源端需求写完以后，哪些项目才能安全合并`
- unit: `simulated_text`
- source_locator: `sim://mock-feed/MI-TRAVEL-001/PUB-001/signals/frequent-question`
- simulation: `true`

这些信号只能验证 Operations 能否读取、解释并保留限制，不能用于证明标题、
内容或方法有效，也不能代替设备原说明或专业安全判断。

