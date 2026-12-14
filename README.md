# pr-audit

推送前的分维度 PR 自审插件，Claude Code 和 Codex 都能用。

- **流程**：先跑确定性检查，再并行派专项读者，最后由验证者逐条复核。专项读者包括测试区分力（含变异实测）、文案与实现一致、文案质量、同类复用、正确性、仓库规则、设计与范围，以及各仓库专有的读者。
- **配置**：每个仓库一份，从该仓库的历史 review 中学习 reviewer 常提的问题。
- **输出**：结果只在对话里输出。

## 安装

### Claude Code

```
/plugin marketplace add ./pr-audit
/plugin install pr-audit@pr-audit
```

命令行等价写法：`claude plugin marketplace add ./pr-audit`，然后 `claude plugin install pr-audit@pr-audit`。仓库推到 Gitea 后，可以把本地路径换成仓库地址。

### Codex

```
codex plugin marketplace add ./pr-audit
codex plugin add pr-audit@pr-audit
```

Codex 的市场清单在 `.agents/plugins/marketplace.json`，插件清单在 `.codex-plugin/plugin.json`。

## 数据目录

各仓库的配置和学习数据都不放在插件里，因为插件更新时会被覆盖。它们存放在 `$PR_AUDIT_HOME`，默认 `~/.config/pr-audit`：

```
$PR_AUDIT_HOME/profiles/<owner>__<repo>/
  profile.json     # 基线分支、规则文件、测试命令、启用的检查、专有读者
  patterns.md      # reviewer 常提问题清单，按维度分节
  findings.jsonl   # 历史 review 的逐条数据（learn / backtest 使用）
  readers/*.md     # 专有读者（可选）
```

建议把 `$PR_AUDIT_HOME` 建成一个单独的私有 git 仓库，用来备份。

## 使用

- **新仓库第一次使用**：在仓库里说「pr-audit init」。生成的配置草稿确认后才会写入。
- **推送前自审**：在功能分支上说「自审」或「pr-audit [PR号]」。
- **把一次真实 review 补进清单**：「pr-audit learn <PR号>」。
- **用历史 PR 测召回**：「pr-audit backtest <PR号>」。
- **校验配置**：`node skills/pr-audit/scripts/lint-profiles.mjs [--key <owner>__<repo>]`。

## 开发

- **测试**：`node --test 'test/**/*.test.mjs'`，全部离线运行。
- **发版**：同步提升 `package.json`、`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`.codex-plugin/plugin.json` 中的 `version`（有测试守着），然后用插件命令更新。
