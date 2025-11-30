"use client";

import { useState, useEffect } from "react";
import { signInWithPopup, signOut, onAuthStateChanged, User } from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase-client";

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
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [data, setData] = useState<BulkDeal[]>([]);
  const [allData, setAllData] = useState<BulkDeal[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [availableClients, setAvailableClients] = useState<string[]>([]);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Check auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setLoading(false);
      
      if (user) {
        // Get user preferences
        try {
          const idToken = await user.getIdToken();
          const response = await fetch('/api/user/preferences', {
            headers: {
              'Authorization': `Bearer ${idToken}`,
            },
          });
          
          if (response.ok) {
            const prefs = await response.json();
            setSelectedClients(prefs.selectedClients || []);
          }
        } catch (err) {
          console.error('Error loading preferences:', err);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Sign in error:', err);
      setError('Failed to sign in');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setData([]);
      setAllData([]);
      setSelectedClients([]);
      setAvailableClients([]);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const fetchData = async () => {
    if (!user) return;
    
    setDataLoading(true);
    setError(null);
    
    try {
      const response = await fetch('/api/nse-bulk-deals');

      if (!response.ok) {
        throw new Error('Failed to fetch data');
      }

      const result = await response.json();
      
      let rawData: any[] = [];
      
      if (result.BULK_DEALS_DATA && Array.isArray(result.BULK_DEALS_DATA)) {
        rawData = result.BULK_DEALS_DATA;
      } else if (Array.isArray(result)) {
        rawData = result;
      } else {
        for (const key in result) {
          if (Array.isArray(result[key]) && result[key].length > 0) {
            const firstItem = result[key][0];
            if (firstItem && typeof firstItem === 'object' && 'symbol' in firstItem && 'buySell' in firstItem) {
              rawData = result[key];
              break;
            }
          }
        }
      }
      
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

      setAllData(transformedData);
      
      // Extract unique client names
      const clients = [...new Set(transformedData.map(item => item.clientName).filter(Boolean))].sort();
      setAvailableClients(clients);
      
      // Apply selected clients filter
      applyClientFilter(transformedData, selectedClients);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      console.error('Error fetching data:', err);
    } finally {
      setDataLoading(false);
    }
  };

  const applyClientFilter = (dataToFilter: BulkDeal[], clients: string[]) => {
    if (clients.length === 0) {
      setData(dataToFilter);
    } else {
      setData(dataToFilter.filter(item => clients.includes(item.clientName)));
    }
  };

  const handleClientToggle = async (clientName: string) => {
    const newSelected = selectedClients.includes(clientName)
      ? selectedClients.filter(c => c !== clientName)
      : [...selectedClients, clientName];
    
    setSelectedClients(newSelected);
    applyClientFilter(allData, newSelected);
    
    // Save to MongoDB
    if (user) {
      setSavingPreferences(true);
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/user/preferences', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ selectedClients: newSelected }),
        });
      } catch (err) {
        console.error('Error saving preferences:', err);
      } finally {
        setSavingPreferences(false);
      }
    }
  };

  const handleSelectAll = async () => {
    const newSelected = selectedClients.length === availableClients.length ? [] : [...availableClients];
    setSelectedClients(newSelected);
    applyClientFilter(allData, newSelected);
    
    if (user) {
      setSavingPreferences(true);
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/user/preferences', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ selectedClients: newSelected }),
        });
      } catch (err) {
        console.error('Error saving preferences:', err);
      } finally {
        setSavingPreferences(false);
      }
    }
  };

  const handleExportExcel = async () => {
    if (!user || selectedClients.length === 0) {
      setError('Please select at least one client to export');
      return;
    }

    setExporting(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/excel/export', {
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to export Excel');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bulk-deals-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export Excel');
    } finally {
      setExporting(false);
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

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center">
        <div className="text-zinc-600 dark:text-zinc-400">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center">
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-sm border border-zinc-200 dark:border-zinc-800 p-8 max-w-md w-full mx-4">
          <h1 className="text-2xl font-semibold text-black dark:text-zinc-50 mb-4">
            NSE Bulk Deals Data
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
            Please sign in with Google to access bulk deals data
          </p>
          <button
            onClick={handleSignIn}
            disabled={authLoading}
            className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black py-8 px-4">
      <main className="max-w-7xl mx-auto">
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-sm border border-zinc-200 dark:border-zinc-800">
          <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-semibold text-black dark:text-zinc-50">
                NSE Bulk Deals Data
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                Welcome, {user.displayName || user.email}
              </p>
            </div>
            <button
              onClick={handleSignOut}
              className="px-4 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              Sign Out
            </button>
          </div>
          
          <div className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={fetchData}
                disabled={dataLoading}
                className="px-6 py-3 bg-foreground text-background rounded-lg font-medium hover:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {dataLoading ? 'Fetching...' : 'Fetch Data'}
              </button>
              
              {selectedClients.length > 0 && (
                <button
                  onClick={handleExportExcel}
                  disabled={exporting}
                  className="px-6 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {exporting ? 'Exporting...' : 'Export Excel'}
                </button>
              )}
            </div>

            {availableClients.length > 0 && (
              <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg p-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-semibold text-zinc-900 dark:text-zinc-50">
                    Select Clients ({selectedClients.length} selected)
                  </h3>
                  <button
                    onClick={handleSelectAll}
                    className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {selectedClients.length === availableClients.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {availableClients.map((client) => (
                    <label
                      key={client}
                      className="flex items-center space-x-2 p-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedClients.includes(client)}
                        onChange={() => handleClientToggle(client)}
                        className="rounded border-zinc-300 dark:border-zinc-700"
                      />
                      <span className="text-sm text-zinc-900 dark:text-zinc-100 truncate">
                        {client}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {data.length > 0 && (
              <div>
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
                          No results found {searchQuery ? `for "${searchQuery}"` : ''}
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

          {!dataLoading && !error && data.length === 0 && allData.length === 0 && (
            <div className="px-6 pb-6 text-center text-zinc-500 dark:text-zinc-400">
              Click "Fetch Data" to load bulk deals.
            </div>
          )}

          {!dataLoading && allData.length > 0 && data.length === 0 && (
            <div className="px-6 pb-6 text-center text-zinc-500 dark:text-zinc-400">
              No data matches your selected clients. Please select clients from the list above.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
