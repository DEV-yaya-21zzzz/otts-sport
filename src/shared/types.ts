export type UserRole = 'admin' | 'reception';

export interface User {
  id: number;
  name: string;
  role: UserRole;
  active: number;
}

export interface Member {
  id: number;
  code: string;
  full_name: string;
  phone: string | null;
  photo_path: string | null;
  loyalty_points: number;
  credit_balance: number; // Whole DZD owed by member (if credit enabled)
  created_at: string;
  archived: number;
  // Computed fields for list/detail views
  active_sub?: ActiveSubscriptionSummary | null;
}

export interface ActiveSubscriptionSummary {
  id: number;
  plan_id: number;
  plan_name: string;
  sessions_total: number | null; // null = unlimited
  sessions_used: number;
  sessions_remaining: number | null;
  max_sessions_per_day: number | null; // null = unlimited per day
  sessions_today: number;
  starts_on: string;
  ends_on: string;
  price_paid: number;
}

export interface Plan {
  id: number;
  name: string;
  price: number; // Whole DZD
  sessions: number | null; // null = unlimited
  validity_days: number;
  max_sessions_per_day: number | null; // null = unlimited per day (e.g. 1 or 2)
  expire_unused: number; // 1 = unused sessions expire at ends_on
  active: number;
}

export interface Visit {
  id: number;
  member_id: number;
  member_name?: string;
  member_code?: string;
  subscription_id: number;
  plan_name?: string;
  checked_in_at: string;
  voided: number;
  voided_by?: number | null;
  void_reason?: string | null;
}

export type CheckInStatus =
  | 'allowed'
  | 'warning' // Allowed, <= 2 sessions remaining
  | 'denied_frozen' // Subscription currently frozen
  | 'denied_expired'
  | 'denied_daily_limit'
  | 'duplicate'
  | 'unknown';

export interface CheckInResult {
  status: CheckInStatus;
  message: string;
  member?: Member;
  subscription?: ActiveSubscriptionSummary | null;
  visit_id?: number;
  timestamp: string;
}

export interface Product {
  id: number;
  name: string;
  category: string | null;
  barcode: string | null;
  sale_price: number; // Whole DZD
  cost_price: number; // Whole DZD
  min_stock: number;
  active: number;
  stock_qty: number; // Computed SUM(stock_moves.qty)
}

export type PosItemKind = 'product' | 'session' | 'service' | 'subscription' | 'card';

export interface InvoiceItem {
  id?: number;
  product_id: number | null;
  plan_id?: number | null;
  kind?: PosItemKind;
  label: string;
  qty: number;
  unit_price: number;
}

export type PaymentMethod = 'cash' | 'credit' | 'mixed';

export interface Invoice {
  id: number;
  number: string;
  member_id: number | null;
  member_name?: string | null;
  user_id: number;
  user_name?: string;
  subtotal: number;
  discount_amount: number;
  discount_products?: number;
  discount_sessions?: number;
  discount_services?: number;
  points_redeemed: number;
  points_earned: number;
  total: number;
  paid_amount: number;
  credit_amount: number;
  payment_method: PaymentMethod;
  status: 'paid' | 'void';
  voided_by?: number | null;
  voided_by_name?: string | null;
  void_reason?: string | null;
  voided_at?: string | null;
  created_at: string;
  items?: InvoiceItem[];
}

export interface DashboardSummary {
  today_checkins: number;
  estimated_inside: number;
  today_revenue: number;
  today_credit: number;
  active_members: number;
  expiring_soon: Array<{
    member_id: number;
    member_name: string;
    member_code: string;
    plan_name: string;
    sessions_remaining: number | null;
    ends_on: string;
    reason: 'sessions' | 'date';
  }>;
  low_stock_count: number;
  recent_visits: Visit[];
  clock_warning: boolean;
}

export interface AppSettings {
  gym_name: string;
  gym_phone: string;
  gym_address: string;
  receipt_footer: string;
  duplicate_scan_minutes: number;
  active_window_hours: number;
  warning_sessions_threshold: number;
  loyalty_enabled: boolean;
  loyalty_dzd_per_point: number; // e.g., 100 DZD = 1 point
  loyalty_point_value_dzd: number; // e.g., 1 point = 5 DZD discount
  credit_enabled: boolean;
  backup_dir: string;
  last_seen_timestamp: string;
  printer_name: string;
  single_session_price?: number;
  card_fee_price?: number;
}

export interface DayCloseSummary {
  date: string;
  invoice_count: number;
  void_count: number;
  cash_total: number;
  credit_total: number;
  discounts_total: number;
  gross_total: number;
  subscriptions_revenue: number;
  pos_revenue: number;
}

export interface PosSaleLineInput {
  kind?: PosItemKind;
  product_id?: number | null;
  plan_id?: number | null;
  label?: string;
  qty: number;
  unit_price?: number;
}

export interface CreatePosSaleInput {
  member_id: number | null;
  items: PosSaleLineInput[];
  discount_amount?: number;
  discount_products?: number;
  discount_sessions?: number;
  discount_services?: number;
  redeem_points?: number;
  paid_amount?: number;
  payment_method: PaymentMethod;
}

export interface RenewSubscriptionInput {
  member_id: number;
  plan_id: number;
  paid_amount?: number;
  payment_method?: PaymentMethod;
  discount_amount?: number;
}

export interface GymApi {
  auth: {
    getUsers: () => Promise<User[]>;
    getSession: () => Promise<User | null>;
    login: (userId: number, pin: string) => Promise<{ ok: boolean; user?: User; error?: string }>;
    logout: () => Promise<void>;
    createUser: (data: { name: string; role: UserRole; pin: string }) => Promise<User>;
    updateUser: (data: { id: number; name: string; role: UserRole; active: number; pin?: string }) => Promise<void>;
  };
  dashboard: {
    getSummary: () => Promise<DashboardSummary>;
  };
  checkin: {
    scan: (code: string) => Promise<CheckInResult>;
    voidVisit: (visitId: number, reason: string) => Promise<void>;
    listRecent: (limit?: number) => Promise<Visit[]>;
  };
  members: {
    list: (filter?: { search?: string; status?: 'all' | 'active' | 'expired' }) => Promise<Member[]>;
    get: (id: number) => Promise<{ member: Member; visits: Visit[]; subscriptions: ActiveSubscriptionSummary[]; invoices: Invoice[] } | null>;
    create: (data: { full_name: string; phone?: string; photo_path?: string | null }) => Promise<Member>;
    update: (data: { id: number; full_name: string; phone?: string; photo_path?: string | null; archived?: number }) => Promise<Member>;
    regenerateCode: (id: number) => Promise<string>;
    settleCredit: (memberId: number, amount: number) => Promise<Member>;
  };
  plans: {
    list: (includeInactive?: boolean) => Promise<Plan[]>;
    create: (data: Omit<Plan, 'id' | 'active'>) => Promise<Plan>;
    update: (data: Plan) => Promise<Plan>;
  };
  subscriptions: {
    renew: (input: RenewSubscriptionInput) => Promise<Invoice>;
    extendEndDate?: (subscriptionId: number, newEndsOn: string) => Promise<void>;
    transfer?: (subscriptionId: number, toMemberId: number) => Promise<void>;
  };
  products: {
    list: (includeInactive?: boolean) => Promise<Product[]>;
    create: (data: Omit<Product, 'id' | 'active' | 'stock_qty'> & { initial_stock?: number }) => Promise<Product>;
    update: (data: Omit<Product, 'stock_qty'>) => Promise<Product>;
    addStockMove: (data: { product_id: number; qty: number; reason: 'purchase' | 'adjust' }) => Promise<void>;
    getByBarcode: (barcode: string) => Promise<Product | null>;
  };
  pos: {
    createSale: (input: CreatePosSaleInput) => Promise<Invoice>;
  };
  invoices: {
    list: (date?: string) => Promise<Invoice[]>;
    get: (id: number) => Promise<Invoice | null>;
    void: (id: number, reason: string) => Promise<void>;
    getDayClose: (date?: string) => Promise<DayCloseSummary>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    update: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  };
  backup: {
    createNow: (targetDir?: string) => Promise<{ path: string; created_at: string }>;
    chooseDir: () => Promise<string | null>;
  };
  print: {
    cardHtml: (memberId: number, options?: { theme?: 'dark' | 'light'; tierLabel?: string; kashida?: boolean }) => Promise<string>;
    receiptHtml: (invoiceId: number, paperWidthMm?: 58 | 80 | 85) => Promise<string>;
    printHtml: (html: string, widthMm?: number) => Promise<void>;
  };
}

// ─── Extended Gym Operations Types (Offline-First v1) ────────────────────────

export type CommissionMode = 'percent_session' | 'fixed_session' | 'percent_subscription';

export interface Coach {
  id: number;
  full_name: string;
  phone: string;
  specialty: string;
  commission_mode: CommissionMode;
  commission_value: number; // % (0-100) or whole DZD per session
  active: boolean;
  notes?: string;
}

export interface ClassEnrollment {
  member_id: number;
  member_name: string;
  attended: boolean;
  enrolled_at: string;
}

export type ClassSessionStatus = 'scheduled' | 'completed' | 'cancelled';

export interface ClassSession {
  id: string;
  title: string;
  category: 'bodybuilding' | 'cardio' | 'crossfit' | 'fitness' | 'women' | 'other';
  coach_id: number;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  room: string;
  capacity: number;
  price_per_attendee: number; // Whole DZD (0 if included in plan)
  status: ClassSessionStatus;
  enrollments: ClassEnrollment[];
}

export interface BodyMetric {
  id: string;
  member_id: number;
  recorded_on: string; // YYYY-MM-DD
  weight_kg: number;
  height_cm: number;
  body_fat_pct?: number | null;
  muscle_mass_kg?: number | null;
  chest_cm?: number | null;
  waist_cm?: number | null;
  arm_cm?: number | null;
  thigh_cm?: number | null;
  notes?: string;
}

export interface WorkoutExercise {
  name: string;
  sets: number;
  reps: string;
  rest_sec: number;
  note?: string;
}

export interface WorkoutDay {
  day_label: string;
  exercises: WorkoutExercise[];
}

export interface WorkoutProgram {
  id: string;
  name: string;
  goal: 'hypertrophy' | 'fat_loss' | 'strength' | 'beginner';
  level: 'beginner' | 'intermediate' | 'advanced';
  description: string;
  days: WorkoutDay[];
}

export interface MemberProgramAssignment {
  id: string;
  member_id: number;
  program_id: string;
  program_name: string;
  assigned_on: string;
  notes?: string;
}

export interface SubscriptionFreeze {
  id: string;
  subscription_id: number;
  member_id: number;
  member_name: string;
  plan_name: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  reason: string;
  status: 'active' | 'resumed' | 'cancelled';
  days_extended: number;
  created_by: string;
  created_at: string;
  resumed_at?: string;
}

export interface SubscriptionTransfer {
  id: string;
  subscription_id: number;
  plan_name: string;
  from_member_id: number;
  from_member_name: string;
  to_member_id: number;
  to_member_name: string;
  reason: string;
  performed_by: string;
  transferred_at: string;
}

export interface CashShift {
  id: string;
  status: 'open' | 'closed';
  opened_by_id: number;
  opened_by_name: string;
  opened_at: string; // YYYY-MM-DD HH:mm:ss
  opening_float: number; // Whole DZD
  closed_by_name?: string;
  closed_at?: string;
  invoice_count: number;
  cash_sales: number;
  credit_sales: number;
  discounts_total: number;
  expenses_total: number;
  expected_cash: number;
  counted_cash: number | null;
  variance: number | null;
  notes?: string;
}

export interface CoachPayout {
  id: string;
  coach_id: number;
  coach_name: string;
  amount: number; // Whole DZD
  paid_on: string; // YYYY-MM-DD
  note?: string;
  recorded_by: string;
}

export interface GymOpsData {
  version: 1;
  coaches: Coach[];
  classes: ClassSession[];
  metrics: BodyMetric[];
  programs: WorkoutProgram[];
  assignments: MemberProgramAssignment[];
  freezes: SubscriptionFreeze[];
  transfers: SubscriptionTransfer[];
  shifts: CashShift[];
  payouts: CoachPayout[];
}

export interface FullBackupPayload {
  backup_version: number;
  exported_at: string;
  webDb: unknown;
  expenses: Array<{
    id: string;
    date: string;
    category: 'rent' | 'utilities' | 'maintenance' | 'salaries' | 'supplements' | 'cleaning' | 'other';
    title: string;
    amount: number;
    note?: string;
  }>;
  uiPrefs?: {
    radius: 'sharp' | 'medium' | 'pill';
    fontScale: 'sm' | 'md' | 'lg';
    sidebarCollapsed: boolean;
    logoDataUrl: string | null;
    defaultPaperWidth: 58 | 85;
    printerCopies: number;
    cardScannerTheme: 'dark' | 'light';
  };
  ops?: GymOpsData;
}

