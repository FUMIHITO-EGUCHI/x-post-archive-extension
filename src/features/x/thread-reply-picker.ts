import type { SavePostInput } from "../../types/archive";
import { requestOpenViewer, requestSavePost, requestSaveThread } from "../runtime/client";
import { buildLocalizedDefaultAutoTags, loadArchiveLanguage } from "../settings/archive-language";
import { detectThreadPage } from "./detect-thread-page";
import { extractPostIdFromArticle, type extractPostFromArticle } from "./extract-post-from-article";
import { findTweetArticles } from "./find-tweet-articles";
import { setButtonState } from "./inject-save-button";
import { onXUiLanguageChange, xUiStrings } from "./x-ui-strings";

type Extracted = NonNullable<ReturnType<typeof extractPostFromArticle>>;
type Cached = { orderKey: number; result: Promise<Extracted | null>; failed: boolean };
type Mode = "browse" | "select" | "saving" | "success" | "failure";

export function candidateArticles(focal: HTMLElement, articles: HTMLElement[]): HTMLElement[] {
  return articles.filter((article) => Boolean(focal.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING));
}
export function sortSelected<T extends { orderKey: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.orderKey - b.orderKey);
}
export function selectionLabel(count: number): string { return xUiStrings().picker.count(count); }

export function createThreadReplyPicker(extract: (article: HTMLElement) => Promise<Extracted | null>) {
  let focalId: string | null = null;
  let focal: Cached | null = null;
  let mode: Mode = "browse";
  let panel: HTMLDivElement | null = null;
  let candidates = new Set<HTMLElement>();
  const selected = new Map<string, Cached>();
  const dimmed = new Map<HTMLElement, string>();
  let savedCount = 0;
  let generation = 0;

  function cache(article: HTMLElement): Cached {
    const id = extractPostIdFromArticle(article);
    const entry: Cached = { orderKey: article.getBoundingClientRect().top + window.scrollY, result: Promise.resolve(null), failed: false };
    entry.result = extract(article).then((result) => {
      if (result === null || result.post.x_post_id !== id) { entry.failed = true; return null; }
      return result;
    }).catch(() => { entry.failed = true; return null; });
    return entry;
  }
  function clearMarks() {
    document.querySelectorAll("[data-xpa-picker-mark]").forEach((element) => element.remove());
    for (const [article, opacity] of dimmed) article.style.opacity = opacity;
    dimmed.clear();
    candidates.clear();
  }
  function reset() {
    generation++;
    clearMarks();
    selected.clear();
    focal = null;
    mode = "browse";
  }
  function remove() {
    reset();
    panel?.remove();
    panel = null;
    focalId = null;
  }
  function button(label: string, action: () => void, secondary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    Object.assign(element.style, { border: "1px solid #2f6fed", background: secondary ? "white" : "#0f62fe", color: secondary ? "#0f62fe" : "white", borderRadius: "999px", padding: "9px 14px", fontSize: "13px", fontWeight: "700", cursor: "pointer", margin: "3px" });
    element.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); action(); });
    return element;
  }
  function renderPanel() {
    if (panel === null) return;
    const text = xUiStrings().picker;
    const content: HTMLElement[] = [];
    const line = (value: string) => { const p = document.createElement("div"); p.textContent = value; p.style.marginBottom = "8px"; content.push(p); };
    if (mode === "browse") content.push(button(text.choose, () => { mode = "select"; sync(); renderPanel(); }));
    if (mode === "select") {
      line(text.title); line(selectionLabel(selected.size));
      content.push(button(text.cancel, () => { reset(); renderPanel(); }, true));
      content.push(button(text.save, () => { void save(); }));
    }
    if (mode === "saving") line(text.saving(savedCount));
    if (mode === "success") {
      line(text.success(savedCount));
      content.push(button(text.close, () => { reset(); renderPanel(); }, true));
      content.push(button(text.viewer, () => { void requestOpenViewer(); }));
    }
    if (mode === "failure") {
      line(text.failure);
      content.push(button(text.back, () => { refreshFailed(); mode = "select"; sync(); renderPanel(); }, true));
      content.push(button(text.retry, () => { void save(); }));
    }
    panel.replaceChildren(...content);
    panel.style.background = mode === "browse" ? "transparent" : "white";
    panel.style.padding = mode === "browse" ? "0" : "14px";
  }
  async function save() {
    refreshFailed();
    const currentGeneration = generation;
    mode = "saving";
    savedCount = selected.size + 1;
    clearMarks(); renderPanel();
    try {
      if (focal === null || focalId === null) throw new Error("Focal post is not ready");
      const traceId = `thread:picker:${focalId}`;
      const extracted = await Promise.all([focal, ...sortSelected([...selected.values()])].map((item) => item.result));
      if (extracted.some((item) => item === null)) throw new Error("Post extraction failed");
      const language = await loadArchiveLanguage();
      const posts: SavePostInput[] = [];
      for (const item of extracted) {
        if (item === null) throw new Error("Post extraction failed");
        const post = { ...item.post, auto_tags: buildLocalizedDefaultAutoTags(language, item.post, {}) };
        post.quoted_post_id = null;
        if (item.quotedPost !== null) {
          try {
            const response = await requestSavePost(item.quotedPost, { traceId });
            if (response.status === "saved" || response.status === "duplicate") post.quoted_post_id = item.quotedPost.x_post_id;
          } catch (error) { console.warn("Quoted post save failed.", error); }
        }
        posts.push(post);
      }
      const result = await requestSaveThread(posts, { traceId });
      if (result.failed > 0) throw new Error("Thread save failed");
      if (generation !== currentGeneration) return;
      const ids = new Set(posts.map((post) => post.x_post_id));
      for (const article of findTweetArticles()) {
        const id = extractPostIdFromArticle(article);
        const saveButton = article.querySelector<HTMLButtonElement>("[data-xpa-save-button]");
        if (id !== null && ids.has(id) && saveButton !== null) setButtonState(saveButton, "saved");
      }
      mode = "success";
    } catch (error) {
      if (generation !== currentGeneration) return;
      console.warn("Reply picker save failed.", error);
      mode = "failure";
    }
    renderPanel();
  }
  function refreshFailed() {
    for (const article of findTweetArticles()) {
      const id = extractPostIdFromArticle(article);
      if (id !== null && selected.get(id)?.failed) selected.set(id, cache(article));
      if (id === focalId && (focal === null || focal.failed)) focal = cache(article);
    }
  }
  function mark(article: HTMLElement, label: string, selectedState: boolean, disabled: boolean) {
    const link = article.querySelector("time")?.closest("a");
    if (!link) return;
    let pill = article.querySelector<HTMLElement>("[data-xpa-picker-mark]");
    if (pill === null) {
      pill = document.createElement("span");
      pill.dataset.xpaPickerMark = "true";
      Object.assign(pill.style, { display: "inline-block", borderRadius: "999px", padding: "2px 8px", marginLeft: "6px", fontSize: "12px", fontWeight: "700", border: "1px solid #1d9bf0" });
      link.insertAdjacentElement("afterend", pill);
    }
    if (pill.textContent !== label) pill.textContent = label;
    const background = disabled ? "#e5e7eb" : selectedState ? "#1d9bf0" : "transparent";
    const color = disabled ? "#65727c" : selectedState ? "white" : "#1d9bf0";
    if (pill.style.background !== background) pill.style.background = background;
    if (pill.style.color !== color) pill.style.color = color;
  }
  function sync() {
    const context = detectThreadPage();
    if (context === null || document.body === null) { if (panel !== null) remove(); return; }
    if (focalId !== context.focalPostId) { remove(); focalId = context.focalPostId; }
    if (panel === null) {
      panel = document.createElement("div"); panel.dataset.xpaPicker = "true";
      Object.assign(panel.style, { position: "fixed", right: "20px", bottom: "24px", zIndex: "2147483647", borderRadius: "14px", boxShadow: "0 8px 24px rgba(15,20,25,.18)", color: "#0f1419", fontSize: "13px" });
      document.body.append(panel); renderPanel();
    }
    if (mode !== "select") return;
    const articles = findTweetArticles();
    const focalArticle = articles.find((article) => extractPostIdFromArticle(article) === focalId);
    if (!focalArticle && focal === null) return;
    if (focalArticle && focal === null) {
      const entry = cache(focalArticle); focal = entry;
      void entry.result.then((result) => { if (result === null && focal === entry) focal = null; });
    }
    candidates = new Set(focalArticle ? candidateArticles(focalArticle, articles) : articles.filter((article) => article.getBoundingClientRect().top + window.scrollY > focal!.orderKey));
    const text = xUiStrings().picker;
    for (const article of articles) {
      if (article === focalArticle) { mark(article, text.focal, false, false); continue; }
      if (!candidates.has(article)) {
        if (!dimmed.has(article)) dimmed.set(article, article.style.opacity);
        if (article.style.opacity !== "0.45") article.style.opacity = "0.45";
        article.querySelector("[data-xpa-picker-mark]")?.remove();
        continue;
      }
      if (dimmed.has(article)) { article.style.opacity = dimmed.get(article)!; dimmed.delete(article); }
      const id = extractPostIdFromArticle(article);
      const saved = article.querySelector('[data-x-archive-state="saved"]') !== null;
      mark(article, saved ? text.saved : id !== null && selected.has(id) ? text.selected : text.select, id !== null && selected.has(id), saved);
    }
  }
  function click(event: MouseEvent) {
    if (mode !== "select" || !(event.target instanceof Element) || panel?.contains(event.target)) return;
    const article = event.target.closest("article");
    if (!(article instanceof HTMLElement) || !candidates.has(article)) return;
    event.preventDefault(); event.stopPropagation();
    if (article.querySelector('[data-x-archive-state="saved"]')) return;
    const id = extractPostIdFromArticle(article);
    if (id === null) return;
    if (selected.has(id)) selected.delete(id); else selected.set(id, cache(article));
    sync(); renderPanel();
  }
  document.addEventListener("click", click, true);
  const unsubscribe = onXUiLanguageChange(() => { if (panel !== null) { sync(); renderPanel(); } });
  return { sync, remove: () => { remove(); unsubscribe(); document.removeEventListener("click", click, true); } };
}
