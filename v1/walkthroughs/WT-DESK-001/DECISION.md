# Decision `DEC-DESK-001@1`

> 状态：`APPROVED_SIMULATION_ONLY`
> 决定时间：`2026-07-31T01:49:20Z`
> 决定者：`human-participant-001`
> `media_instance_id`: `MI-DESK-001`

## 绑定对象

- DecisionRequest：`DR-DESK-001@1`
- `DECISION_REQUEST.md` SHA-256：`fa6566d0a8174d836b348acf1ca5db25c34e7d175365a51634034ad05200cfbc`
- PublishPackage：`PP-DESK-001@1`
- `PUBLISH_PACKAGE.md` SHA-256：`5f9b4e1d55075a29c5fa9c4e087e005fea839f658da4d3f3aebce18ad36609a3`
- ContentArtifact：`CA-DESK-001@1`
- `DRAFT.md` SHA-256：`d5ee3fa0806da8c288caea51525295198782eefad642017740998a0508c6959b`

## 真实参与者原文

```text
decision: approve_simulation_only
reason: 内容明确标注虚构边界，授权范围为零外部副作用的本地模拟
questions_or_blockers: none
```

## 获准范围

- action: `publish`
- platform: `mock_feed`
- visibility: `simulation_only`
- execution_mode: `simulated_only`
- external_side_effect_count: `0`
- valid_until: `2026-08-01T00:56:12Z`

本决定不允许真实发布、网络访问、账号登录、外部写入或内容变更。任何绑定
文件、哈希、元数据或范围变化都会使本决定失效。
