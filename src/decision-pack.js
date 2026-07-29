function escapeMarkdownInline(value) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/([`*_[\]{}()#+!|<>])/gu, "\\$1");
}

function bulletList(values) {
  return values.map((value) => `- ${escapeMarkdownInline(value)}`).join("\n");
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\"'\"'")}'`;
}

export function renderDecisionPack(
  task,
  {
    workspaceArgument = ".",
    runtimePath = "node",
    cliPath = "./bin/opencreatoros.js",
  } = {},
) {
  const cliCommand =
    `${shellQuote(runtimePath)} ${shellQuote(cliPath)}`;
  const options = task.decision_request.options
    .map(
      (option, index) =>
        `${index + 1}. **${escapeMarkdownInline(option.label)}**（\`${option.decision}\`）：${escapeMarkdownInline(option.effect)}`,
    )
    .join("\n");

  return `# 内容任务决策包：${task.task_id}

- 状态：\`WAITING_HUMAN\`
- 自动化等级：\`${task.automation_level}\`
- 外部影响：\`${task.external_effect}\`
- 创建时间：${task.created_at}

## 发生了什么

系统收到一个新的内容主题，并已将其转换为结构化任务。

- 主题：${escapeMarkdownInline(task.content.topic)}
- 目标受众：${escapeMarkdownInline(task.content.audience)}
- 内容目标：${escapeMarkdownInline(task.content.goal)}
- 语言：${escapeMarkdownInline(task.content.language)}
- 形式：${escapeMarkdownInline(task.content.format)}

## 为什么需要人工介入

批准只表示允许后续研究阶段继续。当前 MVP 仅记录决定，不会自行研究、制作、发布内容或产生平台侧影响。

## 可选方案

${options}

## 系统推荐及理由

推荐 **批准任务**（\`${task.decision_request.recommendation}\`），因为它只授权未来进入本地研究阶段；当前 MVP 不执行后续工作，风险低、可逆且不会对外发布。

## 不回复时的默认行为

\`${task.decision_request.default_without_response}\`：保持 \`WAITING_HUMAN\`，不进入后续步骤，也不产生任何外部动作。

## 截止时间和影响范围

- 截止时间：无固定截止时间；未回复时持续暂停。
- 影响范围：仅限本地任务状态，不发布、不调用外部平台、不产生费用。

## 计划交付物

${bulletList(task.content.deliverables)}

## 质量门槛

- 必须提供来源清单
- 必须提供可复现证据
- 关键结论必须审核
- 进入制作前必须获得人工批准

## 相关证据

- [结构化任务](./task.json)
- [审计事件](./events.jsonl)

## 可复制决策命令

\`\`\`bash
${cliCommand} decide ${task.task_id} --decision approve --workspace ${shellQuote(workspaceArgument)}
${cliCommand} decide ${task.task_id} --decision revise --reason "需要补充证据" --workspace ${shellQuote(workspaceArgument)}
${cliCommand} decide ${task.task_id} --decision reject --reason "不符合当前方向" --workspace ${shellQuote(workspaceArgument)}
\`\`\`
`;
}
