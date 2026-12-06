import React from 'react';

export interface OpsColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface OpsResponsiveListProps<T> {
  columns: OpsColumn<T>[];
  rows: T[];
  getKey: (row: T) => string;
  renderCard: (row: T) => React.ReactNode;
  rowActions?: (row: T) => React.ReactNode;
  loading?: boolean;
  loaded?: boolean;
  loadingText?: string;
  emptyText?: string;
  caption: string;
}

/** Lista operacional responsiva: tabela sem largura mínima no desktop (`lg+`) e cards empilhados no celular. */
export function OpsResponsiveList<T>({
  columns,
  rows,
  getKey,
  renderCard,
  rowActions,
  loading = false,
  loaded = true,
  loadingText = 'Carregando…',
  emptyText = 'Nenhum registro encontrado.',
  caption,
}: OpsResponsiveListProps<T>) {
  const colSpan = columns.length + (rowActions ? 1 : 0);
  const showLoading = loading && !loaded;
  const showEmpty = loaded && rows.length === 0;

  return (
    <>
      <div className="hidden lg:block overflow-x-auto rounded-2xl bg-[#1c1b1a] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-[11px] uppercase tracking-[0.14em] text-[#76746a]">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`px-5 py-4 font-medium ${col.headerClassName ?? ''}`}>
                  {col.header}
                </th>
              ))}
              {rowActions && <th className="px-5 py-4 text-right font-medium">Ação</th>}
            </tr>
          </thead>
          <tbody>
            {showLoading && (
              <tr>
                <td colSpan={colSpan} className="px-5 py-10 text-[#76746a]">
                  {loadingText}
                </td>
              </tr>
            )}
            {showEmpty && (
              <tr>
                <td colSpan={colSpan} className="px-5 py-10 text-[#76746a]">
                  {emptyText}
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={getKey(row)} className="odd:bg-white/[0.02]">
                {columns.map((col) => (
                  <td key={col.key} className={`px-5 py-4 ${col.className ?? ''}`}>
                    {col.cell(row)}
                  </td>
                ))}
                {rowActions && <td className="px-5 py-4 text-right">{rowActions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lg:hidden space-y-3">
        {showLoading && (
          <p className="rounded-2xl bg-[#1c1b1a] px-4 py-8 text-sm text-[#76746a]">{loadingText}</p>
        )}
        {showEmpty && (
          <p className="rounded-2xl bg-[#1c1b1a] px-4 py-8 text-sm text-[#76746a]">{emptyText}</p>
        )}
        {rows.length > 0 && (
          <ul className="space-y-3" aria-label={caption}>
            {rows.map((row) => {
              const actions = rowActions ? rowActions(row) : null;
              return (
                <li
                  key={getKey(row)}
                  className="rounded-2xl bg-[#1c1b1a] p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)] space-y-3"
                >
                  {renderCard(row)}
                  {actions ? <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

export default OpsResponsiveList;
