import { afterEach, describe, expect, it } from "vitest";
import { candidateArticles, selectionLabel, sortSelected } from "./thread-reply-picker";

afterEach(() => document.body.replaceChildren());

describe("reply picker helpers", () => {
  it("selects all articles following the focal article regardless of author", () => {
    const before = document.createElement("article");
    const focal = document.createElement("article");
    const reply = document.createElement("article");
    const other = document.createElement("article");
    document.body.append(before, focal, reply, other);
    expect(candidateArticles(focal, [before, focal, reply, other])).toEqual([reply, other]);
  });
  it("sorts cached replies without changing their selection order", () => {
    const items = [{ orderKey: 30 }, { orderKey: 10 }, { orderKey: 20 }];
    expect(sortSelected(items).map((item) => item.orderKey)).toEqual([10, 20, 30]);
    expect(items[0]?.orderKey).toBe(30);
  });
  it("shows the selected count in the current language", () => {
    expect(selectionLabel(3)).toMatch(/3/);
  });
});
