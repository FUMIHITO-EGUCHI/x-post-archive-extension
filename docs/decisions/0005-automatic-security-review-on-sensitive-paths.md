# ADR-0005: セキュリティに効く PR だけ Claude の自動セキュリティレビューを走らせる

## Status

Accepted（ADR-0004 の「Claude の PR レビューは自動では走らせない」を一部改める）

## Date

2026-12-04

## Context

ADR-0004 で、Claude の PR レビューを `@claude review` コメントのときだけ動かすようにした。版番号やドキュメントだけの PR にも、push のたびにもレビューと通知が来て、うるさかったため。

その結果、コメントし忘れた PR には AI のレビューが一度も入らない。`security.yml`（gitleaks / trivy / shellcheck / semgrep）は全 PR で動き続けているが、これらはパターン照合なので、この拡張に固有の問題は拾えない。たとえば manifest の権限拡大、runtime message の送信元検証の抜け、MAIN world と ISOLATED world の境界をまたぐデータの未検証利用、`ct0` や Authorization ヘッダーの漏えいなど。

## Decision

- `.github/workflows/claude-security-review.yml` を追加し、セキュリティに効くファイルを触る PR に限って、セキュリティ観点だけの自動レビューを走らせる。
- 発火は `pull_request` の `opened` / `reopened` / `ready_for_review` のみ。`synchronize` は入れないので、push のたびには動かない。draft で開いた PR は、ready for review にした時点で 1 回動く。
- 対象は `on.pull_request.paths` で絞る。
  - `wxt.config.ts`（permissions / host_permissions / CSP）
  - `src/entrypoints/` の background と content script（viewer は含めない）
  - `src/features/runtime/**`、`src/types/runtime.ts`（runtime message の検証と handler）
  - `src/features/x/` のうち、認証ヘッダー・cookie・GraphQL の傍受・MAIN world とのやり取りを扱うファイル（DOM 抽出や保存ボタン等の UI は含めない）
  - zip import とパス・MIME 検証（`archive-maintenance-service.ts`、`archive-import-limits.ts`、`media-mime-validator.ts`、`opfs-path-validation.ts`）
  - `.github/workflows/**`、`scripts/cws-publish.sh`（CI が secrets を持って実行する）
  - `package.json`、`package-lock.json`
- preflight で PR の変更ファイルを見て、paths に当たったのが `package.json` / `package-lock.json` の `"version"` 行だけなら（リリース準備の PR）レビューしない。preflight の一覧は paths と揃えて保つ。
- prompt はセキュリティ観点に限る（権限の拡大、message 検証の抜け、content script の DOM 注入、token / cookie の漏えい、zip import の検証抜け、workflow injection、依存のリスク）。指摘があれば重要箇所に inline comment と summary 1 件、なければ `Claude security review: no security findings.` の 1 行だけを投稿する。
- 何も投稿しない案ではなく 1 行を投稿するのは、claude-code-action が自分を止めたとき（下記）も check は緑になるため、「見て問題がなかった」と「走っていない」を PR 上で区別するため。
- 既存の防御を引き継ぐ。`claude` environment、token の有無を見る preflight、fork と draft の除外、job ごとの最小 permissions。fork の PR では environment を付けた job 自体を作らない。Claude に許すコマンドは `gh pr comment` / `gh pr diff` / `gh pr view` と `git diff` / `git log` / `git show` に絞り、merge や approve はできない。
- 5 軸の全体レビューは引き続き `@claude review` コメントで `claude-pr-review.yml` が受け持つ。

## Alternatives Considered

- ADR-0004 以前の全 PR 自動レビューに戻す案。ノイズが戻るため採用しない。
- `claude-pr-review.yml` に `pull_request` トリガーを足し、job を分ける案。`issue_comment` と `pull_request` では PR 情報の取り方も fork の判定方法も違い、1 ファイルの条件分岐が増える。別 workflow にした。
- `src/features/x/**` をまとめて対象にする案。過去の PR を当てると UI 調整の PR まで毎回発火するため、セキュリティに効くファイルだけを列挙した。代わりに、該当するファイルを新しく足したときは paths と preflight の一覧に追記が要る。
- 何も見つからなければ何も投稿しない案。上記の理由で 1 行を投稿する。

## Consequences

- 2026-07 以降に merge された PR に当てると、UI・ドキュメント・版番号だけの PR では動かず、content script の通信まわり、runtime message、workflow、依存を触る PR で動く。
- PR を開いたあとの push でセキュリティに効くファイルを足しても、自動では再レビューしない。必要なら `@claude review` をコメントするか、Actions 画面から再実行する（再実行は開いた時点の head を見る）。
- claude-code-action は、default branch と内容が違う workflow ファイルからは実行しない（`docs/handoff/ai-execution.md` 7 節）。したがって `claude-security-review.yml` 自身を変える PR は、自動レビューされずに緑になる。この ADR を入れる PR も同じ。
- Dependabot など secrets が渡らない PR では、preflight が token なしと判断してレビューを飛ばす。
