import { useState } from "react";
import { Database, Loader2, Server } from "lucide-react";
import { ApiError, api, type ConnectionInfoPayload } from "@/lib/api";

interface Props {
  onConnected: (
    info: ConnectionInfoPayload,
    connectionId: string,
    serverVersion: string,
  ) => void;
}

const INITIAL: ConnectionInfoPayload = {
  host: "localhost",
  port: 5432,
  database: "postgres",
  user: "postgres",
  password: "",
  ssl: false,
};

export function ConnectionForm({ onConnected }: Props) {
  const [form, setForm] = useState<ConnectionInfoPayload>(INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ConnectionInfoPayload>(
    key: K,
    value: ConnectionInfoPayload[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.connect(form);
      onConnected(form, res.id, res.server_version);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Unknown error");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-md bg-slate-900 rounded-xl border border-slate-800 p-6 shadow-xl"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
            <Database className="h-5 w-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-100">
              falcondb studio
            </h1>
            <p className="text-xs text-slate-400">
              Connect to a PostgreSQL server
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Label>Host</Label>
            <Input
              value={form.host}
              onChange={(e) => update("host", e.target.value)}
              autoFocus
              required
            />
          </div>
          <div>
            <Label>Port</Label>
            <Input
              type="number"
              min={1}
              max={65535}
              value={form.port}
              onChange={(e) =>
                update("port", Number(e.target.value) || 5432)
              }
              required
            />
          </div>
        </div>

        <div className="mt-3">
          <Label>Database</Label>
          <Input
            value={form.database}
            onChange={(e) => update("database", e.target.value)}
            required
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <Label>User</Label>
            <Input
              value={form.user}
              onChange={(e) => update("user", e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Password</Label>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
            />
          </div>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-slate-300 select-none">
          <input
            type="checkbox"
            checked={form.ssl ?? false}
            onChange={(e) => update("ssl", e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-800"
          />
          Require TLS (sslmode=require)
        </label>

        {error ? (
          <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 disabled:cursor-not-allowed px-3 py-2 text-sm font-medium text-white transition"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Server className="h-4 w-4" />
          )}
          {submitting ? "Connecting…" : "Connect"}
        </button>
      </form>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-xs font-medium text-slate-400 mb-1">
      {children}
    </label>
  );
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={
        "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/60 focus:border-sky-500 " +
        (props.className ?? "")
      }
    />
  );
}
