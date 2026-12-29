import {useCallback, useEffect, useState} from "react";
import {Search} from "lucide-react";
import {buttonClass} from "./campaignParts";

/** Loads one page at a time and searches after a short pause in typing. */
export function usePagedRows(fetchPage) {
  const [query, setQuery] = useState({search: "", page: 1});
  const [data, setData] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    const id = setTimeout(async () => {
      try {
        const response = await fetchPage({page: query.page, ...(query.search ? {search: query.search} : {})});
        if (current) setData(response.data);
      } catch {
        if (current) setData({rows: [], total: 0, page: 1, pages: 1, failed: true});
      }
    }, query.search ? 300 : 0);
    return () => {
      current = false;
      clearTimeout(id);
    };
  }, [fetchPage, query, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return {data, query, setQuery, reload};
}

export default function CampaignTable({table, columns, empty, searchLabel, children, renderRow}) {
  const {data, query, setQuery} = table;
  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <label className="relative block w-full sm:max-w-xs">
          <span className="sr-only">{searchLabel}</span>
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input type="search" placeholder={searchLabel} value={query.search} onChange={(event) => setQuery({search: event.target.value, page: 1})}
            className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-500 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/25 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500" />
        </label>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-zinc-800">
        <table className="w-full text-left text-sm text-gray-700 dark:text-zinc-300">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <tr>{columns.map((column) => <th key={column} scope="col" className="whitespace-nowrap px-4 py-2.5 font-medium">{column}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-zinc-800">
            {data?.rows.map(renderRow)}
            {!data?.rows.length && (
              <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-gray-500 dark:text-zinc-400">
                {!data ? "Loading…" : data.failed ? "Couldn't load this list. Refresh the page to try again." : query.search ? "Nothing matches that search." : empty}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {data?.pages > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm text-gray-600 dark:text-zinc-400">
          <span>Page {data.page} of {data.pages}, {data.total} in total</span>
          <span className="flex gap-2">
            <button type="button" className={buttonClass} disabled={data.page <= 1} onClick={() => setQuery({...query, page: data.page - 1})}>Previous</button>
            <button type="button" className={buttonClass} disabled={data.page >= data.pages} onClick={() => setQuery({...query, page: data.page + 1})}>Next</button>
          </span>
        </div>
      )}
    </div>
  );
}
