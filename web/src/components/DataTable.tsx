import { useMemo, useState, type ReactNode } from "react";

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
}

interface DataTableProps<T> {
  columns: readonly Column<T>[];
  rows: readonly T[];
  getRowId: (row: T) => string;
  selectedId?: string | null | undefined;
  onSelect?: ((row: T) => void) | undefined;
  emptyLabel: string;
  defaultSort?: { key: string; direction: "asc" | "desc" } | undefined;
}

/** Sortable, selectable data table. Search and filtering happen in the calling page. */
export function DataTable<T>({ columns, rows, getRowId, selectedId, onSelect, emptyLabel, defaultSort }: DataTableProps<T>): ReactNode {
  const [sort, setSort] = useState(defaultSort ?? null);

  const sorted = useMemo(() => {
    if (sort === null) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (column?.sortValue === undefined) return rows;
    const valueOf = column.sortValue;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const left = valueOf(a);
      const right = valueOf(b);
      if (left < right) return -1 * factor;
      if (left > right) return 1 * factor;
      return 0;
    });
  }, [rows, sort, columns]);

  if (rows.length === 0) {
    return <div className="state-block"><p>{emptyLabel}</p></div>;
  }

  function toggleSort(key: string): void {
    setSort((current) => {
      if (current === null || current.key !== key) return { key, direction: "asc" };
      return { key, direction: current.direction === "asc" ? "desc" : "asc" };
    });
  }

  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} aria-sort={sort?.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
                {column.sortValue === undefined ? (
                  column.label
                ) : (
                  <button type="button" onClick={() => toggleSort(column.key)}>
                    {column.label}{sort?.key === column.key ? (sort.direction === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const id = getRowId(row);
            return (
              <tr
                key={id}
                aria-selected={selectedId === id}
                onClick={() => onSelect?.(row)}
                tabIndex={onSelect === undefined ? undefined : 0}
                onKeyDown={(event) => {
                  if (onSelect !== undefined && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    onSelect(row);
                  }
                }}
              >
                {columns.map((column) => <td key={column.key}>{column.render(row)}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
