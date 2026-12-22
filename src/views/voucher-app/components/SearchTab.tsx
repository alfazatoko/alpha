/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Search, 
  Clock, 
  ChevronRight, 
  Smartphone, 
  Tag, 
  Gamepad2, 
  Zap, 
  X 
} from 'lucide-react';
import type { VoucherProduct } from '../types';
import { OPERATOR_STYLES } from '../data';
import ProviderLogo from './ProviderLogo';

interface SearchTabProps {
  products: VoucherProduct[];
  onSelectProduct: (product: VoucherProduct) => void;
  onNavigate: (tab: 'beranda' | 'produk' | 'pencarian' | 'laporan' | 'profil') => void;
}

export default function SearchTab({
  products,
  onSelectProduct,
  onNavigate,
}: SearchTabProps) {
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([
    'Telkomsel 10GB', 
    'Axis 6GB'
  ]);
  const [selectedOperator, setSelectedOperator] = useState<string>('Semua');

  const searchResults = products.filter((p) => {
    const matchesQuery = p.name.toLowerCase().includes(query.toLowerCase()) || 
                         p.barcode.includes(query) ||
                         p.operator.toLowerCase().includes(query.toLowerCase());
    
    const matchesOperator = selectedOperator === 'Semua' || p.operator === selectedOperator;

    return matchesQuery && matchesOperator;
  });

  const handleQuickTagClick = (tag: string) => {
    setQuery(tag);
    if (!recentSearches.includes(tag)) {
      setRecentSearches([tag, ...recentSearches.slice(0, 3)]);
    }
  };

  const handleClearSearch = () => {
    setQuery('');
    setSelectedOperator('Semua');
  };

  const handleResultClick = (p: VoucherProduct) => {
    if (!recentSearches.includes(p.name)) {
      setRecentSearches([p.name, ...recentSearches.slice(0, 3)]);
    }
    onSelectProduct(p);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-2.5 pb-28" id="search-tab-container">
      {/* Kolom Pencarian */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Cari nama voucher, barcode, atau operator..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl pl-10 pr-10 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 shadow-xs focus:outline-none focus:border-indigo-500 transition"
          id="large-search-input"
        />
        {query && (
          <button
            type="button"
            onClick={handleClearSearch}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/60 transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Riwayat Pencarian */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 space-y-2 shadow-xs">
        <div className="flex justify-between items-center">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Riwayat Pencarian
          </span>
          {recentSearches.length > 0 && (
            <button
              type="button"
              onClick={() => setRecentSearches([])}
              className="text-[10px] text-slate-400 hover:text-rose-500 font-bold cursor-pointer"
            >
              Hapus
            </button>
          )}
        </div>

        {recentSearches.length === 0 ? (
          <p className="text-[10.5px] text-slate-400 dark:text-slate-500">Belum ada riwayat pencarian.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5" id="recent-search-tags">
            {recentSearches.map((tag, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuickTagClick(tag)}
                className="text-[10.5px] font-semibold bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 rounded-xl transition cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter Operator */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 space-y-2 shadow-xs">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
          Filter Operator
        </span>

        <div className="grid grid-cols-3 gap-2" id="operator-quick-grid">
          {['Telkomsel', 'Axis', 'Indosat', 'XL', 'Tri', 'Smartfren'].map((op) => {
            const isSelected = selectedOperator === op;
            return (
              <button
                key={op}
                type="button"
                onClick={() => setSelectedOperator(isSelected ? 'Semua' : op)}
                className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-700/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <ProviderLogo operator={op} size="sm" className="w-8 h-8" />
                <span className="text-[10px] font-bold">{op}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hasil Pencarian */}
      <div className="space-y-2" id="search-results-panel">
        <div className="flex justify-between items-center px-1">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Hasil Ditemukan ({searchResults.length})
          </span>
          {(selectedOperator !== 'Semua' || query) && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="text-[10.5px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 font-bold cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="space-y-1.5" id="search-results-list">
          {searchResults.length === 0 ? (
            <div className="bg-white dark:bg-slate-800/90 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl text-center py-6 text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
              Voucher tidak ditemukan.
            </div>
          ) : (
            searchResults.slice(0, 8).map((p) => (
              <div
                key={p.id}
                onClick={() => handleResultClick(p)}
                className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 rounded-2xl p-2.5 flex items-center justify-between gap-3 transition cursor-pointer shadow-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProviderLogo operator={p.operator} category={p.category} size="sm" />

                  <div className="min-w-0 leading-tight">
                    <h4 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{p.name}</h4>
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Margin: Rp {(p.sellingPrice - p.costPrice).toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 leading-tight">
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full border border-indigo-200/60 dark:border-indigo-800/50 tabular-nums">
                    {p.currentStock} pcs
                  </span>
                  <p className="text-[11px] font-black tabular-nums text-slate-900 dark:text-white mt-1">
                    Rp {p.sellingPrice.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
