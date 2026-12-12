import { useNotify } from "@/components/toast";
import type { RunChange } from "./comment-thread";
import type { useComments } from "./use-comments";

type Comments = ReturnType<typeof useComments>;

const SAVE_FAILED = "Could not save the comment. Try again.";

export function useRunChange(comments: Comments): RunChange {
  const notify = useNotify();
  return async (change) => {
    const result = await comments.change(change);
    if (!result.ok) notify(result.error ?? SAVE_FAILED, true);
    return result.ok;
  };
}
