import { useState } from "react";

export function ToolTrace({ toolCalls = [] }) {
  const [openIndex, setOpenIndex] = useState(null);

  if (!toolCalls.length) return null;

  return (
    <div className="mt-2 space-y-1.5">
      {toolCalls.map((tc, idx) => {
        const isOpen = openIndex === idx;
        const isDone = tc.status === "done";

        return (
          <div
            key={`${tc.name}-${idx}`}
            className="rounded-lg border border-slate-200 bg-slate-50 text-xs"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    isDone ? "bg-emerald-500" : "animate-pulse bg-amber-500"
                  }`}
                />
                <code className="font-mono text-[11px]">{tc.name}</code>
                <span className="text-slate-400">
                  {isDone ? "completed" : "running…"}
                </span>
              </span>
              <span className="text-slate-400">{isOpen ? "▲" : "▼"}</span>
            </button>

            {isOpen && (
              <div className="space-y-2 border-t border-slate-200 px-3 py-2 font-mono text-[11px]">
                <div>
                  <div className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Arguments
                  </div>
                  <pre className="max-h-32 overflow-auto rounded bg-white p-2 text-slate-700">
                    {JSON.stringify(tc.args, null, 2)}
                  </pre>
                </div>

                {isDone && tc.result && (
                  <div>
                    <div className="mb-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Result
                    </div>
                    <pre className="max-h-48 overflow-auto rounded bg-white p-2 text-slate-700">
                      {tc.result}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}