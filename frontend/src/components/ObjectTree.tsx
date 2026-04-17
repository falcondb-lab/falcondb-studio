import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Database,
  Eye,
  Loader2,
  RefreshCw,
  Table as TableIcon,
} from "lucide-react";
import { ApiError, api, type SchemaItem, type TableItem } from "@/lib/api";

interface Props {
  connectionId: string;
  onSelectTable: (table: TableItem) => void;
  selectedKey?: string;
  refreshKey: number;
  onRefresh: () => void;
}

interface SchemaNode {
  schema: SchemaItem;
  expanded: boolean;
  loading: boolean;
  tables?: TableItem[];
  error?: string;
}

export function ObjectTree({
  connectionId,
  onSelectTable,
  selectedKey,
  refreshKey,
  onRefresh,
}: Props) {
  const [nodes, setNodes] = useState<SchemaNode[]>([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSchemas() {
      setLoadingSchemas(true);
      setError(null);
      try {
        const schemas = await api.listSchemas(connectionId);
        if (cancelled) return;
        setNodes((prev) => {
          const byName = new Map(prev.map((n) => [n.schema.name, n]));
          return schemas.map((s) => {
            const existing = byName.get(s.name);
            return (
              existing ?? {
                schema: s,
                expanded: false,
                loading: false,
              }
            );
          });
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load schemas");
        }
      } finally {
        if (!cancelled) setLoadingSchemas(false);
      }
    }
    loadSchemas();
    return () => {
      cancelled = true;
    };
  }, [connectionId, refreshKey]);

  async function toggle(index: number) {
    const node = nodes[index];
    if (!node) return;
    if (node.expanded) {
      setNodes((prev) =>
        prev.map((n, i) => (i === index ? { ...n, expanded: false } : n)),
      );
      return;
    }
    setNodes((prev) =>
      prev.map((n, i) =>
        i === index ? { ...n, expanded: true, loading: !n.tables } : n,
      ),
    );
    if (node.tables) return;
    try {
      const tables = await api.listTables(connectionId, node.schema.name);
      setNodes((prev) =>
        prev.map((n, i) =>
          i === index ? { ...n, tables, loading: false, error: undefined } : n,
        ),
      );
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to load tables";
      setNodes((prev) =>
        prev.map((n, i) =>
          i === index ? { ...n, loading: false, error: msg } : n,
        ),
      );
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Database className="h-3.5 w-3.5" />
          Objects
        </div>
        <button
          onClick={onRefresh}
          title="Refresh"
          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto py-1 text-sm">
        {loadingSchemas ? (
          <div className="flex items-center gap-2 px-3 py-2 text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading schemas…
          </div>
        ) : error ? (
          <div className="px-3 py-2 text-red-300 text-xs">{error}</div>
        ) : nodes.length === 0 ? (
          <div className="px-3 py-2 text-slate-500 text-xs">No schemas</div>
        ) : (
          nodes.map((node, i) => (
            <div key={node.schema.name}>
              <button
                onClick={() => toggle(i)}
                className="w-full flex items-center gap-1 px-2 py-1 hover:bg-slate-800/60 text-slate-200"
              >
                {node.expanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                )}
                <Database className="h-3.5 w-3.5 text-amber-400" />
                <span className="truncate">{node.schema.name}</span>
              </button>
              {node.expanded ? (
                <div className="pl-6">
                  {node.loading ? (
                    <div className="flex items-center gap-2 px-2 py-1 text-slate-500 text-xs">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading…
                    </div>
                  ) : node.error ? (
                    <div className="px-2 py-1 text-red-300 text-xs">
                      {node.error}
                    </div>
                  ) : !node.tables || node.tables.length === 0 ? (
                    <div className="px-2 py-1 text-slate-500 text-xs">
                      No tables
                    </div>
                  ) : (
                    node.tables.map((t) => {
                      const key = `${t.schema}.${t.name}`;
                      const isSelected = key === selectedKey;
                      const isView =
                        t.kind === "view" || t.kind === "materialized_view";
                      return (
                        <button
                          key={key}
                          onClick={() => onSelectTable(t)}
                          className={
                            "w-full flex items-center gap-2 px-2 py-1 rounded text-left " +
                            (isSelected
                              ? "bg-sky-500/15 text-sky-200"
                              : "hover:bg-slate-800/60 text-slate-300")
                          }
                        >
                          {isView ? (
                            <Eye className="h-3.5 w-3.5 text-violet-400" />
                          ) : (
                            <TableIcon className="h-3.5 w-3.5 text-sky-400" />
                          )}
                          <span className="truncate">{t.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
