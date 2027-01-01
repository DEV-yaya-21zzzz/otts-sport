import { memo, useMemo, useState } from 'react';
import {
  Activity,
  CalendarRange,
  CreditCard,
  Droplets,
  Dumbbell,
  Flame,
  Infinity as InfinityIcon,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Ticket,
  X,
} from 'lucide-react';
import type { Plan, PosItemKind, Product } from '../../../shared/types';
import { useLocale } from '../../context/LocaleContext';
import { formatDzd } from '../../utils/format';

export interface GymCatalogTile {
  key: string;
  kind: PosItemKind;
  product_id?: number | null;
  plan_id?: number | null;
  label: string;
  subtitle?: string;
  price: number;
  stockQty?: number | null;
  minStock?: number;
  barcode?: string;
  category?: string;
  isService?: boolean;
  iconKey?: 'ticket' | 'card' | 'droplets' | 'dumbbell' | 'activity' | 'flame' | 'plan' | 'product';
}

type PanelFilter = 'all' | 'services' | 'plans' | 'products';

function TileIcon({ iconKey, label }: { iconKey?: GymCatalogTile['iconKey']; label: string }) {
  switch (iconKey) {
    case 'ticket':
      return <Ticket className="h-6 w-6" strokeWidth={1.75} />;
    case 'card':
      return <CreditCard className="h-6 w-6" strokeWidth={1.75} />;
    case 'droplets':
      return <Droplets className="h-6 w-6" strokeWidth={1.75} />;
    case 'dumbbell':
      return <Dumbbell className="h-6 w-6" strokeWidth={1.75} />;
    case 'activity':
      return <Activity className="h-6 w-6" strokeWidth={1.75} />;
    case 'flame':
      return <Flame className="h-6 w-6" strokeWidth={1.75} />;
    case 'plan':
      return <CalendarRange className="h-6 w-6" strokeWidth={1.75} />;
    case 'product':
      return <ShoppingBag className="h-6 w-6" strokeWidth={1.75} />;
    default: {
      const letter = (label || '؟').trim().charAt(0).toUpperCase();
      return <span className="text-xl font-bold leading-none">{letter}</span>;
    }
  }
}

interface PosServicesPanelProps {
  products: Product[];
  plans: Plan[];
  sessionPrice: number;
  cardPrice: number;
  cartQtyByKey: Record<string, number>;
  onQuickAdd: (tile: GymCatalogTile) => void;
  onSaveCustomLine: (tile: GymCatalogTile, qty: number, price: number) => void;
  onAddNewProduct: () => void;
}

export const PosServicesPanel = memo(function PosServicesPanel({
  products,
  plans,
  sessionPrice,
  cardPrice,
  cartQtyByKey,
  onQuickAdd,
  onSaveCustomLine,
  onAddNewProduct,
}: PosServicesPanelProps) {
  const { isRtl } = useLocale();
  const [filterTab, setFilterTab] = useState<PanelFilter>('all');
  const [filterText, setFilterText] = useState('');
  const [editTarget, setEditTarget] = useState<GymCatalogTile | null>(null);
  const [editQty, setEditQty] = useState('1');
  const [editPrice, setEditPrice] = useState('');

  const allTiles = useMemo<GymCatalogTile[]>(() => {
    const services: GymCatalogTile[] = [
      {
        key: 'session:single-walkin',
        kind: 'session',
        label: isRtl ? 'حصة واحدة شاملة' : 'Single Session',
        subtitle: isRtl ? 'زبون عابر · F3' : 'Walk-in',
        price: sessionPrice,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Sessions',
        iconKey: 'ticket',
      },
      {
        key: 'card:cr80-issue',
        kind: 'card',
        label: isRtl ? 'بطاقة اشتراك CR80' : 'CR80 Card',
        subtitle: isRtl ? 'إصدار بطاقة' : 'Card Issue',
        price: cardPrice,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Sessions',
        iconKey: 'card',
      },
      {
        key: 'service:locker-shower',
        kind: 'service',
        label: isRtl ? 'دوش وخزانة' : 'Shower & Locker',
        subtitle: isRtl ? 'خدمة اختيارية' : 'Optional',
        price: 100,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Services',
        iconKey: 'droplets',
      },
      {
        key: 'service:towel',
        kind: 'service',
        label: isRtl ? 'منشفة تدريب' : 'Training Towel',
        subtitle: isRtl ? 'تأجير يومي' : 'Rental',
        price: 50,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Services',
        iconKey: 'droplets',
      },
      {
        key: 'service:inbody',
        kind: 'service',
        label: isRtl ? 'قياس جسم InBody' : 'InBody Scan',
        subtitle: isRtl ? 'تحليل الكتلة العضلية' : 'Body Comp',
        price: 300,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Services',
        iconKey: 'activity',
      },
      {
        key: 'service:pt-session',
        kind: 'service',
        label: isRtl ? 'تدريب خاص (PT)' : 'Personal Training',
        subtitle: isRtl ? 'حصة مع مدرب' : '1-on-1 Coach',
        price: 1500,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Services',
        iconKey: 'dumbbell',
      },
      {
        key: 'service:sauna',
        kind: 'service',
        label: isRtl ? 'ساونا واسترجاع' : 'Sauna Recovery',
        subtitle: isRtl ? 'خدمة استشفاء' : 'Recovery',
        price: 400,
        isService: true,
        category: isRtl ? 'حصص وخدمات' : 'Services',
        iconKey: 'flame',
      },
    ];

    const planTiles: GymCatalogTile[] = plans.map((pl) => ({
      key: `plan:${pl.id}`,
      kind: 'subscription',
      plan_id: pl.id,
      label: pl.name,
      subtitle:
        pl.sessions === null
          ? isRtl
            ? `مفتوح · ${pl.validity_days} يوم`
            : `Unlimited · ${pl.validity_days}d`
          : isRtl
            ? `${pl.sessions} حصة · ${pl.validity_days} يوم`
            : `${pl.sessions} ses · ${pl.validity_days}d`,
      price: pl.price,
      isService: true,
      category: isRtl ? 'اشتراكات' : 'Plans',
      iconKey: 'plan',
    }));

    const prodTiles: GymCatalogTile[] = products.map((p) => ({
      key: `product:${p.id}`,
      kind: 'product',
      product_id: p.id,
      label: p.name,
      subtitle: p.category || (isRtl ? 'منتج' : 'Product'),
      price: p.sale_price,
      stockQty: p.stock_qty,
      minStock: p.min_stock,
      barcode: p.barcode || '',
      category: p.category || (isRtl ? 'منتجات' : 'Products'),
      isService: false,
      iconKey: 'product',
    }));

    return [...services, ...planTiles, ...prodTiles];
  }, [products, plans, sessionPrice, cardPrice, isRtl]);

  const visible = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return allTiles.filter((t) => {
      if (filterTab === 'services' && !(t.kind === 'session' || t.kind === 'card' || t.kind === 'service')) {
        return false;
      }
      if (filterTab === 'plans' && t.kind !== 'subscription') return false;
      if (filterTab === 'products' && t.kind !== 'product') return false;
      if (!q) return true;
      return `${t.label} ${t.subtitle || ''} ${t.category || ''} ${t.barcode || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [allTiles, filterTab, filterText]);

  const openEditor = (tile: GymCatalogTile, e: React.MouseEvent) => {
    e.stopPropagation();
    const curQty = cartQtyByKey[tile.key] || 0;
    setEditTarget(tile);
    setEditQty(String(curQty > 0 ? curQty : 1));
    setEditPrice(String(tile.price));
  };

  const submitEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const qty = Math.max(1, Math.round(Number(editQty) || 1));
    const price = Math.max(0, Math.round(Number(editPrice) || 0));
    onSaveCustomLine(editTarget, qty, price);
    setEditTarget(null);
  };

  const filterTabs: Array<{ id: PanelFilter; label: string }> = [
    { id: 'all', label: isRtl ? 'الكل' : 'All' },
    { id: 'services', label: isRtl ? 'حصص وخدمات' : 'Services' },
    { id: 'plans', label: isRtl ? 'اشتراكات' : 'Plans' },
    { id: 'products', label: isRtl ? 'منتجات' : 'Products' },
  ];

  return (
    <aside
      aria-label={isRtl ? 'خدمات ومنتجات الصالة' : 'Gym Services & Catalog'}
      className="cb-pane flex h-full min-h-[380px] flex-col overflow-hidden"
    >
      {/* Header matching ERP-OTTS-VII PosServicesPanel */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--cb-line)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--cb-primary)] text-white">
            <InfinityIcon className="h-4 w-4" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight text-[var(--cb-text)] sm:text-base">
              {isRtl ? 'خدمات ومنتجات الصالة' : 'Gym Services & Store'}
            </h2>
            <p className="text-xs cb-muted">
              {isRtl ? 'حصص، اشتراكات، بطاقات ومكملات' : 'Sessions, plans, cards & retail'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddNewProduct}
          title={isRtl ? 'إضافة منتج جديد (F5)' : 'Add product (F5)'}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--cb-line-2)] bg-[var(--cb-surface-2)] px-2.5 text-xs font-semibold text-[var(--cb-text)] transition-colors hover:bg-[var(--cb-well)]"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--cb-primary)]" strokeWidth={2} />
          {isRtl ? 'جديد' : 'New'}
        </button>
      </div>

      {/* Category Filter Pills + Search */}
      <div className="shrink-0 space-y-2 border-b border-[var(--cb-line)] px-3 py-2.5">
        <div className="cb-noscroll flex items-center gap-1.5 overflow-x-auto">
          {filterTabs.map((t) => {
            const active = filterTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]'
                    : 'border-[var(--cb-line)] bg-[var(--cb-surface-2)] cb-muted hover:text-[var(--cb-text)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            className={`pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 cb-muted ${
              isRtl ? 'right-2.5' : 'left-2.5'
            }`}
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={isRtl ? 'تصفية سريعة في الكتالوج…' : 'Quick filter catalog…'}
            className={`cb-input h-9 text-xs ${isRtl ? 'pr-8 pl-2.5' : 'pl-8 pr-2.5'}`}
          />
        </div>
      </div>

      {/* Cards Grid — internal scroll only */}
      <div className="cb-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {visible.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 p-4 text-center cb-muted">
            <InfinityIcon className="h-8 w-8 text-[var(--cb-primary)] opacity-60" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-[var(--cb-text)]">
              {isRtl ? 'لا توجد عناصر مطابقة' : 'No matching items'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
            {visible.map((tile) => {
              const qtyInCart = cartQtyByKey[tile.key] || 0;
              const isOut = tile.kind === 'product' && (tile.stockQty ?? 0) <= 0;
              const isLow =
                tile.kind === 'product' &&
                !isOut &&
                (tile.stockQty ?? 0) <= (tile.minStock ?? 0);

              return (
                <div
                  key={tile.key}
                  className={`group relative flex flex-col overflow-hidden rounded-xl border bg-[var(--cb-surface)] transition-all ${
                    qtyInCart > 0
                      ? 'border-[var(--cb-primary)] ring-2 ring-[var(--cb-primary)]/20'
                      : 'border-[var(--cb-line)] hover:border-[var(--cb-primary)]/50'
                  } ${isOut ? 'opacity-60' : ''}`}
                >
                  <button
                    type="button"
                    disabled={isOut}
                    onClick={() => onQuickAdd(tile)}
                    onDoubleClick={(e) => {
                      if (tile.isService) openEditor(tile, e);
                    }}
                    title={
                      tile.isService
                        ? isRtl
                          ? `إضافة "${tile.label}" (+1) — نقر مزدوج لتعديل الكمية والسعر`
                          : `Add "${tile.label}" — double-click to edit qty/price`
                        : tile.label
                    }
                    className="flex flex-1 flex-col text-start"
                  >
                    <div className="relative flex aspect-[16/9] w-full shrink-0 items-center justify-center border-b border-[var(--cb-line)] bg-[var(--cb-primary-soft)]/70 text-[var(--cb-primary)]">
                      <TileIcon iconKey={tile.iconKey} label={tile.label} />

                      {qtyInCart > 0 && (
                        <span className="absolute end-1.5 top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--cb-primary)] px-1.5 text-xs font-bold text-white tabular-nums">
                          {qtyInCart}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-2.5">
                      <div>
                        <p className="line-clamp-2 text-xs font-bold leading-snug text-[var(--cb-text)]">
                          {tile.label}
                        </p>
                        {tile.subtitle && (
                          <p className="mt-0.5 truncate text-[11px] cb-faint">{tile.subtitle}</p>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[var(--cb-primary)] tabular-nums">
                          {formatDzd(tile.price)}
                        </span>
                        {tile.kind === 'product' && (
                          <span
                            className={`text-[11px] font-bold tabular-nums ${
                              isOut || isLow ? 'text-[var(--cb-down)]' : 'cb-faint'
                            }`}
                          >
                            {isOut ? (isRtl ? 'نافد' : 'Out') : tile.stockQty}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {tile.isService && (
                    <button
                      type="button"
                      onClick={(e) => openEditor(tile, e)}
                      title={isRtl ? 'تعديل الكمية والسعر' : 'Edit qty & price'}
                      aria-label={isRtl ? `تعديل ${tile.label}` : `Edit ${tile.label}`}
                      className="absolute start-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--cb-line-2)] bg-[var(--cb-surface)]/95 cb-muted transition-colors hover:bg-[var(--cb-primary)] hover:text-white"
                    >
                      <Pencil className="h-3 w-3" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom Qty / Price Quick Editor Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditTarget(null)}
        >
          <form
            onSubmit={submitEditor}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="cb-float w-full max-w-xs overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3">
              <h3 className="truncate text-sm font-bold text-[var(--cb-text)]">
                {editTarget.label}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close"
                className="rounded-lg p-1 cb-muted hover:bg-[var(--cb-well)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <label className="block">
                <span className="cb-muted mb-1 block text-xs font-semibold">
                  {isRtl ? 'السعر للوحدة (دج)' : 'Unit Price (DZD)'}
                </span>
                <input
                  type="number"
                  min="0"
                  dir="ltr"
                  autoFocus
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="cb-input tabular-nums"
                />
              </label>
              <label className="block">
                <span className="cb-muted mb-1 block text-xs font-semibold">
                  {isRtl ? 'الكمية' : 'Quantity'}
                </span>
                <input
                  type="number"
                  min="1"
                  dir="ltr"
                  required
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className="cb-input tabular-nums"
                />
              </label>
              <div className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-3 py-2 text-center text-xs cb-muted">
                {isRtl ? 'المجموع:' : 'Total:'}{' '}
                <strong className="text-sm font-bold text-[var(--cb-primary)] tabular-nums">
                  {formatDzd((Number(editPrice) || 0) * Math.max(1, Math.round(Number(editQty) || 1)))}
                </strong>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--cb-line)] px-4 py-3">
              <button type="button" onClick={() => setEditTarget(null)} className="cb-btn cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'تطبيق' : 'Apply'}
              </button>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
});
