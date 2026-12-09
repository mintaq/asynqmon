// v0.7.2's table sorting, shared by the Dashboard's queue table, the
// servers and the scheduler entries: a table starts sorted by one column,
// ascending; clicking the sorted column's header flips the direction,
// clicking another sorts by it in the same direction. Only the sorted
// header shows its arrow, and its cell carries aria-sort.
import { ReactNode, useState } from "react";
import TableCell, { TableCellProps } from "@mui/material/TableCell";
import TableSortLabel from "@mui/material/TableSortLabel";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";

export type SortDirection = "asc" | "desc";

// The value of a row that a column sorts by.
export type SortValues<K extends string, T> = Record<K, (row: T) => number | string>;

export interface TableSort<K extends string, T> {
  by: K;
  dir: SortDirection;
  // Called when the header of the column is clicked.
  toggle: (key: K) => void;
  // A sorted copy of the rows. Rows that tie on the sorted column keep the
  // order of the column the table started with, ascending.
  sort: (rows: T[]) => T[];
}

export function useTableSort<K extends string, T>(
  values: SortValues<K, T>,
  initial: NoInfer<K>
): TableSort<K, T> {
  const [by, setBy] = useState<K>(initial);
  const [dir, setDir] = useState<SortDirection>("asc");
  const toggle = (key: K) => {
    if (key === by) {
      setDir(dir === "asc" ? "desc" : "asc");
    } else {
      setBy(key);
    }
  };
  const sort = (rows: T[]) => {
    const sign = dir === "asc" ? 1 : -1;
    return [...rows].sort(
      (r1, r2) =>
        sign * compare(values[by](r1), values[by](r2)) ||
        compare(values[initial](r1), values[initial](r2))
    );
  };
  return { by, dir, toggle, sort };
}

function compare(a: number | string, b: number | string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// SortableHeaderCell is the header cell of a sortable column: the label is
// a button that sorts by it.
export function SortableHeaderCell<K extends string, T>({
  sort,
  sortKey,
  children,
  ...cellProps
}: Omit<TableCellProps, "sortDirection"> & {
  sort: TableSort<K, T>;
  sortKey: K;
  children: ReactNode;
}) {
  const active = sort.by === sortKey;
  return (
    <TableCell {...cellProps} sortDirection={active ? sort.dir : false}>
      <TableSortLabel
        active={active}
        direction={active ? sort.dir : "asc"}
        onClick={() => sort.toggle(sortKey)}
        IconComponent={KeyboardArrowDownIcon}
        // Only the sorted column shows its arrow, so no header wraps.
        hideSortIcon
      >
        {children}
      </TableSortLabel>
    </TableCell>
  );
}
