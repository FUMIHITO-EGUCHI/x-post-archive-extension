import { detectDefaultArchiveLanguage, isArchiveLanguage, loadArchiveLanguage, type ArchiveLanguage } from "../settings/archive-language";

const strings = {
  ja: {
    save: {
      idle: "アーカイブに保存",
      saving: "保存中",
      saved: "保存済み",
      error: "保存に失敗。押すと再試行",
    },
    picker: {
      choose: "リプライを選んで保存", focal: "保存対象", select: "選択", selected: "選択中", saved: "保存済み",
      title: "この投稿と、選んだリプライを保存します", count: (n: number) => `リプライ ${n} 件を選択中`,
      cancel: "キャンセル", save: "保存", saving: (n: number) => `${n} 件を保存しています…`,
      success: (n: number) => `${n} 件を保存しました`, close: "閉じる", viewer: "ビューアで開く",
      failure: "保存に失敗しました", back: "選択に戻る", retry: "再試行"
    },
    status: {
      idle: "待機中",
      collecting: "収集中",
      saving: "保存中",
      stopping: "停止中",
      stopped: "停止済み",
      completed: "完了",
      failed: "失敗",
    },
    metric: {
      collected: "収集",
      saved: "保存",
      duplicates: "重複",
      failed: "失敗",
      scanned: "走査",
      waiting: "待機",
    },
    start: "開始",
    stop: "停止",
    hide: "取り込みを隠す",
    import: (name: string) => `${name}を取り込む`,
    likes: "いいね",
    bookmarks: "ブックマーク",
    open: (name: string) => `${name}欄を開いてください`,
    manual: "ユーザーが停止しました",
    left: "ページを離れたため停止しました",
    duplicate: "重複が続いたため停止しました",
    failure: "取り込みに失敗しました",
    streak: "連続した重複のみのバッチ / 停止回数",
    progress: "処理済み / 収集数"
  },
  en: {
    save: {
      idle: "Save to archive",
      saving: "Saving",
      saved: "Saved",
      error: "Save failed. Press to retry",
    },
    picker: {
      choose: "Choose replies to save", focal: "Will be saved", select: "Select", selected: "Selected", saved: "Saved",
      title: "Saves this post and the replies you select", count: (n: number) => `${n} replies selected`,
      cancel: "Cancel", save: "Save", saving: (n: number) => `Saving ${n} posts…`,
      success: (n: number) => `Saved ${n} posts`, close: "Close", viewer: "Open viewer",
      failure: "Save failed", back: "Back to selection", retry: "Retry"
    },
    status: {
      idle: "Idle",
      collecting: "Collecting",
      saving: "Saving",
      stopping: "Stopping",
      stopped: "Stopped",
      completed: "Completed",
      failed: "Failed",
    },
    metric: {
      collected: "Collected",
      saved: "Saved",
      duplicates: "Duplicates",
      failed: "Failed",
      scanned: "Scanned",
      waiting: "Waiting",
    },
    start: "Start",
    stop: "Stop",
    hide: "Hide import",
    import: (name: string) => `Import ${name}`,
    likes: "Likes",
    bookmarks: "Bookmarks",
    open: (name: string) => `Open ${name} first`,
    manual: "Stopped by user",
    left: "Stopped after leaving the page",
    duplicate: "Stopped after consecutive duplicates",
    failure: "Import failed",
    streak: "Consecutive duplicate-only batches / stop threshold",
    progress: "Processed / collected"
  }
} as const;

let language: ArchiveLanguage = detectDefaultArchiveLanguage();
const listeners = new Set<() => void>();
export function xUiStrings() {
  return strings[language];
}
export function onXUiLanguageChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function updateLanguage(next: ArchiveLanguage) {
  language = next;
  for (const listener of listeners) {
    listener();
  }
}

if (typeof browser !== "undefined" && browser.storage?.onChanged) {
  let changed = false;
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes["archive.language"]) {
      changed = true;
      const value = changes["archive.language"].newValue;
      updateLanguage(isArchiveLanguage(value) ? value : detectDefaultArchiveLanguage());
    }
  });
  void loadArchiveLanguage()
    .then((value) => {
      if (!changed) updateLanguage(value);
    })
    .catch(() => {});
}
