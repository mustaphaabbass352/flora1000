export interface Product {
  id: number;
  name: string;
  sku: string;
  per_pallet: number;
  unit: string;
  stock_loose: number;
}

export interface JournalEntry {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  batch: string;
  quantity_change: number;
  type: string;
  status: string;
  timestamp: string;
  shift_id: number;
  unit: string;
  per_pallet: number;
}

export interface Shift {
  id: number;
  start_time: string;
  end_time: string | null;
  status: 'open' | 'closed';
}
