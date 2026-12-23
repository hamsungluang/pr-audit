# pr-audit

[English](README.md) | 中文

推送前按维度做 PR 自审的插件，Claude Code 和 Codex 都能用。

- **流程**：先跑确定性检查，再并行派各维度的读者，最后由验证者逐条复核。读者覆盖测试区分力（含变异实测）、文案与实现一致、文案质量、同类复用、正确性、仓库规则、设计与范围，以及仓库专有读者。
- **配置**：每个仓库一份，从这个仓库过去的 review 里学出 reviewer 常提的问题。
- **输出**：结果只在对话里输出。

## 安装

### Claude Code

```
/plugin marketplace add hamsungluang/pr-audit
/plugin install pr-audit@pr-audit
```

对应的命令行写法：先 `claude plugin marketplace add hamsungluang/pr-audit`，再 `claude plugin install pr-audit@pr-audit`。想试用本地 checkout 时，把仓库名换成本地路径。

### Codex

```
git clone https://github.com/hamsungluang/pr-audit.git
codex plugin marketplace add ./pr-audit
codex plugin add pr-audit@pr-audit
```

Codex 的 marketplace 清单在 `.agents/plugins/marketplace.json`，插件清单在 `.codex-plugin/plugin.json`。

## 数据目录

各仓库的配置和学到的数据不放在插件里，因为插件更新会覆盖它们。它们放在 `$PR_AUDIT_HOME`，默认是 `~/.config/pr-audit`：

```
$PR_AUDIT_HOME/profiles/<owner>__<repo>/
  profile.json     # 基线分支、规则文件、测试命令、开启的检查、仓库专有读者
  patterns.md      # reviewer 常提问题的清单，每个维度一节
  findings.jsonl   # 过去 review 的逐条数据（learn 使用）
  learned.txt      # 已经学过的 PR 号，每行一个，没学到东西的也记
  readers/*.md     # 仓库专有读者（可选）
```

建议把 `$PR_AUDIT_HOME` 单独建成一个私有 git 仓库，方便备份。

## 使用

- **在新仓库第一次使用**：在仓库里运行 `/pr-audit:init`。生成的配置草稿要你确认后才会写入。
- **推送前自审**：在功能分支上运行 `/pr-audit:pr-audit [PR 号]`，或者直接说「自审」。
- **把真实 review 补进清单**：`/pr-audit:learn <PR 号>`；不带 PR 号时，自动挑最近合并、有 review、还没学过的 PR，最多 10 个，先给你确认清单。
- **写代码前审 spec 或 plan**：`/pr-audit:plan-review [文件]` 审设计合理性（需求是否覆盖、失败和边界情况、数据模型、是否和兄弟模块一致、迁移与兼容风险；已经裁决的设计也照审），并按 DRY、YAGNI、KISS 和 Boy Scout 原则检查，在代码库里搜索要新建的东西是否已经存在。不带文件时，取 `.superpowers/` 或 `docs/superpowers/` 下最新的 spec 或 plan。
- **校验配置格式**：`node skills/pr-audit/scripts/lint-profiles.mjs [--key <owner>__<repo>]`。

在 Codex 里，这四个 skill 列在插件下面，按名字调用，例如 `pr-audit:init`。

## 开发

- **测试**：`node --test 'test/**/*.test.mjs'`，全部离线运行。
- **发布**：同时修改 `package.json`、`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json` 和 `.codex-plugin/plugin.json` 里的 `version`（有测试守着这一点），再用插件命令更新。
