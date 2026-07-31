# DecisionRequest `DR-TRAVEL-001@1`

> 状态：`WAITING_HUMAN_DECISION`
> 请求时间：`2026-07-31T02:37:00Z`
> 有效期至：`2026-08-01T02:37:00Z`
> `media_instance_id`: `MI-TRAVEL-001`

## 需要你决定什么

是否允许确定版本的 `PP-TRAVEL-001@1` 进入本地模拟 Platform Gateway？

这是自媒体运行闭环中的 `Human Decision`，不是产品研发验收。批准后不会访问
网络或真实平台，只会在仓库中记录模拟命令、回执和信号，继续形成下一份
`ContentBrief`。

## 批准对象

- PublishPackage：`PP-TRAVEL-001@1`
- 文件：`PUBLISH_PACKAGE.md`
- SHA-256：`0f8d9700068355a90e9591e6dee97da8ba428432974273baa489234fff63776f`
- ContentArtifact：`CA-TRAVEL-001@1`
- 草稿 SHA-256：`1da0370b08ffdb6c21830f76c374687f926823517acff8151c9be4dd0ff26b3d`
- MaterialBundle：`MB-TRAVEL-001@1`
- 素材包 SHA-256：`81c6a1abb96e25d94b76af6c2e06a8ffd82bf65d55d1a238516d5d844f3c53d7`

## 授权范围

- action: `publish`
- platform: `mock_feed`
- visibility: `simulation_only`
- execution_mode: `simulated_only`
- external_side_effect_count: `0`

任何标题、正文、素材包、元数据、平台、可见性或执行模式变化都会使本决定失效。

## 请重点检查

1. 两列表动作和内容效果是否清楚；
2. “接口相同不等于兼容”的边界是否足够明确；
3. 虚构素材和方法未经验证的说明是否足够；
4. 当前信息是否足以让你承担“仅本地模拟”的决定。

## 可选决定

- `approve_simulation_only`：批准确定版本进入本地模拟；
- `revise`：要求修改，并说明具体修改点；
- `reject`：拒绝本轮内容包，并说明理由；
- `defer`：暂不决定，并说明还需要什么信息。

系统建议：`approve_simulation_only`。理由是素材已在 Content 前冻结，正文
没有超出素材边界，授权范围为零外部副作用的本地模拟；建议不替代你的判断。

不回复时的默认行为：`do_not_execute`。

## 回复格式

请直接在会话中回复：

```text
decision: approve_simulation_only / revise / reject / defer
reason: 你的理由
questions_or_blockers: 有则填写，没有可写 none
```

这将是本次运行闭环唯一一次结构化人工决定。闭环结束后的产品开发复盘不要求
你再次使用该格式。

