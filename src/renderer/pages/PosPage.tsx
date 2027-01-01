import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Infinity as InfinityIcon,
  Save,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DayCloseSummary,
  Invoice,
  Member,
  Plan,
  Product,
  User,
} from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { ReceiptModal } from '../components/ReceiptModal';
import { PosTotalCard } from '../components/pos/PosTotalCard';
import { PosBarcodeBar, type BarcodeSuggestion } from '../components/pos/PosBarcodeBar';
import { PosCartTable } from '../components/pos/PosCartTable';
import { PosShortcutBar } from '../components/pos/PosShortcutBar';
import { PosServicesPanel, type GymCatalogTile } from '../components/pos/PosServicesPanel';
import {
  MultiplyQtyModal,
  PosCheckoutModal,
  PosCustomerModal,
  QuickMemberModal,
  QuickProductModal,
  ShiftDrawerModal,
  ZReportModal,
} from '../components/pos/PosModals';
import { formatDzd } from '../utils/format';
import { computePosTotals } from '../utils/posPricing';
import {
  archiveClosedShift,
  loadActiveShift,
  loadParkedCarts,
  loadPosTemplates,
  mapDisplayPaymentToApi,
  parseBarcodeCommand,
  playScanBeep,
  saveActiveShift,
  saveParkedCarts,
  savePosTemplates,
  type ParkedCart,
  type PosCartLine,
  type PosDisplayPayment,
  type PosShift,
  type PosTemplate,
} from '../utils/posStore';

export function PosPage({
  user,
  settings,
  toast,
  onOpenInvoices,
}: {
  user?: User;
  settings: AppSettings;
  toast: (t: string) => void;
  onOpenInvoices?: () => void;
}) {
  const { isRtl } = useLocale();

  const [products, setProducts] = useState<Product[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [pendingQty, setPendingQty] = useState<number | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'cart' | 'catalog'>('cart');

  const [member, setMember] = useState<Member | null>(null);
  const [payment, setPayment] = useState<PosDisplayPayment>('cash');
  const [discountMode, setDiscountMode] = useState<'percent' | 'amount'>('percent');
  const [discountInput, setDiscountInput] = useState('');
  const [discountProducts, setDiscountProducts] = useState(0);
  const [discountSessions, setDiscountSessions] = useState(0);
  const [discountServices, setDiscountServices] = useState(0);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);

  const [parkedCarts, setParkedCarts] = useState<ParkedCart[]>(() => loadParkedCarts());
  const [templates, setTemplates] = useState<PosTemplate[]>(() => loadPosTemplates());
  const [shift, setShift] = useState<PosShift | null>(() => loadActiveShift());
  const [todaySummary, setTodaySummary] = useState<DayCloseSummary | null>(null);

  const [error, setError] = useState('');
  const [missingBarcode, setMissingBarcode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saleNotice, setSaleNotice] = useState<{
    message: string;
    invoiceId?: number;
    invoiceNumber?: string;
    amountText?: string;
  } | null>(null);

  // Modals (matching ERP-OTTS-VII F1-F6 + Z + Templates + Multiply)
  const [customerModalOpen, setCustomerModalOpen] = useState(false); // F1
  const [addMemberOpen, setAddMemberOpen] = useState(false); // F4
  const [quickProdModal, setQuickProdModal] = useState<{ initialBarcode: string } | null>(null); // F5
  const [shiftModalOpen, setShiftModalOpen] = useState(false); // F6
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState<Invoice | null>(null);
  const [multiplyTarget, setMultiplyTarget] = useState<{ mode: 'line'; key: string } | { mode: 'pending' } | null>(null);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNote, setTplNote] = useState('');
  const [tplSearch, setTplSearch] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const [zOpen, setZOpen] = useState(false);
  const [zDate, setZDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [zSummary, setZSummary] = useState<DayCloseSummary | null>(null);
  const [zInvoices, setZInvoices] = useState<Invoice[]>([]);

  const barcodeRef = useRef<HTMLInputElement>(null);
  const flashTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const sessionPrice = settings.single_session_price ?? 200;
  const cardPrice = settings.card_fee_price ?? 150;

  const anyModalOpen = Boolean(
    customerModalOpen ||
      addMemberOpen ||
      quickProdModal ||
      shiftModalOpen ||
      checkoutOpen ||
      receiptModal ||
      multiplyTarget ||
      saveTplOpen ||
      tplOpen ||
      zOpen ||
      confirmClearOpen
  );

  const refocusBarcode = useCallback(() => {
    if (anyModalOpen) return;
    window.requestAnimationFrame(() => {
      barcodeRef.current?.focus({ preventScroll: true });
    });
  }, [anyModalOpen]);

  useEffect(() => {
    if (!anyModalOpen) {
      const t = window.setTimeout(() => barcodeRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(t);
    }
  }, [anyModalOpen]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    saveParkedCarts(parkedCarts);
  }, [parkedCarts]);

  useEffect(() => {
    savePosTemplates(templates);
  }, [templates]);

  useEffect(() => {
    saveActiveShift(shift);
  }, [shift]);

  const loadData = useCallback(async () => {
    const [p, pl, m, dayClose] = await Promise.all([
      window.api.products.list(false),
      window.api.plans.list(false),
      window.api.members.list({ status: 'all' }),
      window.api.invoices.getDayClose(),
    ]);
    setProducts(p);
    setPlans(pl);
    setMembers(m);
    setTodaySummary(dayClose);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!zOpen) return;
    Promise.all([
      window.api.invoices.getDayClose(zDate),
      window.api.invoices.list(zDate),
    ]).then(([sum, invs]) => {
      setZSummary(sum);
      setZInvoices(invs);
    });
  }, [zOpen, zDate]);

  const showNotice = useCallback(
    (payload: { message: string; invoiceId?: number; invoiceNumber?: string; amountText?: string }) => {
      setSaleNotice(payload);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setSaleNotice(null), 5000);
    },
    []
  );

  const flashRow = useCallback((key: string) => {
    setFlashKey(key);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashKey(null), 450);
  }, []);

  // Fast O(1) barcode indexes
  const { productBarcodeMap, memberCodeMap } = useMemo(() => {
    const pMap = new Map<string, Product>();
    const mMap = new Map<string, Member>();
    for (const p of products) {
      if (p.barcode) pMap.set(p.barcode.trim().toLowerCase(), p);
    }
    for (const m of members) {
      mMap.set(m.code.trim().toLowerCase(), m);
    }
    return { productBarcodeMap: pMap, memberCodeMap: mMap };
  }, [products, members]);

  // Suggestions for PosBarcodeBar (Members + Products + Gym Plans)
  const suggestions = useMemo<BarcodeSuggestion[]>(() => {
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return [];
    const out: BarcodeSuggestion[] = [];

    for (const m of members) {
      if (
        m.full_name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        (m.phone || '').includes(q)
      ) {
        out.push({
          id: `m:${m.id}`,
          kind: 'member',
          name: m.full_name,
          code: m.code,
          subtitle: m.active_sub
            ? isRtl
              ? 'اشتراك ساري'
              : 'Active Plan'
            : isRtl
              ? 'بدون اشتراك'
              : 'No Plan',
          ref: m,
        });
        if (out.length >= 4) break;
      }
    }

    for (const p of products) {
      if (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `p:${p.id}`,
          kind: 'product',
          name: p.name,
          code: p.barcode || undefined,
          subtitle: p.category || undefined,
          price: p.sale_price,
          stockQty: p.stock_qty,
          ref: p,
        });
        if (out.length >= 10) break;
      }
    }

    for (const pl of plans) {
      if (pl.name.toLowerCase().includes(q)) {
        out.push({
          id: `pl:${pl.id}`,
          kind: 'plan',
          name: pl.name,
          subtitle:
            pl.sessions === null
              ? isRtl
                ? 'حصص مفتوحة'
                : 'Unlimited'
              : `${pl.sessions} ${isRtl ? 'حصة' : 'ses'}`,
          price: pl.price,
          isService: true,
          ref: pl,
        });
        if (out.length >= 12) break;
      }
    }

    return out;
  }, [barcodeInput, members, products, plans, isRtl]);

  const addOrUpdateLine = useCallback(
    (
      item: Omit<PosCartLine, 'qty'>,
      opts: { qtyOverride?: number; addQty?: number; priceOverride?: number; beep?: boolean } = {}
    ) => {
      setError('');
      setMissingBarcode('');
      const addQty = opts.addQty ?? 1;
      let blocked = false;

      setCart((prev) => {
        const idx = prev.findIndex((l) => l.key === item.key);
        const existing = idx >= 0 ? prev[idx] : null;
        const nextQty =
          opts.qtyOverride !== undefined
            ? Math.max(1, Math.round(opts.qtyOverride))
            : existing
              ? existing.qty + addQty
              : addQty;

        if (item.kind === 'product' && item.stock_qty !== null && item.stock_qty !== undefined) {
          if (item.stock_qty <= 0) {
            setError(
              isRtl
                ? `المنتج "${item.label}" نافد من المخزون (0)`
                : `Product "${item.label}" is out of stock`
            );
            blocked = true;
            return prev;
          }
          if (nextQty > item.stock_qty) {
            setError(
              isRtl
                ? `الكمية المتوفرة لـ "${item.label}" هي ${item.stock_qty} فقط`
                : `Only ${item.stock_qty} available for "${item.label}"`
            );
            blocked = true;
            return prev;
          }
        }

        const nextLine: PosCartLine = existing
          ? {
              ...existing,
              qty: nextQty,
              unit_price: opts.priceOverride !== undefined ? opts.priceOverride : existing.unit_price,
              custom_price: opts.priceOverride !== undefined ? true : existing.custom_price,
            }
          : {
              ...item,
              qty: nextQty,
              unit_price: opts.priceOverride !== undefined ? opts.priceOverride : item.unit_price,
              custom_price: opts.priceOverride !== undefined,
            };

        const rest = idx >= 0 ? prev.filter((l) => l.key !== item.key) : prev;
        return [nextLine, ...rest];
      });

      if (!blocked) {
        setSelectedKey(item.key);
        flashRow(item.key);
        if (opts.beep !== false) playScanBeep();
      }
      return !blocked;
    },
    [isRtl, flashRow]
  );

  const handleQuickAddTile = useCallback(
    (tile: GymCatalogTile) => {
      const mult = pendingQty && pendingQty > 1 ? pendingQty : 1;
      const ok = addOrUpdateLine(
        {
          key: tile.key,
          kind: tile.kind,
          product_id: tile.product_id ?? null,
          plan_id: tile.plan_id ?? null,
          label: tile.label,
          barcode: tile.barcode,
          category: tile.category,
          unit_price: tile.price,
          stock_qty: tile.stockQty ?? null,
          is_service: tile.isService,
        },
        { addQty: mult, beep: false }
      );
      if (ok && pendingQty) setPendingQty(null);
      if (ok && tile.kind === 'subscription' && !member) {
        toast(
          isRtl
            ? 'أُضيف الاشتراك — مرّر بطاقة المشترك أو اختره (F1) قبل الحفظ'
            : 'Plan added — link a member (F1) before checkout'
        );
      }
      refocusBarcode();
    },
    [pendingQty, addOrUpdateLine, member, isRtl, toast, refocusBarcode]
  );

  const handleSaveCustomTile = useCallback(
    (tile: GymCatalogTile, qty: number, price: number) => {
      addOrUpdateLine(
        {
          key: tile.key,
          kind: tile.kind,
          product_id: tile.product_id ?? null,
          plan_id: tile.plan_id ?? null,
          label: tile.label,
          barcode: tile.barcode,
          category: tile.category,
          unit_price: price,
          stock_qty: tile.stockQty ?? null,
          is_service: tile.isService,
        },
        { qtyOverride: qty, priceOverride: price, beep: false }
      );
      toast(isRtl ? `تم تحديث "${tile.label}": ${qty} × ${formatDzd(price)}` : `Updated "${tile.label}"`);
      refocusBarcode();
    },
    [addOrUpdateLine, isRtl, toast, refocusBarcode]
  );

  const linkMember = useCallback(
    (m: Member | null) => {
      setMember(m);
      setRedeemPoints(0);
      if (!m) {
        setPayment((p) => (p === 'credit' || p === 'mixed' ? 'cash' : p));
      }
    },
    []
  );

  const setLineQuantity = useCallback(
    (key: string, rawQty: number): boolean => {
      const line = cart.find((l) => l.key === key);
      if (!line) return false;
      const qty = Math.round(Number(rawQty) || 0);
      if (qty <= 0) {
        setCart((prev) => prev.filter((l) => l.key !== key));
        return true;
      }
      if (
        line.kind === 'product' &&
        line.stock_qty !== null &&
        line.stock_qty !== undefined &&
        qty > line.stock_qty
      ) {
        setError(
          isRtl
            ? `الكمية المتوفرة لـ "${line.label}" هي ${line.stock_qty} فقط`
            : `Only ${line.stock_qty} available for "${line.label}"`
        );
        return false;
      }
      setError('');
      setCart((prev) => prev.map((l) => (l.key === key ? { ...l, qty } : l)));
      return true;
    },
    [cart, isRtl]
  );

  const changeLineQty = useCallback(
    (key: string, delta: number) => {
      const line = cart.find((l) => l.key === key);
      if (!line) return;
      setLineQuantity(key, line.qty + delta);
    },
    [cart, setLineQuantity]
  );

  const setLinePrice = useCallback((key: string, price: number) => {
    setCart((prev) =>
      prev.map((l) => (l.key === key ? { ...l, unit_price: Math.max(0, Math.round(price)), custom_price: true } : l))
    );
  }, []);

  const removeLine = useCallback(
    (key: string) => {
      const removed = cart.find((l) => l.key === key);
      setCart((prev) => prev.filter((l) => l.key !== key));
      if (selectedKey === key) setSelectedKey(null);
      if (removed) toast(isRtl ? `تمت إزالة: ${removed.label}` : `Removed: ${removed.label}`);
      refocusBarcode();
    },
    [cart, selectedKey, isRtl, toast, refocusBarcode]
  );

  // Totals (combines quick ERP discount bar + targeted gym discounts cleanly)
  const rawPricing = useMemo(
    () =>
      computePosTotals({
        lines: cart.map((l) => ({ kind: l.kind, qty: l.qty, unit_price: l.unit_price })),
        discountProducts,
        discountSessions,
        discountServices,
        redeemPoints,
        availablePoints: member?.loyalty_points ?? 0,
        loyaltyEnabled: Boolean(member && settings.loyalty_enabled),
        pointValueDzd: settings.loyalty_point_value_dzd,
      }),
    [
      cart,
      discountProducts,
      discountSessions,
      discountServices,
      redeemPoints,
      member,
      settings.loyalty_enabled,
      settings.loyalty_point_value_dzd,
    ]
  );

  const quickBarDiscount = useMemo(() => {
    const val = Math.max(0, Number(discountInput) || 0);
    if (val <= 0 || rawPricing.subtotal <= 0) return 0;
    const raw =
      discountMode === 'percent'
        ? Math.round((rawPricing.subtotal * Math.min(100, val)) / 100)
        : Math.round(val);
    return Math.min(Math.max(0, rawPricing.subtotal - rawPricing.manualDiscountTotal), raw);
  }, [discountInput, discountMode, rawPricing.subtotal, rawPricing.manualDiscountTotal]);

  const effectiveTotal = Math.max(
    0,
    rawPricing.subtotal -
      Math.min(rawPricing.subtotal, rawPricing.manualDiscountTotal + quickBarDiscount + rawPricing.pointsDiscount)
  );
  const totalDiscountShown = rawPricing.manualDiscountTotal + quickBarDiscount;

  useEffect(() => {
    if (payment === 'cash' || payment === 'card' || payment === 'baridimob') {
      setPaidAmount(effectiveTotal);
    } else if (payment === 'credit') {
      setPaidAmount(0);
    }
  }, [payment, effectiveTotal]);

  const cartQtyByKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of cart) map[l.key] = l.qty;
    return map;
  }, [cart]);

  const activeCartIndex = useMemo(() => {
    if (cart.length === 0) return -1;
    const idx = cart.findIndex((l) => l.key === selectedKey);
    return idx >= 0 ? idx : 0;
  }, [cart, selectedKey]);
  const activeKey = activeCartIndex >= 0 ? cart[activeCartIndex].key : null;

  const handleBarcodeSubmit = useCallback(
    (raw: string, picked: BarcodeSuggestion | null) => {
      const cmd = parseBarcodeCommand(raw);
      if (!cmd) return;

      if (cmd.type === 'set_pending') {
        setPendingQty(cmd.qty);
        setBarcodeInput('');
        refocusBarcode();
        return;
      }
      if (cmd.type === 'set_last_qty') {
        if (cart.length > 0) {
          const ok = setLineQuantity(cart[0].key, cmd.qty);
          if (ok) flashRow(cart[0].key);
        } else {
          setPendingQty(cmd.qty);
        }
        setBarcodeInput('');
        refocusBarcode();
        return;
      }

      const key = cmd.code.toLowerCase();
      const mult = cmd.inlineQty ?? (pendingQty && pendingQty > 1 ? pendingQty : 1);

      // 1) Member card swipe
      const memberHit = memberCodeMap.get(key);
      if (memberHit) {
        linkMember(memberHit);
        playScanBeep(1480);
        toast(isRtl ? `تم ربط المشترك: ${memberHit.full_name}` : `Linked: ${memberHit.full_name}`);
        setBarcodeInput('');
        refocusBarcode();
        return;
      }

      // 2) Product exact barcode
      const prodHit = productBarcodeMap.get(key);
      if (prodHit) {
        const ok = addOrUpdateLine(
          {
            key: `product:${prodHit.id}`,
            kind: 'product',
            product_id: prodHit.id,
            label: prodHit.name,
            barcode: prodHit.barcode || undefined,
            category: prodHit.category || undefined,
            unit_price: prodHit.sale_price,
            stock_qty: prodHit.stock_qty,
            is_service: false,
          },
          { addQty: mult }
        );
        if (ok && pendingQty) setPendingQty(null);
        setBarcodeInput('');
        refocusBarcode();
        return;
      }

      // 3) Picked dropdown suggestion
      if (picked) {
        handlePickSuggestion(picked, mult);
        return;
      }

      if (cmd.inlineQty) setPendingQty(cmd.inlineQty);
      setMissingBarcode(cmd.code);
      setBarcodeInput('');
      refocusBarcode();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cart, pendingQty, memberCodeMap, productBarcodeMap, addOrUpdateLine, linkMember, setLineQuantity, flashRow, isRtl, toast, refocusBarcode]
  );

  const handlePickSuggestion = useCallback(
    (s: BarcodeSuggestion, multOverride?: number) => {
      const mult = multOverride ?? (pendingQty && pendingQty > 1 ? pendingQty : 1);
      if (s.kind === 'member') {
        const m = s.ref as Member;
        linkMember(m);
        playScanBeep(1480);
        toast(isRtl ? `تم ربط المشترك: ${m.full_name}` : `Linked: ${m.full_name}`);
      } else if (s.kind === 'product') {
        const p = s.ref as Product;
        const ok = addOrUpdateLine(
          {
            key: `product:${p.id}`,
            kind: 'product',
            product_id: p.id,
            label: p.name,
            barcode: p.barcode || undefined,
            category: p.category || undefined,
            unit_price: p.sale_price,
            stock_qty: p.stock_qty,
            is_service: false,
          },
          { addQty: mult }
        );
        if (ok && pendingQty) setPendingQty(null);
      } else {
        const pl = s.ref as Plan;
        addOrUpdateLine(
          {
            key: `plan:${pl.id}`,
            kind: 'subscription',
            plan_id: pl.id,
            label: pl.name,
            unit_price: pl.price,
            is_service: true,
          },
          { addQty: mult }
        );
        if (pendingQty) setPendingQty(null);
      }
      setBarcodeInput('');
      refocusBarcode();
    },
    [pendingQty, linkMember, addOrUpdateLine, isRtl, toast, refocusBarcode]
  );

  const resetCartState = useCallback(() => {
    setCart([]);
    setSelectedKey(null);
    setDiscountInput('');
    setDiscountProducts(0);
    setDiscountSessions(0);
    setDiscountServices(0);
    setRedeemPoints(0);
    setPendingQty(null);
    setMissingBarcode('');
    setError('');
  }, []);

  const parkCurrentCart = useCallback(() => {
    if (cart.length === 0) return;
    if (parkedCarts.length >= 5) {
      setError(isRtl ? 'الحد الأقصى للسلات المعلّقة هو 5 سلات' : 'Max 5 held carts');
      return;
    }
    const label = member?.full_name || `${isRtl ? 'سلة' : 'Cart'} #${parkedCarts.length + 1}`;
    setParkedCarts((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        label,
        cart,
        memberId: member?.id ?? null,
        discountMode,
        discountInput,
        discountProducts,
        discountSessions,
        discountServices,
        payment,
        at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    resetCartState();
    linkMember(null);
    toast(isRtl ? `تم تعليق السلة "${label}"` : `Held "${label}"`);
    refocusBarcode();
  }, [
    cart,
    parkedCarts.length,
    member,
    discountMode,
    discountInput,
    discountProducts,
    discountSessions,
    discountServices,
    payment,
    resetCartState,
    linkMember,
    isRtl,
    toast,
    refocusBarcode,
  ]);

  const resumeParked = useCallback(
    (pk: ParkedCart) => {
      setCart(pk.cart);
      const foundMember = pk.memberId ? members.find((m) => m.id === pk.memberId) ?? null : null;
      setMember(foundMember);
      setDiscountMode(pk.discountMode);
      setDiscountInput(pk.discountInput);
      setDiscountProducts(pk.discountProducts);
      setDiscountSessions(pk.discountSessions);
      setDiscountServices(pk.discountServices);
      setPayment(pk.payment);
      setParkedCarts((prev) => prev.filter((x) => x.id !== pk.id));
      refocusBarcode();
    },
    [members, refocusBarcode]
  );

  // Core checkout submission
  const handleCheckout = useCallback(
    async (shouldPrint: boolean) => {
      if (cart.length === 0 || submitting) return;
      const hasSub = cart.some((l) => l.kind === 'subscription');
      if (hasSub && !member) {
        setError(
          isRtl
            ? 'لتفعيل الاشتراك، مرّر بطاقة المشترك أو اختره أولاً (F1)'
            : 'Link a member (F1) to activate a subscription'
        );
        setCustomerModalOpen(true);
        return;
      }
      if ((payment === 'credit' || payment === 'mixed') && !member) {
        setError(
          isRtl ? 'البيع بالآجل يتطلب اختيار مشترك أولاً (F1)' : 'Select a member (F1) for credit'
        );
        setCustomerModalOpen(true);
        return;
      }

      setSubmitting(true);
      setError('');
      try {
        // Combine targeted discounts + quick bar discount cleanly via API
        const hasTargeted =
          rawPricing.appliedProductDiscount > 0 ||
          rawPricing.appliedSessionDiscount > 0 ||
          rawPricing.appliedServiceDiscount > 0;
        const apiMethod = mapDisplayPaymentToApi(payment);
        const created = await window.api.pos.createSale({
          member_id: member ? member.id : null,
          items: cart.map((l) => ({
            kind: l.kind,
            product_id: l.product_id ?? null,
            plan_id: l.plan_id ?? null,
            label: l.label,
            qty: l.qty,
            unit_price: l.unit_price,
          })),
          discount_amount: hasTargeted ? undefined : quickBarDiscount,
          discount_products: hasTargeted ? rawPricing.appliedProductDiscount : undefined,
          discount_sessions: hasTargeted ? rawPricing.appliedSessionDiscount : undefined,
          discount_services: hasTargeted
            ? rawPricing.appliedServiceDiscount + quickBarDiscount
            : undefined,
          redeem_points: settings.loyalty_enabled ? rawPricing.pointsRedeemed : 0,
          payment_method: apiMethod,
          paid_amount: apiMethod === 'mixed' ? paidAmount : undefined,
        });

        resetCartState();
        linkMember(null);
        setPayment('cash');
        setCheckoutOpen(false);
        await loadData();

        if (shouldPrint) {
          setReceiptModal(created);
          showNotice({
            message: isRtl ? 'تم حفظ الفاتورة وجاهزة للطباعة' : 'Invoice saved & ready to print',
            invoiceNumber: created.number,
            amountText: formatDzd(created.total),
          });
        } else {
          showNotice({
            message: isRtl ? 'تم الحفظ بدون طباعة' : 'Saved without printing',
            invoiceId: created.id,
            invoiceNumber: created.number,
            amountText: formatDzd(created.total),
          });
          refocusBarcode();
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSubmitting(false);
      }
    },
    [
      cart,
      submitting,
      member,
      payment,
      rawPricing,
      quickBarDiscount,
      settings.loyalty_enabled,
      paidAmount,
      resetCartState,
      linkMember,
      loadData,
      showNotice,
      isRtl,
      refocusBarcode,
    ]
  );

  // Global desktop shortcuts matching ERP-OTTS-VII (F1-F6, F8, ↑↓, Del, *)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;

      if (e.key === 'F1') {
        e.preventDefault();
        setCustomerModalOpen(true);
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        handleCheckout(false);
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        handleCheckout(true);
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setAddMemberOpen(true);
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        setQuickProdModal({
          initialBarcode: missingBarcode || (/^\d{4,}$/.test(barcodeInput.trim()) ? barcodeInput.trim() : ''),
        });
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        setShiftModalOpen(true);
        return;
      }
      if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        parkCurrentCart();
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName;
      const isTextField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const isBarcodeFocused = activeEl?.dataset?.posBarcode === '1';
      const barcodeText = isBarcodeFocused ? (barcodeInput || '').trim() : '';
      const suggestionsOpen = Boolean(document.querySelector('[role="listbox"]'));

      if (cart.length > 0 && !suggestionsOpen && (!isTextField || isBarcodeFocused)) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          const nextIdx = Math.min(cart.length - 1, activeCartIndex + 1);
          setSelectedKey(cart[nextIdx].key);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prevIdx = Math.max(0, activeCartIndex - 1);
          setSelectedKey(cart[prevIdx].key);
          return;
        }
      }

      if (
        e.key === 'Delete' &&
        activeKey &&
        (!isTextField || (isBarcodeFocused && !barcodeText))
      ) {
        e.preventDefault();
        removeLine(activeKey);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    anyModalOpen,
    barcodeInput,
    missingBarcode,
    cart,
    activeCartIndex,
    activeKey,
    handleCheckout,
    parkCurrentCart,
    removeLine,
  ]);

  const handleSaveTemplate = () => {
    if (cart.length === 0 || !tplName.trim()) return;
    const tpl: PosTemplate = {
      id: String(Date.now()),
      name: tplName.trim(),
      note: tplNote.trim(),
      items: cart,
      discountMode,
      discountValue: Number(discountInput) || 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setTemplates((prev) => [tpl, ...prev]);
    setSaveTplOpen(false);
    setTplName('');
    setTplNote('');
    toast(isRtl ? 'تم حفظ القالب بنجاح' : 'Template saved');
  };

  const applyTemplate = (tpl: PosTemplate) => {
    setCart(tpl.items);
    setDiscountMode(tpl.discountMode);
    setDiscountInput(tpl.discountValue ? String(tpl.discountValue) : '');
    setTplOpen(false);
    refocusBarcode();
  };

  const openMultiply = (key?: string) => {
    if (key) {
      setSelectedKey(key);
      setMultiplyTarget({ mode: 'line', key });
    } else if (activeKey) {
      setMultiplyTarget({ mode: 'line', key: activeKey });
    } else {
      setMultiplyTarget({ mode: 'pending' });
    }
  };

  const shiftExpected = useMemo(() => {
    if (!shift) return null;
    const cashSales = todaySummary?.cash_total ?? 0;
    let ins = 0;
    let outs = 0;
    for (const mv of shift.movements) {
      if (mv.type === 'in') ins += mv.amount;
      else outs += mv.amount;
    }
    return shift.openingFloat + cashSales + ins - outs;
  }, [shift, todaySummary]);

  return (
    <div className="flex min-h-[calc(100vh-96px)] flex-col gap-2.5 lg:h-[calc(100vh-96px)]">
      {/* Mobile Tab Switcher (<1024px) */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface-2)] p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
            mobileTab === 'cart'
              ? 'bg-[var(--cb-surface)] text-[var(--cb-primary)] shadow-sm'
              : 'cb-muted'
          }`}
        >
          <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
          {isRtl ? `السلة والباركود (${rawPricing.itemCount})` : `Cart (${rawPricing.itemCount})`}
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold ${
            mobileTab === 'catalog'
              ? 'bg-[var(--cb-surface)] text-[var(--cb-primary)] shadow-sm'
              : 'cb-muted'
          }`}
        >
          <InfinityIcon className="h-4 w-4" strokeWidth={1.75} />
          {isRtl ? 'الخدمات والمنتجات' : 'Catalog'}
        </button>
      </div>

      {/* Main Horizontal Split: EXACT ERP-OTTS-VII 60% / 40% */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr]">
        {/* RTL RIGHT 60%: PosTotalCard + PosBarcodeBar + PosCartTable + PosShortcutBar */}
        <section
          className={`flex min-h-0 flex-col gap-3 ${
            mobileTab === 'cart' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Compact shift status pill matching screenshot 05_pos_light.png */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShiftModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold transition-colors ${
                shift
                  ? 'border-[var(--cb-up)]/30 bg-[var(--cb-up-soft)] text-[var(--cb-up)]'
                  : 'border-[var(--cb-warn)]/30 bg-[var(--cb-warn-soft)] text-[var(--cb-warn)]'
              }`}
            >
              <span>
                {shift
                  ? isRtl
                    ? `وردية مفتوحة · المتوقع ${formatDzd(shiftExpected ?? 0)}`
                    : `Shift Open · Expected ${formatDzd(shiftExpected ?? 0)}`
                  : isRtl
                    ? 'لا توجد وردية مفتوحة — اضغط للفتح (F6)'
                    : 'No open shift — click to open (F6)'}
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickProdModal({ initialBarcode: '' })}
                className="cb-btn cb-btn-sm h-7 px-2.5 text-xs"
              >
                {isRtl ? 'منتج سريع' : 'Quick Item'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZDate(new Date().toISOString().slice(0, 10));
                  setZOpen(true);
                }}
                className="cb-btn cb-btn-sm h-7 px-2.5 text-xs"
              >
                {isRtl ? 'إقفال اليومية (Z)' : 'Z-Report'}
              </button>
            </div>
          </div>

          <PosTotalCard
            grandTotal={effectiveTotal}
            subtotal={rawPricing.subtotal}
            discountAmount={totalDiscountShown}
            pointsDiscount={rawPricing.pointsDiscount}
            itemCount={rawPricing.itemCount}
            member={member}
            loyaltyEnabled={settings.loyalty_enabled}
            onOpenCustomerPanel={() => setCustomerModalOpen(true)}
            onClearCustomer={() => {
              linkMember(null);
              refocusBarcode();
            }}
          />

          <PosBarcodeBar
            ref={barcodeRef}
            value={barcodeInput}
            onChange={setBarcodeInput}
            onSubmitExactOrPick={handleBarcodeSubmit}
            suggestions={suggestions}
            onPickSuggestion={(s) => handlePickSuggestion(s)}
            missingBarcode={missingBarcode}
            onCreateMissingBarcode={(code) => {
              setQuickProdModal({ initialBarcode: code });
              setMissingBarcode('');
            }}
            pendingQty={pendingQty}
            onSetPendingQty={setPendingQty}
            hasCartItems={cart.length > 0}
            onMultiplyLastItem={() => openMultiply()}
          />

          {error && (
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-[var(--cb-down)]/25 bg-[var(--cb-down-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--cb-down)]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => setError('')} className="rounded p-0.5">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <PosCartTable
            cart={cart}
            flashKey={flashKey}
            selectedKey={activeKey}
            onSelectRow={setSelectedKey}
            onChangeQty={changeLineQty}
            onSetQty={setLineQuantity}
            onSetPrice={setLinePrice}
            onRemove={removeLine}
            onOpenMultiply={openMultiply}
            onRefocusBarcode={refocusBarcode}
          />

          <PosShortcutBar
            cartCount={cart.length}
            submitting={submitting}
            payment={payment}
            onChangePayment={setPayment}
            enableCustomerCredit={settings.credit_enabled}
            hasCustomer={Boolean(member)}
            discountMode={discountMode}
            onToggleDiscountMode={() =>
              setDiscountMode((m) => (m === 'percent' ? 'amount' : 'percent'))
            }
            discountInput={discountInput}
            onChangeDiscountInput={setDiscountInput}
            parkedCarts={parkedCarts}
            onParkCart={parkCurrentCart}
            onResumeParked={resumeParked}
            onDeleteParked={(id) => setParkedCarts((prev) => prev.filter((x) => x.id !== id))}
            templatesCount={templates.length}
            onOpenSaveTemplate={() => setSaveTplOpen(true)}
            onOpenTemplates={() => setTplOpen(true)}
            onOpenCheckoutOptions={() => setCheckoutOpen(true)}
            onSaveNoPrint={() => handleCheckout(false)}
            onSaveAndPrint={() => handleCheckout(true)}
            onOpenAddCustomer={() => setAddMemberOpen(true)}
            onOpenQuickProduct={() => setQuickProdModal({ initialBarcode: missingBarcode })}
            onOpenShift={() => setShiftModalOpen(true)}
            hasOpenShift={Boolean(shift)}
            onOpenZReport={() => {
              setZDate(new Date().toISOString().slice(0, 10));
              setZOpen(true);
            }}
            onOpenInvoices={onOpenInvoices}
            onOpenMultiply={() => openMultiply()}
            onClearCart={() => {
              if (cart.length > 0) setConfirmClearOpen(true);
            }}
          />
        </section>

        {/* RTL LEFT 40%: Tall Gym Services, Plans & Products Panel */}
        <div className={`min-h-0 ${mobileTab === 'catalog' ? 'block' : 'hidden lg:block'}`}>
          <PosServicesPanel
            products={products}
            plans={plans}
            sessionPrice={sessionPrice}
            cardPrice={cardPrice}
            cartQtyByKey={cartQtyByKey}
            onQuickAdd={handleQuickAddTile}
            onSaveCustomLine={handleSaveCustomTile}
            onAddNewProduct={() => setQuickProdModal({ initialBarcode: '' })}
          />
        </div>
      </div>

      {/* Non-blocking Sale Notice Toast with Re-open Receipt Button */}
      {saleNotice && (
        <div
          role="status"
          className="fixed bottom-4 start-4 z-50 flex max-w-md items-center gap-2.5 rounded-xl border border-[var(--cb-up)]/30 bg-[var(--cb-up-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--cb-up)] shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            {saleNotice.message}
            {saleNotice.invoiceNumber && (
              <span className="ms-1 font-mono" dir="ltr">
                {saleNotice.invoiceNumber}
              </span>
            )}
            {saleNotice.amountText && <span className="ms-1 tabular-nums">({saleNotice.amountText})</span>}
          </span>
          {saleNotice.invoiceId && (
            <button
              type="button"
              onClick={async () => {
                const inv = await window.api.invoices.get(saleNotice.invoiceId!);
                if (inv) setReceiptModal(inv);
                setSaleNotice(null);
              }}
              className="rounded-lg border border-[var(--cb-up)]/35 bg-[var(--cb-surface)] px-2.5 py-1 text-xs font-bold text-[var(--cb-primary)]"
            >
              {isRtl ? 'طباعة الوصل' : 'Receipt'}
            </button>
          )}
          <button type="button" onClick={() => setSaleNotice(null)} className="rounded p-0.5">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* F1: Member Picker Modal */}
      {customerModalOpen && (
        <PosCustomerModal
          members={members}
          selectedMember={member}
          onPick={(m) => {
            linkMember(m);
            toast(isRtl ? `تم تحديد المشترك: ${m.full_name}` : `Selected: ${m.full_name}`);
          }}
          onClear={() => linkMember(null)}
          onOpenAddMember={() => setAddMemberOpen(true)}
          onClose={() => setCustomerModalOpen(false)}
        />
      )}

      {/* F4: Quick Add Member */}
      {addMemberOpen && (
        <QuickMemberModal
          onCreated={(m) => {
            setMembers((prev) => [m, ...prev]);
            linkMember(m);
            setAddMemberOpen(false);
            toast(isRtl ? `تمت إضافة وربط المشترك: ${m.full_name}` : `Added: ${m.full_name}`);
          }}
          onClose={() => setAddMemberOpen(false)}
        />
      )}

      {/* F5: Quick Add Product */}
      {quickProdModal && (
        <QuickProductModal
          initialBarcode={quickProdModal.initialBarcode}
          onCreated={(p) => {
            loadData();
            addOrUpdateLine(
              {
                key: `product:${p.id}`,
                kind: 'product',
                product_id: p.id,
                label: p.name,
                barcode: p.barcode || undefined,
                category: p.category || undefined,
                unit_price: p.sale_price,
                stock_qty: p.stock_qty,
                is_service: false,
              },
              { beep: false }
            );
            setQuickProdModal(null);
            setMissingBarcode('');
            toast(isRtl ? `تمت إضافة المنتج للسلة: ${p.name}` : `Added: ${p.name}`);
          }}
          onClose={() => setQuickProdModal(null)}
        />
      )}

      {/* F6: Shift Drawer Modal */}
      {shiftModalOpen && (
        <ShiftDrawerModal
          shift={shift}
          todaySummary={todaySummary}
          userName={user?.name || 'Admin'}
          onOpenShift={(openingFloat) => {
            const nextShift: PosShift = {
              id: String(Date.now()),
              openedAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
              openedBy: user?.name || 'Admin',
              openingFloat,
              movements: [],
            };
            setShift(nextShift);
            toast(isRtl ? 'تم فتح الوردية بنجاح' : 'Shift opened');
          }}
          onAddMovement={(type, amount, note) => {
            if (!shift) return;
            setShift({
              ...shift,
              movements: [
                {
                  id: String(Date.now()),
                  type,
                  amount,
                  note,
                  at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                },
                ...shift.movements,
              ],
            });
            toast(isRtl ? 'تم تسجيل حركة الصندوق' : 'Drawer movement recorded');
          }}
          onCloseShift={(countedCash, expectedCash) => {
            if (!shift) return;
            archiveClosedShift({
              ...shift,
              closedAt: new Date().toISOString(),
              countedCash,
              expectedCash,
              difference: countedCash - expectedCash,
            });
            setShift(null);
            setShiftModalOpen(false);
            toast(isRtl ? 'تم إقفال الوردية وحفظ التقرير' : 'Shift closed');
          }}
          onClose={() => setShiftModalOpen(false)}
        />
      )}

      {/* Checkout & Targeted Discounts Options Modal */}
      {checkoutOpen && (
        <PosCheckoutModal
          pricing={{
            ...rawPricing,
            manualDiscountTotal: totalDiscountShown,
            totalDiscount: totalDiscountShown + rawPricing.pointsDiscount,
            total: effectiveTotal,
          }}
          payment={payment}
          onChangePayment={setPayment}
          member={member}
          settings={settings}
          discountProducts={discountProducts}
          discountSessions={discountSessions}
          discountServices={discountServices}
          redeemPoints={redeemPoints}
          paidAmount={paidAmount}
          onChangeDiscountProducts={setDiscountProducts}
          onChangeDiscountSessions={setDiscountSessions}
          onChangeDiscountServices={setDiscountServices}
          onChangeRedeemPoints={setRedeemPoints}
          onChangePaidAmount={setPaidAmount}
          submitting={submitting}
          onConfirm={(shouldPrint) => handleCheckout(shouldPrint)}
          onClose={() => setCheckoutOpen(false)}
        />
      )}

      {/* Z-Report Modal */}
      {zOpen && (
        <ZReportModal
          date={zDate}
          onChangeDate={setZDate}
          summary={zSummary}
          invoices={zInvoices}
          shift={shift}
          gymName={settings.gym_name}
          onClose={() => setZOpen(false)}
        />
      )}

      {/* Save Template Modal */}
      {saveTplOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSaveTplOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="cb-float w-full max-w-sm rounded-2xl p-5"
          >
            <h3 className="text-base font-bold text-[var(--cb-text)]">
              {isRtl ? 'حفظ السلة كقالب' : 'Save Cart Template'}
            </h3>
            <p className="mt-1 text-xs cb-muted tabular-nums">
              {rawPricing.itemCount} {isRtl ? 'عناصر' : 'items'} · {formatDzd(rawPricing.subtotal)}
            </p>
            <input
              autoFocus
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveTemplate();
              }}
              placeholder={isRtl ? 'مثال: باقة تنشيف (واي + كرياتين)' : 'e.g. Starter Gym Pack'}
              className="cb-input mt-4"
            />
            <input
              value={tplNote}
              onChange={(e) => setTplNote(e.target.value)}
              placeholder={isRtl ? 'ملاحظة (اختياري)' : 'Note (optional)'}
              className="cb-input mt-2.5"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={!tplName.trim()}
                onClick={handleSaveTemplate}
                className="cb-btn cb-btn-sport flex-1"
              >
                <Save className="h-4 w-4" />
                {isRtl ? 'حفظ القالب' : 'Save'}
              </button>
              <button type="button" onClick={() => setSaveTplOpen(false)} className="cb-btn">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Templates List Modal */}
      {tplOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setTplOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="cb-float flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--cb-line)] px-4 py-3">
              <h3 className="text-base font-bold text-[var(--cb-text)]">
                {isRtl ? 'قوالب الفواتير المحفوظة' : 'Saved Templates'}
              </h3>
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder={isRtl ? 'بحث في القوالب…' : 'Search…'}
                className="cb-input ms-auto h-9 w-44 text-xs"
              />
              <button type="button" onClick={() => setTplOpen(false)} className="rounded-lg p-1.5 cb-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="cb-scroll min-h-0 flex-1 overflow-y-auto p-4">
              {templates.length === 0 ? (
                <p className="py-10 text-center text-sm cb-muted">
                  {isRtl
                    ? 'لا توجد قوالب بعد — أضف عناصر للسلة ثم اضغط حفظ قالب'
                    : 'No templates saved yet'}
                </p>
              ) : (
                <ul className="space-y-2">
                  {templates
                    .filter((t) =>
                      `${t.name} ${t.note}`.toLowerCase().includes(tplSearch.toLowerCase())
                    )
                    .map((t) => {
                      const total = t.items.reduce((s, i) => s + i.unit_price * i.qty, 0);
                      return (
                        <li
                          key={t.id}
                          className="flex items-center gap-3 rounded-xl border border-[var(--cb-line)] px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[var(--cb-text)]">
                              {t.name}
                            </p>
                            <p className="text-xs cb-muted tabular-nums">
                              {t.items.reduce((s, i) => s + i.qty, 0)}{' '}
                              {isRtl ? 'عناصر' : 'items'} · {formatDzd(total)}
                              {t.note ? ` · ${t.note}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => applyTemplate(t)}
                            className="cb-btn cb-btn-sport cb-btn-sm"
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            {isRtl ? 'تحميل' : 'Load'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTemplates((prev) => prev.filter((x) => x.id !== t.id))}
                            className="rounded-lg p-2 cb-muted hover:bg-[var(--cb-down-soft)] hover:text-[var(--cb-down)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multiply Qty Modal (*) */}
      {multiplyTarget && (() => {
        const line =
          multiplyTarget.mode === 'line'
            ? cart.find((l) => l.key === multiplyTarget.key) || null
            : null;
        return (
          <MultiplyQtyModal
            itemName={line?.label || ''}
            initialQty={line ? line.qty : pendingQty || ''}
            isPending={!line}
            onConfirm={(qty) => {
              if (multiplyTarget.mode === 'line') {
                setLineQuantity(multiplyTarget.key, qty);
                flashRow(multiplyTarget.key);
              } else {
                setPendingQty(qty > 1 ? qty : null);
              }
              setMultiplyTarget(null);
              refocusBarcode();
            }}
            onClose={() => {
              setMultiplyTarget(null);
              refocusBarcode();
            }}
          />
        );
      })()}

      {/* Confirm Clear Cart Dialog (no window.confirm) */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="cb-float w-full max-w-xs rounded-2xl p-5"
          >
            <h3 className="text-base font-bold text-[var(--cb-text)]">
              {isRtl ? 'تفريغ سلة المبيعات' : 'Clear Cart'}
            </h3>
            <p className="mt-1.5 text-xs cb-muted">
              {isRtl
                ? 'هل تريد حذف جميع العناصر من السلة الحالية؟'
                : 'Remove all items from the current cart?'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmClearOpen(false)} className="cb-btn cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetCartState();
                  setConfirmClearOpen(false);
                  refocusBarcode();
                }}
                className="cb-btn cb-btn-sm border-[var(--cb-down)] bg-[var(--cb-down)] text-white"
              >
                {isRtl ? 'تفريغ السلة' : 'Clear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Modal (58mm / 85mm with Code128 barcode) */}
      {receiptModal && (
        <ReceiptModal
          invoiceId={receiptModal.id}
          invoiceNumber={receiptModal.number}
          initialWidthMm={85}
          onClose={() => {
            setReceiptModal(null);
            refocusBarcode();
          }}
        />
      )}
    </div>
  );
}
