import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { ArchivePostRecord } from "../../../types/archive";
import { requestThread } from "../../runtime/client";
import { ThreadCard } from "./thread-card";
import type { PostCardProps } from "./post-card";

vi.mock("../../runtime/client", () => ({ requestThread: vi.fn() }));

it("opens matching replies, highlights them and follows filter changes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const rootPost: ArchivePostRecord = { x_post_id: "1", x_username: "author", display_name: "A", post_text: "root", post_url: "https://x.com/author/status/1", posted_at: 0, saved_at: 0, reply_count: 0, repost_count: 0, like_count: 0, media: [], tags: [], thread_post_count: 3, thread_matched_post_ids: ["2"] };
  const reply = { ...rootPost, x_post_id: "2", x_username: "other", thread_post_count: 1, thread_matched_post_ids: [] };
  const ownReply = { ...rootPost, x_post_id: "3", thread_post_count: 1, thread_matched_post_ids: [] };
  vi.mocked(requestThread).mockResolvedValue({ type: "posts/thread/get-result", thread: { ...rootPost, children: [{ ...reply, children: [] }, { ...ownReply, children: [] }] } });
  const props: PostCardProps = { post: rootPost, language: "en", deletingId: null, tagActionPostId: null, tagPickerPostId: null, refetchCurrentPostId: null, availableTags: [], getTagDisplayName: (tag) => tag.display_name, onDelete: vi.fn(), onRefetch: vi.fn(), onToggleTagFilter: vi.fn(), onOpenMedia: vi.fn(), onOpenVideo: vi.fn(), onToggleTagPicker: vi.fn(), onCloseTagPicker: vi.fn(), onAddTag: vi.fn(), onRemoveTag: vi.fn() };
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(createElement(ThreadCard, props)));
  expect(container.querySelector(".post-card .thread-card-toggle")?.textContent).toBe("Hide replies");
  const matched = container.querySelector('[data-post-id="2"]')!;
  expect(matched.classList.contains("thread-card-reply-match")).toBe(true);
  expect(matched.classList.contains("thread-card-reply-other")).toBe(true);
  expect(matched.textContent).toContain("Matches filter");
  expect(matched.textContent).not.toContain("Reply from another user");
  await act(async () => root.render(createElement(ThreadCard, { ...props, post: { ...rootPost, thread_matched_post_ids: ["3"] } })));
  expect(container.querySelector('[data-post-id="3"]')?.textContent).toContain("Matches filter");
  expect(container.querySelector('[data-post-id="2"]')?.textContent).toContain("Reply from another user");
  await act(async () => root.render(createElement(ThreadCard, { ...props, post: { ...rootPost, thread_matched_post_ids: [] } })));
  expect(container.querySelector(".thread-card-toggle")?.textContent).toBe("Show 2 replies");
  await act(async () => root.unmount());
  container.remove(); vi.unstubAllGlobals();
});
