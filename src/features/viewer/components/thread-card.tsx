import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { ArchivePostRecord } from "../../../types/archive";
import type { ThreadedPostRecord } from "../../../types/viewer";
import { requestThread } from "../../runtime/client";
import { PostCard, type PostCardProps } from "./post-card";

// Stable parent handlers allow memo to skip unrelated viewer updates (#119).
export const ThreadCard = memo(function ThreadCard(props: PostCardProps) {
  const { post, language } = props;
  const count = post.thread_post_count ?? 1;
  const matchKey = (post.thread_matched_post_ids ?? []).join(",");
  const [isExpanded, setIsExpanded] = useState(matchKey !== "");
  const [threadPosts, setThreadPosts] = useState<ArchivePostRecord[] | null>(null);
  const [threadStatus, setThreadStatus] = useState<"idle" | "loading" | "error">("idle");
  const requestVersion = useRef(0);

  const loadThread = useCallback(async () => {
    const version = ++requestVersion.current;
    setThreadStatus("loading");
    try {
      const response = await requestThread(post.x_post_id);
      if (version !== requestVersion.current) return;
      setThreadPosts(response.thread === null ? [] : flattenThreadPosts(response.thread));
      setThreadStatus("idle");
    } catch {
      if (version !== requestVersion.current) return;
      setThreadStatus("error");
    }
  }, [post.x_post_id]);

  useEffect(() => {
    setIsExpanded(matchKey !== "");
    setThreadPosts(null);
    if (matchKey !== "") void loadThread();
    else setThreadStatus("idle");
    return () => { requestVersion.current += 1; };
  }, [matchKey, loadThread]);

  const toggleExpanded = useCallback(() => {
    if (isExpanded) {
      setIsExpanded(false);
    } else {
      setIsExpanded(true);
      if (threadPosts === null && threadStatus !== "loading") void loadThread();
    }
  }, [isExpanded, threadPosts, threadStatus, loadThread]);

  return (
    <section className="thread-card" data-thread-root-id={post.x_post_id}>
      <PostCard {...props} afterMetrics={count > 1 ? (
        <div className="thread-card-controls">
          <button className="viewer-secondary-button thread-card-toggle" type="button" aria-expanded={isExpanded} onClick={toggleExpanded}>
            {isExpanded ? (language === "ja" ? "リプライを閉じる" : "Hide replies") : (language === "ja" ? `リプライ ${count - 1} 件を表示` : `Show ${count - 1} replies`)}
          </button>
        </div>
      ) : undefined} />
      {isExpanded && (
        <div className="thread-card-expanded-list">
          {threadStatus === "loading" && <p className="thread-card-status" role="status">{language === "ja" ? "スレッドを読み込み中..." : "Loading thread..."}</p>}
          {threadStatus === "error" && <p className="thread-card-status thread-card-status-error" role="alert">{language === "ja" ? "スレッドの読み込みに失敗しました。" : "Failed to load thread."}</p>}
          {threadStatus !== "loading" && (threadPosts ?? []).filter((item) => item.x_post_id !== post.x_post_id).map((item) => {
            const matched = post.thread_matched_post_ids?.includes(item.x_post_id) ?? false;
            const other = item.x_username.toLowerCase() !== post.x_username.toLowerCase();
            return <PostCard {...props} key={item.x_post_id} post={item} className={[other && "thread-card-reply-other", matched && "thread-card-reply-match"].filter(Boolean).join(" ")} headerBadge={matched || other ? <span className={matched ? "thread-reply-badge thread-reply-badge-match" : "thread-reply-badge"}>{matched ? (language === "ja" ? "絞り込みに一致" : "Matches filter") : (language === "ja" ? "他ユーザーのリプライ" : "Reply from another user")}</span> : undefined} />;
          })}
        </div>
      )}
    </section>
  );
});

function flattenThreadPosts(root: ThreadedPostRecord): ArchivePostRecord[] {
  return [root, ...root.children.flatMap(flattenThreadPosts)];
}
