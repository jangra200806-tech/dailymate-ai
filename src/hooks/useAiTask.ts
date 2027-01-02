import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, isAbortError } from "@/lib/api";

export type AiTaskStatus = "idle" | "loading" | "success" | "error";

export type AiTaskState = {
  status: AiTaskStatus;
  text: string;
  error: string;
};

const INITIAL_STATE: AiTaskState = { status: "idle", text: "", error: "" };

/**
 * Shared state machine for one-shot AI tools (Writing, Study, Summarizer).
 * `runRequest` should be a stable module-level function.
 */
export function useAiTask<TBody>(runRequest: (body: TBody, signal: AbortSignal) => Promise<string>) {
  const [state, setState] = useState<AiTaskState>(INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const lastBodyRef = useRef<TBody | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const execute = useCallback(
    async (body: TBody) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastBodyRef.current = body;

      const runId = ++runIdRef.current;
      setState({ status: "loading", text: "", error: "" });

      try {
        const text = await runRequest(body, controller.signal);
        if (runIdRef.current === runId) {
          abortRef.current = null;
          setState({ status: "success", text, error: "" });
        }
      } catch (error) {
        if (isAbortError(error)) return;
        if (runIdRef.current === runId) {
          abortRef.current = null;
          setState({
            status: "error",
            text: "",
            error: error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
          });
        }
      }
    },
    [runRequest],
  );

  const retry = useCallback(() => {
    if (lastBodyRef.current !== null && state.status !== "loading") {
      void execute(lastBodyRef.current);
    }
  }, [execute, state.status]);

  /** Run the most recent request again to get a fresh version of the output. */
  const regenerate = useCallback(() => {
    if (lastBodyRef.current !== null && state.status === "success") {
      void execute(lastBodyRef.current);
    }
  }, [execute, state.status]);

  /** Clear the result and forget the last request. */
  const reset = useCallback(() => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    lastBodyRef.current = null;
    setState(INITIAL_STATE);
  }, []);

  return { ...state, execute, retry, regenerate, reset };
}
