import { formatCellDisplay } from "@/lib/format";

interface Props {
  columns: string[];
  rows: unknown[][];
  emptyLabel?: string;
}

export function ResultsTable({ columns, rows, emptyLabel }: Props) {
  if (columns.length === 0 && rows.length === 0) {
    return (
      <div className="p-6 text-sm text-slate-500">
        {emptyLabel ?? "No rows returned."}
      </div>
    );
  }
  return (
    <div className="overflow-auto h-full">
      <table className="min-w-full text-xs font-mono">
        <thead className="bg-slate-900 sticky top-0 z-10">
          <tr>
            <th className="px-2 py-1.5 text-slate-500 text-right w-10 border-b border-slate-800">
              #
            </th>
            {columns.map((c) => (
              <th
                key={c}
                className="px-3 py-1.5 text-left text-slate-300 font-semibold border-b border-slate-800 whitespace-nowrap"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="hover:bg-slate-900/60">
              <td className="px-2 py-1 text-slate-600 text-right border-b border-slate-800/60">
                {ri + 1}
              </td>
              {row.map((cell, ci) => {
                const isNull = cell === null || cell === undefined;
                return (
                  <td
                    key={ci}
                    className={
                      "px-3 py-1 border-b border-slate-800/60 whitespace-nowrap align-top " +
                      (isNull ? "text-slate-600 italic" : "text-slate-200")
                    }
                    title={formatCellDisplay(cell)}
                  >
                    {formatCellDisplay(cell)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
