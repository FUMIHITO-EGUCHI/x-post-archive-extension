import { describe, expect, it } from "vitest";
import { resolveThreadSaveRoot, collectMatchedThreadPostIds } from "./archive-service";

describe("thread save root", () => {
  it("keeps an existing ancestor for multiple posts", () => {
    expect(resolveThreadSaveRoot("2", { thread_root_id: "1" }, 2)).toBe("1");
    expect(resolveThreadSaveRoot("2", undefined, 2)).toBe("2");
    expect(resolveThreadSaveRoot("2", { thread_root_id: "2" }, 2)).toBe("2");
  });
  it("keeps a single post independent", () => {
    expect(resolveThreadSaveRoot("2", { thread_root_id: "1" }, 1)).toBeNull();
  });
});

describe("matched thread members", () => {
  it("groups matching replies under visible roots and excludes root matches", () => {
    const result = collectMatchedThreadPostIds(new Set(["1", "2", "3", "4"]), new Set(["1", "4"]), new Map([["2", "1"], ["3", "1"], ["4", "4"]]));
    expect([...result]).toEqual([["1", ["2", "3"]]]);
  });
});
