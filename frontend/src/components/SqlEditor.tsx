import { useCallback, useEffect, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { sql, PostgreSQL } from "@codemirror/lang-sql";
import { EditorView, keymap } from "@codemirror/view";
import { Play, Loader2, AlertTriangle } from "lucide-react";
import { ApiError, api, type QueryResult } from "@/lib/api";
import { ResultsTable } from "./ResultsTable";

interface Props {
  connectionId: string;
  initialSql?: string;
}

export function SqlEditor({ connectionId, initialSql }: Props) {
  const [value, setValue] = useState<string>(initialSql ?? "SELECT 1;");
  const [results, setResults] = useState<QueryResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    if (initialSql !== undefined) {
      setValue(initialSql);
    }
  }, [initialSql]);

  const run = useCallback(async () => {
    setRunning(true);
    setError(null);
    try {
      const out = await api.runQuery(connectionId, value, 1000);
      setResults(out);
      setActiveTab(0);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Query failed";
      setError(msg);
      setResults(null);
    } finally {
      setRunning(false);
    }
  }, [connectionId, value]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800 bg-slate-900/60">
        <button
          onClick={run}
          disabled={running || !value.trim()}
          className="inline-flex items-center gap-2 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-medium text-white transition"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          Run
        </button>
        <span className="text-[11px] text-slate-500">Ctrl/Cmd + Enter</span>
      </div>

      <div className="h-1/2 min-h-[140px] border-b border-slate-800 overflow-hidden">
        <CodeMirror
          value={value}
          onChange={(v) => setValue(v)}
          theme="dark"
          extensions={[
            sql({ dialect: PostgreSQL, upperCaseKeywords: true }),
            keymap.of([
              {
                key: "Mod-Enter",
                run: () => {
                  void run();
                  return true;
                },
              },
            ]),
            EditorView.lineWrapping,
          ]}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLine: true,
            autocompletion: true,
          }}
          height="100%"
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {error ? (
          <div className="m-3 flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
            <AlertTriangle className="h-4 w-4 mt-0.5" />
            <pre className="whitespace-pre-wrap font-mono text-xs">
              {error}
            </pre>
          </div>
        ) : null}
        {results ? (
          <>
            <div className="flex items-center gap-1 border-b border-slate-800 bg-slate-900/40 px-2 py-1 overflow-auto">
              {results.map((r, i) => (
                <button
                  key={i}
                  onClick={() => setActiveTab(i)}
                  className={
                    "px-3 py-1 text-xs rounded " +
                    (i === activeTab
                      ? "bg-slate-800 text-slate-100"
                      : "text-slate-400 hover:bg-slate-800/60")
                  }
                >
                  Result {i + 1}
                  {r.command ? (
                    <span className="ml-1 text-slate-500">({r.command})</span>
                  ) : null}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 flex flex-col">
              <ResultTab result={results[activeTab]} />
            </div>
          </>
        ) : !error ? (
          <div className="p-6 text-sm text-slate-500">
            Run a query to see results.
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ResultTab({ result }: { result: QueryResult | undefined }) {
  if (!result) return null;
  return (
    <>
      <div className="flex items-center gap-4 px-3 py-1.5 border-b border-slate-800 bg-slate-900/40 text-xs text-slate-400">
        <span>{result.row_count.toLocaleString()} rows</span>
        <span>{result.elapsed_ms.toFixed(1)} ms</span>
        {result.truncated ? (
          <span className="text-amber-400">truncated at 1000</span>
        ) : null}
        {result.command ? <span>{result.command}</span> : null}
      </div>
      {result.notices.length > 0 ? (
        <div className="px-3 py-1 border-b border-slate-800 bg-amber-500/5 text-xs text-amber-300">
          {result.notices.map((n, i) => (
            <div key={i}>NOTICE: {n}</div>
          ))}
        </div>
      ) : null}
      <div className="flex-1 min-h-0">
        <ResultsTable columns={result.columns} rows={result.rows} />
      </div>
    </>
  );
}
