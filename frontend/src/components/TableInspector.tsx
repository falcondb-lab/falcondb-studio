import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import {
  ApiError,
  api,
  type TableDetails,
  type TableItem,
  type TableRows,
} from "@/lib/api";
import { ResultsTable } from "./ResultsTable";

interface Props {
  connectionId: string;
  table: TableItem;
}

type Tab = "data" | "columns" | "indexes";

const PAGE_SIZE = 100;

export function TableInspector({ connectionId, table }: Props) {
  const [tab, setTab] = useState<Tab>("data");
  const [details, setDetails] = useState<TableDetails | null>(null);
  const [rows, setRows] = useState<TableRows | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOffset(0);
    setRows(null);
    setDetails(null);
    setTab("data");
  }, [connectionId, table.schema, table.name]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (tab === "data") {
          const r = await api.tableRows(
            connectionId,
            table.schema,
            table.name,
            PAGE_SIZE,
            offset,
          );
          if (!cancelled) setRows(r);
        } else if (!details) {
          const d = await api.tableDetails(
            connectionId,
            table.schema,
            table.name,
          );
          if (!cancelled) setDetails(d);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof ApiError || err instanceof Error
              ? err.message
              : "Failed to load";
          setError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [connectionId, table.schema, table.name, tab, offset, details]);

  const total = rows?.total ?? null;
  const hasPrev = offset > 0;
  const hasNext =
    total !== null ? offset + PAGE_SIZE < total : (rows?.row_count ?? 0) === PAGE_SIZE;

  function refresh() {
    setRows(null);
    setDetails(null);
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 bg-slate-900/60">
        <div className="flex items-center gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {table.schema}.<span className="text-sky-300">{table.name}</span>
            </div>
            <div className="text-[11px] uppercase tracking-wider text-slate-500">
              {table.kind.replace("_", " ")}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <TabButton label="Data" active={tab === "data"} onClick={() => setTab("data")} />
          <TabButton label="Columns" active={tab === "columns"} onClick={() => setTab("columns")} />
          <TabButton label="Indexes" active={tab === "indexes"} onClick={() => setTab("indexes")} />
          <button
            onClick={refresh}
            title="Refresh"
            className="ml-2 p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 p-4 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : error ? (
        <div className="m-3 rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      ) : tab === "data" ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800 bg-slate-900/40 text-xs text-slate-400">
            <span>
              {rows ? (
                <>
                  Rows {offset + 1}–{offset + (rows?.row_count ?? 0)}
                  {total !== null ? ` of ${total.toLocaleString()}` : ""}
                </>
              ) : (
                "—"
              )}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={!hasPrev}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                disabled={!hasNext}
                onClick={() => setOffset(offset + PAGE_SIZE)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-800 disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            <ResultsTable
              columns={rows?.columns ?? []}
              rows={rows?.rows ?? []}
              emptyLabel="Table is empty."
            />
          </div>
        </div>
      ) : tab === "columns" ? (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="min-w-full text-xs font-mono">
            <thead className="bg-slate-900 sticky top-0">
              <tr className="text-left text-slate-400">
                <Th>#</Th>
                <Th>Name</Th>
                <Th>Type</Th>
                <Th>Nullable</Th>
                <Th>PK</Th>
                <Th>Default</Th>
              </tr>
            </thead>
            <tbody>
              {(details?.columns ?? []).map((c) => (
                <tr key={c.position} className="hover:bg-slate-900/60">
                  <Td className="text-slate-500 w-10">{c.position}</Td>
                  <Td className="text-slate-100 font-semibold">{c.name}</Td>
                  <Td className="text-emerald-300">{c.data_type}</Td>
                  <Td className="text-slate-300">{c.is_nullable ? "YES" : "NO"}</Td>
                  <Td className="text-sky-300">{c.is_primary_key ? "PK" : ""}</Td>
                  <Td className="text-slate-400">{c.default ?? ""}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="min-w-full text-xs font-mono">
            <thead className="bg-slate-900 sticky top-0">
              <tr className="text-left text-slate-400">
                <Th>Name</Th>
                <Th>Unique</Th>
                <Th>Primary</Th>
                <Th>Definition</Th>
              </tr>
            </thead>
            <tbody>
              {(details?.indexes ?? []).map((i) => (
                <tr key={i.name} className="hover:bg-slate-900/60">
                  <Td className="text-slate-100 font-semibold">{i.name}</Td>
                  <Td>{i.is_unique ? "YES" : "NO"}</Td>
                  <Td className="text-sky-300">{i.is_primary ? "YES" : ""}</Td>
                  <Td className="text-slate-300">{i.definition}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TabButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "px-3 py-1.5 text-xs rounded " +
        (active ? "bg-slate-800 text-slate-100" : "text-slate-400 hover:bg-slate-800/60")
      }
    >
      {label}
    </button>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-3 py-1.5 border-b border-slate-800">{children}</th>;
}

function Td({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td
      className={"px-3 py-1 border-b border-slate-800/60 " + (className ?? "")}
    >
      {children}
    </td>
  );
}
