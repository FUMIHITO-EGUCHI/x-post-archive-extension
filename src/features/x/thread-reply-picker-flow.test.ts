import { afterEach, expect, it, vi } from "vitest";
import type { SavePostInput } from "../../types/archive";
import { createThreadReplyPicker } from "./thread-reply-picker";
import { requestSavePost, requestSaveThread } from "../runtime/client";

vi.mock("./detect-thread-page", () => ({ detectThreadPage: () => ({ focalPostId: "100", opUsername: "a" }) }));
vi.mock("../runtime/client", () => ({ requestOpenViewer: vi.fn(), requestSavePost: vi.fn(), requestSaveThread: vi.fn() }));

function article(id: string, top: number) {
  const node = document.createElement("article");
  node.dataset.testid = "tweet";
  node.innerHTML = `<a href="https://x.com/a/status/${id}"><time>date</time></a><button data-xpa-save-button data-x-archive-state="idle"></button>`;
  node.getBoundingClientRect = () => ({ top } as DOMRect);
  return node;
}
function post(id: string): SavePostInput {
  return { x_post_id: id, x_username: "a", display_name: "A", post_text: id, post_url: `https://x.com/a/status/${id}`, posted_at: 1, reply_count: 0, repost_count: 0, like_count: 0, media: [] };
}
function clickPanel(index: number) {
  document.querySelectorAll<HTMLButtonElement>("[data-xpa-picker] button")[index]!.click();
}

afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("saves cached replies after virtualization in document order, including quoted posts", async () => {
  vi.stubGlobal("browser", { i18n: { getUILanguage: () => "en" }, storage: { local: { get: async () => ({ "archive.language": "en" }) } } });
  vi.mocked(requestSavePost).mockResolvedValue({ type: "posts/save-result", status: "saved" });
  vi.mocked(requestSaveThread).mockResolvedValue({ type: "posts/save-thread-result", saved: 3, skipped: 0, failed: 0, threadRootId: "100" });
  const focal = article("100", 10);
  const first = article("101", 20);
  const second = article("102", 30);
  document.body.append(focal, first, second);
  const picker = createThreadReplyPicker(async (node) => {
    const id = node.querySelector("a")!.href.split("/").pop()!;
    return { post: post(id), quotedPost: id === "101" ? post("200") : null };
  });
  picker.sync(); clickPanel(0);
  second.click(); first.click();
  expect(document.querySelector("[data-xpa-picker]")?.textContent).toContain("2 replies selected");
  first.remove();
  picker.sync(); clickPanel(1);
  await vi.waitFor(() => expect(requestSaveThread).toHaveBeenCalledOnce());
  expect(vi.mocked(requestSaveThread).mock.calls[0]![0].map((p) => p.x_post_id)).toEqual(["100", "101", "102"]);
  expect(vi.mocked(requestSaveThread).mock.calls[0]![0][1]?.quoted_post_id).toBe("200");
  expect(requestSavePost).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(document.querySelector("[data-xpa-picker]")?.textContent).toContain("Saved 3 posts"));
  expect(second.querySelector("[data-xpa-save-button]")?.getAttribute("data-x-archive-state")).toBe("saved");
  picker.remove();
});

it("does not select saved replies and keeps the selection for retry", async () => {
  vi.stubGlobal("browser", { i18n: { getUILanguage: () => "en" }, storage: { local: { get: async () => ({ "archive.language": "en" }) } } });
  vi.mocked(requestSaveThread).mockResolvedValueOnce({ type: "posts/save-thread-result", saved: 1, skipped: 0, failed: 1, threadRootId: "100" }).mockResolvedValueOnce({ type: "posts/save-thread-result", saved: 1, skipped: 1, failed: 0, threadRootId: "100" });
  const focal = article("100", 10), saved = article("101", 20), reply = article("102", 30);
  saved.querySelector("button")!.dataset.xArchiveState = "saved";
  document.body.append(focal, saved, reply);
  const picker = createThreadReplyPicker(async (node) => ({ post: post(node.querySelector("a")!.href.split("/").pop()!), quotedPost: null }));
  picker.sync(); clickPanel(0);
  saved.click(); reply.click();
  expect(saved.querySelector("[data-xpa-picker-mark]")?.textContent).toBe("Saved");
  expect(document.querySelector("[data-xpa-picker]")?.textContent).toContain("1 replies selected");
  clickPanel(1);
  await vi.waitFor(() => expect(document.querySelector("[data-xpa-picker]")?.textContent).toContain("Save failed"));
  clickPanel(1);
  await vi.waitFor(() => expect(document.querySelector("[data-xpa-picker]")?.textContent).toContain("Saved 2 posts"));
  expect(vi.mocked(requestSaveThread).mock.calls[1]![0].map((p) => p.x_post_id)).toEqual(["100", "102"]);
  picker.remove();
});
