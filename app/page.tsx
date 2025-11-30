"use client";

import { useState } from "react";

interface Column {
  name: string;
  heading: string;
  subHead: string;
  width: string;
  format?: string;
}

interface BulkDeal {
  date: string;
  symbol: string;
  name: string;
  clientName: string;
  buySell: string;
  qty: number;
  watp: number;
  remarks: string;
}

const columns: Column[] = [
  {
    name: "date",
    heading: "DATE",
    subHead: "",
    width: "10%"
  },
  {
    name: "symbol",
    heading: "SYMBOL",
    subHead: "",
    width: "11%",
    format: "symbolv2"
  },
  {
    name: "name",
    heading: "SECURITY NAME",
    subHead: "",
    width: "19%",
    format: "symbolv2"
  },
  {
    name: "clientName",
    heading: "CLIENT NAME",
    subHead: "",
    width: "22%",
    format: "symbolv2"
  },
  {
    name: "buySell",
    heading: "BUY/SELL",
    subHead: "",
    width: "8%",
    format: "symbolv2"
  },
  {
    name: "qty",
    heading: "QUANTITY TRADED",
    subHead: "",
    width: "8%",
    format: "quantity"
  },
  {
    name: "watp",
    heading: "TRADE PRICE/ WEIGHTED. AVG. PRICE",
    subHead: "",
    width: "12%",
    format: "number"
  },
  {
    name: "remarks",
    heading: "REMARKS",
    subHead: "",
    width: "8%"
  }
];

export default function Home() {
  const [data, setData] = useState<BulkDeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/nse-bulk-deals');

      if (!response.ok) {
        throw new Error('Failed to fetch data');
      }

      const result = await response.json();
      
      // Extract all bulk deals from the response - the data is in BULK_DEALS_DATA
      let rawData: any[] = [];
      
      // The API returns: { "as_on_date": "...", "BULK_DEALS_DATA": [...], "BULK_DEALS": "140", ... }
      if (result.BULK_DEALS_DATA && Array.isArray(result.BULK_DEALS_DATA)) {
        rawData = result.BULK_DEALS_DATA;
      } else if (Array.isArray(result)) {
        rawData = result;
      } else {
        // Fallback: look for any array with bulk deal structure
        for (const key in result) {
          if (Array.isArray(result[key]) && result[key].length > 0) {
            const firstItem = result[key][0];
            // Check if it looks like bulk deal data
            if (firstItem && typeof firstItem === 'object' && 'symbol' in firstItem && 'buySell' in firstItem) {
              rawData = result[key];
              break;
            }
          }
        }
      }
      
      // Transform the data to match our interface
      const transformedData: BulkDeal[] = rawData.map((item: any) => ({
        date: item.date || item.DATE || '',
        symbol: item.symbol || item.SYMBOL || '',
        name: item.name || item.SECURITY_NAME || item.NAME || '',
        clientName: item.clientName || item.CLIENT_NAME || item.CLIENTNAME || '',
        buySell: item.buySell || item.BUY_SELL || item.BUYSELL || '',
        qty: item.qty || item.QTY || item.quantity || 0,
        watp: item.watp || item.WATP || item.tradePrice || 0,
        remarks: item.remarks || item.REMARKS || ''
      }));

      setData(transformedData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatValue = (value: any, format?: string): string => {
    if (format === 'quantity') {
      const numValue = typeof value === 'string' ? parseFloat(value) : Number(value);
      return numValue ? numValue.toLocaleString('en-IN') : '0';
    } else if (format === 'number') {
      const numValue = typeof value === 'string' ? parseFloat(value) : Number(value);
      return numValue ? numValue.toFixed(2) : '0.00';
    }
    return value || '';
  };

  // Filter data based on search query
  const filteredData = data.filter((item) => {
    if (!searchQuery.trim()) return true;
    
    const query = searchQuery.toLowerCase();
    return (
      item.symbol.toLowerCase().includes(query) ||
      item.name.toLowerCase().includes(query) ||
      item.clientName.toLowerCase().includes(query) ||
      item.buySell.toLowerCase().includes(query) ||
      item.date.toLowerCase().includes(query)
    );
  });

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black py-8 px-4">
      <main className="max-w-7xl mx-auto">
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-sm border border-zinc-200 dark:border-zinc-800">
          <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
            <h1 className="text-2xl font-semibold text-black dark:text-zinc-50">
              NSE Bulk Deals Data
          </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Fetch and view bulk deal transactions from NSE
            </p>
          </div>
          
          <div className="p-6 flex flex-col sm:flex-row gap-4">
            <button
              onClick={fetchData}
              disabled={loading}
              className="px-6 py-3 bg-foreground text-background rounded-lg font-medium hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Fetching...' : 'Fetch Data'}
            </button>
            
            {data.length > 0 && (
              <div className="flex-1">
                <input
                  type="text"
                  placeholder="Search by Symbol, Name, Client Name, Buy/Sell, or Date..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-4 py-3 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-500 dark:focus:ring-zinc-400"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="px-6 pb-6">
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 px-4 py-3 rounded-lg">
                Error: {error}
              </div>
            </div>
          )}

          {data.length > 0 && (
            <div className="p-6">
              <div className="mb-4 flex justify-between items-center">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {searchQuery ? (
                    <>
                      Showing <span className="font-semibold text-zinc-900 dark:text-zinc-50">{filteredData.length}</span> of <span className="font-semibold text-zinc-900 dark:text-zinc-50">{data.length}</span> bulk deals
                    </>
                  ) : (
                    <>
                      Showing <span className="font-semibold text-zinc-900 dark:text-zinc-50">{data.length}</span> bulk deals
                    </>
                  )}
                </p>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 underline"
                  >
                    Clear search
                  </button>
                )}
              </div>
              <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-700 rounded-lg">
                <table className="w-full border-collapse min-w-[1200px]">
                  <thead>
                    <tr className="bg-zinc-100 dark:bg-zinc-800">
                      {columns.map((col) => (
                        <th
                          key={col.name}
                          className="px-4 py-3 text-left text-xs font-semibold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider border-b border-zinc-200 dark:border-zinc-700"
                          style={{ width: col.width }}
                        >
                          {col.heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800">
                    {filteredData.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length} className="px-4 py-8 text-center text-zinc-500 dark:text-zinc-400">
                          No results found for "{searchQuery}"
                        </td>
                      </tr>
                    ) : (
                      filteredData.map((row, index) => (
                      <tr
                        key={index}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                      >
                      {columns.map((col) => {
                        const value = row[col.name as keyof BulkDeal];
                        const displayValue = formatValue(value, col.format);
                        
                        // Color code BUY/SELL
                        let cellClassName = "px-4 py-3 text-sm border-r border-zinc-200 dark:border-zinc-700 last:border-r-0";
                        if (col.name === 'buySell' && value) {
                          if (value.toString().toUpperCase() === 'BUY') {
                            cellClassName += " text-green-600 dark:text-green-400 font-semibold";
                          } else if (value.toString().toUpperCase() === 'SELL') {
                            cellClassName += " text-red-600 dark:text-red-400 font-semibold";
                          } else {
                            cellClassName += " text-zinc-900 dark:text-zinc-100";
                          }
                        } else {
                          cellClassName += " text-zinc-900 dark:text-zinc-100";
                        }
                        
                        return (
                          <td key={col.name} className={cellClassName}>
                            {displayValue}
                          </td>
                        );
                      })}
                      </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && !error && data.length === 0 && (
            <div className="px-6 pb-6 text-center text-zinc-500 dark:text-zinc-400">
              No data fetched yet. Click "Fetch Data" to load bulk deals.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
