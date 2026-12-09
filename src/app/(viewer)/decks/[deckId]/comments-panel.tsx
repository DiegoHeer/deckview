"use client";

import { useEffect } from "react";
import { Icon } from "@/components/icon";
import { TabList, useTabs } from "@/components/tabs";
import { useNotify } from "@/components/toast";
import type { ThreadView } from "@/db/comments";
import type { CommentChange } from "@/lib/comments/service";
import type { Draft } from "@/lib/comments/ui-rules";
import {
  groupBySlide,
  type SlideGroup,
  threadsOnSlide,
  visibleThreads,
} from "@/lib/comments/view-state";
import { CommentComposer } from "./comment-composer";
import {
  CommentThread,
  type RunChange,
  threadElementId,
} from "./comment-thread";
import type { useComments } from "./use-comments";
import type { SlideInfo } from "./viewer-footer";

type Comments = ReturnType<typeof useComments>;

const SAVE_FAILED = "Could not save the comment. Try again.";

export function CommentsPanel({
  comments,
  version,
  slide,
  paged,
  draft,
  canAdd,
  onDraftChange,
  onAdd,
  onCancelDraft,
  onClose,
  onSelect,
  onOlderVersion,
}: {
  comments: Comments;
  version: number;
  slide: SlideInfo | null;
  paged: boolean;
  draft: Draft | null;
  canAdd: boolean;
  onDraftChange: (body: string) => void;
  onAdd: () => void;
  onCancelDraft: () => void;
  onClose: () => void;
  onSelect: (thread: ThreadView) => void;
  onOlderVersion: (version: number) => void;
}) {
  const notify = useNotify();
  const tabs = useTabs(comments.tab);
  const { view, tab, showResolved, active } = comments;
  const shown = view ? visibleThreads(view.threads, showResolved) : [];
  const older = view ? visibleThreads(view.older, showResolved) : [];
  const here = view
    ? threadsOnSlide(view.threads, slide?.key ?? null, showResolved)
    : [];

  const listed = tab === "slide" ? here : shown;
  useScrollTo(
    active,
    listed.some((t) => t.id === active),
  );

  const run: RunChange = async (change) => {
    const result = await comments.change(change);
    if (!result.ok) notify(result.error ?? SAVE_FAILED, true);
    return result.ok;
  };
  const post = async (body: string) => {
    if (!draft) return false;
    const { x, y, slideKey, slideIndex } = draft;
    const change: CommentChange = {
      kind: "thread",
      version,
      spot: { slideKey, slideIndex, x, y },
      body,
    };
    const saved = await run(change);
    if (saved) onCancelDraft();
    return saved;
  };

  const renderThread = (thread: ThreadView) => (
    <CommentThread
      key={thread.id}
      thread={thread}
      active={thread.id === active}
      onAnotherSlide={!paged && thread.slideKey !== slide?.key}
      onSelect={() => onSelect(thread)}
      run={run}
    />
  );
  const renderOlder = (thread: ThreadView) => (
    <CommentThread
      key={thread.id}
      thread={thread}
      active={false}
      onAnotherSlide={false}
      textOnly
      onSelect={() => {}}
      run={run}
    />
  );

  return (
    <aside
      className={comments.placing ? "cpanel placing" : "cpanel"}
      aria-label="Comments"
    >
      <div className="cphead">
        <b>Comments</b>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!canAdd || comments.placing}
          onClick={onAdd}
        >
          + Add
        </button>
        <button
          type="button"
          className="ib"
          aria-label="Close comments"
          data-k="Esc"
          onClick={onClose}
        >
          <Icon name="x" />
        </button>
      </div>
      {comments.placing && (
        <p className="chint" role="status">
          Click a spot to comment · Esc to cancel
        </p>
      )}
      {draft && (
        <div className="cdraft">
          {comments.guestEmail && (
            <p className="cas">Commenting as {comments.guestEmail}</p>
          )}
          <CommentComposer
            initial={draft.body}
            onChange={onDraftChange}
            onSubmit={post}
            onCancel={onCancelDraft}
          />
        </div>
      )}
      <div className="cbar">
        <TabList label="Comments">
          <button
            type="button"
            {...tabs.tab("slide")}
            onClick={() => comments.setTab("slide")}
          >
            This slide <small>{view ? here.length : ""}</small>
          </button>
          <button
            type="button"
            {...tabs.tab("all")}
            onClick={() => comments.setTab("all")}
          >
            All <small>{view ? shown.length + older.length : ""}</small>
          </button>
        </TabList>
        <ResolvedSwitch on={showResolved} onChange={comments.setShowResolved} />
      </div>
      <div className="clist" {...tabs.panel}>
        {comments.regate ? (
          <Regate onEnter={comments.regate} />
        ) : comments.loadError !== null ? (
          <LoadFailed message={comments.loadError} onRetry={comments.retry} />
        ) : !view ? (
          <p className="cempty">Loading comments…</p>
        ) : tab === "slide" ? (
          <ThisSlide threads={here}>{renderThread}</ThisSlide>
        ) : (
          <AllSlides threads={shown} older={older} renderOlder={renderOlder}>
            {renderThread}
          </AllSlides>
        )}
        {view && view.elsewhere.count > 0 && view.elsewhere.newest !== null && (
          <OlderNote
            count={view.elsewhere.count}
            onClick={() => onOlderVersion(view.elsewhere.newest as number)}
          />
        )}
      </div>
    </aside>
  );
}

function ThisSlide({
  threads,
  children,
}: {
  threads: ThreadView[];
  children: (thread: ThreadView) => React.ReactNode;
}) {
  if (threads.length === 0) {
    return (
      <p className="cempty">
        No comments on this slide. Press C or click + Add.
      </p>
    );
  }
  return threads.map(children);
}

function AllSlides({
  threads,
  older,
  renderOlder,
  children,
}: {
  threads: ThreadView[];
  older: ThreadView[];
  renderOlder: (thread: ThreadView) => React.ReactNode;
  children: (thread: ThreadView) => React.ReactNode;
}) {
  if (threads.length === 0 && older.length === 0) {
    return <p className="cempty">No comments yet.</p>;
  }
  return (
    <>
      {groupBySlide(threads).map((group) => (
        <section key={group.slideKey} className="cgroup">
          <h3>{slideLabel(group)}</h3>
          {group.threads.map(children)}
        </section>
      ))}
      {older.length > 0 && (
        <section className="cgroup">
          <h3>Older version</h3>
          {older.map(renderOlder)}
        </section>
      )}
    </>
  );
}

function Regate({ onEnter }: { onEnter: () => void }) {
  return (
    <p className="cempty">
      Enter your email again to comment.{" "}
      <button type="button" className="btn btn-secondary" onClick={onEnter}>
        Enter email
      </button>
    </p>
  );
}

function slideLabel({ slideIndex }: SlideGroup): string {
  return slideIndex === null ? "Whole deck" : `Slide ${slideIndex + 1}`;
}

function ResolvedSwitch({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="cswitch"
      onClick={() => onChange(!on)}
    >
      <span className="tg" aria-hidden="true" />
      Show resolved
    </button>
  );
}

function LoadFailed({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <p className="cempty">
      {message}{" "}
      <button type="button" className="clink" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

function OlderNote({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button type="button" className="colder" onClick={onClick}>
      {count} open {count === 1 ? "comment" : "comments"} on other versions
    </button>
  );
}

// Runs again when the card first appears, e.g. once a linked thread has loaded.
function useScrollTo(threadId: string | null, listed: boolean) {
  useEffect(() => {
    if (!threadId || !listed) return;
    document
      .getElementById(threadElementId(threadId))
      ?.scrollIntoView({ block: "nearest" });
  }, [threadId, listed]);
}
