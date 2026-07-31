# PlatformCommand `PC-TRAVEL-001@1`

> 状态：`RECORDED_FOR_LOCAL_SIMULATION`
> 创建时间：`2026-07-31T02:37:15Z`
> `media_instance_id`: `MI-TRAVEL-001`

## Payload

- action: `publish`
- payload_ref: `PP-TRAVEL-001@1`
- payload_sha256: `0f8d9700068355a90e9591e6dee97da8ba428432974273baa489234fff63776f`

## Authorization

- authorization_ref: `DEC-TRAVEL-001@1`
- authorization_sha256: `b3f0b26b1307785cc636e3ab4c8419db17c1c94bd8767b8218bb8f3584e1012c`
- valid_until: `2026-08-01T02:37:00Z`

## 执行边界

- platform: `mock_feed`
- visibility: `simulation_only`
- execution_mode: `simulated_only`
- idempotency_key: `wt-travel-001-simulated-publish-001`
- external_side_effect_count: `0`

本文件只是获准命令的确定记录。没有执行真实平台调用；本地 Gateway 只能
读取这些字段并生成 `sim://` 回执。

