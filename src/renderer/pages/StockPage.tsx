import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  LayoutGrid,
  List,
  Package,
  PackagePlus,
  Plus,
  Search,
  Tag,
  X,
} from 'lucide-react';
import type { Product, User } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { ActionDialog } from '../components/ui/corbel-primitives';
import { formatDzd } from '../utils/format';

export function StockPage({ user, toast }: { user: User; toast: (t: string) => void }) {
  const { isRtl } = useLocale();
  const [products, setProducts] = useState<Product[]>([]);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<'all' | 'low' | string>('all');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: '',
    category: 'مشروبات',
    barcode: '',
    sale_price: 200,
    cost_price: 120,
    min_stock: 5,
    initial_stock: 10,
  });

  const load = useCallback(async () => {
    setProducts(await window.api.products.list(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const kpis = useMemo(() => {
    const total = products.length;
    const low = products.filter((p) => p.stock_qty <= p.min_stock).length;
    const healthy = total - low;
    return { total, healthy, low, categories: categories.length };
  }, [products, categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'low' && p.stock_qty > p.min_stock) return false;
      if (filter !== 'all' && filter !== 'low' && p.category !== filter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, filter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.api.products.create({
      name: form.name,
      category: form.category || null,
      barcode: form.barcode || null,
      sale_price: Number(form.sale_price),
      cost_price: Number(form.cost_price),
      min_stock: Number(form.min_stock),
      initial_stock: Number(form.initial_stock),
    });
    setShowAdd(false);
    setForm({
      name: '',
      category: 'مشروبات',
      barcode: '',
      sale_price: 200,
      cost_price: 120,
      min_stock: 5,
      initial_stock: 10,
    });
    toast(isRtl ? 'تمت إضافة المنتج بنجاح' : 'Product added');
    load();
  };

  const handleConfirmRestock = async (raw: string) => {
    if (!restockTarget) return;
    const qty = Number(raw);
    if (!qty || qty === 0) return;
    await window.api.products.addStockMove({
      product_id: restockTarget.id,
      qty,
      reason: qty > 0 ? 'purchase' : 'adjust',
    });
    toast(isRtl ? `تم تحديث مخزون ${restockTarget.name}` : `Updated stock for ${restockTarget.name}`);
    setRestockTarget(null);
    load();
  };

  return (
    <div className="space-y-4">
      {/* 4 KPI Strip (Matches 09_products_grid.png) */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'عناصر الكتالوج' : 'Catalog Items'}</span>
            <Boxes className="h-4 w-4 text-[var(--cb-primary)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums">{kpis.total}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'مخزون سليم' : 'Healthy Stock'}</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--cb-up)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-up)]">{kpis.healthy}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'منخفض / نافد' : 'Low / Out'}</span>
            <AlertTriangle className="h-4 w-4 text-[var(--cb-warn)]" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-[var(--cb-warn)]">{kpis.low}</div>
        </div>
        <div className="cb-pane flex flex-col justify-between gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="cb-muted text-xs font-bold">{isRtl ? 'التصنيفات' : 'Categories'}</span>
            <Tag className="h-4 w-4 cb-muted" />
          </div>
          <div className="text-2xl font-extrabold tabular-nums">{kpis.categories}</div>
        </div>
      </div>

      {/* Low Stock Alert Banner */}
      {kpis.low > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--cb-warn)]/35 bg-[var(--cb-warn-soft)] px-4 py-3 text-sm font-semibold text-[var(--cb-warn)]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {isRtl
                ? `${kpis.low} منتجات وصلت إلى الحد الأدنى للمخزون أو دونه.`
                : `${kpis.low} product(s) are at or below minimum stock.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFilter('low')}
            className="rounded-xl border border-[var(--cb-warn)]/30 bg-[var(--cb-surface)] px-3 py-1 text-xs font-bold text-[var(--cb-text)]"
          >
            {isRtl ? 'عرض المنخفض' : 'Show Low'}
          </button>
        </div>
      )}

      {/* Search + Category Pills + Grid/List Toggle + Add CTA */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 cb-faint ${
              isRtl ? 'right-3.5' : 'left-3.5'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isRtl ? 'ابحث بالاسم أو الباركود أو الفئة...' : 'Search name, barcode or category...'}
            className={`cb-input ${isRtl ? 'pr-10' : 'pl-10'}`}
          />
        </div>

        <div className="cb-noscroll flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface)] p-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              filter === 'all' ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]' : 'cb-muted'
            }`}
          >
            {isRtl ? 'الكل' : 'All'}
          </button>
          <button
            type="button"
            onClick={() => setFilter('low')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              filter === 'low' ? 'bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]' : 'cb-muted'
            }`}
          >
            {isRtl ? 'مخزون منخفض' : 'Low'}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                filter === cat ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]' : 'cb-muted'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface)] p-1">
          <button
            type="button"
            onClick={() => setView('grid')}
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold ${
              view === 'grid' ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]' : 'cb-muted'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {isRtl ? 'شبكة' : 'Grid'}
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold ${
              view === 'list' ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]' : 'cb-muted'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            {isRtl ? 'قائمة' : 'List'}
          </button>
        </div>

        {user.role === 'admin' && (
          <button onClick={() => setShowAdd(true)} className="cb-btn cb-btn-sport h-10 px-4">
            <Plus size={16} />
            {isRtl ? 'إضافة منتج' : 'New Product'}
          </button>
        )}
      </div>

      {/* GRID VIEW (Matches 09_products_grid.png) */}
      {view === 'grid' ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const isLow = p.stock_qty <= p.min_stock;
            return (
              <div key={p.id} className="cb-pane flex flex-col justify-between p-4 transition hover:border-[var(--cb-primary)]/40">
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-2.5 py-0.5 text-[11px] font-bold cb-muted">
                    {p.category || (isRtl ? 'عام' : 'General')}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isLow
                        ? 'bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
                        : 'bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                    }`}
                  >
                    {isLow
                      ? isRtl
                        ? `منخفض · ${p.stock_qty}`
                        : `Low · ${p.stock_qty}`
                      : isRtl
                        ? `متوفر · ${p.stock_qty}`
                        : `In stock · ${p.stock_qty}`}
                  </span>
                </div>

                <div className="my-4 flex flex-col items-center justify-center rounded-xl bg-[var(--cb-surface-2)] py-5">
                  <Package className="h-8 w-8 cb-faint" strokeWidth={1.5} />
                </div>

                <div className="space-y-1.5">
                  <h3 className="truncate text-sm font-extrabold text-[var(--cb-text)]">{p.name}</h3>
                  <div className="text-lg font-black text-[var(--cb-primary)] tabular-nums">
                    {formatDzd(p.sale_price)}
                  </div>
                  <div className="flex items-center justify-between text-xs cb-faint">
                    <span>
                      {isRtl ? 'التكلفة:' : 'Cost:'} {formatDzd(p.cost_price)}
                    </span>
                    <span className="font-mono" dir="ltr">
                      {p.barcode || '—'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestockTarget(p)}
                    className="cb-btn cb-btn-sm mt-2 w-full justify-center"
                  >
                    <PackagePlus size={14} />
                    {isRtl ? 'تزويد / تعديل المخزون' : 'Restock / Adjust'}
                  </button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="cb-pane cb-muted col-span-full py-12 text-center text-sm">
              {isRtl ? 'لا توجد منتجات مطابقة للبحث' : 'No matching products'}
            </div>
          )}
        </div>
      ) : (
        <div className="cb-pane overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="bg-[var(--cb-surface-2)] text-xs font-bold cb-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{isRtl ? 'المنتج' : 'Product'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الفئة' : 'Category'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الباركود' : 'Barcode'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'سعر البيع' : 'Sale Price'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الكمية' : 'Stock'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-start">{isRtl ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-line)]">
                {filtered.map((p) => {
                  const isLow = p.stock_qty <= p.min_stock;
                  return (
                    <tr key={p.id} className="cb-row">
                      <td className="px-4 py-3 font-bold text-[var(--cb-text)]">{p.name}</td>
                      <td className="px-4 py-3 cb-muted">{p.category || '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs cb-faint">
                        <span dir="ltr">{p.barcode || '—'}</span>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[var(--cb-primary)] tabular-nums">
                        {formatDzd(p.sale_price)}
                      </td>
                      <td className="px-4 py-3 font-extrabold tabular-nums">{p.stock_qty}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            isLow
                              ? 'bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
                              : 'bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                          }`}
                        >
                          {isLow ? (isRtl ? 'قريب النفاد' : 'Low') : isRtl ? 'متوفر' : 'In stock'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setRestockTarget(p)} className="cb-btn h-8 px-3 text-xs">
                          <PackagePlus size={13} />
                          {isRtl ? 'دخول سلعة' : 'Restock'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleCreate} className="cb-float w-full max-w-md space-y-3 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{isRtl ? 'إضافة منتج جديد' : 'Add Product'}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]">
                <X size={16} />
              </button>
            </div>
            <input type="text" required placeholder={isRtl ? 'اسم المنتج' : 'Product name'} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="cb-input" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" placeholder={isRtl ? 'الفئة' : 'Category'} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="cb-input" />
              <input type="text" dir="ltr" placeholder="Barcode" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="cb-input font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-faint mb-1 block text-xs font-bold">{isRtl ? 'سعر البيع' : 'Sale Price'}</label>
                <input type="number" dir="ltr" min={0} value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: Number(e.target.value) })} className="cb-input" />
              </div>
              <div>
                <label className="cb-faint mb-1 block text-xs font-bold">{isRtl ? 'التكلفة' : 'Cost'}</label>
                <input type="number" dir="ltr" min={0} value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: Number(e.target.value) })} className="cb-input" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-faint mb-1 block text-xs font-bold">{isRtl ? 'المخزون الأولي' : 'Initial Qty'}</label>
                <input type="number" dir="ltr" min={0} value={form.initial_stock} onChange={(e) => setForm({ ...form, initial_stock: Number(e.target.value) })} className="cb-input" />
              </div>
              <div>
                <label className="cb-faint mb-1 block text-xs font-bold">{isRtl ? 'الحد الأدنى' : 'Min Stock'}</label>
                <input type="number" dir="ltr" min={0} value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: Number(e.target.value) })} className="cb-input" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ المنتج' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ActionDialog
        open={Boolean(restockTarget)}
        title={isRtl ? `دخول سلعة: ${restockTarget?.name}` : `Restock: ${restockTarget?.name}`}
        description={
          isRtl
            ? 'أدخل كمية موجبة لإضافة مخزون أو سالبة للتعديل اليدوي.'
            : 'Enter a positive quantity to add stock or negative to adjust.'
        }
        label={isRtl ? 'الكمية' : 'Quantity'}
        defaultValue="10"
        inputType="number"
        confirmText={isRtl ? 'تحديث المخزون' : 'Update Stock'}
        cancelText={isRtl ? 'إلغاء' : 'Cancel'}
        onConfirm={handleConfirmRestock}
        onClose={() => setRestockTarget(null)}
      />
    </div>
  );
}
