'use client';

import { DashboardSkeleton } from '@/app/dashboard/_components/dashboard-skeleton';
import { FeaturePlanBadge } from '@/components/billing/FeaturePlanBadge';
import { useDashboardConfirm } from '@/components/dashboard/dashboard-confirm-provider';

import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Lock,
  Minus,
  Plus,
  Receipt,
  RefreshCcw,
  Search,
  ShoppingCart,
  Wallet,
  Trash2,
  Undo2,
  RotateCcw,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { useAnimeEnter } from '@/hooks/use-anime-enter';
import { useLanguage } from '@/context/LanguageContext';
import { useDashboardLocation } from '@/context/DashboardLocationContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  calculateItemRefundPreview,
  calculatePaymentSplit,
  calculatePosTotals,
} from '@/lib/pos/financial-rules';
import { findPosProductByScanCode } from '@/lib/pos/catalog';

type Product = {
  id: string;
  name: string;
  unit_price: number;
  sku: string | null;
  stock_quantity: number;
  reserved_stock_quantity?: number;
  available_stock?: number | null;
  track_stock?: boolean;
  parent_product_id?: string | null;
  variant_label?: string | null;
  barcode?: string | null;
};
type Service = { id: string; name: string; price: number; duration: number };
type Professional = { id: string; name: string };
type Client = {
  id: string;
  name_complete: string;
  num_phone: string | null;
};
type CartItem = {
  key: string;
  productId: string | null;
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  professionalId: string | null;
  maxStock?: number;
};
type PosItem = {
  id: string;
  product_id?: string | null;
  service_id?: string | null;
  professional_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
};
type SplitPaymentMethod = 'cash' | 'card' | 'transfer' | 'other';
type SplitPaymentLine = {
  id: string;
  method: SplitPaymentMethod;
  amount: string;
};
type TransactionPayment = {
  id: string;
  payment_method: SplitPaymentMethod;
  amount: number;
};
type TransactionRefundItem = {
  transaction_item_id: string;
  quantity: number;
  amount: number;
};
type TransactionRefundPayment = {
  payment_method: SplitPaymentMethod;
  amount: number;
};
type TransactionRefund = {
  id: string;
  refund_total: number;
  reason: string;
  created_at: string;
  pos_transaction_refund_items?: TransactionRefundItem[];
  pos_transaction_refund_payments?: TransactionRefundPayment[];
};
type Transaction = {
  id: string;
  location_id: string | null;
  status: string;
  payment_method: string;
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
  pos_transaction_items?: PosItem[];
  payments?: TransactionPayment[];
  pos_transaction_payments?: TransactionPayment[];
  pos_transaction_refunds?: TransactionRefund[];
};
type PartialRefundPaymentLine = {
  method: SplitPaymentMethod;
  amount: string;
  availableCents: number;
};
type Location = { id: string; name: string; slug: string };
type CashSession = {
  id: string;
  location_id: string | null;
  register_key: string;
  status: 'open' | 'closed';
  opening_float: number;
  opened_at: string;
  expected_cash?: number | null;
  cash_sales?: number | null;
  cash_in?: number | null;
  cash_out?: number | null;
  cash_refunds?: number | null;
  movement_count?: number | null;
  counted_cash?: number | null;
  variance?: number | null;
};
type CashMovement = {
  id: string;
  movement_type: string;
  amount: number;
  reason: string | null;
  pos_transaction_id?: string | null;
  created_at: string;
};
type CashSessionHistoryEntry = {
  id: string;
  location_id: string | null;
  register_key: string;
  status: 'closed';
  opening_float: number;
  opened_at: string;
  closed_at: string;
  expected_cash: number;
  counted_cash: number;
  variance: number;
  closing_note: string | null;
};

type CashSessionReconciliation = {
  session: {
    id: string;
    location_id: string | null;
    register_key: string;
    opening_float: number;
    opened_at: string;
    closed_at: string;
    expected_cash: number;
    counted_cash: number;
    variance: number;
    closing_note: string | null;
  };
  cash: {
    expected_cash: number;
    cash_sales: number;
    cash_in: number;
    cash_out: number;
    cash_refunds: number;
    movement_count: number;
  };
  sales: {
    total: number;
    allocationTotal: number;
    allocationVariance: number;
    cashTenderVariance: number;
    count: number;
    byMethod: Partial<Record<SplitPaymentMethod, number>>;
  };
  refunds: {
    total: number;
    count: number;
    itemRefundCount: number;
    reversalCount: number;
    byMethod: Partial<Record<SplitPaymentMethod, number>>;
    paymentAllocationVariance: number;
    cashTenderVariance: number;
  };
  movements: CashMovement[];
  movementsTruncated: boolean;
};

async function authHeaders(t: (key: string) => string) {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error(t('posPage.sessionExpired'));
  return { Authorization: `Bearer ${session.access_token}` };
}

const money = (value: number, locale: 'pt' | 'en' = 'pt') =>
  new Intl.NumberFormat(locale === 'pt' ? 'pt-PT' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);

const CASH_HISTORY_PAGE_SIZE = 20;

export default function POSPage() {
  const { t, locale } = useLanguage();
  const confirm = useDashboardConfirm();
  const { hasFeature, loading: billingLoading } = useFeatureAccess();
  const allowed = hasFeature('pos');
  const posPageEnterRef = useAnimeEnter<HTMLDivElement>(
    !billingLoading && allowed,
  );
  const searchParams = useSearchParams();
  const repeatedTransactionId = searchParams.get('repeat');
  const repeatedRef = useRef<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const { activeLocationId, canSwitch, setActiveLocation } =
    useDashboardLocation();
  const [locationId, setLocationId] = useState('');
  const [activeView, setActiveView] = useState<'sale' | 'cash' | 'history'>(
    'sale',
  );
  const [catalogReady, setCatalogReady] = useState(false);
  const [cashSession, setCashSession] = useState<CashSession | null>(null);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [cashSessionHistory, setCashSessionHistory] = useState<
    CashSessionHistoryEntry[]
  >([]);
  const [cashHistoryHasMore, setCashHistoryHasMore] = useState(false);
  const [expandedCashSessionId, setExpandedCashSessionId] = useState<
    string | null
  >(null);
  const [cashSessionAudit, setCashSessionAudit] =
    useState<CashSessionReconciliation | null>(null);
  const [cashSessionAuditLoadingId, setCashSessionAuditLoadingId] = useState<
    string | null
  >(null);
  const cashSessionAuditRequestRef = useRef<string | null>(null);
  const [cashHistoryLoadingMore, setCashHistoryLoadingMore] = useState(false);
  const [cashSessionLoading, setCashSessionLoading] = useState(false);
  const locationIdRef = useRef(locationId);
  const cashSessionRequestRef = useRef(0);
  const catalogRequestRef = useRef(0);
  const transactionRequestRef = useRef(0);
  const transactionsLocationRef = useRef<string | null>(null);
  const [cashActionLoading, setCashActionLoading] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [reversalReason, setReversalReason] = useState('');
  const [partialRefundTransaction, setPartialRefundTransaction] =
    useState<Transaction | null>(null);
  const [partialRefundQuantities, setPartialRefundQuantities] = useState<
    Record<string, string>
  >({});
  const [partialRefundPayments, setPartialRefundPayments] = useState<
    PartialRefundPaymentLine[]
  >([]);
  const [partialRefundReason, setPartialRefundReason] = useState('');
  const [partialRefundSubmitting, setPartialRefundSubmitting] = useState(false);
  const partialRefundIdempotencyRef = useRef<
    Map<string, { fingerprint: string; key: string }>
  >(new Map());
  const [cashMovementType, setCashMovementType] = useState<
    'cash_in' | 'cash_out'
  >('cash_in');
  const [cashMovementAmount, setCashMovementAmount] = useState('');
  const [cashMovementReason, setCashMovementReason] = useState('');
  const [recordingCashMovement, setRecordingCashMovement] = useState(false);
  const cashMovementIdempotencyRef = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const checkoutIdempotencyRef = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const reversalIdempotencyRef = useRef<
    Map<string, { fingerprint: string; key: string }>
  >(new Map());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [search, setSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<
    'all' | 'products' | 'services'
  >('all');
  const [clientSearch, setClientSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [splitPayments, setSplitPayments] = useState<SplitPaymentLine[]>([
    { id: 'split-cash', method: 'cash', amount: '' },
    { id: 'split-card', method: 'card', amount: '' },
  ]);
  const [discount, setDiscount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reversing, setReversing] = useState<string | null>(null);

  /** Resolves to false when the person keeps the sale in progress. */
  async function changeLocation(nextLocationId: string) {
    if (nextLocationId === locationId) return true;
    if (loading || cashActionLoading || cashHistoryLoadingMore || submitting)
      return false;

    if (cart.length > 0) {
      const confirmed = await confirm({
        title: locale === 'pt' ? 'Mudar de localização?' : 'Change location?',
        description:
          locale === 'pt'
            ? 'A venda em curso será limpa para evitar registar artigos na localização errada.'
            : 'The current sale will be cleared to prevent items being recorded at the wrong location.',
        confirmLabel: locale === 'pt' ? 'Mudar localização' : 'Switch location',
        destructive: true,
      });
      if (!confirmed) return false;
    }

    checkoutIdempotencyRef.current = null;
    cashSessionAuditRequestRef.current = null;
    cashSessionRequestRef.current += 1;
    catalogRequestRef.current += 1;
    transactionRequestRef.current += 1;
    transactionsLocationRef.current = null;
    setTransactions([]);
    setHistoryLoading(true);
    setCart([]);
    setDiscount(0);
    setClientId('');
    setClientSearch('');
    setExpandedCashSessionId(null);
    setCashSessionAudit(null);
    setCashSessionAuditLoadingId(null);
    setCashSession(null);
    setCashMovements([]);
    setCashSessionHistory([]);
    setCashHistoryHasMore(false);
    setLocationId(nextLocationId);
    return true;
  }

  async function loadData() {
    transactionRequestRef.current += 1;
    setLoading(true);
    try {
      const headers = await authHeaders(t);
      const locationQuery = locationId
        ? `?locationId=${encodeURIComponent(locationId)}`
        : '';
      const catalogResponse = await fetch(
        `/api/enterprise/pos/catalog${locationQuery}`,
        { headers, cache: 'no-store' },
      );
      const catalogJson = await catalogResponse.json();
      if (!catalogResponse.ok)
        throw new Error(catalogJson.error ?? t('posPage.loadCatalogError'));

      const availableLocations = (catalogJson.locations ?? []) as Location[];
      const resolvedLocationId =
        locationId &&
        availableLocations.some((location) => location.id === locationId)
          ? locationId
          : (catalogJson.selectedLocationId ?? availableLocations[0]?.id ?? '');
      const historyQuery = resolvedLocationId
        ? `?locationId=${encodeURIComponent(resolvedLocationId)}`
        : '';
      const response = await fetch(`/api/enterprise/pos${historyQuery}`, {
        headers,
        cache: 'no-store',
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? t('posPage.loadHistoryError'));

      setProducts(catalogJson.products ?? []);
      setServices(catalogJson.services ?? []);
      setProfessionals(catalogJson.professionals ?? []);
      setClients(catalogJson.clients ?? []);
      setLocations(availableLocations);
      setLocationId(resolvedLocationId);
      setCatalogReady(true);
      transactionRequestRef.current += 1;
      transactionsLocationRef.current = resolvedLocationId;
      setTransactions(json.transactions ?? []);
      setHistoryLoading(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('posPage.posGenericError'),
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadTransactionsForLocation(requestedLocationId: string) {
    const requestId = ++transactionRequestRef.current;
    setHistoryLoading(true);
    try {
      const headers = await authHeaders(t);
      const response = await fetch(
        `/api/enterprise/pos?locationId=${encodeURIComponent(requestedLocationId)}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok || !Array.isArray(json.transactions)) {
        throw new Error(json.error ?? t('posPage.loadHistoryError'));
      }
      if (transactionRequestRef.current !== requestId) return;
      transactionsLocationRef.current = requestedLocationId;
      setTransactions(json.transactions);
    } catch (error) {
      if (transactionRequestRef.current !== requestId) return;
      transactionsLocationRef.current = null;
      setTransactions([]);
      toast.error(
        error instanceof Error ? error.message : t('posPage.loadHistoryError'),
      );
    } finally {
      if (transactionRequestRef.current === requestId) setHistoryLoading(false);
    }
  }

  async function loadCatalogForLocation() {
    const requestId = ++catalogRequestRef.current;
    const requestedLocationId = locationId;
    try {
      const headers = await authHeaders(t);
      const query = requestedLocationId
        ? `?locationId=${encodeURIComponent(requestedLocationId)}`
        : '';
      const response = await fetch(`/api/enterprise/pos/catalog${query}`, {
        headers,
        cache: 'no-store',
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? t('posPage.loadCatalogError'));
      if (catalogRequestRef.current !== requestId) return;
      setProducts(json.products ?? []);
      setServices(json.services ?? []);
      setProfessionals(json.professionals ?? []);
      setClients(json.clients ?? []);
    } catch (error) {
      if (catalogRequestRef.current !== requestId) return;
      toast.error(
        error instanceof Error ? error.message : t('posPage.loadCatalogError'),
      );
    }
  }

  async function loadCashSession() {
    const requestId = ++cashSessionRequestRef.current;
    const requestedLocationId = locationId;
    setCashSessionLoading(true);
    try {
      const headers = await authHeaders(t);
      const query = requestedLocationId
        ? `?locationId=${encodeURIComponent(requestedLocationId)}`
        : '';
      const response = await fetch(
        `/api/enterprise/pos/cash-sessions${query}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Não foi possível carregar o caixa.');
      if (cashSessionRequestRef.current !== requestId) return;
      setCashSession(json.session ?? null);
      setCashMovements(json.movements ?? []);
      setCashSessionHistory(json.history ?? []);
      setCashHistoryHasMore(Boolean(json.historyHasMore));
    } catch (error) {
      if (cashSessionRequestRef.current !== requestId) return;
      toast.error(
        error instanceof Error ? error.message : 'Erro ao carregar o caixa.',
      );
    } finally {
      if (cashSessionRequestRef.current === requestId) {
        setCashSessionLoading(false);
      }
    }
  }

  async function loadMoreCashSessionHistory() {
    if (cashHistoryLoadingMore || !cashHistoryHasMore) return;

    const requestedLocationId = locationId;
    const historyOffset =
      Math.floor(cashSessionHistory.length / CASH_HISTORY_PAGE_SIZE) *
      CASH_HISTORY_PAGE_SIZE;
    setCashHistoryLoadingMore(true);
    try {
      const headers = await authHeaders(t);
      const params = new URLSearchParams({
        historyOffset: String(historyOffset),
      });
      if (requestedLocationId) params.set('locationId', requestedLocationId);

      const response = await fetch(
        `/api/enterprise/pos/cash-sessions?${params.toString()}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok) {
        throw new Error(
          json.error ?? 'Não foi possível carregar o histórico de caixa.',
        );
      }
      if (locationIdRef.current !== requestedLocationId) return;

      const nextRows = (json.history ?? []) as CashSessionHistoryEntry[];
      setCashSessionHistory((current) => {
        const existingIds = new Set(current.map((session) => session.id));
        return [
          ...current,
          ...nextRows.filter((session) => !existingIds.has(session.id)),
        ];
      });
      setCashHistoryHasMore(Boolean(json.historyHasMore));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Erro ao carregar o histórico de caixa.',
      );
    } finally {
      setCashHistoryLoadingMore(false);
    }
  }

  async function toggleCashSessionAudit(sessionId: string) {
    if (expandedCashSessionId === sessionId) {
      cashSessionAuditRequestRef.current = null;
      setExpandedCashSessionId(null);
      setCashSessionAudit(null);
      setCashSessionAuditLoadingId(null);
      return;
    }

    const requestedLocationId = locationId;
    cashSessionAuditRequestRef.current = sessionId;
    setExpandedCashSessionId(sessionId);
    setCashSessionAudit(null);
    setCashSessionAuditLoadingId(sessionId);

    try {
      const headers = await authHeaders(t);
      const params = new URLSearchParams({ historySessionId: sessionId });
      if (requestedLocationId) params.set('locationId', requestedLocationId);

      const response = await fetch(
        `/api/enterprise/pos/cash-sessions?${params.toString()}`,
        { headers, cache: 'no-store' },
      );
      const json = await response.json();
      if (!response.ok) {
        throw new Error(
          json.error ?? 'Não foi possível carregar a reconciliação do caixa.',
        );
      }
      if (
        cashSessionAuditRequestRef.current !== sessionId ||
        locationIdRef.current !== requestedLocationId
      ) {
        return;
      }

      const audit = json.audit as CashSessionReconciliation | undefined;
      if (!audit || audit.session?.id !== sessionId) {
        throw new Error('A reconciliação desta sessão não está disponível.');
      }
      setCashSessionAudit(audit);
    } catch (error) {
      if (cashSessionAuditRequestRef.current === sessionId) {
        setExpandedCashSessionId(null);
        toast.error(
          error instanceof Error
            ? error.message
            : 'Erro ao carregar a reconciliação do caixa.',
        );
      }
    } finally {
      if (cashSessionAuditRequestRef.current === sessionId) {
        setCashSessionAuditLoadingId(null);
      }
    }
  }

  async function openCashSession() {
    if (cashActionLoading) return;
    const float = Number(openingFloat);
    if (!Number.isFinite(float) || float < 0) {
      toast.error(
        locale === 'pt'
          ? 'Indica um fundo inicial válido.'
          : 'Enter a valid opening float.',
      );
      return;
    }
    setCashActionLoading(true);
    try {
      const response = await fetch('/api/enterprise/pos/cash-sessions', {
        method: 'POST',
        headers: {
          ...(await authHeaders(t)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'open',
          locationId: locationId || null,
          registerKey: 'main',
          openingFloat: float,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Não foi possível abrir o caixa.');
      setCashSession(json.session);
      setCountedCash('');
      setClosingNote('');
      toast.success(
        locale === 'pt' ? 'Caixa aberto com sucesso.' : 'Cash session opened.',
      );
      await loadCashSession();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao abrir o caixa.',
      );
      await loadCashSession();
    } finally {
      setCashActionLoading(false);
    }
  }

  async function recordCashMovement() {
    if (!cashSession || recordingCashMovement) return;
    const amount = Number(cashMovementAmount);
    const reason = cashMovementReason.trim();
    if (
      cashMovementAmount.trim() === '' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      reason.length < 1 ||
      reason.length > 300
    ) {
      toast.error(
        locale === 'pt'
          ? 'Indica um valor positivo e o motivo do movimento.'
          : 'Enter a positive amount and a reason.',
      );
      return;
    }

    setRecordingCashMovement(true);
    const fingerprint = JSON.stringify({
      cashSessionId: cashSession.id,
      movementType: cashMovementType,
      amount,
      reason,
    });
    if (cashMovementIdempotencyRef.current?.fingerprint !== fingerprint) {
      cashMovementIdempotencyRef.current = {
        fingerprint,
        key: crypto.randomUUID(),
      };
    }
    const idempotencyKey = cashMovementIdempotencyRef.current.key;
    try {
      const response = await fetch('/api/enterprise/pos/cash-sessions', {
        method: 'POST',
        headers: {
          ...(await authHeaders(t)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'movement',
          cashSessionId: cashSession.id,
          movementType: cashMovementType,
          amount,
          reason,
          idempotencyKey,
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Não foi possível registar o movimento.');
      cashMovementIdempotencyRef.current = null;
      setCashMovementAmount('');
      setCashMovementReason('');
      toast.success(
        locale === 'pt' ? 'Movimento registado.' : 'Cash movement recorded.',
      );
      await loadCashSession();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao registar movimento.',
      );
    } finally {
      setRecordingCashMovement(false);
    }
  }

  async function closeCashSession() {
    if (!cashSession || cashActionLoading) return;
    const counted = Number(countedCash);
    if (countedCash.trim() === '' || !Number.isFinite(counted) || counted < 0) {
      toast.error(
        locale === 'pt'
          ? 'Indica o valor contado na gaveta.'
          : 'Enter the counted drawer amount.',
      );
      return;
    }

    setCashActionLoading(true);
    try {
      const response = await fetch('/api/enterprise/pos/cash-sessions', {
        method: 'POST',
        headers: {
          ...(await authHeaders(t)),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'close',
          cashSessionId: cashSession.id,
          countedCash: counted,
          closingNote: closingNote.trim() || null,
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? 'Não foi possível fechar o caixa.');
      const closed = json.session as CashSession;
      const variance = Number(closed.variance ?? 0);
      toast.success(
        locale === 'pt'
          ? `Caixa fechado. Esperado: ${money(Number(closed.expected_cash ?? 0), locale)} · Diferença: ${money(variance, locale)}`
          : `Cash session closed. Expected: ${money(Number(closed.expected_cash ?? 0), locale)} · Variance: ${money(variance, locale)}`,
      );
      setCashSession(null);
      setCashMovements([]);
      setCountedCash('');
      setClosingNote('');
      await loadCashSession();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao fechar o caixa.',
      );
    } finally {
      setCashActionLoading(false);
    }
  }

  useEffect(() => {
    if (!billingLoading && allowed) void loadData();
  }, [billingLoading, allowed]);

  useEffect(() => {
    locationIdRef.current = locationId;
  }, [locationId]);

  // The register always works in one barbershop: follow the sidebar, and put
  // the sidebar back when the person decides to finish the current sale.
  const locationSwitchBusy =
    loading || cashActionLoading || cashHistoryLoadingMore || submitting;
  useEffect(() => {
    if (!catalogReady || locationSwitchBusy || !activeLocationId) return;
    if (activeLocationId === locationId) return;
    if (!locations.some((location) => location.id === activeLocationId)) return;
    const previousLocationId = locationId;
    void changeLocation(activeLocationId).then((changed) => {
      if (!changed) setActiveLocation(previousLocationId);
    });
  }, [activeLocationId, catalogReady, locationSwitchBusy]);

  useEffect(() => {
    if (!billingLoading && allowed && catalogReady) {
      void loadCashSession();
    }
  }, [billingLoading, allowed, catalogReady, locationId]);

  useEffect(() => {
    if (!billingLoading && allowed && catalogReady) {
      void loadCatalogForLocation();
    }
  }, [billingLoading, allowed, catalogReady, locationId]);

  useEffect(() => {
    if (
      !billingLoading &&
      allowed &&
      catalogReady &&
      locationId &&
      transactionsLocationRef.current !== locationId
    ) {
      void loadTransactionsForLocation(locationId);
    }
  }, [billingLoading, allowed, catalogReady, locationId]);

  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        const query = search.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(query) ||
          (p.sku ?? '').toLowerCase().includes(query)
        );
      }),
    [products, search],
  );
  const filteredServices = useMemo(
    () =>
      services.filter((s) =>
        s.name.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [services, search],
  );
  const visibleProducts = useMemo(
    () => (catalogFilter === 'services' ? [] : filteredProducts),
    [catalogFilter, filteredProducts],
  );
  const visibleServices = useMemo(
    () => (catalogFilter === 'products' ? [] : filteredServices),
    [catalogFilter, filteredServices],
  );
  const filteredClients = useMemo(() => {
    const query = clientSearch.trim().toLowerCase();
    return clients.filter((client) => {
      if (client.id === clientId) return true;
      if (!query) return true;
      return `${client.name_complete} ${client.num_phone ?? ''}`
        .toLowerCase()
        .includes(query);
    });
  }, [clients, clientId, clientSearch]);
  const visibleTransactions = useMemo(
    () =>
      transactions.filter(
        (transaction) => transaction.location_id === (locationId || null),
      ),
    [transactions, locationId],
  );
  const {
    subtotal,
    discount: appliedDiscount,
    total,
  } = useMemo(() => calculatePosTotals(cart, discount), [cart, discount]);
  const splitTenderState = useMemo(() => {
    const totalCents = Math.round((total + Number.EPSILON) * 100);
    const parsed = splitPayments.map((line) => ({
      method: line.method,
      amount: Number(line.amount),
    }));
    const cents = parsed.map(({ amount }) =>
      Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) : 0,
    );
    const allocatedCents = cents.reduce((sum, amount) => sum + amount, 0);
    const differenceCents = totalCents - allocatedCents;
    const methods = parsed.map((line) => line.method);
    const duplicateMethods = new Set(methods).size !== methods.length;
    const invalidAmounts = parsed.some(({ amount }, index) => {
      const amountCents = cents[index];
      return (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(amountCents) ||
        Math.abs(amount * 100 - amountCents) > 0.000001
      );
    });

    let message: string | null = null;
    if (totalCents <= 0) {
      message =
        locale === 'pt'
          ? 'Os pagamentos divididos exigem uma venda com total superior a 0 €.'
          : 'Split payments require a sale total greater than €0.';
    } else if (parsed.length < 2 || parsed.length > 4) {
      message =
        locale === 'pt'
          ? 'Adiciona entre dois e quatro métodos de pagamento.'
          : 'Add between two and four payment methods.';
    } else if (duplicateMethods) {
      message =
        locale === 'pt'
          ? 'Cada método de pagamento só pode ser utilizado uma vez.'
          : 'Each payment method can only be used once.';
    } else if (invalidAmounts) {
      message =
        locale === 'pt'
          ? 'Cada parcela tem de ter um valor positivo, com no máximo duas casas decimais.'
          : 'Each payment must be positive and have no more than two decimal places.';
    } else if (differenceCents > 0) {
      message =
        locale === 'pt'
          ? `Falta distribuir ${money(differenceCents / 100, locale)}.`
          : `${money(differenceCents / 100, locale)} remains to be allocated.`;
    } else if (differenceCents < 0) {
      message =
        locale === 'pt'
          ? `O valor distribuído excede o total em ${money(Math.abs(differenceCents) / 100, locale)}.`
          : `Allocated payments exceed the total by ${money(Math.abs(differenceCents) / 100, locale)}.`;
    }

    try {
      if (message) throw new Error(message);
      const result = calculatePaymentSplit(total, parsed);
      return {
        valid: true,
        allocations: result.allocations.map(({ method, amount }) => ({
          method,
          amount,
        })),
        cashAmountCents: result.cashAmountCents,
        message: null,
      };
    } catch (error) {
      return {
        valid: false,
        allocations: [],
        cashAmountCents: 0,
        message:
          message ??
          (error instanceof Error
            ? error.message
            : locale === 'pt'
              ? 'Verifica os pagamentos divididos.'
              : 'Check the split payments.'),
      };
    }
  }, [locale, splitPayments, total]);

  const partialRefundPreview = useMemo(() => {
    if (!partialRefundTransaction) {
      return { lines: [], refundTotalCents: 0, error: null as string | null };
    }
    const refundHistory =
      partialRefundTransaction.pos_transaction_refunds ?? [];
    const saleItems = partialRefundTransaction.pos_transaction_items ?? [];
    try {
      const preview = calculateItemRefundPreview(
        Number(partialRefundTransaction.subtotal),
        Number(partialRefundTransaction.discount),
        saleItems.map((item) => {
          const priorReturns = refundHistory
            .flatMap((refund) => refund.pos_transaction_refund_items ?? [])
            .filter((returned) => returned.transaction_item_id === item.id);
          return {
            id: item.id,
            quantity: Number(item.quantity),
            total: Number(item.total),
            returnedQuantity: priorReturns.reduce(
              (sum, returned) => sum + Number(returned.quantity),
              0,
            ),
            returnedAmount: priorReturns.reduce(
              (sum, returned) => sum + Number(returned.amount),
              0,
            ),
            returnQuantity:
              Number(partialRefundQuantities[item.id] ?? '0') || 0,
          };
        }),
      );
      return { ...preview, error: null as string | null };
    } catch (error) {
      return {
        lines: [],
        refundTotalCents: 0,
        error:
          error instanceof Error
            ? error.message
            : locale === 'pt'
              ? 'Não foi possível calcular a devolução.'
              : 'Unable to calculate the return.',
      };
    }
  }, [locale, partialRefundQuantities, partialRefundTransaction]);

  const partialRefundPaymentState = useMemo(() => {
    const transaction = partialRefundTransaction;
    if (!transaction) {
      return {
        valid: false,
        allocatedCents: 0,
        message: null as string | null,
      };
    }
    const originalPayments =
      transaction.payments ??
      transaction.pos_transaction_payments ??
      (transaction.payment_method === 'split'
        ? []
        : [
            {
              id: transaction.id,
              payment_method: transaction.payment_method as SplitPaymentMethod,
              amount: Number(transaction.total),
            },
          ]);
    const previousRefundPayments = (
      transaction.pos_transaction_refunds ?? []
    ).flatMap((refund) => refund.pos_transaction_refund_payments ?? []);
    const availableByMethod = new Map<SplitPaymentMethod, number>();
    for (const payment of originalPayments) {
      const alreadyRefunded = previousRefundPayments
        .filter((refund) => refund.payment_method === payment.payment_method)
        .reduce(
          (sum, refund) => sum + Math.round(Number(refund.amount) * 100),
          0,
        );
      availableByMethod.set(
        payment.payment_method,
        Math.max(0, Math.round(Number(payment.amount) * 100) - alreadyRefunded),
      );
    }

    let allocatedCents = 0;
    let invalidAmount = false;
    let exceedsOriginalMethod = false;
    for (const line of partialRefundPayments) {
      const amount = Number(line.amount);
      const amountCents = Number.isFinite(amount)
        ? Math.round((amount + Number.EPSILON) * 100)
        : 0;
      if (
        line.amount.trim() !== '' &&
        (!Number.isFinite(amount) ||
          amount <= 0 ||
          Math.abs(amount * 100 - amountCents) > 0.000001)
      ) {
        invalidAmount = true;
      }
      if (amountCents > line.availableCents) exceedsOriginalMethod = true;
      allocatedCents += amountCents;
    }

    const difference = partialRefundPreview.refundTotalCents - allocatedCents;
    let message: string | null = null;
    if (partialRefundPreview.error) {
      message = partialRefundPreview.error;
    } else if (
      !partialRefundPreview.lines.some((line) => line.returnQuantity > 0)
    ) {
      message =
        locale === 'pt'
          ? 'Seleciona pelo menos uma quantidade para devolver.'
          : 'Select at least one quantity to return.';
    } else if (invalidAmount) {
      message =
        locale === 'pt'
          ? 'Os valores de reembolso devem ser positivos e ter duas casas decimais.'
          : 'Refund values must be positive and have two decimal places.';
    } else if (exceedsOriginalMethod) {
      message =
        locale === 'pt'
          ? 'O reembolso excede o valor originalmente pago por um dos métodos.'
          : 'The refund exceeds the original amount paid by one method.';
    } else if (difference > 0) {
      message =
        locale === 'pt'
          ? `Falta distribuir ${money(difference / 100, locale)} do reembolso.`
          : `${money(difference / 100, locale)} of the refund remains unallocated.`;
    } else if (difference < 0) {
      message =
        locale === 'pt'
          ? `A distribuição excede o reembolso em ${money(Math.abs(difference) / 100, locale)}.`
          : `The allocation exceeds the refund by ${money(Math.abs(difference) / 100, locale)}.`;
    }

    return {
      valid:
        !message && allocatedCents === partialRefundPreview.refundTotalCents,
      allocatedCents,
      message,
    };
  }, [
    locale,
    partialRefundPayments,
    partialRefundPreview,
    partialRefundTransaction,
  ]);

  function openPartialRefund(transaction: Transaction) {
    if (!cashSession || cashSession.location_id !== transaction.location_id) {
      toast.error(
        locale === 'pt'
          ? 'Abre uma sessão de caixa na localização desta venda.'
          : 'Open a cash session for this sale location.',
      );
      return;
    }
    const originalPayments =
      transaction.payments ??
      transaction.pos_transaction_payments ??
      (transaction.payment_method === 'split'
        ? []
        : [
            {
              id: transaction.id,
              payment_method: transaction.payment_method as SplitPaymentMethod,
              amount: Number(transaction.total),
            },
          ]);
    const alreadyRefunded = (transaction.pos_transaction_refunds ?? []).flatMap(
      (refund) => refund.pos_transaction_refund_payments ?? [],
    );
    const methods = originalPayments
      .map((payment) => {
        const used = alreadyRefunded
          .filter((refund) => refund.payment_method === payment.payment_method)
          .reduce(
            (sum, refund) => sum + Math.round(Number(refund.amount) * 100),
            0,
          );
        return {
          method: payment.payment_method,
          amount: '',
          availableCents: Math.max(
            0,
            Math.round(Number(payment.amount) * 100) - used,
          ),
        };
      })
      .filter((payment) => payment.availableCents > 0);
    setPartialRefundTransaction(transaction);
    setPartialRefundQuantities({});
    setPartialRefundPayments(methods);
    setPartialRefundReason('');
  }

  function addSplitPayment() {
    const methods: SplitPaymentMethod[] = ['cash', 'card', 'transfer', 'other'];
    const used = new Set(splitPayments.map((line) => line.method));
    const nextMethod = methods.find((method) => !used.has(method));
    if (!nextMethod || splitPayments.length >= 4) return;
    setSplitPayments((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        method: nextMethod,
        amount: '',
      },
    ]);
  }

  function paymentMethodLabel(method: string) {
    if (method === 'cash') return t('posPage.cash');
    if (method === 'card') return t('posPage.card');
    if (method === 'transfer') return t('posPage.transfer');
    if (method === 'split') return locale === 'pt' ? 'Dividido' : 'Split';
    return t('posPage.other');
  }

  function transactionPaymentLabel(transaction: Transaction) {
    if (transaction.payment_method !== 'split') {
      return paymentMethodLabel(transaction.payment_method);
    }
    const allocations = (
      transaction.payments ??
      transaction.pos_transaction_payments ??
      []
    ).map(
      (payment) =>
        `${paymentMethodLabel(payment.payment_method)} ${money(payment.amount, locale)}`,
    );
    return allocations.length
      ? allocations.join(' + ')
      : locale === 'pt'
        ? 'Pagamento dividido'
        : 'Split payment';
  }

  function addProduct(product: Product) {
    const tracksStock = product.track_stock !== false;
    const stock = tracksStock
      ? Number(
          product.available_stock ??
            Number(product.stock_quantity) -
              Number(product.reserved_stock_quantity ?? 0),
        )
      : Number.POSITIVE_INFINITY;
    if (tracksStock && stock <= 0)
      return toast.error('Produto sem stock disponível.');
    setCart((current) => {
      const existing = current.find(
        (item) => item.productId === product.id && item.professionalId === null,
      );
      if (existing) {
        if (tracksStock && existing.quantity >= stock) {
          toast.error(t('posPage.stockInsufficient'));
          return current;
        }
        return current.map((item) =>
          item.key === existing.key
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...current,
        {
          key: `product-${product.id}-${crypto.randomUUID()}`,
          productId: product.id,
          serviceId: null,
          description: product.name,
          quantity: 1,
          unitPrice: Number(product.unit_price),
          professionalId: null,
          ...(tracksStock ? { maxStock: stock } : {}),
        },
      ];
    });
  }

  function addService(service: Service) {
    setCart((current) => {
      const existing = current.find(
        (item) => item.serviceId === service.id && item.professionalId === null,
      );
      if (existing)
        return current.map((item) =>
          item.key === existing.key
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      return [
        ...current,
        {
          key: `service-${service.id}-${crypto.randomUUID()}`,
          productId: null,
          serviceId: service.id,
          description: service.name,
          quantity: 1,
          unitPrice: Number(service.price),
          professionalId: null,
        },
      ];
    });
  }

  useEffect(() => {
    if (!repeatedTransactionId || repeatedRef.current === repeatedTransactionId)
      return;
    const transaction = transactions.find(
      (item) =>
        item.id === repeatedTransactionId && item.status === 'completed',
    );
    if (!transaction) return;
    if (!products.length && !services.length) return;

    const missing: string[] = [];
    const nextCart: CartItem[] = [];
    for (const item of transaction.pos_transaction_items ?? []) {
      const product = item.product_id
        ? products.find((candidate) => candidate.id === item.product_id)
        : null;
      const service = item.service_id
        ? services.find((candidate) => candidate.id === item.service_id)
        : null;
      if (product) {
        const tracksStock = product.track_stock !== false;
        const stock = tracksStock
          ? Number(
              product.available_stock ??
                Number(product.stock_quantity) -
                  Number(product.reserved_stock_quantity ?? 0),
            )
          : Number.POSITIVE_INFINITY;
        if (tracksStock && stock <= 0) {
          missing.push(`${product.name} (sem stock)`);
          continue;
        }
        nextCart.push({
          key: `product-${product.id}-${crypto.randomUUID()}`,
          productId: product.id,
          serviceId: null,
          description: product.name,
          quantity: Math.min(Number(item.quantity) || 1, stock),
          unitPrice: Number(product.unit_price),
          professionalId: item.professional_id ?? null,
          ...(tracksStock ? { maxStock: stock } : {}),
        });
        continue;
      }
      if (service) {
        nextCart.push({
          key: `service-${service.id}-${crypto.randomUUID()}`,
          productId: null,
          serviceId: service.id,
          description: service.name,
          quantity: Math.max(1, Number(item.quantity) || 1),
          unitPrice: Number(service.price),
          professionalId: item.professional_id ?? null,
        });
        continue;
      }
      missing.push(item.description);
    }

    repeatedRef.current = repeatedTransactionId;
    if (!nextCart.length) {
      toast.error(t('posPage.repeatSaleError'));
      return;
    }
    setCart(nextCart);
    setDiscount(0);
    setPaymentMethod('cash');
    setClientId('');
    toast.success(
      missing.length
        ? t('posPage.repeatedSale', { count: missing.length })
        : t('posPage.repeatSaleComplete'),
    );
  }, [products, repeatedTransactionId, services, transactions, t]);

  function changeCartProfessional(key: string, professionalId: string) {
    setCart((current) =>
      current.map((item) =>
        item.key === key
          ? { ...item, professionalId: professionalId || null }
          : item,
      ),
    );
    checkoutIdempotencyRef.current = null;
  }

  function changeQuantity(key: string, delta: number) {
    setCart((current) =>
      current.flatMap((item) => {
        if (item.key !== key) return [item];
        const next = item.quantity + delta;
        if (next <= 0) return [];
        if (item.maxStock !== undefined && next > item.maxStock) {
          toast.error('Stock insuficiente.');
          return [item];
        }
        return [{ ...item, quantity: next }];
      }),
    );
  }

  async function checkout() {
    if (!cart.length || submitting) return;
    if (paymentMethod === 'split' && !splitTenderState.valid) {
      toast.error(splitTenderState.message ?? t('posPage.checkoutError'));
      return;
    }
    if (!cashSession) {
      toast.error(
        locale === 'pt'
          ? 'Abre uma sessão de caixa antes de registar uma venda.'
          : 'Open a cash session before recording a sale.',
      );
      return;
    }
    setSubmitting(true);
    const checkoutFingerprint = JSON.stringify({
      paymentMethod,
      paymentAllocations:
        paymentMethod === 'split' ? splitTenderState.allocations : null,
      discount: appliedDiscount,
      clientId: clientId || null,
      locationId: locationId || null,
      cashSessionId: cashSession.id,
      items: cart.map(({ key: _key, maxStock: _maxStock, ...item }) => item),
    });
    if (checkoutIdempotencyRef.current?.fingerprint !== checkoutFingerprint) {
      checkoutIdempotencyRef.current = {
        fingerprint: checkoutFingerprint,
        key: crypto.randomUUID(),
      };
    }
    const idempotencyKey = checkoutIdempotencyRef.current.key;
    try {
      const response = await fetch('/api/enterprise/pos', {
        method: 'POST',
        headers: {
          ...(await authHeaders(t)),
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          paymentMethod,
          ...(paymentMethod === 'split'
            ? { paymentAllocations: splitTenderState.allocations }
            : {}),
          discount: appliedDiscount,
          clientId: clientId || null,
          locationId: locationId || null,
          cashSessionId: cashSession.id,
          idempotencyKey,
          items: cart.map(
            ({ key: _key, maxStock: _maxStock, ...item }) => item,
          ),
        }),
      });
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? t('posPage.checkoutError'));
      checkoutIdempotencyRef.current = null;
      toast.success(
        t('posPage.saleCompleted', {
          total: money(json.transaction.total, locale),
        }),
      );
      setCart([]);
      setDiscount(0);
      setSplitPayments([
        { id: 'split-cash', method: 'cash', amount: '' },
        { id: 'split-card', method: 'card', amount: '' },
      ]);
      setClientId('');
      setClientSearch('');
      await Promise.all([loadData(), loadCashSession()]);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('posPage.checkoutGenericError'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPartialRefund() {
    const transaction = partialRefundTransaction;
    if (!transaction || partialRefundSubmitting) return;

    const reason = partialRefundReason.trim();
    if (reason.length < 3 || reason.length > 300) {
      toast.error(
        locale === 'pt'
          ? 'Indica o motivo da devolução (3 a 300 caracteres).'
          : 'Enter a return reason (3 to 300 characters).',
      );
      return;
    }
    if (!cashSession || cashSession.location_id !== transaction.location_id) {
      toast.error(
        locale === 'pt'
          ? 'Abre uma sessão de caixa na localização desta venda.'
          : 'Open a cash session for this sale location.',
      );
      return;
    }
    if (!partialRefundPaymentState.valid || partialRefundPreview.error) {
      toast.error(
        partialRefundPaymentState.message ??
          (locale === 'pt'
            ? 'Verifica as quantidades e os valores.'
            : 'Check quantities and amounts.'),
      );
      return;
    }

    const items = partialRefundPreview.lines
      .filter((line) => line.returnQuantity > 0)
      .map((line) => ({
        transactionItemId: line.id,
        quantity: line.returnQuantity,
      }));
    const payments = partialRefundPayments
      .filter((line) => Number(line.amount) > 0)
      .map((line) => ({
        method: line.method,
        amount: Number(line.amount),
      }));

    if (!items.length) {
      toast.error(
        locale === 'pt'
          ? 'Seleciona pelo menos um artigo para devolver.'
          : 'Select at least one item to return.',
      );
      return;
    }

    setPartialRefundSubmitting(true);
    const fingerprint = JSON.stringify({
      transactionId: transaction.id,
      cashSessionId: cashSession.id,
      reason,
      items,
      payments,
    });
    let attempt = partialRefundIdempotencyRef.current.get(transaction.id);
    if (!attempt || attempt.fingerprint !== fingerprint) {
      attempt = { fingerprint, key: crypto.randomUUID() };
      partialRefundIdempotencyRef.current.set(transaction.id, attempt);
    }

    try {
      const response = await fetch(
        `/api/enterprise/pos/${transaction.id}/refunds`,
        {
          method: 'POST',
          headers: {
            ...(await authHeaders(t)),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            cashSessionId: cashSession.id,
            idempotencyKey: attempt.key,
            reason,
            items,
            payments,
          }),
        },
      );
      const json = await response.json();
      if (!response.ok) {
        const error = new Error(
          json.error ??
            (locale === 'pt'
              ? 'Não foi possível registar a devolução.'
              : 'Unable to record the return.'),
        );
        (error as Error & { code?: string }).code = json.code;
        throw error;
      }

      partialRefundIdempotencyRef.current.delete(transaction.id);
      setPartialRefundTransaction(null);
      setPartialRefundQuantities({});
      setPartialRefundPayments([]);
      setPartialRefundReason('');
      toast.success(
        locale === 'pt'
          ? `Devolução registada: ${money(Number(json.refund?.amount) || 0, locale)}.`
          : `Return recorded: ${money(Number(json.refund?.amount) || 0, locale)}.`,
      );
      await Promise.all([loadData(), loadCashSession()]);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : locale === 'pt'
            ? 'Não foi possível registar a devolução.'
            : 'Unable to record the return.',
      );
      await Promise.all([loadData(), loadCashSession()]);
    } finally {
      setPartialRefundSubmitting(false);
    }
  }

  async function reverseTransaction(
    transaction: Transaction,
    mode: 'refund' | 'void',
  ) {
    const reason = reversalReason.trim();
    if (reason.length < 3 || reason.length > 300) {
      toast.error(
        locale === 'pt'
          ? 'Indica o motivo da reversão (3 a 300 caracteres).'
          : 'Enter a reversal reason (3 to 300 characters).',
      );
      return;
    }
    if (!cashSession) {
      toast.error(
        locale === 'pt'
          ? 'Abre uma sessão de caixa na localização desta venda antes de a reverter.'
          : 'Open a cash session for this sale location before reversing it.',
      );
      return;
    }
    const label =
      mode === 'refund'
        ? t('posPage.refund').toLowerCase()
        : t('posPage.voidAction').toLowerCase();
    const confirmed = await confirm({
      title:
        mode === 'refund'
          ? t('posPage.confirmRefund')
          : t('posPage.confirmVoid'),
      description: t('posPage.confirmActionDescription', {
        action: label,
        total: money(transaction.total, locale),
      }),
      confirmLabel:
        mode === 'refund' ? t('posPage.refund') : t('posPage.voidTransaction'),
      destructive: true,
    });
    if (!confirmed) return;
    setReversing(transaction.id);
    const fingerprint = JSON.stringify({
      mode,
      cashSessionId: cashSession.id,
      reason,
    });
    let reversalAttempt = reversalIdempotencyRef.current.get(transaction.id);
    if (!reversalAttempt || reversalAttempt.fingerprint !== fingerprint) {
      reversalAttempt = { fingerprint, key: crypto.randomUUID() };
      reversalIdempotencyRef.current.set(transaction.id, reversalAttempt);
    }
    const idempotencyKey = reversalAttempt.key;
    try {
      const response = await fetch(
        `/api/enterprise/pos/${transaction.id}/reversal`,
        {
          method: 'POST',
          headers: {
            ...(await authHeaders(t)),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            mode,
            cashSessionId: cashSession.id,
            idempotencyKey,
            reason,
          }),
        },
      );
      const json = await response.json();
      if (!response.ok)
        throw new Error(json.error ?? t('posPage.reverseError'));
      reversalIdempotencyRef.current.delete(transaction.id);
      setReversalReason('');
      setTransactions((current) =>
        current.map((item) =>
          item.id === transaction.id
            ? { ...item, status: json.transaction.status }
            : item,
        ),
      );
      toast.success(
        mode === 'refund' ? t('posPage.refunded') : t('posPage.voided'),
      );
      await Promise.all([loadData(), loadCashSession()]);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('posPage.reverseGenericError'),
      );
      await Promise.all([loadData(), loadCashSession()]);
    } finally {
      setReversing(null);
    }
  }

  function renderTransactionRefundAudit(transaction: Transaction) {
    const saleItems = new Map<string, PosItem>(
      (transaction.pos_transaction_items ?? []).map(
        (item) => [item.id, item] as const,
      ),
    );
    const refunds = [...(transaction.pos_transaction_refunds ?? [])].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    const methodLabels: Record<SplitPaymentMethod, string> = {
      cash: locale === 'pt' ? 'Dinheiro' : 'Cash',
      card: locale === 'pt' ? 'Cartão' : 'Card',
      transfer: locale === 'pt' ? 'Transferência' : 'Transfer',
      other: locale === 'pt' ? 'Outro' : 'Other',
    };

    return (
      <div className="mt-3 space-y-3">
        {refunds.map((refund) => (
          <article
            key={refund.id}
            className="rounded-lg border border-white/10 bg-black/10 p-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {new Date(refund.created_at).toLocaleString(
                    locale === 'pt' ? 'pt-PT' : 'en-IE',
                  )}
                </p>
                <p className="mt-1 break-words text-sm font-medium">
                  {refund.reason}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums">
                {money(Number(refund.refund_total), locale)}
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">
                  {locale === 'pt' ? 'Artigos devolvidos' : 'Returned items'}
                </p>
                {(refund.pos_transaction_refund_items ?? []).length > 0 ? (
                  <ul className="mt-2 space-y-2 text-xs">
                    {(refund.pos_transaction_refund_items ?? []).map((item) => {
                      const saleItem = saleItems.get(item.transaction_item_id);
                      return (
                        <li
                          key={item.transaction_item_id}
                          className="flex items-start justify-between gap-2"
                        >
                          <span className="min-w-0 break-words">
                            {saleItem?.description ??
                              (locale === 'pt'
                                ? 'Artigo da venda'
                                : 'Sale item')}
                            {' × '}
                            {Number(item.quantity).toLocaleString(
                              locale === 'pt' ? 'pt-PT' : 'en-IE',
                            )}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {money(Number(item.amount), locale)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {locale === 'pt'
                      ? 'Sem linhas de artigos.'
                      : 'No item lines.'}
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">
                  {locale === 'pt'
                    ? 'Devolução por método'
                    : 'Refund by method'}
                </p>
                {(refund.pos_transaction_refund_payments ?? []).length > 0 ? (
                  <ul className="mt-2 space-y-2 text-xs">
                    {(refund.pos_transaction_refund_payments ?? []).map(
                      (payment) => (
                        <li
                          key={payment.payment_method}
                          className="flex items-center justify-between gap-2"
                        >
                          <span>{methodLabels[payment.payment_method]}</span>
                          <span className="font-medium tabular-nums">
                            {money(Number(payment.amount), locale)}
                          </span>
                        </li>
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {locale === 'pt'
                      ? 'Sem movimento financeiro (devolução de valor zero).'
                      : 'No payment movement (zero-value return).'}
                  </p>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    );
  }

  function exportCashSessionAudit(audit: CashSessionReconciliation) {
    const methods: SplitPaymentMethod[] = ['cash', 'card', 'transfer', 'other'];
    const methodLabels: Record<SplitPaymentMethod, string> = {
      cash: locale === 'pt' ? 'Dinheiro' : 'Cash',
      card: locale === 'pt' ? 'Cartão' : 'Card',
      transfer: locale === 'pt' ? 'Transferência' : 'Transfer',
      other: locale === 'pt' ? 'Outro' : 'Other',
    };
    const movementLabels: Record<string, string> = {
      opening_float: locale === 'pt' ? 'Fundo inicial' : 'Opening float',
      cash_sale: locale === 'pt' ? 'Venda em dinheiro' : 'Cash sale',
      cash_in: locale === 'pt' ? 'Entrada de dinheiro' : 'Cash in',
      cash_out: locale === 'pt' ? 'Saída de dinheiro' : 'Cash out',
      cash_refund: locale === 'pt' ? 'Devolução em dinheiro' : 'Cash refund',
    };

    const textCell = (value: unknown) => {
      const raw = String(value ?? '');
      const protectedValue = /^[\s]*[=+\-@\t\r\n]/.test(raw) ? `'${raw}` : raw;
      return `"${protectedValue.replace(/"/g, '""')}"`;
    };
    const numberCell = (value: unknown) => {
      const numeric = Number(value);
      return Number.isFinite(numeric)
        ? numeric.toFixed(2).replace('.', ',')
        : '0,00';
    };
    const row = (...cells: Array<{ value: unknown; numeric?: boolean }>) =>
      cells
        .map((cell) =>
          cell.numeric ? numberCell(cell.value) : textCell(cell.value),
        )
        .join(';');

    const lines = [
      'sep=;',
      row({
        value:
          locale === 'pt' ? 'RECONCILIAÇÃO DE CAIXA' : 'CASH RECONCILIATION',
      }),
      row(
        { value: locale === 'pt' ? 'Localização (ID)' : 'Location (ID)' },
        { value: audit.session.location_id ?? '—' },
      ),
      row(
        { value: locale === 'pt' ? 'Registo' : 'Register' },
        { value: audit.session.register_key },
      ),
      row(
        { value: locale === 'pt' ? 'Sessão' : 'Session' },
        { value: audit.session.id },
      ),
      row(
        { value: locale === 'pt' ? 'Abertura' : 'Opened' },
        { value: audit.session.opened_at },
      ),
      row(
        { value: locale === 'pt' ? 'Fecho' : 'Closed' },
        { value: audit.session.closed_at },
      ),
      '',
      row({ value: locale === 'pt' ? 'CAIXA' : 'CASH DRAWER' }),
      row(
        { value: locale === 'pt' ? 'Fundo inicial' : 'Opening float' },
        { value: audit.session.opening_float, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Vendas em dinheiro' : 'Cash sales' },
        { value: audit.cash.cash_sales, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Entradas' : 'Cash in' },
        { value: audit.cash.cash_in, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Saídas' : 'Cash out' },
        { value: audit.cash.cash_out, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Devoluções em dinheiro' : 'Cash refunds' },
        { value: audit.cash.cash_refunds, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Numerário esperado' : 'Expected cash' },
        { value: audit.cash.expected_cash, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Numerário contado' : 'Counted cash' },
        { value: audit.session.counted_cash, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Diferença' : 'Variance' },
        { value: audit.session.variance, numeric: true },
      ),
      '',
      row({ value: locale === 'pt' ? 'VENDAS POR MÉTODO' : 'SALES BY TENDER' }),
      row(
        { value: locale === 'pt' ? 'Método' : 'Method' },
        { value: locale === 'pt' ? 'Vendas' : 'Sales' },
        { value: locale === 'pt' ? 'Devolvido' : 'Refunded' },
        { value: locale === 'pt' ? 'Líquido' : 'Net' },
      ),
      ...methods.map((method) => {
        const sold = Number(audit.sales.byMethod[method] ?? 0);
        const refunded = Number(audit.refunds.byMethod[method] ?? 0);
        return row(
          { value: methodLabels[method] },
          { value: sold, numeric: true },
          { value: refunded, numeric: true },
          { value: sold - refunded, numeric: true },
        );
      }),
      row(
        { value: locale === 'pt' ? 'Total de vendas' : 'Gross sales' },
        { value: audit.sales.total, numeric: true },
      ),
      row(
        {
          value:
            locale === 'pt'
              ? 'Diferença de alocação das vendas'
              : 'Sales allocation variance',
        },
        { value: audit.sales.allocationVariance, numeric: true },
      ),
      row(
        {
          value:
            locale === 'pt'
              ? 'Diferença de dinheiro das vendas'
              : 'Sales cash variance',
        },
        { value: audit.sales.cashTenderVariance, numeric: true },
      ),
      '',
      row({
        value: locale === 'pt' ? 'DEVOLUÇÕES E ANULAÇÕES' : 'REFUNDS AND VOIDS',
      }),
      row(
        { value: locale === 'pt' ? 'Total devolvido' : 'Total refunded' },
        { value: audit.refunds.total, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Devoluções de artigos' : 'Item refunds' },
        { value: audit.refunds.itemRefundCount, numeric: true },
      ),
      row(
        { value: locale === 'pt' ? 'Anulações/reversões' : 'Voids/reversals' },
        { value: audit.refunds.reversalCount, numeric: true },
      ),
      row(
        {
          value:
            locale === 'pt'
              ? 'Diferença de alocação das devoluções'
              : 'Refund allocation variance',
        },
        { value: audit.refunds.paymentAllocationVariance, numeric: true },
      ),
      row(
        {
          value:
            locale === 'pt'
              ? 'Diferença de dinheiro das devoluções'
              : 'Refund cash variance',
        },
        { value: audit.refunds.cashTenderVariance, numeric: true },
      ),
      '',
      row({
        value: locale === 'pt' ? 'MOVIMENTOS DA GAVETA' : 'DRAWER MOVEMENTS',
      }),
      row(
        { value: locale === 'pt' ? 'Data' : 'Date' },
        { value: locale === 'pt' ? 'Tipo' : 'Type' },
        { value: locale === 'pt' ? 'Motivo' : 'Reason' },
        { value: 'Transaction ID' },
        { value: locale === 'pt' ? 'Valor (€)' : 'Amount (€)' },
      ),
      ...audit.movements.map((movement) =>
        row(
          { value: movement.created_at },
          {
            value:
              movementLabels[movement.movement_type] ?? movement.movement_type,
          },
          { value: movement.reason ?? '' },
          { value: movement.pos_transaction_id ?? '' },
          { value: movement.amount, numeric: true },
        ),
      ),
    ];

    if (audit.movementsTruncated) {
      lines.push(
        '',
        row({
          value:
            locale === 'pt'
              ? 'Aviso: os totais incluem a sessão completa; o ficheiro contém apenas os 100 movimentos mais recentes.'
              : 'Note: totals cover the full session; this file contains only the latest 100 movements.',
        }),
      );
    }

    const csv = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const datePart = new Date(audit.session.closed_at)
      .toISOString()
      .replace(/[:.]/g, '-');
    anchor.href = objectUrl;
    anchor.download = `silentra-pos-reconciliation-${datePart}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function renderCashSessionAudit(sessionId: string) {
    const audit =
      cashSessionAudit?.session.id === sessionId ? cashSessionAudit : null;

    if (cashSessionAuditLoadingId === sessionId) {
      return (
        <div
          id={`cash-session-audit-${sessionId}`}
          className="silentra-tile mt-4 text-sm text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          {locale === 'pt'
            ? 'A carregar reconciliação…'
            : 'Loading reconciliation…'}
        </div>
      );
    }
    if (!audit) return null;

    const methods: SplitPaymentMethod[] = ['cash', 'card', 'transfer', 'other'];
    const methodLabels: Record<SplitPaymentMethod, string> = {
      cash: locale === 'pt' ? 'Dinheiro' : 'Cash',
      card: locale === 'pt' ? 'Cartão' : 'Card',
      transfer: locale === 'pt' ? 'Transferência' : 'Transfer',
      other: locale === 'pt' ? 'Outro' : 'Other',
    };

    return (
      <section
        id={`cash-session-audit-${sessionId}`}
        className="silentra-tile mt-4 space-y-4"
        aria-label={
          locale === 'pt'
            ? 'Reconciliação da sessão de caixa'
            : 'Cash session reconciliation'
        }
      >
        <div className="flex flex-wrap justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => exportCashSessionAudit(audit)}
          >
            <Download className="mr-2 h-4 w-4" />
            {locale === 'pt' ? 'Exportar CSV' : 'Export CSV'}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-[#191919] p-3">
            <p className="text-xs text-muted-foreground">
              {locale === 'pt' ? 'Vendas brutas' : 'Gross sales'}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {money(Number(audit.sales.total), locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {audit.sales.count} {locale === 'pt' ? 'vendas' : 'sales'}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#191919] p-3">
            <p className="text-xs text-muted-foreground">
              {locale === 'pt' ? 'Devoluções e anulações' : 'Refunds and voids'}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {money(Number(audit.refunds.total), locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {audit.refunds.itemRefundCount}{' '}
              {locale === 'pt' ? 'devoluções de artigos' : 'item refunds'} ·{' '}
              {audit.refunds.reversalCount}{' '}
              {locale === 'pt' ? 'reversões' : 'reversals'}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#191919] p-3">
            <p className="text-xs text-muted-foreground">
              {locale === 'pt' ? 'Vendas líquidas' : 'Net sales'}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {money(
                Number(audit.sales.total) - Number(audit.refunds.total),
                locale,
              )}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {locale === 'pt' ? 'Após devoluções' : 'After refunds'}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold">
              {locale === 'pt'
                ? 'Reconciliação por método'
                : 'Tender reconciliation'}
            </h4>
            <div className="mt-3 space-y-3">
              {methods.map((method) => {
                const sold = Number(audit.sales.byMethod[method] ?? 0);
                const refunded = Number(audit.refunds.byMethod[method] ?? 0);
                return (
                  <div
                    key={method}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 text-xs sm:text-sm"
                  >
                    <span className="font-medium">{methodLabels[method]}</span>
                    <span className="text-right tabular-nums">
                      <span className="block text-xs text-muted-foreground">
                        {locale === 'pt' ? 'Vendas' : 'Sales'}
                      </span>
                      {money(sold, locale)}
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block text-xs text-muted-foreground">
                        {locale === 'pt' ? 'Devolvido' : 'Refunded'}
                      </span>
                      {money(refunded, locale)}
                    </span>
                    <span className="text-right font-semibold tabular-nums">
                      <span className="block text-xs font-normal text-muted-foreground">
                        {locale === 'pt' ? 'Líquido' : 'Net'}
                      </span>
                      {money(sold - refunded, locale)}
                    </span>
                  </div>
                );
              })}
            </div>
            {Math.abs(Number(audit.sales.allocationVariance)) >= 0.01 ? (
              <p
                role="status"
                className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"
              >
                {locale === 'pt'
                  ? `As alocações de pagamento apresentam uma diferença de ${money(Number(audit.sales.allocationVariance), locale)} face ao total das vendas.`
                  : `Payment allocations differ from gross sales by ${money(Number(audit.sales.allocationVariance), locale)}.`}
              </p>
            ) : null}
            {Math.abs(Number(audit.sales.cashTenderVariance)) >= 0.01 ? (
              <p
                role="status"
                className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"
              >
                {locale === 'pt'
                  ? `As vendas pagas em dinheiro diferem do livro de caixa em ${money(Number(audit.sales.cashTenderVariance), locale)}.`
                  : `Cash tender sales differ from the drawer ledger by ${money(Number(audit.sales.cashTenderVariance), locale)}.`}
              </p>
            ) : null}
            {Math.abs(Number(audit.refunds.paymentAllocationVariance)) >=
            0.01 ? (
              <p
                role="status"
                className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"
              >
                {locale === 'pt'
                  ? `As alocações das devoluções diferem do total devolvido em ${money(Number(audit.refunds.paymentAllocationVariance), locale)}.`
                  : `Refund payment allocations differ from the refund total by ${money(Number(audit.refunds.paymentAllocationVariance), locale)}.`}
              </p>
            ) : null}
            {Math.abs(Number(audit.refunds.cashTenderVariance)) >= 0.01 ? (
              <p
                role="status"
                className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"
              >
                {locale === 'pt'
                  ? `As devoluções em dinheiro diferem do livro de caixa em ${money(Number(audit.refunds.cashTenderVariance), locale)}.`
                  : `Cash tender refunds differ from the drawer ledger by ${money(Number(audit.refunds.cashTenderVariance), locale)}.`}
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <h4 className="text-sm font-semibold">
              {locale === 'pt'
                ? 'Reconciliação da gaveta'
                : 'Cash drawer reconciliation'}
            </h4>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Fundo inicial' : 'Opening float'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.session.opening_float), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Numerário esperado' : 'Expected cash'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.cash.expected_cash), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Numerário contado' : 'Counted cash'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.session.counted_cash), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Diferença de caixa' : 'Cash variance'}
                </p>
                <p className="mt-1 font-semibold tabular-nums">
                  {Number(audit.session.variance) > 0 ? '+' : ''}
                  {money(Number(audit.session.variance), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Entradas' : 'Cash in'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.cash.cash_in), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Saídas' : 'Cash out'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.cash.cash_out), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Vendas em dinheiro' : 'Cash sales'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.cash.cash_sales), locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Devoluções em dinheiro' : 'Cash refunds'}
                </p>
                <p className="mt-1 font-medium tabular-nums">
                  {money(Number(audit.cash.cash_refunds), locale)}
                </p>
              </div>
            </div>
            {audit.session.closing_note ? (
              <p className="mt-3 border-t border-white/10 pt-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {locale === 'pt' ? 'Nota de fecho: ' : 'Closing note: '}
                </span>
                {audit.session.closing_note}
              </p>
            ) : null}
          </div>
        </div>

        <div className="border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">
              {locale === 'pt' ? 'Movimentos da gaveta' : 'Drawer movements'}
            </h4>
            <span className="text-xs tabular-nums text-muted-foreground">
              {Number(audit.cash.movement_count)}{' '}
              {locale === 'pt' ? 'movimentos' : 'movements'}
            </span>
          </div>
          {audit.movements.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {locale === 'pt'
                ? 'Sem movimentos registados.'
                : 'No recorded movements.'}
            </p>
          ) : (
            <ol className="mt-3 divide-y divide-white/10">
              {audit.movements.map((movement) => {
                const outgoing = ['cash_out', 'cash_refund'].includes(
                  movement.movement_type,
                );
                const label =
                  movement.movement_type === 'opening_float'
                    ? locale === 'pt'
                      ? 'Fundo inicial'
                      : 'Opening float'
                    : movement.movement_type === 'cash_sale'
                      ? locale === 'pt'
                        ? 'Venda em dinheiro'
                        : 'Cash sale'
                      : movement.movement_type === 'cash_in'
                        ? locale === 'pt'
                          ? 'Entrada de dinheiro'
                          : 'Cash in'
                        : movement.movement_type === 'cash_out'
                          ? locale === 'pt'
                            ? 'Saída de dinheiro'
                            : 'Cash out'
                          : locale === 'pt'
                            ? 'Devolução em dinheiro'
                            : 'Cash refund';
                return (
                  <li
                    key={movement.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{label}</p>
                      <p className="mt-1 break-words text-xs text-muted-foreground">
                        {movement.reason ||
                          (locale === 'pt'
                            ? 'Sem motivo indicado'
                            : 'No reason provided')}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {new Date(movement.created_at).toLocaleString(
                          locale === 'pt' ? 'pt-PT' : 'en-IE',
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {outgoing ? '−' : '+'}
                      {money(Number(movement.amount), locale)}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {audit.movementsTruncated ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {locale === 'pt'
                ? 'A mostrar os 100 movimentos mais recentes; os totais incluem a sessão completa.'
                : 'Showing the latest 100 movements; totals include the full session.'}
            </p>
          ) : null}
        </div>
      </section>
    );
  }

  if (billingLoading) return <DashboardSkeleton variant="pos" />;
  if (!allowed)
    return (
      <div className="">
        <div className="max-w-xl">
          <Card>
            <CardContent className="flex flex-col items-start gap-5 py-16 text-left">
              <Lock className="h-8 w-8 text-primary" />
              <h1 className="silentra-page-title">
                {t('posPage.enterpriseTitle')}
              </h1>
              <FeaturePlanBadge feature="pos" />
              <p className="text-muted-foreground">
                {t('posPage.enterpriseDescription')}
              </p>
              <Button asChild>
                <Link href="/dashboard/billing">{t('posPage.upgrade')}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );

  return (
    <div ref={posPageEnterRef} className="">
      <div className="space-y-8">
        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="silentra-page-title">{t('posPage.title')}</h1>
            <p className="mt-2 text-muted-foreground">
              {t('posPage.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {locations.length > 0 ? (
              <div className="min-w-[220px]">
                <label
                  htmlFor="pos-active-location"
                  className="mb-1 block text-xs text-muted-foreground"
                >
                  {locale === 'pt' ? 'Localização ativa' : 'Active location'}
                </label>
                <select
                  id="pos-active-location"
                  className="h-11 w-full rounded-md border border-white/10 bg-background px-3 text-sm"
                  value={locationId}
                  onChange={(event) => {
                    const nextLocationId = event.target.value;
                    void changeLocation(nextLocationId).then((changed) => {
                      if (changed && canSwitch)
                        setActiveLocation(nextLocationId);
                    });
                  }}
                  disabled={
                    loading ||
                    cashActionLoading ||
                    cashHistoryLoadingMore ||
                    submitting
                  }
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <Button
              variant="outline"
              onClick={() => void loadData()}
              disabled={loading}
            >
              <RefreshCcw className="mr-2 h-4 w-4" /> {t('posPage.refresh')}
            </Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard">
                <ArrowLeft className="mr-2 h-4 w-4" /> {t('posPage.dashboard')}
              </Link>
            </Button>
          </div>
        </header>

        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#191919] p-2 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label={
              locale === 'pt'
                ? 'Áreas do ponto de venda'
                : 'Point of sale sections'
            }
            className="grid grid-cols-3 gap-1"
          >
            <button
              type="button"
              aria-pressed={activeView === 'sale'}
              onClick={() => setActiveView('sale')}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                activeView === 'sale'
                  ? 'border-[#F5F5F5] bg-[#202020] text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-[#202020] hover:text-foreground'
              }`}
            >
              <ShoppingCart className="h-4 w-4" />
              <span>{locale === 'pt' ? 'Venda' : 'Sale'}</span>
            </button>
            <button
              type="button"
              aria-pressed={activeView === 'cash'}
              onClick={() => setActiveView('cash')}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                activeView === 'cash'
                  ? 'border-[#F5F5F5] bg-[#202020] text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-[#202020] hover:text-foreground'
              }`}
            >
              <Wallet className="h-4 w-4" />
              <span>{locale === 'pt' ? 'Caixa' : 'Cash'}</span>
            </button>
            <button
              type="button"
              aria-pressed={activeView === 'history'}
              onClick={() => setActiveView('history')}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                activeView === 'history'
                  ? 'border-[#F5F5F5] bg-[#202020] text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-[#202020] hover:text-foreground'
              }`}
            >
              <Receipt className="h-4 w-4" />
              <span>{locale === 'pt' ? 'Histórico' : 'History'}</span>
            </button>
          </div>
          <div
            role="status"
            aria-live="polite"
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm sm:justify-start ${
              cashSession
                ? 'bg-[#202020] text-emerald-300'
                : 'bg-amber-500/10 text-amber-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                cashSession ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {cashSessionLoading
              ? locale === 'pt'
                ? 'A verificar caixa…'
                : 'Checking register…'
              : cashSession
                ? locale === 'pt'
                  ? `Caixa aberto · ${money(Number(cashSession.expected_cash ?? cashSession.opening_float), locale)}`
                  : `Register open · ${money(Number(cashSession.expected_cash ?? cashSession.opening_float), locale)}`
                : locale === 'pt'
                  ? 'Caixa fechado · abre uma sessão para vender'
                  : 'Register closed · open a session to sell'}
          </div>
        </div>

        {activeView === 'cash' ? (
          <>
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2">
                    <Receipt className="h-5 w-5" />
                    {locale === 'pt' ? 'Caixa' : 'Cash register'}
                  </CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {locale === 'pt'
                      ? 'Abre uma sessão antes de registar vendas. O fecho reconcilia os movimentos em segurança.'
                      : 'Open a session before recording sales. Closing reconciles all drawer movements.'}
                  </p>
                </div>
              </CardHeader>
              <CardContent>
                {cashSessionLoading ? (
                  <p className="py-3 text-sm text-muted-foreground">
                    {locale === 'pt'
                      ? 'A carregar sessão de caixa…'
                      : 'Loading cash session…'}
                  </p>
                ) : cashSession ? (
                  <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-2 text-sm text-emerald-300">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          {locale === 'pt' ? 'Sessão aberta' : 'Session open'}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {new Date(cashSession.opened_at).toLocaleString(
                            locale === 'pt' ? 'pt-PT' : 'en-IE',
                          )}
                        </span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="silentra-tile">
                          <p className="text-xs text-muted-foreground">
                            {locale === 'pt'
                              ? 'Fundo inicial'
                              : 'Opening float'}
                          </p>
                          <p className="mt-1 text-lg font-semibold tabular-nums">
                            {money(Number(cashSession.opening_float), locale)}
                          </p>
                        </div>
                        <div className="rounded-md border border-[var(--border-subtle)] bg-[#202020] p-3">
                          <p className="text-xs text-muted-foreground">
                            {locale === 'pt'
                              ? 'Numerário esperado na gaveta'
                              : 'Expected cash in drawer'}
                          </p>
                          <p className="mt-1 text-lg font-semibold tabular-nums">
                            {money(
                              Number(
                                cashSession.expected_cash ??
                                  cashSession.opening_float,
                              ),
                              locale,
                            )}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {Number(
                          cashSession.movement_count ?? cashMovements.length,
                        )}{' '}
                        {locale === 'pt'
                          ? 'movimentos registados'
                          : 'recorded movements'}{' '}
                        · {cashMovements.length}{' '}
                        {locale === 'pt'
                          ? 'recentes apresentados'
                          : 'recently displayed'}
                      </p>
                      <div className="silentra-tile grid gap-3 sm:grid-cols-[140px_130px_1fr_auto] sm:items-end">
                        <div>
                          <label
                            htmlFor="pos-cash-movement-type"
                            className="text-xs text-muted-foreground"
                          >
                            {locale === 'pt' ? 'Movimento' : 'Movement'}
                          </label>
                          <select
                            id="pos-cash-movement-type"
                            className="mt-1 h-11 w-full rounded-md border border-white/10 bg-background px-3 text-sm"
                            value={cashMovementType}
                            onChange={(event) =>
                              setCashMovementType(
                                event.target.value as 'cash_in' | 'cash_out',
                              )
                            }
                          >
                            <option value="cash_in">
                              {locale === 'pt' ? 'Entrada' : 'Cash in'}
                            </option>
                            <option value="cash_out">
                              {locale === 'pt' ? 'Saída' : 'Cash out'}
                            </option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="pos-cash-movement-amount"
                            className="text-xs text-muted-foreground"
                          >
                            {locale === 'pt' ? 'Valor (€)' : 'Amount (€)'}
                          </label>
                          <Input
                            id="pos-cash-movement-amount"
                            className="mt-1"
                            type="number"
                            min="0"
                            step="0.01"
                            value={cashMovementAmount}
                            onChange={(event) =>
                              setCashMovementAmount(event.target.value)
                            }
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pos-cash-movement-reason"
                            className="text-xs text-muted-foreground"
                          >
                            {locale === 'pt'
                              ? 'Motivo obrigatório'
                              : 'Reason required'}
                          </label>
                          <Input
                            id="pos-cash-movement-reason"
                            className="mt-1"
                            maxLength={300}
                            value={cashMovementReason}
                            onChange={(event) =>
                              setCashMovementReason(event.target.value)
                            }
                            placeholder={
                              locale === 'pt'
                                ? 'Ex.: reforço de trocos…'
                                : 'e.g. change float top-up…'
                            }
                          />
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => void recordCashMovement()}
                          disabled={
                            recordingCashMovement ||
                            cashMovementAmount.trim() === '' ||
                            !cashMovementReason.trim()
                          }
                        >
                          {recordingCashMovement
                            ? locale === 'pt'
                              ? 'A registar…'
                              : 'Recording…'
                            : locale === 'pt'
                              ? 'Registar'
                              : 'Record'}
                        </Button>
                      </div>
                      {cashMovements.length > 0 ? (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {locale === 'pt'
                              ? 'Movimentos recentes'
                              : 'Recent movements'}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {cashMovements.slice(0, 6).map((movement) => (
                              <div
                                key={movement.id}
                                className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {movement.movement_type === 'opening_float'
                                      ? locale === 'pt'
                                        ? 'Fundo inicial'
                                        : 'Opening float'
                                      : movement.movement_type === 'cash_sale'
                                        ? locale === 'pt'
                                          ? 'Venda em numerário'
                                          : 'Cash sale'
                                        : movement.movement_type === 'cash_in'
                                          ? locale === 'pt'
                                            ? 'Entrada'
                                            : 'Cash in'
                                          : movement.movement_type ===
                                              'cash_out'
                                            ? locale === 'pt'
                                              ? 'Saída'
                                              : 'Cash out'
                                            : locale === 'pt'
                                              ? 'Reembolso'
                                              : 'Refund'}
                                  </p>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {movement.reason ||
                                      new Date(
                                        movement.created_at,
                                      ).toLocaleTimeString(
                                        locale === 'pt' ? 'pt-PT' : 'en-IE',
                                      )}
                                  </p>
                                </div>
                                <span className="shrink-0 font-semibold tabular-nums">
                                  {money(Number(movement.amount), locale)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      <div>
                        <label
                          htmlFor="pos-reversal-reason"
                          className="text-xs text-muted-foreground"
                        >
                          {locale === 'pt'
                            ? 'Motivo obrigatório para reembolso/anulação'
                            : 'Reason required for refund/void'}
                        </label>
                        <Input
                          id="pos-reversal-reason"
                          className="mt-1"
                          maxLength={300}
                          value={reversalReason}
                          onChange={(event) =>
                            setReversalReason(event.target.value)
                          }
                          placeholder={
                            locale === 'pt'
                              ? 'Ex.: cliente pediu devolução; venda duplicada…'
                              : 'e.g. customer requested refund; duplicate sale…'
                          }
                        />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
                        <div>
                          <label
                            htmlFor="pos-counted-cash"
                            className="text-xs text-muted-foreground"
                          >
                            {locale === 'pt'
                              ? 'Numerário contado (€)'
                              : 'Counted cash (€)'}
                          </label>
                          <Input
                            id="pos-counted-cash"
                            className="mt-1"
                            type="number"
                            min="0"
                            step="0.01"
                            value={countedCash}
                            onChange={(event) =>
                              setCountedCash(event.target.value)
                            }
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pos-closing-note"
                            className="text-xs text-muted-foreground"
                          >
                            {locale === 'pt'
                              ? 'Nota de fecho (obrigatória se houver diferença)'
                              : 'Closing note (required if there is a variance)'}
                          </label>
                          <Input
                            id="pos-closing-note"
                            className="mt-1"
                            maxLength={500}
                            value={closingNote}
                            onChange={(event) =>
                              setClosingNote(event.target.value)
                            }
                            placeholder={
                              locale === 'pt'
                                ? 'Explica a diferença, se existir…'
                                : 'Explain the variance, if any…'
                            }
                          />
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="destructive"
                      onClick={() => void closeCashSession()}
                      disabled={cashActionLoading || countedCash.trim() === ''}
                    >
                      {cashActionLoading
                        ? locale === 'pt'
                          ? 'A fechar…'
                          : 'Closing…'
                        : locale === 'pt'
                          ? 'Fechar caixa'
                          : 'Close register'}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="w-full sm:max-w-xs">
                      <label
                        htmlFor="pos-opening-float"
                        className="text-sm text-muted-foreground"
                      >
                        {locale === 'pt'
                          ? 'Fundo inicial (€)'
                          : 'Opening float (€)'}
                      </label>
                      <Input
                        id="pos-opening-float"
                        className="mt-1"
                        type="number"
                        min="0"
                        step="0.01"
                        value={openingFloat}
                        onChange={(event) =>
                          setOpeningFloat(event.target.value)
                        }
                        disabled={cashActionLoading}
                      />
                    </div>
                    <Button
                      onClick={() => void openCashSession()}
                      disabled={
                        cashActionLoading || cashSessionLoading || !catalogReady
                      }
                    >
                      {cashActionLoading
                        ? locale === 'pt'
                          ? 'A abrir…'
                          : 'Opening…'
                        : locale === 'pt'
                          ? 'Abrir caixa'
                          : 'Open register'}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Receipt className="h-5 w-5" />
                      {locale === 'pt'
                        ? 'Sessões anteriores'
                        : 'Previous sessions'}
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {locale === 'pt'
                        ? 'Fechos de caixa desta localização, com os valores registados no momento do fecho.'
                        : 'Cash register closeouts for this location, using the values saved at close.'}
                    </p>
                  </div>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {cashSessionHistory.length}
                    {cashHistoryHasMore ? '+' : ''}{' '}
                    {locale === 'pt' ? 'sessões' : 'sessions'}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {cashSessionLoading ? (
                  <p className="py-8 text-left text-sm text-muted-foreground">
                    {locale === 'pt'
                      ? 'A carregar histórico de caixa…'
                      : 'Loading cash session history…'}
                  </p>
                ) : cashSessionHistory.length === 0 ? (
                  <div
                    role="status"
                    className="silentra-empty text-sm text-muted-foreground"
                  >
                    {locale === 'pt'
                      ? 'Ainda não existem sessões de caixa fechadas nesta localização.'
                      : 'There are no closed cash sessions for this location yet.'}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 md:hidden">
                      {cashSessionHistory.map((session) => {
                        const variance = Number(session.variance);
                        return (
                          <article
                            key={session.id}
                            className="silentra-tile min-w-0"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold">
                                  {new Date(session.closed_at).toLocaleString(
                                    locale === 'pt' ? 'pt-PT' : 'en-IE',
                                  )}
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {locale === 'pt' ? 'Aberta' : 'Opened'}{' '}
                                  {new Date(session.opened_at).toLocaleString(
                                    locale === 'pt' ? 'pt-PT' : 'en-IE',
                                  )}
                                </p>
                              </div>
                              <span className="shrink-0 text-xs">
                                {locale === 'pt' ? 'Fechada' : 'Closed'}
                              </span>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                              <div>
                                <p className="text-xs text-muted-foreground">
                                  {locale === 'pt'
                                    ? 'Fundo inicial'
                                    : 'Opening float'}
                                </p>
                                <p className="mt-1 font-medium tabular-nums">
                                  {money(Number(session.opening_float), locale)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">
                                  {locale === 'pt'
                                    ? 'Numerário esperado'
                                    : 'Expected cash'}
                                </p>
                                <p className="mt-1 font-medium tabular-nums">
                                  {money(Number(session.expected_cash), locale)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">
                                  {locale === 'pt'
                                    ? 'Numerário contado'
                                    : 'Counted cash'}
                                </p>
                                <p className="mt-1 font-medium tabular-nums">
                                  {money(Number(session.counted_cash), locale)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">
                                  {locale === 'pt' ? 'Diferença' : 'Variance'}
                                </p>
                                <p
                                  className={`mt-1 font-semibold tabular-nums ${
                                    variance === 0
                                      ? 'text-emerald-300'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {variance > 0 ? '+' : ''}
                                  {money(variance, locale)}
                                </p>
                              </div>
                            </div>
                            {session.closing_note ? (
                              <p className="mt-3 break-words border-t border-white/10 pt-3 text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">
                                  {locale === 'pt'
                                    ? 'Nota de fecho: '
                                    : 'Closing note: '}
                                </span>
                                {session.closing_note}
                              </p>
                            ) : null}
                            <div className="mt-4 border-t border-white/10 pt-3">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-expanded={
                                  expandedCashSessionId === session.id
                                }
                                aria-controls={`cash-session-audit-${session.id}`}
                                onClick={() =>
                                  void toggleCashSessionAudit(session.id)
                                }
                              >
                                {expandedCashSessionId === session.id
                                  ? locale === 'pt'
                                    ? 'Ocultar reconciliação'
                                    : 'Hide reconciliation'
                                  : locale === 'pt'
                                    ? 'Ver reconciliação'
                                    : 'View reconciliation'}
                              </Button>
                              {expandedCashSessionId === session.id
                                ? renderCashSessionAudit(session.id)
                                : null}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-sm">
                        <thead className="border-b border-white/10 text-left text-xs text-muted-foreground">
                          <tr>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Fecho' : 'Closed'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt'
                                ? 'Fundo inicial'
                                : 'Opening float'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Esperado' : 'Expected'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Contado' : 'Counted'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Diferença' : 'Variance'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Nota' : 'Note'}
                            </th>
                            <th className="px-3 py-3 font-medium">
                              {locale === 'pt' ? 'Detalhes' : 'Details'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {cashSessionHistory.map((session) => {
                            const variance = Number(session.variance);
                            return (
                              <Fragment key={session.id}>
                                <tr>
                                  <td className="px-3 py-3">
                                    <p className="font-medium">
                                      {new Date(
                                        session.closed_at,
                                      ).toLocaleString(
                                        locale === 'pt' ? 'pt-PT' : 'en-IE',
                                      )}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      {locale === 'pt' ? 'Aberta' : 'Opened'}{' '}
                                      {new Date(
                                        session.opened_at,
                                      ).toLocaleString(
                                        locale === 'pt' ? 'pt-PT' : 'en-IE',
                                      )}
                                    </p>
                                  </td>
                                  <td className="px-3 py-3 tabular-nums">
                                    {money(
                                      Number(session.opening_float),
                                      locale,
                                    )}
                                  </td>
                                  <td className="px-3 py-3 tabular-nums">
                                    {money(
                                      Number(session.expected_cash),
                                      locale,
                                    )}
                                  </td>
                                  <td className="px-3 py-3 tabular-nums">
                                    {money(
                                      Number(session.counted_cash),
                                      locale,
                                    )}
                                  </td>
                                  <td
                                    className={`px-3 py-3 font-semibold tabular-nums ${
                                      variance === 0
                                        ? 'text-emerald-300'
                                        : 'text-amber-300'
                                    }`}
                                  >
                                    {variance > 0 ? '+' : ''}
                                    {money(variance, locale)}
                                  </td>
                                  <td className="max-w-[260px] px-3 py-3 text-muted-foreground">
                                    <span className="block truncate">
                                      {session.closing_note || '—'}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      aria-expanded={
                                        expandedCashSessionId === session.id
                                      }
                                      aria-controls={`cash-session-audit-${session.id}`}
                                      onClick={() =>
                                        void toggleCashSessionAudit(session.id)
                                      }
                                    >
                                      {expandedCashSessionId === session.id
                                        ? locale === 'pt'
                                          ? 'Ocultar'
                                          : 'Hide'
                                        : locale === 'pt'
                                          ? 'Detalhes'
                                          : 'Details'}
                                    </Button>
                                  </td>
                                </tr>
                                {expandedCashSessionId === session.id ? (
                                  <tr>
                                    <td colSpan={7} className="px-3 pb-4">
                                      {renderCashSessionAudit(session.id)}
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {cashHistoryHasMore ? (
                  <div className="mt-4 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void loadMoreCashSessionHistory()}
                      disabled={cashHistoryLoadingMore || cashSessionLoading}
                    >
                      {cashHistoryLoadingMore
                        ? locale === 'pt'
                          ? 'A carregar…'
                          : 'Loading…'
                        : locale === 'pt'
                          ? 'Carregar mais sessões'
                          : 'Load more sessions'}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </>
        ) : null}

        {activeView === 'sale' ? (
          <>
            {!cashSession && !cashSessionLoading ? (
              <Card className="border-amber-500/20 bg-amber-500/[0.035] shadow-none">
                <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 rounded-md bg-amber-500/10 p-2 text-amber-300">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium">
                        {locale === 'pt'
                          ? 'Abre o caixa para começar a vender'
                          : 'Open the register before selling'}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'pt'
                          ? 'É necessário iniciar uma sessão de caixa nesta localização antes de concluir uma venda.'
                          : 'A cash session must be opened for this location before a sale can be completed.'}
                      </p>
                    </div>
                  </div>
                  <Button type="button" onClick={() => setActiveView('cash')}>
                    {locale === 'pt' ? 'Abrir caixa' : 'Open register'}
                  </Button>
                </CardContent>
              </Card>
            ) : null}
            <div className="grid gap-6 xl:grid-cols-[1fr_390px]">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Search className="h-5 w-5" /> {t('posPage.catalog')}
                  </CardTitle>
                  <Input
                    id="pos-catalog-search"
                    aria-label={
                      locale === 'pt'
                        ? 'Pesquisar produtos e serviços'
                        : 'Search products and services'
                    }
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      const scannedProduct = findPosProductByScanCode(
                        products,
                        search,
                      );
                      if (!scannedProduct) return;
                      event.preventDefault();
                      addProduct(scannedProduct);
                      setSearch('');
                    }}
                    placeholder={t('posPage.searchPlaceholder')}
                  />
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label={
                      locale === 'pt' ? 'Tipo de artigo' : 'Item type'
                    }
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant={catalogFilter === 'all' ? 'default' : 'outline'}
                      aria-pressed={catalogFilter === 'all'}
                      onClick={() => setCatalogFilter('all')}
                    >
                      {locale === 'pt' ? 'Todos' : 'All'} (
                      {filteredProducts.length + filteredServices.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        catalogFilter === 'products' ? 'default' : 'outline'
                      }
                      aria-pressed={catalogFilter === 'products'}
                      onClick={() => setCatalogFilter('products')}
                    >
                      {locale === 'pt' ? 'Produtos' : 'Products'} (
                      {filteredProducts.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        catalogFilter === 'services' ? 'default' : 'outline'
                      }
                      aria-pressed={catalogFilter === 'services'}
                      onClick={() => setCatalogFilter('services')}
                    >
                      {locale === 'pt' ? 'Serviços' : 'Services'} (
                      {filteredServices.length})
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <p
                      role="status"
                      aria-live="polite"
                      className="py-10 text-left text-muted-foreground"
                    >
                      {t('posPage.loadingCatalog')}
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {visibleProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addProduct(p)}
                          className="rounded-md border border-white/10 p-4 text-left transition hover:bg-[#222222] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                          <p className="font-medium">{p.name}</p>
                          {p.sku ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              SKU {p.sku}
                            </p>
                          ) : null}
                          <p className="mt-1 text-sm text-muted-foreground">
                            {p.track_stock === false
                              ? locale === 'pt'
                                ? 'Sem controlo de stock'
                                : 'Stock not tracked'
                              : t('posPage.productAndStock', {
                                  count: Number(
                                    p.available_stock ??
                                      Number(p.stock_quantity) -
                                        Number(p.reserved_stock_quantity ?? 0),
                                  ),
                                })}
                          </p>
                          <p className="mt-2 font-semibold">
                            {money(p.unit_price, locale)}
                          </p>
                        </button>
                      ))}
                      {visibleServices.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => addService(s)}
                          className="rounded-md border border-white/10 p-4 text-left transition hover:bg-[#222222] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <p className="font-medium">{s.name}</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {t('posPage.serviceDuration', {
                              minutes: s.duration,
                            })}
                          </p>
                          <p className="mt-2 font-semibold">
                            {money(s.price, locale)}
                          </p>
                        </button>
                      ))}
                      {!visibleProducts.length && !visibleServices.length && (
                        <p
                          role="status"
                          aria-live="polite"
                          className="col-span-full py-10 text-left text-muted-foreground"
                        >
                          {t('posPage.noResults')}
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="h-fit xl:sticky xl:top-6">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShoppingCart className="h-5 w-5" /> {t('posPage.newSale')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {cart.length === 0 ? (
                    <p
                      role="status"
                      aria-live="polite"
                      className="py-6 text-center text-muted-foreground"
                    >
                      {t('posPage.emptyCart')}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {cart.map((item) => (
                        <div
                          key={item.key}
                          className="rounded-md border border-white/10 p-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-medium">{item.description}</p>
                              <p className="text-sm text-muted-foreground">
                                {money(item.unitPrice, locale)}{' '}
                                {t('posPage.each')}
                              </p>
                              <label className="mt-2 block text-xs text-muted-foreground">
                                {locale === 'pt'
                                  ? 'Profissional responsável'
                                  : 'Responsible professional'}
                                <select
                                  value={item.professionalId ?? ''}
                                  onChange={(event) =>
                                    changeCartProfessional(
                                      item.key,
                                      event.target.value,
                                    )
                                  }
                                  className="mt-1 h-11 w-full rounded-md border border-white/10 bg-background px-2 text-xs text-foreground"
                                >
                                  <option value="">
                                    {locale === 'pt'
                                      ? 'Sem profissional atribuído'
                                      : 'No professional assigned'}
                                  </option>
                                  {professionals.map((professional) => (
                                    <option
                                      key={professional.id}
                                      value={professional.id}
                                    >
                                      {professional.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((current) =>
                                  current.filter((x) => x.key !== item.key),
                                )
                              }
                              aria-label={t('posPage.removeItem', {
                                item: item.description,
                              })}
                              className="rounded-lg p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <Trash2 className="h-4 w-4 text-muted-foreground" />
                            </button>
                          </div>
                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() => changeQuantity(item.key, -1)}
                                aria-label={t('posPage.decreaseQuantity')}
                              >
                                <Minus className="h-4 w-4" />
                              </Button>
                              <span
                                className="w-6 text-center"
                                aria-label={t('posPage.quantity', {
                                  count: item.quantity,
                                })}
                              >
                                {item.quantity}
                              </span>
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() => changeQuantity(item.key, 1)}
                                aria-label={t('posPage.increaseQuantity')}
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                            </div>
                            <span className="font-semibold">
                              {money(item.quantity * item.unitPrice, locale)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-white/10 pt-4">
                    <label
                      className="text-sm text-muted-foreground"
                      htmlFor="pos-client"
                    >
                      {t('posPage.clientOptional')}
                    </label>
                    <Input
                      id="pos-client-search"
                      className="mt-1"
                      value={clientSearch}
                      onChange={(event) => setClientSearch(event.target.value)}
                      placeholder={
                        locale === 'pt'
                          ? 'Pesquisar por nome ou telefone…'
                          : 'Search by name or phone…'
                      }
                      aria-label={
                        locale === 'pt'
                          ? 'Pesquisar clientes por nome ou telefone'
                          : 'Search clients by name or phone'
                      }
                    />
                    <select
                      id="pos-client"
                      className="mt-2 h-11 w-full rounded-md border border-white/10 bg-background px-3"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                    >
                      <option value="">{t('posPage.walkInClient')}</option>
                      {filteredClients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name_complete}
                          {client.num_phone ? ` · ${client.num_phone}` : ''}
                        </option>
                      ))}
                      {filteredClients.length === 0 ? (
                        <option value="" disabled>
                          {locale === 'pt'
                            ? 'Nenhum cliente encontrado'
                            : 'No clients found'}
                        </option>
                      ) : null}
                    </select>
                    <label
                      className="mt-4 block text-sm text-muted-foreground"
                      htmlFor="pos-discount"
                    >
                      {t('posPage.discount')}
                    </label>
                    <Input
                      id="pos-discount"
                      className="mt-1"
                      type="number"
                      min="0"
                      step="0.01"
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                    />
                    <label
                      className="mt-4 block text-sm text-muted-foreground"
                      htmlFor="pos-payment"
                    >
                      {t('posPage.paymentMethod')}
                    </label>
                    <select
                      id="pos-payment"
                      className="mt-1 h-11 w-full rounded-md border border-white/10 bg-background px-3"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="cash">{t('posPage.cash')}</option>
                      <option value="card">{t('posPage.card')}</option>
                      <option value="transfer">{t('posPage.transfer')}</option>
                      <option value="other">{t('posPage.other')}</option>
                      <option value="split">
                        {locale === 'pt'
                          ? 'Pagamento dividido'
                          : 'Split payment'}
                      </option>
                    </select>
                    {paymentMethod === 'split' ? (
                      <div className="silentra-tile mt-3 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-medium">
                            {locale === 'pt'
                              ? 'Distribuição do pagamento'
                              : 'Payment allocation'}
                          </p>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {splitPayments.length}/4
                          </span>
                        </div>
                        {splitPayments.map((line, index) => (
                          <div
                            key={line.id}
                            className="grid grid-cols-[minmax(0,1fr)_minmax(96px,0.8fr)_auto] items-end gap-2"
                          >
                            <div className="min-w-0">
                              <label
                                className="mb-1 block text-xs text-muted-foreground"
                                htmlFor={`pos-split-method-${line.id}`}
                              >
                                {locale === 'pt'
                                  ? `Método ${index + 1}`
                                  : `Method ${index + 1}`}
                              </label>
                              <select
                                id={`pos-split-method-${line.id}`}
                                className="h-11 w-full min-w-0 rounded-md border border-white/10 bg-background px-2 text-sm"
                                value={line.method}
                                onChange={(event) =>
                                  setSplitPayments((current) =>
                                    current.map((item) =>
                                      item.id === line.id
                                        ? {
                                            ...item,
                                            method: event.target
                                              .value as SplitPaymentMethod,
                                          }
                                        : item,
                                    ),
                                  )
                                }
                              >
                                {(
                                  ['cash', 'card', 'transfer', 'other'] as const
                                ).map((method) => (
                                  <option
                                    key={method}
                                    value={method}
                                    disabled={splitPayments.some(
                                      (item) =>
                                        item.id !== line.id &&
                                        item.method === method,
                                    )}
                                  >
                                    {paymentMethodLabel(method)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="min-w-0">
                              <label
                                className="mb-1 block text-xs text-muted-foreground"
                                htmlFor={`pos-split-amount-${line.id}`}
                              >
                                {locale === 'pt' ? 'Valor (€)' : 'Amount (€)'}
                              </label>
                              <Input
                                id={`pos-split-amount-${line.id}`}
                                className="h-11 tabular-nums"
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                value={line.amount}
                                onChange={(event) =>
                                  setSplitPayments((current) =>
                                    current.map((item) =>
                                      item.id === line.id
                                        ? {
                                            ...item,
                                            amount: event.target.value,
                                          }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-11 w-11"
                              disabled={splitPayments.length <= 2}
                              aria-label={
                                locale === 'pt'
                                  ? `Remover método ${index + 1}`
                                  : `Remove method ${index + 1}`
                              }
                              onClick={() =>
                                setSplitPayments((current) =>
                                  current.filter((item) => item.id !== line.id),
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                        {splitPayments.length < 4 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={addSplitPayment}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            {locale === 'pt'
                              ? 'Adicionar método'
                              : 'Add payment method'}
                          </Button>
                        ) : null}
                        <div className="border-t border-white/10 pt-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">
                              {locale === 'pt'
                                ? 'Total da venda'
                                : 'Sale total'}
                            </span>
                            <span className="inline-block font-semibold tabular-nums">
                              {money(total, locale)}
                            </span>
                          </div>
                          <p
                            className={`mt-1 text-xs ${splitTenderState.valid ? 'text-emerald-500' : 'text-amber-500'}`}
                            aria-live="polite"
                          >
                            {splitTenderState.valid
                              ? locale === 'pt'
                                ? `Pagamento distribuído. Numerário: ${money(splitTenderState.cashAmountCents / 100, locale)}.`
                                : `Payment balanced. Cash portion: ${money(splitTenderState.cashAmountCents / 100, locale)}.`
                              : splitTenderState.message}
                          </p>
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-5 flex justify-between text-sm">
                      <span>{t('posPage.subtotal')}</span>
                      <span>{money(subtotal, locale)}</span>
                    </div>
                    <div className="mt-1 flex justify-between text-sm">
                      <span>{t('posPage.discount')}</span>
                      <span>-{money(appliedDiscount, locale)}</span>
                    </div>
                    <div className="mt-2 flex justify-between text-xl font-semibold">
                      <span>{t('posPage.total')}</span>
                      <span>{money(total, locale)}</span>
                    </div>
                    <Button
                      className="mt-5 w-full"
                      size="lg"
                      disabled={
                        !cart.length ||
                        submitting ||
                        !cashSession ||
                        cashSessionLoading
                      }
                      onClick={() => void checkout()}
                    >
                      {submitting
                        ? t('posPage.processing')
                        : t('posPage.completeSale')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}

        {activeView === 'history' ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-5 w-5" /> {t('posPage.history')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historyLoading ? (
                <p
                  className="py-10 text-left text-muted-foreground"
                  role="status"
                  aria-live="polite"
                >
                  {locale === 'pt'
                    ? 'A carregar histórico…'
                    : 'Loading transaction history…'}
                </p>
              ) : visibleTransactions.length === 0 ? (
                <p className="py-10 text-left text-muted-foreground">
                  {t('posPage.noTransactions')}
                </p>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
                    {visibleTransactions.map((transaction) => (
                      <article
                        key={transaction.id}
                        className="silentra-panel min-w-0"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              {new Date(transaction.created_at).toLocaleString(
                                locale === 'pt' ? 'pt-PT' : 'en-IE',
                              )}
                            </p>
                            <p className="mt-1 text-xl font-semibold tabular-nums">
                              {money(transaction.total, locale)}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs capitalize">
                            {transaction.status === 'completed'
                              ? t('posPage.transactionStatus.completed')
                              : transaction.status === 'refunded'
                                ? t('posPage.transactionStatus.refunded')
                                : transaction.status === 'void' ||
                                    transaction.status === 'voided'
                                  ? t('posPage.transactionStatus.voided')
                                  : transaction.status}
                          </span>
                        </div>
                        {(transaction.pos_transaction_refunds?.length ?? 0) >
                        0 ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {locale === 'pt' ? 'Devolvido' : 'Refunded'}:{' '}
                            {money(
                              (
                                transaction.pos_transaction_refunds ?? []
                              ).reduce(
                                (sum, refund) =>
                                  sum + Number(refund.refund_total),
                                0,
                              ),
                              locale,
                            )}{' '}
                            ·{' '}
                            {(transaction.pos_transaction_refunds ?? []).length}{' '}
                            {locale === 'pt' ? 'devoluções' : 'returns'}
                          </p>
                        ) : null}
                        {(transaction.pos_transaction_refunds?.length ?? 0) >
                        0 ? (
                          <details className="mt-2 rounded-lg border border-white/10 bg-[#191919] px-3 py-2">
                            <summary className="cursor-pointer text-xs font-medium text-primary">
                              {locale === 'pt'
                                ? 'Ver auditoria das devoluções'
                                : 'View refund audit'}
                            </summary>
                            {renderTransactionRefundAudit(transaction)}
                          </details>
                        ) : null}
                        <p className="mt-3 break-words text-sm text-muted-foreground">
                          {(transaction.pos_transaction_items ?? [])
                            .map(
                              (item) =>
                                `${item.description} × ${item.quantity}`,
                            )
                            .join(', ') || '—'}
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-sm">
                          <div className="min-w-0">
                            <p className="text-xs text-muted-foreground">
                              {t('posPage.payment')}
                            </p>
                            <p className="mt-1 truncate font-medium">
                              {transactionPaymentLabel(transaction)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">
                              {t('posPage.items')}
                            </p>
                            <p className="mt-1 font-medium tabular-nums">
                              {(transaction.pos_transaction_items ?? []).length}
                            </p>
                          </div>
                        </div>
                        {transaction.status === 'completed' ? (
                          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="w-full"
                            >
                              <Link
                                href={`/dashboard/pos?repeat=${encodeURIComponent(transaction.id)}`}
                              >
                                {t('posPage.repeatSale')}
                              </Link>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="w-full"
                              disabled={
                                !cashSession ||
                                cashSessionLoading ||
                                cashSession.location_id !==
                                  transaction.location_id
                              }
                              onClick={() => openPartialRefund(transaction)}
                            >
                              <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                              {locale === 'pt'
                                ? 'Devolver artigos'
                                : 'Return items'}
                            </Button>
                            {!transaction.pos_transaction_refunds?.length ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="w-full"
                                  disabled={
                                    reversing === transaction.id ||
                                    !cashSession ||
                                    cashSessionLoading ||
                                    reversalReason.trim().length < 3
                                  }
                                  onClick={() =>
                                    void reverseTransaction(
                                      transaction,
                                      'refund',
                                    )
                                  }
                                >
                                  <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                                  {t('posPage.refundAction')}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="w-full"
                                  disabled={reversing === transaction.id}
                                  onClick={() =>
                                    void reverseTransaction(transaction, 'void')
                                  }
                                >
                                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                  {t('posPage.voidAction')}
                                </Button>
                              </>
                            ) : null}
                          </div>
                        ) : (
                          <p className="mt-4 text-xs text-muted-foreground">
                            {t('posPage.noActions')}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[900px] text-sm">
                      <thead className="border-b border-white/10 text-left text-muted-foreground">
                        <tr>
                          <th className="px-3 py-3">{t('posPage.date')}</th>
                          <th className="px-3 py-3">{t('posPage.items')}</th>
                          <th className="px-3 py-3">{t('posPage.payment')}</th>
                          <th className="px-3 py-3">{t('posPage.total')}</th>
                          <th className="px-3 py-3">{t('posPage.state')}</th>
                          <th className="px-3 py-3 text-right">
                            {t('posPage.actions')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {visibleTransactions.map((transaction) => (
                          <tr key={transaction.id}>
                            <td className="px-3 py-4 text-muted-foreground">
                              {new Date(transaction.created_at).toLocaleString(
                                locale === 'pt' ? 'pt-PT' : 'en-IE',
                              )}
                            </td>
                            <td className="max-w-[300px] px-3 py-4">
                              {(transaction.pos_transaction_items ?? [])
                                .map(
                                  (item) =>
                                    `${item.description} × ${item.quantity}`,
                                )
                                .join(', ') || '—'}
                            </td>
                            <td className="px-3 py-4 capitalize">
                              {transactionPaymentLabel(transaction)}
                            </td>
                            <td className="px-3 py-4 font-medium">
                              {money(transaction.total, locale)}
                            </td>
                            <td className="px-3 py-4">
                              <span className="text-xs capitalize">
                                {transaction.status === 'completed'
                                  ? t('posPage.transactionStatus.completed')
                                  : transaction.status === 'refunded'
                                    ? t('posPage.transactionStatus.refunded')
                                    : transaction.status === 'void' ||
                                        transaction.status === 'voided'
                                      ? t('posPage.transactionStatus.voided')
                                      : transaction.status}
                              </span>
                              {(transaction.pos_transaction_refunds?.length ??
                                0) > 0 ? (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {locale === 'pt' ? 'Devolvido' : 'Refunded'}:{' '}
                                  {money(
                                    (
                                      transaction.pos_transaction_refunds ?? []
                                    ).reduce(
                                      (sum, refund) =>
                                        sum + Number(refund.refund_total),
                                      0,
                                    ),
                                    locale,
                                  )}
                                </p>
                              ) : null}
                              {(transaction.pos_transaction_refunds?.length ??
                                0) > 0 ? (
                                <details className="mt-2 max-w-[340px] rounded-lg border border-white/10 bg-[#191919] px-3 py-2">
                                  <summary className="cursor-pointer text-xs font-medium text-primary">
                                    {locale === 'pt'
                                      ? 'Ver auditoria'
                                      : 'View audit'}
                                  </summary>
                                  {renderTransactionRefundAudit(transaction)}
                                </details>
                              ) : null}
                            </td>
                            <td className="px-3 py-4">
                              {transaction.status === 'completed' ? (
                                <div className="flex justify-end gap-2">
                                  <Button asChild size="sm" variant="outline">
                                    <Link
                                      href={`/dashboard/pos?repeat=${encodeURIComponent(transaction.id)}`}
                                    >
                                      {t('posPage.repeatSale')}
                                    </Link>
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                      !cashSession ||
                                      cashSessionLoading ||
                                      cashSession.location_id !==
                                        transaction.location_id
                                    }
                                    onClick={() =>
                                      openPartialRefund(transaction)
                                    }
                                  >
                                    <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                                    {locale === 'pt'
                                      ? 'Devolver artigos'
                                      : 'Return items'}
                                  </Button>
                                  {!transaction.pos_transaction_refunds
                                    ?.length ? (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={reversing === transaction.id}
                                        onClick={() =>
                                          void reverseTransaction(
                                            transaction,
                                            'refund',
                                          )
                                        }
                                      >
                                        <Undo2 className="mr-1.5 h-3.5 w-3.5" />{' '}
                                        {t('posPage.refundAction')}
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        disabled={reversing === transaction.id}
                                        onClick={() =>
                                          void reverseTransaction(
                                            transaction,
                                            'void',
                                          )
                                        }
                                      >
                                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />{' '}
                                        {t('posPage.voidAction')}
                                      </Button>
                                    </>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="block text-right text-xs text-muted-foreground">
                                  {t('posPage.noActions')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ) : null}

        {activeView === 'sale' ? (
          <Card>
            <CardContent className="flex items-center gap-3 py-4 text-sm text-muted-foreground">
              {t('posPage.serverValidationNote')}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {partialRefundTransaction ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-3 sm:p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pos-partial-refund-title"
            className="silentra-panel silentra-panel-flush max-h-[92vh] w-full max-w-2xl overflow-y-auto"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/10 bg-[#101010] px-5 py-4 ">
              <div className="min-w-0">
                <h2
                  id="pos-partial-refund-title"
                  className="text-lg font-semibold"
                >
                  {locale === 'pt' ? 'Devolver artigos' : 'Return items'}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {locale === 'pt' ? 'Venda' : 'Sale'} ·{' '}
                  {partialRefundTransaction.id.slice(0, 8)} ·{' '}
                  {money(partialRefundTransaction.total, locale)}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={partialRefundSubmitting}
                onClick={() => setPartialRefundTransaction(null)}
              >
                {locale === 'pt' ? 'Fechar' : 'Close'}
              </Button>
            </div>

            <div className="space-y-5 px-5 py-5">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    {locale === 'pt'
                      ? 'Artigos e quantidades'
                      : 'Items and quantities'}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {locale === 'pt'
                      ? 'Indica apenas a quantidade que o cliente está a devolver. O valor é calculado com o desconto original da venda.'
                      : 'Enter only the quantity the customer is returning. The amount is calculated using the original sale discount.'}
                  </p>
                </div>

                {(partialRefundTransaction.pos_transaction_items ?? []).map(
                  (item) => {
                    const returnedQuantity = (
                      partialRefundTransaction.pos_transaction_refunds ?? []
                    )
                      .flatMap(
                        (refund) => refund.pos_transaction_refund_items ?? [],
                      )
                      .filter(
                        (returned) => returned.transaction_item_id === item.id,
                      )
                      .reduce(
                        (sum, returned) => sum + Number(returned.quantity),
                        0,
                      );
                    const remainingQuantity = Math.max(
                      0,
                      Number(item.quantity) - returnedQuantity,
                    );
                    const previewLine = partialRefundPreview.lines.find(
                      (line) => line.id === item.id,
                    );
                    return (
                      <div
                        key={item.id}
                        className="grid gap-3 rounded-md border border-white/10 p-3 sm:grid-cols-[minmax(0,1fr)_120px] sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {item.description}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {locale === 'pt' ? 'Vendido' : 'Sold'}:{' '}
                            {item.quantity}
                            {' · '}
                            {locale === 'pt'
                              ? 'Já devolvido'
                              : 'Already returned'}
                            : {returnedQuantity}
                            {' · '}
                            {locale === 'pt' ? 'Disponível' : 'Remaining'}:{' '}
                            {remainingQuantity}
                          </p>
                          <p className="mt-1 text-xs font-medium tabular-nums">
                            {locale === 'pt'
                              ? 'Reembolso desta linha'
                              : 'Line refund'}
                            :{' '}
                            {money(
                              (previewLine?.refundCents ?? 0) / 100,
                              locale,
                            )}
                          </p>
                        </div>
                        <div>
                          <label
                            className="mb-1 block text-xs text-muted-foreground"
                            htmlFor={`pos-return-quantity-${item.id}`}
                          >
                            {locale === 'pt'
                              ? 'Quantidade a devolver'
                              : 'Quantity to return'}
                          </label>
                          <Input
                            id={`pos-return-quantity-${item.id}`}
                            type="number"
                            min="0"
                            max={remainingQuantity}
                            step="0.001"
                            inputMode="decimal"
                            className="tabular-nums"
                            disabled={
                              remainingQuantity <= 0 || partialRefundSubmitting
                            }
                            value={partialRefundQuantities[item.id] ?? '0'}
                            onChange={(event) =>
                              setPartialRefundQuantities((current) => ({
                                ...current,
                                [item.id]: event.target.value,
                              }))
                            }
                          />
                        </div>
                      </div>
                    );
                  },
                )}
              </div>

              <div className="space-y-3 rounded-md border border-white/10 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">
                      {locale === 'pt'
                        ? 'Métodos de reembolso'
                        : 'Refund methods'}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {locale === 'pt'
                        ? 'O valor só pode ser devolvido pelos métodos usados na venda original.'
                        : 'The refund can only use payment methods from the original sale.'}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {partialRefundPayments.length}{' '}
                    {locale === 'pt' ? 'métodos' : 'methods'}
                  </span>
                </div>
                {partialRefundPayments.length ? (
                  <div className="space-y-3">
                    {partialRefundPayments.map((line) => (
                      <div
                        key={line.method}
                        className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px] sm:items-end"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {paymentMethodLabel(line.method)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {locale === 'pt'
                              ? 'Máximo ainda reembolsável'
                              : 'Remaining refundable'}
                            : {money(line.availableCents / 100, locale)}
                          </p>
                        </div>
                        <div>
                          <label
                            className="mb-1 block text-xs text-muted-foreground"
                            htmlFor={`pos-return-payment-${line.method}`}
                          >
                            {locale === 'pt' ? 'Valor (€)' : 'Amount (€)'}
                          </label>
                          <Input
                            id={`pos-return-payment-${line.method}`}
                            type="number"
                            min="0"
                            max={line.availableCents / 100}
                            step="0.01"
                            inputMode="decimal"
                            className="tabular-nums"
                            disabled={partialRefundSubmitting}
                            value={line.amount}
                            onChange={(event) =>
                              setPartialRefundPayments((current) =>
                                current.map((payment) =>
                                  payment.method === line.method
                                    ? { ...payment, amount: event.target.value }
                                    : payment,
                                ),
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {locale === 'pt'
                      ? 'Não existem métodos originais com saldo reembolsável.'
                      : 'There are no original payment methods with refundable balance.'}
                  </p>
                )}
                <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm">
                  <span className="text-muted-foreground">
                    {locale === 'pt' ? 'Total calculado' : 'Calculated refund'}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {money(partialRefundPreview.refundTotalCents / 100, locale)}
                  </span>
                </div>
                <p
                  className={`text-xs ${partialRefundPaymentState.valid ? 'text-emerald-500' : 'text-amber-500'}`}
                  aria-live="polite"
                >
                  {partialRefundPaymentState.valid
                    ? locale === 'pt'
                      ? 'Os valores estão equilibrados e dentro dos limites da venda original.'
                      : 'Amounts balance and are within the original sale limits.'
                    : partialRefundPaymentState.message}
                </p>
              </div>

              <div>
                <label
                  htmlFor="pos-partial-refund-reason"
                  className="mb-1 block text-xs text-muted-foreground"
                >
                  {locale === 'pt'
                    ? 'Motivo da devolução (obrigatório)'
                    : 'Return reason (required)'}
                </label>
                <Input
                  id="pos-partial-refund-reason"
                  maxLength={300}
                  disabled={partialRefundSubmitting}
                  value={partialRefundReason}
                  onChange={(event) =>
                    setPartialRefundReason(event.target.value)
                  }
                  placeholder={
                    locale === 'pt'
                      ? 'Ex.: artigo devolvido pelo cliente…'
                      : 'e.g. item returned by customer…'
                  }
                />
              </div>

              {!cashSession ||
              cashSession.location_id !==
                partialRefundTransaction.location_id ? (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-600">
                  {locale === 'pt'
                    ? 'É necessário ter uma sessão de caixa aberta na localização desta venda.'
                    : 'An open cash session is required at this sale location.'}
                </p>
              ) : null}

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/10 pt-4 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  disabled={partialRefundSubmitting}
                  onClick={() => setPartialRefundTransaction(null)}
                >
                  {locale === 'pt' ? 'Cancelar' : 'Cancel'}
                </Button>
                <Button
                  type="button"
                  disabled={
                    partialRefundSubmitting ||
                    !cashSession ||
                    cashSession.location_id !==
                      partialRefundTransaction.location_id ||
                    partialRefundReason.trim().length < 3 ||
                    !partialRefundPaymentState.valid
                  }
                  onClick={() => void submitPartialRefund()}
                >
                  {partialRefundSubmitting
                    ? locale === 'pt'
                      ? 'A registar…'
                      : 'Recording…'
                    : locale === 'pt'
                      ? 'Registar devolução'
                      : 'Record return'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
