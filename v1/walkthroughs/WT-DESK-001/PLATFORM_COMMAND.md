# PlatformCommand `PC-DESK-001@1`

> 状态：`RECORDED_FOR_LOCAL_SIMULATION`
> 创建时间：`2026-07-31T01:49:50Z`
> `media_instance_id`: `MI-DESK-001`

## Payload

- action: `publish`
- payload_ref: `PP-DESK-001@1`
- payload_sha256: `5f9b4e1d55075a29c5fa9c4e087e005fea839f658da4d3f3aebce18ad36609a3`

## Authorization

- authorization_ref: `DEC-DESK-001@1`
- authorization_sha256: `608bd1fe9a850abb7abb7df59f2291bbec35679c68d0ab70d41f65df8c95fbe5`
- valid_until: `2026-08-01T00:56:12Z`

## 执行边界

- platform: `mock_feed`
- visibility: `simulation_only`
- execution_mode: `simulated_only`
- idempotency_key: `wt-desk-001-simulated-publish-001`
- external_side_effect_count: `0`

本文件只是获准命令的确定记录。没有执行真实平台调用；本地 Gateway 只能
读取这些字段并生成 `sim://` 回执。
