import { afterEach, describe, expect, it, vi } from "vitest";
import type { Collection } from "dexie";
import { archiveDb } from "../../db/archive-database";
import type { PostRecord } from "../../types/archive";
import { listArchiveUserSummaries } from "./archive-service";

function post(id: string, username: string, displayName: string, savedAt: number): PostRecord {
  return {
    x_post_id: id,
    x_username: username,
    display_name: displayName,
    saved_at: savedAt,
    post_text: "",
    post_url: "",
    posted_at: savedAt,
    reply_count: 0,
    repost_count: 0,
    like_count: 0
  };
}

afterEach(() => vi.restoreAllMocks());

describe("listArchiveUserSummaries", () => {
  it("merges normalized names and preserves latest-post and sorting tie breakers", async () => {
    // The index orders by raw username, then by primary key.
    const posts = [
      post("blank", "@@", "Ignored", 99),
      post("a1", "Alice", "Alice old", 10),
      post("a2", "Alice", "Alice tied first", 20),
      post("a3", "Alice", "Alice tied last", 20),
      post("b1", "Bob", "Bob old", 2),
      post("b2", "Bob", "Bob latest", 30),
      post("c1", "Carol", "Carol latest", 40),
      post("c2", "Carol", "Carol old", 5),
      post("d1", "Dave", "Dave latest", 50),
      post("d2", "Dave", "Dave old", 4),
      post("a4", "alice", "Other casing tied", 20),
      post("b3", "bob", "Bob other casing latest", 31)
    ];
    const toArray = vi.fn().mockResolvedValue(posts);
    const orderBy = vi.spyOn(archiveDb.posts, "orderBy").mockReturnValue({ toArray } as unknown as Collection<PostRecord, string>);

    expect(await listArchiveUserSummaries()).toEqual([
      { display_name: "Alice tied last", screen_name: "alice", post_count: 4, latest_saved_at: 20 },
      { display_name: "Bob other casing latest", screen_name: "bob", post_count: 3, latest_saved_at: 31 },
      { display_name: "Carol latest", screen_name: "carol", post_count: 2, latest_saved_at: 40 },
      { display_name: "Dave latest", screen_name: "dave", post_count: 2, latest_saved_at: 50 }
    ]);
    expect(orderBy).toHaveBeenCalledOnce();
    expect(orderBy).toHaveBeenCalledWith("x_username");
    expect(toArray).toHaveBeenCalledOnce();
  });

  it("returns no users for an empty archive", async () => {
    vi.spyOn(archiveDb.posts, "orderBy").mockReturnValue({
      toArray: vi.fn().mockResolvedValue([])
    } as unknown as Collection<PostRecord, string>);

    expect(await listArchiveUserSummaries()).toEqual([]);
  });
});
