/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, 
  Warehouse, 
  History, 
  FileText, 
  LogOut, 
  Send, 
  Plus, 
  Minus, 
  Download, 
  Upload,
  Package,
  Clock,
  ArrowRightLeft,
  Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from "@google/genai";
import { Product, JournalEntry } from './types';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type Page = 'dashboard' | 'warehouse' | 'journal' | 'history' | 'shift';

export default function App() {
  const [activePage, setActivePage] = useState<Page>('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant', content: string, table?: any[] }[]>([
    { role: 'assistant', content: "Hello! I'm your Flora Tissues Inventory Assistant. Tell me what you'd like to transfer or update. (e.g., 'Add 5 pallets of Flora Joy mini' or 'Transfer 100 bags of WEVA toilet roll')" }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchData = async () => {
    try {
      const [prodRes, journalRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/journal')
      ]);
      const prodData = await prodRes.json();
      const journalData = await journalRes.json();
      setProducts(prodData);
      setJournal(journalData);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim() || isProcessing) return;

    const userMsg = inputValue;
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setInputValue('');
    setIsProcessing(true);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `
          Current Inventory: ${JSON.stringify(products.map(p => ({ id: p.id, name: p.name, sku: p.sku, stock: p.stock_loose, perPallet: p.per_pallet, unit: p.unit })))}
          User Input: "${userMsg}"
          
          Task: Parse the user's intent to update inventory. 
          The user might specify quantities in "pallets" or "loose" (bags/boxes/buckets).
          If pallets are mentioned, multiply by the product's per_pallet value.
          
          Return a JSON object:
          {
            "action": "update" | "error" | "query",
            "productId": number,
            "quantityChange": number (positive for add, negative for deduct),
            "type": "factory_output" | "warehouse_transfer" | "adjustment",
            "batch": string,
            "status": "pending" | "in-transit" | "delivered",
            "message": "Human readable response",
            "error": "Error message if any"
          }
        `,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              action: { type: Type.STRING },
              productId: { type: Type.NUMBER },
              quantityChange: { type: Type.NUMBER },
              type: { type: Type.STRING },
              batch: { type: Type.STRING },
              status: { type: Type.STRING },
              message: { type: Type.STRING },
              error: { type: Type.STRING }
            }
          }
        }
      });

      const result = JSON.parse(response.text);

      if (result.action === 'update') {
        const res = await fetch('/api/transfer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(result)
        });

        if (res.ok) {
          await fetchData();
          const updatedProduct = products.find(p => p.id === result.productId);
          const tableData = [{
            item: updatedProduct?.name,
            sku: updatedProduct?.sku,
            batch: result.batch || 'N/A',
            change: result.quantityChange,
            current: (updatedProduct?.stock_loose || 0) + result.quantityChange,
            status: result.status
          }];
          setMessages(prev => [...prev, { role: 'assistant', content: result.message, table: tableData }]);
        } else {
          const err = await res.json();
          setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${err.error}` }]);
        }
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: result.error || result.message }]);
      }
    } catch (error) {
      console.error("AI Error:", error);
      setMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I had trouble processing that request. Please try again." }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const closeShift = async () => {
    if (!confirm("Are you sure you want to close the current shift?")) return;
    await fetch('/api/shift/close', { method: 'POST' });
    alert("Shift closed successfully.");
    fetchData();
  };

  const backupData = async () => {
    const res = await fetch('/api/backup');
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flora_inventory_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const restoreData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const data = JSON.parse(event.target?.result as string);
      await fetch('/api/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      alert("Data restored successfully.");
      fetchData();
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex h-screen bg-[#F5F5F0] text-[#141414] font-sans">
      {/* Sidebar */}
      <nav className="w-64 bg-[#141414] text-white flex flex-col p-6">
        <div className="mb-10 flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center">
            <Package className="text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">Flora Tissues</h1>
            <p className="text-xs text-white/50">Inventory System</p>
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <NavItem active={activePage === 'dashboard'} onClick={() => setActivePage('dashboard')} icon={<LayoutDashboard size={20} />} label="Assistant" />
          <NavItem active={activePage === 'warehouse'} onClick={() => setActivePage('warehouse')} icon={<Warehouse size={20} />} label="Warehouse" />
          <NavItem active={activePage === 'journal'} onClick={() => setActivePage('journal')} icon={<ArrowRightLeft size={20} />} label="Journal" />
          <NavItem active={activePage === 'history'} onClick={() => setActivePage('history')} icon={<History size={20} />} label="History" />
          <NavItem active={activePage === 'shift'} onClick={() => setActivePage('shift')} icon={<Clock size={20} />} label="Shift Management" />
        </div>

        <div className="pt-6 border-t border-white/10 space-y-2">
          <button onClick={backupData} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors">
            <Download size={18} /> Backup Data
          </button>
          <label className="w-full flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors cursor-pointer">
            <Upload size={18} /> Restore Data
            <input type="file" className="hidden" onChange={restoreData} accept=".json" />
          </label>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 border-b border-[#141414]/5 bg-white flex items-center justify-between px-8">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-[#141414]/50">
            {activePage.replace('_', ' ')}
          </h2>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs font-medium">{new Date().toLocaleDateString()}</p>
              <p className="text-[10px] text-[#141414]/40 font-mono uppercase">System Active</p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            {activePage === 'dashboard' && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-4xl mx-auto h-full flex flex-col"
              >
                <div className="flex-1 space-y-6 mb-6 overflow-y-auto pr-4 scrollbar-hide">
                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] p-4 rounded-2xl ${
                        msg.role === 'user' 
                          ? 'bg-[#141414] text-white rounded-tr-none' 
                          : 'bg-white border border-[#141414]/5 rounded-tl-none shadow-sm'
                      }`}>
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                        {msg.table && (
                          <div className="mt-4 overflow-x-auto border-t border-[#141414]/5 pt-4">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-[#141414]/40 font-mono uppercase">
                                  <th className="text-left pb-2">Item</th>
                                  <th className="text-left pb-2">SKU</th>
                                  <th className="text-left pb-2">Batch</th>
                                  <th className="text-right pb-2">Qty</th>
                                  <th className="text-right pb-2">Stock</th>
                                  <th className="text-right pb-2">Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {msg.table.map((row, j) => (
                                  <tr key={j} className="border-t border-[#141414]/5">
                                    <td className="py-2 font-medium">{row.item}</td>
                                    <td className="py-2 text-[#141414]/60">{row.sku}</td>
                                    <td className="py-2 text-[#141414]/60">{row.batch}</td>
                                    <td className={`py-2 text-right font-mono ${row.change > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                      {row.change > 0 ? '+' : ''}{row.change}
                                    </td>
                                    <td className="py-2 text-right font-mono font-bold">{row.current}</td>
                                    <td className="py-2 text-right">
                                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-bold uppercase">
                                        {row.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendMessage} className="relative">
                  <input 
                    type="text" 
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Type a command... (e.g. 'Add 2 pallets of Flora Joy mini')"
                    className="w-full bg-white border border-[#141414]/10 rounded-2xl px-6 py-4 pr-16 text-sm focus:outline-none focus:ring-2 focus:ring-[#141414]/5 shadow-lg"
                    disabled={isProcessing}
                  />
                  <button 
                    type="submit"
                    disabled={isProcessing}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-[#141414] text-white rounded-xl flex items-center justify-center hover:bg-[#2a2a2a] transition-colors disabled:opacity-50"
                  >
                    {isProcessing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Send size={18} />}
                  </button>
                </form>
              </motion.div>
            )}

            {activePage === 'warehouse' && (
              <motion.div 
                key="warehouse"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {products.map(product => {
                    const pallets = Math.floor(product.stock_loose / product.per_pallet);
                    const loose = product.stock_loose % product.per_pallet;
                    return (
                      <div key={product.id} className="bg-white p-6 rounded-2xl border border-[#141414]/5 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className="font-bold text-sm">{product.name}</h3>
                            <p className="text-[10px] font-mono text-[#141414]/40 uppercase">{product.sku}</p>
                          </div>
                          <div className="bg-[#141414]/5 px-2 py-1 rounded text-[10px] font-bold">
                            {product.per_pallet} / PALLET
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-[#F5F5F0] p-3 rounded-xl">
                            <p className="text-[10px] text-[#141414]/40 uppercase font-bold mb-1">Pallets</p>
                            <p className="text-2xl font-mono font-bold">{pallets}</p>
                          </div>
                          <div className="bg-[#F5F5F0] p-3 rounded-xl">
                            <p className="text-[10px] text-[#141414]/40 uppercase font-bold mb-1">Loose ({product.unit})</p>
                            <p className="text-2xl font-mono font-bold">{loose}</p>
                          </div>
                        </div>
                        <div className="mt-4 pt-4 border-t border-[#141414]/5 flex justify-between items-center">
                          <p className="text-xs text-[#141414]/60">Total Units</p>
                          <p className="text-sm font-bold font-mono">{product.stock_loose}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {activePage === 'journal' && (
              <motion.div 
                key="journal"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-white rounded-2xl border border-[#141414]/5 shadow-sm overflow-hidden"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F5F5F0] text-[10px] font-mono uppercase tracking-widest text-[#141414]/40">
                      <th className="px-6 py-4">Timestamp</th>
                      <th className="px-6 py-4">Product</th>
                      <th className="px-6 py-4">Batch</th>
                      <th className="px-6 py-4">Type</th>
                      <th className="px-6 py-4 text-right">Qty</th>
                      <th className="px-6 py-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {journal.slice(0, 50).map(entry => (
                      <tr key={entry.id} className="border-t border-[#141414]/5 hover:bg-[#F5F5F0]/50 transition-colors">
                        <td className="px-6 py-4 font-mono text-xs text-[#141414]/60">
                          {new Date(entry.timestamp).toLocaleString()}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold">{entry.product_name}</p>
                          <p className="text-[10px] text-[#141414]/40 uppercase">{entry.sku}</p>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs">{entry.batch}</td>
                        <td className="px-6 py-4">
                          <span className="text-[10px] font-bold uppercase px-2 py-1 bg-[#141414]/5 rounded">
                            {entry.type.replace('_', ' ')}
                          </span>
                        </td>
                        <td className={`px-6 py-4 text-right font-mono font-bold ${entry.quantity_change > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {entry.quantity_change > 0 ? '+' : ''}{entry.quantity_change}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <div className={`w-2 h-2 rounded-full ${entry.status === 'delivered' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            <span className="text-xs capitalize">{entry.status}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </motion.div>
            )}

            {activePage === 'history' && (
              <motion.div 
                key="history"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">Full Transaction History</h3>
                </div>
                <div className="bg-white rounded-2xl border border-[#141414]/5 shadow-sm overflow-hidden">
                   <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F5F5F0] text-[10px] font-mono uppercase tracking-widest text-[#141414]/40">
                        <th className="px-6 py-4">ID</th>
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Action</th>
                        <th className="px-6 py-4">Product</th>
                        <th className="px-6 py-4 text-right">Change</th>
                        <th className="px-6 py-4">Shift</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm">
                      {journal.map(entry => (
                        <tr key={entry.id} className="border-t border-[#141414]/5">
                          <td className="px-6 py-4 font-mono text-xs">#{entry.id}</td>
                          <td className="px-6 py-4 text-[#141414]/60">{new Date(entry.timestamp).toLocaleDateString()}</td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              {entry.quantity_change > 0 ? <Plus size={14} className="text-emerald-500" /> : <Minus size={14} className="text-rose-500" />}
                              <span className="capitalize">{entry.type.split('_')[0]}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 font-medium">{entry.product_name}</td>
                          <td className={`px-6 py-4 text-right font-mono ${entry.quantity_change > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {entry.quantity_change}
                          </td>
                          <td className="px-6 py-4 font-mono text-xs">Shift {entry.shift_id}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {activePage === 'shift' && (
              <motion.div 
                key="shift"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="max-w-2xl mx-auto space-y-8"
              >
                <div className="bg-white p-8 rounded-3xl border border-[#141414]/5 shadow-xl text-center">
                  <div className="w-20 h-20 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Clock size={40} />
                  </div>
                  <h3 className="text-2xl font-bold mb-2">Shift Management</h3>
                  <p className="text-[#141414]/60 mb-8">Closing a shift will finalize all current records and start a fresh session for the next operator.</p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-8">
                    <div className="p-4 bg-[#F5F5F0] rounded-2xl">
                      <p className="text-[10px] font-bold uppercase text-[#141414]/40 mb-1">Current Shift</p>
                      <p className="text-xl font-mono font-bold">#{journal[0]?.shift_id || 1}</p>
                    </div>
                    <div className="p-4 bg-[#F5F5F0] rounded-2xl">
                      <p className="text-[10px] font-bold uppercase text-[#141414]/40 mb-1">Transactions</p>
                      <p className="text-xl font-mono font-bold">{journal.filter(j => j.shift_id === journal[0]?.shift_id).length}</p>
                    </div>
                  </div>

                  <button 
                    onClick={closeShift}
                    className="w-full py-4 bg-[#141414] text-white rounded-2xl font-bold hover:bg-[#2a2a2a] transition-colors flex items-center justify-center gap-2"
                  >
                    <LogOut size={20} /> Close Current Shift
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function NavItem({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
        active 
          ? 'bg-white text-[#141414] shadow-lg shadow-white/5' 
          : 'text-white/50 hover:text-white hover:bg-white/5'
      }`}
    >
      {icon}
      <span className="text-sm font-medium">{label}</span>
      {active && <motion.div layoutId="nav-pill" className="ml-auto w-1.5 h-1.5 bg-emerald-500 rounded-full" />}
    </button>
  );
}
