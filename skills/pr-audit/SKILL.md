---
name: pr-audit
description: 推送前的分维度 PR 自审。用户说「自审」「pr-audit」「推送前帮我审一下」，或在已配置的仓库里准备提交 PR 时使用：先跑确定性检查，再按维度派专项读者（测试区分力含变异实测、文案与实现一致、文案质量、同类复用、正确性、仓库规则、设计与范围及仓库专有读者），最后逐条验证，只在对话里输出分级清单。也用于 init（为新仓库生成配置）、learn（把真实 review 补进清单）、backtest（用历史 PR 测召回）。
---

# pr-audit

推送前在当前仓库做一次分维度自审。结果只在对话里输出，不写任何远端，不自动改代码。

## 路径与数据

- 本文件所在目录记作 `<skill>`：脚本在 `<skill>/scripts/`，通用读者在 `<skill>/readers/`。
- 用户数据根目录 `$PR_AUDIT_HOME`（未设置时为 `~/.config/pr-audit`）。每个仓库的配置在 `$PR_AUDIT_HOME/profiles/<owner>__<repo>/`：`profile.json`、`patterns.md`、可选的 `findings.jsonl` 与 `readers/*.md`。
- 配置和数据只能写到 `$PR_AUDIT_HOME`，不能写进 `<skill>`：插件更新会覆盖它。
- 脚本用 Node ≥ 24 运行；`node` 不在 PATH 时，用 nvm 等工具安装的版本的绝对路径。
- 临时目录：环境变量 `CLAUDE_JOB_DIR` 存在时用 `$CLAUDE_JOB_DIR/tmp/pr-audit-<时间戳>`，否则用 `mktemp -d`。下文记作 `<tmp>`。

## 适配运行环境

- 能派子 agent 时，阶段 2 的读者并行派发，每个读者一个子 agent；验证者再单独派一个。
- 不能派子 agent 时，在当前上下文里按顺序逐个执行读者，最后执行验证者。输出格式不变。
- 派发时把读者文件的全文作为指令交给子 agent，并告诉它 `<tmp>` 的路径和被审仓库路径。

## 自审流程

用法：`pr-audit [PR号] [--issue N]`。在被审仓库的功能分支上运行。

### 阶段 0：上下文

1. `git fetch origin <基线分支>`（基线分支见配置的 `baseBranch`；还不知道配置时先 fetch 仓库默认分支）。
2. 运行 `node <skill>/scripts/context.mjs --repo <仓库> --out <tmp> [--pr-base <目标分支>]`（`--pr-base` 见第 3 步，先不带它跑也可以）。
   - 退出码 3：当前仓库没有配置，告诉用户先运行 `pr-audit init`，结束。
   - 退出码 2：按 stderr 提示处理（通常是先 `git fetch origin <基线分支>`），处理后重跑。
3. 有 PR 号时，通过 Gitea 只读读取 PR 正文、全部评论和目标分支；目标分支不是基线分支时，先 `git fetch origin <目标分支>`，再带 `--pr-base <目标分支>` 重跑第 2 步，这样叠层 PR 只审本层。PR 正文存为 `<tmp>/pr-body.md`。
4. 找关联 issue：依次看参数 `--issue`、分支名、PR 正文、commit 信息中的 `#N`。读取 issue 正文和全部评论；属于某个 Epic 时，读取 Epic 中与本次改动相关的裁决。把 PR 正文、issue、裁决写入 `<tmp>/intent.md`。
5. 读 `<tmp>/context.json`：`noChanges` 为 true 时告诉用户没有可审的改动，结束。

### 阶段 1：确定性检查

运行 `node <skill>/scripts/checks.mjs --repo <仓库> --base <base> --head <head> [--pr-body <tmp>/pr-body.md] > <tmp>/checks.json`。退出码 1 表示有检查失败，这是正常结果，继续往下走。

### 阶段 2：专项读者

对 `context.json` 的 `readers` 中的每个读者：
- 读者文件先找 `<skill>/readers/<读者>.md`，找不到再找配置目录的 `readers/<读者>.md`。通用读者有 `readers/test-strength.md`、`readers/text-impl.md`（文案与实现一致）、`readers/text-quality.md`（文案质量）、`readers/sibling-reuse.md`、`readers/correctness.md`、`readers/rules-compliance.md`、`readers/design-scope.md`（设计与范围）。
- 交给读者：读者文件全文、`<tmp>` 路径（其中有 `context.json`、`rules.md`、`intent.md`）、配置目录中 `patterns.md` 的路径、`profile.json` 中的 `test` 配置（测试区分力读者需要）。
- 读者自己把结果写进 `<tmp>/readers/<读者>.jsonl`（每条发现一行，最后一行是 `{"done":true,…}`）；调度方派发时把这个路径告诉它。

测试区分力读者做变异实测时，只能在 `<tmp>` 下的临时 worktree 里修改代码，无论成败都要执行 `git worktree remove --force` 清理。

### 阶段 3：验证

把 `readers/verifier.md` 交给验证者，附上全部 `<tmp>/readers/*.jsonl`、`<tmp>/checks.json` 和 `<tmp>` 路径。某个读者没有交回结果文件，或文件最后一行不是 `{"done":true,…}` 时，告诉验证者把这个读者列进「未能执行」。

验证者返回后，以及流程在任何一步中断时，都运行 `git worktree list`：`<tmp>/mut` 还在就执行 `git worktree remove --force <tmp>/mut`。

### 输出

先写头部：配置 key、`base..head`（短 sha）、改动文件数、`baseNote`（有的话）、跳过的读者及原因、阶段 1 各检查的状态。然后原样给出验证者的六节：Important、Nit、Pre-existing、待作者确认、未能执行、未覆盖。

## init：为当前仓库生成配置

1. 运行 `node <skill>/scripts/init-profile.mjs --repo <仓库> --out $PR_AUDIT_HOME/profiles/<owner>__<repo>.draft`，把它的 stdout（探测结果）展示给用户。
2. 通过 Gitea 只读读取该仓库最近约 30 个已合并 PR 的 review，只取作者以外的人写的，逐条写成 `findings.jsonl` 草稿。每行字段：`pr, reviewId, reviewer, round, commitId, fid, dimension, severity, summary, url, excludeFromRecall`。维度取 `test-strength`、`text-impl`、`text-quality`、`sibling-reuse`、`correctness`、`rules-compliance`、`design-scope`。
3. 按维度归纳出 `patterns.md` 草稿：每个维度一节 `## <维度>`，每条写成 `- 检查项：…（例：#PR号 F编号）`。某个维度没有历史数据时，写一条通用检查项，不引用 PR。
4. 把三份草稿交给用户确认和修改。确认后把目录从 `.draft` 改名为正式名，运行 `node <skill>/scripts/lint-profiles.mjs --key <owner>__<repo>`，直到退出码为 0。`$PR_AUDIT_HOME` 是 git 仓库时提交一次。

## learn：把一次真实 review 补进清单

用法：`pr-audit learn <PR号>`。
1. 通过 Gitea 只读读取该 PR 的全部 review，转成 findings 行。
2. 与配置目录的 `patterns.md` 逐条比对，分成三类展示给用户：已覆盖、新问题（建议加入清单的条目）、可以脚本化（建议做成确定性检查）。
3. 用户确认后，把新行追加到 `findings.jsonl`，把新条目加入 `patterns.md`，运行 `lint-profiles.mjs --key <key>`，通过后提交。

## backtest：用历史 PR 测召回

用法：`pr-audit backtest <PR号>`。
1. 运行 `node <skill>/scripts/backtest.mjs prepare --pr <PR号> --profile-dir <配置目录> --out <tmp>/bt`，得到 `gold.json` 和首轮 review 时的 commit。
2. 执行 `git worktree add <tmp>/bt/wt <commit>`，在这个 worktree 里跑完整的自审流程。不带 PR 号运行，因为当时的 PR 正文无法还原。结束后无论成败都执行 `git worktree remove --force <tmp>/bt/wt`。
3. 把验证者输出的每条发现编号 `a-1`、`a-2`……，逐条与 `gold.json` 中 reviewer 的发现匹配，写出 `<tmp>/bt/match.json`，格式为 `{"matches":[{"fid":"F1","auditIds":["a-2"]}],"auditTotal":N}`。把匹配表交给用户抽查修正。
4. 运行 `node <skill>/scripts/backtest.mjs score --gold <tmp>/bt/gold.json --match <tmp>/bt/match.json`，报告 recall、漏掉的发现（按维度）和 extra。

## 硬约束

- 对被审仓库只读：不改作者的工作区，也不改主 checkout；变异实测和回测只在 `<tmp>` 下的临时 worktree 中进行，用完即删。
- Gitea 只读：不写评论、review、标签。自审结果只在对话里输出。
- 不自动修改代码；作者看完清单后自己决定改什么。
