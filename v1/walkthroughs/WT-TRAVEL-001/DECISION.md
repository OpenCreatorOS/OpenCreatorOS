# Decision `DEC-TRAVEL-001@1`

> 状态：`APPROVED_SIMULATION_ONLY`
> 决定时间：`2026-07-31T02:37:00Z`
> 决定者：`human-participant-001`
> `media_instance_id`: `MI-TRAVEL-001`

## 绑定对象

- DecisionRequest：`DR-TRAVEL-001@1`
- `DECISION_REQUEST.md` SHA-256：`a0b2e03908b3a5550ef660e7834460c2b4954e132df59bfed56bc588d3d7c67e`
- PublishPackage：`PP-TRAVEL-001@1`
- `PUBLISH_PACKAGE.md` SHA-256：`0f8d9700068355a90e9591e6dee97da8ba428432974273baa489234fff63776f`
- ContentArtifact：`CA-TRAVEL-001@1`
- `DRAFT.md` SHA-256：`1da0370b08ffdb6c21830f76c374687f926823517acff8151c9be4dd0ff26b3d`
- MaterialBundle：`MB-TRAVEL-001@1`
- `MATERIAL_BUNDLE.md` SHA-256：`81c6a1abb96e25d94b76af6c2e06a8ffd82bf65d55d1a238516d5d844f3c53d7`

## 真实参与者原文

```text
decision: approve_simulation_only 
reason:
questions_or_blockers: none
```

`reason` 未提供，记录为 `not_provided`；不由系统补写理由。

## 获准范围

- action: `publish`
- platform: `mock_feed`
- visibility: `simulation_only`
- execution_mode: `simulated_only`
- external_side_effect_count: `0`
- valid_until: `2026-08-01T02:37:00Z`

本决定不允许真实发布、网络访问、账号登录、外部写入或内容变更，也不构成
代码提交、产品里程碑或实例采用决定。任何绑定文件、哈希、元数据或范围变化
都会使本决定失效。

