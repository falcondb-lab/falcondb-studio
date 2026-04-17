import { useCallback, useState } from "react";
import { Database, LogOut } from "lucide-react";
import { ConnectionForm } from "@/components/ConnectionForm";
import { ObjectTree } from "@/components/ObjectTree";
import { SqlEditor } from "@/components/SqlEditor";
import { TableInspector } from "@/components/TableInspector";
import { api, type ConnectionInfoPayload, type TableItem } from "@/lib/api";

interface Session {
  info: ConnectionInfoPayload;
  connectionId: string;
  serverVersion: string;
}

type View =
  | { kind: "welcome" }
  | { kind: "editor"; sql?: string }
  | { kind: "table"; table: TableItem };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState<View>({ kind: "welcome" });
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSelectTable = useCallback((table: TableItem) => {
    setView({ kind: "table", table });
  }, []);

  const openEditor = useCallback((sql?: string) => {
    setView({ kind: "editor", sql });
  }, []);

  const disconnect = useCallback(async () => {
    if (!session) return;
    try {
      await api.disconnect(session.connectionId);
    } catch {
      // ignore - backend may already be gone
    }
    setSession(null);
    setView({ kind: "welcome" });
  }, [session]);

  if (!session) {
    return (
      <ConnectionForm
        onConnected={(info, connectionId, serverVersion) =>
          setSession({ info, connectionId, serverVersion })
        }
      />
    );
  }

  const selectedKey =
    view.kind === "table"
      ? `${view.table.schema}.${view.table.name}`
      : undefined;

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-sky-400" />
          <span className="font-semibold text-sm">falcondb studio</span>
          <span className="mx-2 text-slate-700">/</span>
          <span className="text-xs text-slate-400">
            {session.info.user}@{session.info.host}:{session.info.port}/
            {session.info.database}
          </span>
          <span className="ml-3 text-[11px] text-slate-500">
            PostgreSQL {humanVersion(session.serverVersion)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => openEditor()}
            className="text-xs px-2 py-1 rounded hover:bg-slate-800 text-slate-300"
          >
            New query
          </button>
          <button
            onClick={disconnect}
            className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded hover:bg-slate-800 text-slate-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Disconnect
          </button>
        </div>
      </header>
      <div className="flex-1 min-h-0 flex">
        <aside className="w-72 border-r border-slate-800 bg-slate-900/50">
          <ObjectTree
            connectionId={session.connectionId}
            onSelectTable={handleSelectTable}
            selectedKey={selectedKey}
            refreshKey={refreshKey}
            onRefresh={() => setRefreshKey((k) => k + 1)}
          />
        </aside>
        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          {view.kind === "welcome" ? (
            <Welcome onNewQuery={() => openEditor()} />
          ) : view.kind === "editor" ? (
            <SqlEditor
              key={session.connectionId + "-editor"}
              connectionId={session.connectionId}
              initialSql={view.sql}
            />
          ) : (
            <TableInspector
              key={`${session.connectionId}-${view.table.schema}.${view.table.name}`}
              connectionId={session.connectionId}
              table={view.table}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function Welcome({ onNewQuery }: { onNewQuery: () => void }) {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="max-w-md text-center">
        <Database className="mx-auto h-8 w-8 text-sky-400" />
        <h2 className="mt-3 text-lg font-semibold text-slate-200">
          Connected.
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Pick a table in the sidebar to browse it, or open a SQL editor to run
          queries against the database.
        </p>
        <button
          onClick={onNewQuery}
          className="mt-5 inline-flex items-center gap-2 rounded-md bg-sky-500 hover:bg-sky-400 px-3 py-2 text-sm font-medium text-white transition"
        >
          New query
        </button>
      </div>
    </div>
  );
}

function humanVersion(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return raw;
  // Postgres server_version is an integer like 160004 meaning 16.4.
  const major = Math.floor(n / 10000);
  const minor = Math.floor((n % 10000) / 100);
  const patch = n % 100;
  return `${major}.${minor}.${patch}`;
}
