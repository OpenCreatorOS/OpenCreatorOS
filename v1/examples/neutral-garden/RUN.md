# V1-P1 中性夹具契约回放记录

> 状态：`RECORDED_FIXTURE_SIMULATION`。本记录由 Agent 预先构造，来自虚构中性实例，不含真实参与者审核、账号、用户反馈或平台动作。

## 目标

验证同一个 `media_instance_id` 下，一份预制记录能否用确定对象版本表达五个逻辑模块的闭环关系：

```text
Planning
→ Content
→ Human Decision
→ Content（生成获准命令）
→ simulated Platform Gateway
→ Operations
→ Planning
```

## 实际怎样完成

1. 项目负责人批准 V1-P1 工作包；Agent 手工编写虚构实例方向和 bootstrap `OperationStrategy`。
2. Agent 手工形成第一份 `ContentBrief`。
3. Agent 手工编写两份公开演示素材和一份 Markdown 草稿，登记为只读 `MaterialBundle` 与 `ContentArtifact`。
4. 用虚构编辑身份形成 `Decision`，把确定 `PublishPackage` 的内容摘要、范围和有效期绑定到 `simulated_only` 回放。
5. Agent 手工把已批准发布包转换成 `PlatformCommand`；命令同时绑定内容摘要和决定摘要，且仍只能是 `simulated_only`。
6. Agent 预先记录模拟 `PlatformReceipt` 与 `PlatformSignal`；回放器只校验这些记录，不执行 `PlatformCommand`。
7. Agent 手工把模拟信号转换为 feedback `OperationStrategy`，再形成下一份 `ContentBrief`。
8. 运行 `npm run demo:v1:neutral`，只读验证文件哈希、实例隔离、引用闭合、授权范围、有效期和零副作用。

## 本轮卡点

- M0 静态夹具的首份 Brief 曾引用没有落盘的初始策略；本记录增加了 bootstrap `OperationStrategy`。
- 只写 JSON 对象仍不足以证明使用了确定素材；本记录把小型素材和草稿作为真实文件并校验 SHA-256。
- “批准”如果没有内容摘要、决定摘要、范围和有效期，无法发现同版本对象在记录内漂移；本记录显式绑定这些信息。
- 文件路径只做字符串前缀检查会被符号链接或特殊文件绕过；本记录要求证据留在对应真实目录且必须是常规小文件。
- 模拟信号只能证明 Operations 的输入输出可以闭合，不能证明内容质量或真实需求。

这些是夹具构造和校验器实现时发现的技术卡点，不是对真实运营流程、真实
人工审核耗时或模块交接摩擦的观察。后者仍须由 V1-P1 的实际人工走查记录。

## 本轮没有做

- 没有调用模型、生成视频或自动分析；
- 没有登录、发布、读取平台或访问网络；
- 没有读取私有仓库、项目 commit 或自有实例数据；
- 没有把虚构编辑身份描述成真实用户决定；
- 没有用数字签名证明决定的历史真实性；整份记录仍以评审后的 Git commit 为历史锚点；
- 没有观察真实参与者怎样理解 DecisionRequest、在哪里犹豫或何时需要介入；
- 没有决定下一项应自动化什么。

这只是契约回放 Walking Skeleton，不是已完成的手工业务闭环，也不是五个自动化 Agent 模块。
