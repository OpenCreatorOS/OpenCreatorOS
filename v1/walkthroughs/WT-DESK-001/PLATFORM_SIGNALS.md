# 模拟 PlatformSignal

> 记录时间：`2026-07-31T01:50:12Z`
> 来源：`PR-DESK-001@1`
> `media_instance_id`: `MI-DESK-001`

以下数值和文本专门为字段流转走查手工设定，不是内容表现或用户反馈。

## `PS-DESK-001@1`

- signal_type: `completion_rate`
- value: `0.43`
- unit: `simulated_ratio`
- source_locator: `sim://mock-feed/MI-DESK-001/PUB-001/signals/completion-rate`
- simulation: `true`

## `PS-DESK-002@1`

- signal_type: `frequent_question`
- value: `小桌面上的三个位置会不会互相重叠`
- unit: `simulated_text`
- source_locator: `sim://mock-feed/MI-DESK-001/PUB-001/signals/frequent-question`
- simulation: `true`

这些信号只能用于验证 Operations 能否读取、解释并保留限制，不能用于证明
标题、内容或方法有效。
