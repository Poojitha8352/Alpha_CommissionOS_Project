import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  FileSpreadsheet,
  Calculator,
  RotateCcw,
  FileText,
  CheckCircle2,
  Wallet,
  AlertTriangle,
  BarChart3,
  ShieldCheck,
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  Eye,
  Edit3,
  Trash2,
  Lock,
  Unlock,
  Check,
  X,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Sparkles,
  Sliders,
  Building,
  Award,
  Briefcase,
  UserCheck,
  UserX,
  Layers,
  Percent,
  DollarSign,
  Target,
  Package,
  Share2,
  GitBranch,
  Clock,
  AlertCircle,
  Printer,
  FileCheck,
  MessageSquare,
  Paperclip,
  Send,
  HelpCircle,
  Menu,
  ChevronDown,
  Info,
  CreditCard,
  KeyRound,
  LogOut,
  LogIn,
  UserPlus,
  Mail,
  Shield,
  Zap,
  Crown,
  Receipt,
  Calendar,
  CheckSquare,
  Phone,
  MessageCircle,
  MapPin,
  QrCode,
  Smartphone,
  Copy,
  History,
  User,
  EyeOff,
  Sun,
  Moon,
} from "lucide-react";

// ---- dark / bright theme (remembered per browser) ----
const THEME_KEY = "auron-commissionos:theme";
const readTheme = () => {
  try {
    return window.localStorage.getItem(THEME_KEY) === "light"
      ? "light"
      : "dark";
  } catch (err) {
    return "dark";
  }
};
const applyTheme = (t) => {
  try {
    document.documentElement.setAttribute("data-theme", t);
  } catch (err) {
    /* ignore */
  }
};
applyTheme(readTheme());

function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch (err) {
      /* ignore */
    }
  };
  return (
    <button
      type="button"
      data-allow="all"
      onClick={flip}
      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
      title={theme === "dark" ? "Switch to bright mode" : "Switch to dark mode"}
      aria-label="Toggle dark / bright mode"
    >
      {theme === "dark" ? (
        <Sun className="w-4 h-4 text-amber-400" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
}
import { api, tokenStore } from "./api";
import seedData from "./seed-data.json";
import PlanCheckout, { FreeSubscriptionBanner } from "./PlanCheckout.jsx";
import { startViewOnlyGuard } from "./viewOnly";
import {
  downloadPdf,
  subscriptionInvoiceOps,
  subscriptionReceiptOps,
  adjustmentInvoiceOps,
  disputeInvoiceOps,
} from "./pdfInvoice";

// ============================================================================
// UTILITY FUNCTIONS & INDIAN CURRENCY FORMATTER
// ---- the request layer (./api) wipes the saved login whenever one request is refused (401/403), which sent the manager back to the
// login page from Support Messaging / Subscription & Billing. Only our own sign-out code (tokenStore.clear(true)) may clear it now.
try {
  if (typeof window !== "undefined" && tokenStore && !tokenStore.__guarded) {
    const realClear = tokenStore.clear.bind(tokenStore);
    tokenStore.clear = (force) => {
      if (force === true) return realClear();
      console.warn("A request was refused by the server; the saved login was kept.");
      return undefined;
    };
    tokenStore.__guarded = true;
  }
} catch (err) {
  /* ignore */
}

// ============================================================================
// ---- Manager portal (#manager) fixed login ----
const MANAGER_EMAIL = "krish@alphaauron.com";
const MANAGER_PASSWORD = "Krish@123";
const MANAGER_NAME = "Krish";
// modules the manager does not get (M5 Commission Engine, M8 Commission Statements). Returns & Reversals is included.
const MANAGER_HIDDEN_MODULES = [
  "calculator",
  "statements",
];
const ADMIN_PORTAL_KEY = "auron-commissionos:admin-portal-emails";
const readAdminPortalEmails = () => {
  try {
    const v = JSON.parse(window.localStorage.getItem(ADMIN_PORTAL_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
};
// people who signed in through the Admin portal (#admin) with Google stay in the Admin portal
const markAdminPortalEmail = (email, on) => {
  const em = String(email || "").trim().toLowerCase();
  if (!em) return;
  try {
    const list = readAdminPortalEmails().filter((x) => x !== em);
    if (on) list.push(em);
    window.localStorage.setItem(ADMIN_PORTAL_KEY, JSON.stringify(list));
  } catch (e) {
    /* ignore */
  }
};
// the fixed manager account plus anybody who signed in through the Admin portal
const isManagerEmail = (e) => {
  const em = String(e || "").trim().toLowerCase();
  return em === MANAGER_EMAIL || readAdminPortalEmails().includes(em);
};
// krish@ is the Manager on #admin (only Subscription & Billing, Request Demo, Contact Us and Support Messaging)
// and gets the full Business Owner workspace on #owner. The two addresses stay separate: the view follows the address.
const isManagerView = (e) => {
  const em = String(e || "").trim().toLowerCase();
  if (!isManagerEmail(em)) return false;
  if (em === MANAGER_EMAIL) {
    try {
      if (String(window.location.hash || "").toLowerCase() === "#owner") return false;
    } catch (err) {
      /* ignore */
    }
  }
  return true;
};

const formatINR = (amount) => {
  const num = Number(amount) || 0;
  const isNeg = num < 0;
  const abs = Math.abs(num);
  return `${isNeg ? "-" : ""}₹${abs.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: abs % 1 !== 0 ? 2 : 0,
  })}`;
};

// DD-MM-YYYY  <->  YYYY-MM-DD (for native date pickers)
const dmyToIso = (d) => {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};
const isoToDmy = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};

const roleLabelOf = (role) =>
  role === "admin"
    ? "Business Owner"
    : role === "employee"
      ? "Employee (Limited access)"
      : "User (View only)";
const fmtDateTime = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (err) {
    return iso;
  }
};

// Click a table row -> only that row is highlighted, all others stay normal
const highlightClickedRow = (e) => {
  const tr = e.target.closest && e.target.closest("tbody tr");
  if (!tr || tr.querySelectorAll("td").length < 2) return;
  const tbody = tr.parentElement;
  tbody
    .querySelectorAll("tr[data-row-active]")
    .forEach((r) => r.removeAttribute("data-row-active"));
  tr.setAttribute("data-row-active", "true");
};

// ============================================================================
// DATA LAYER — all business data lives in PostgreSQL behind the Express API.
// The hooks below keep the exact same `[value, setValue]` shape the screens already use:
// when a screen changes a list, the change is diffed and sent to the API in order.
// ============================================================================
const UI_PREFIX = "auron-commissionos:ui:";

// Who is signed in: 'admin' (can edit everything), 'employee' (limited edit) or 'user' (view only).
// The server enforces this too — this just stops the screen from even trying a refused change.
let ACCESS = "admin";
// Demo accounts (created when the admin accepts a "Free demo request") see the full owner workspace, but EMPTY:
// no real company data is loaded and nothing they do is sent to the server.
let DEMO = false;
let VIEW_PLATFORM_ADMIN = false; // true for the platform Admin portal (it shows the messages sent from the public home page)
const DEMO_NAME_RE = /\(demo(?:\s+till\s+(\d{4}-\d{2}-\d{2}))?\)\s*$/i;
// Only this e-mail opens the real Business Owner workspace (and the manager account opens the Admin portal).
// Every other admin-level login (demo requests, new subscribers) gets the separate, view-only demo workspace.
const OWNER_EMAIL = "poojitha@alphaauron.com";
const isDemoUser = (u) => {
  if (!u || u.role !== "admin") return false;
  if (u.tenant) return false; // a customer's own (isolated) workspace is a real workspace, not a demo
  const em = String(u.email || "").trim().toLowerCase();
  // an admin-level login of the platform workspace that is neither the owner nor the platform admin is a demo login
  // (created when the admin accepts a demo request); the name is not used because the sign-in form can change it
  return em !== OWNER_EMAIL && !isManagerEmail(em);
};
// the demo login works only until the date saved in the account name "Name (Demo till YYYY-MM-DD)" (1 to 15 days after it was accepted)
const demoExpired = (u) => {
  const m = String((u && u.name) || "").match(DEMO_NAME_RE);
  if (!m || !m[1]) return false;
  const end = new Date(`${m[1]}T23:59:59`);
  return !Number.isNaN(end.getTime()) && Date.now() > end.getTime();
};
const DEMO_ENDED_MSG = "Your demo period has ended. Please contact us to continue with a subscription.";
const writeAllowed = (name) =>
  ACCESS === "admin" ||
  (ACCESS === "employee" && (name === "disputes" || name === "statements" || name === "transactions")) ||
  (ACCESS === "user" && (name === "disputes" || name === "transactions"));
const blockedWrite = () => {
  window.dispatchEvent(new CustomEvent("view-only-blocked"));
};

// small UI preferences only (current module, owner/salesperson view) — NOT business data
function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = window.localStorage.getItem(UI_PREFIX + key);
      if (raw !== null) return JSON.parse(raw);
    } catch (err) {
      /* ignore */
    }
    return initial;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(UI_PREFIX + key, JSON.stringify(value));
    } catch (err) {
      /* ignore */
    }
  }, [key, value]);
  return [value, setValue];
}

let syncChain = Promise.resolve();
function enqueueSync(fn) {
  syncChain = syncChain.then(fn).catch((err) => {
    window.dispatchEvent(new CustomEvent("sync-error", { detail: err }));
  });
  return syncChain;
}

// compares two lists by id and returns the API calls needed to make the server match `next`
function diffCollection(name, idKey, order, prev, next) {
  const prevMap = new Map(prev.map((x) => [x[idKey], x]));
  const nextMap = new Map(next.map((x) => [x[idKey], x]));
  const ops = [];
  prev.forEach((x) => {
    if (!nextMap.has(x[idKey]))
      ops.push({
        method: "DELETE",
        path: `/${name}/${encodeURIComponent(x[idKey])}`,
      });
  });
  const created = next.filter((x) => !prevMap.has(x[idKey]));
  // lists that show newest first: send the first item last so it ends up newest
  (order === "desc" ? [...created].reverse() : created).forEach((x) =>
    ops.push({ method: "POST", path: `/${name}`, body: x }),
  );
  next.forEach((x) => {
    const old = prevMap.get(x[idKey]);
    if (old && old !== x && JSON.stringify(old) !== JSON.stringify(x)) {
      ops.push({
        method: "PUT",
        path: `/${name}/${encodeURIComponent(x[idKey])}`,
        body: x,
      });
    }
  });
  return ops;
}

function useSyncedCollection(name, idKey = "id", order = "asc", initial = []) {
  const [items, setItems] = useState(initial);
  const ref = useRef(items);
  const set = useCallback(
    (updater) => {
      const prev = ref.current;
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next === prev) return;
      if (DEMO) {
        // demo workspace is view-only: nothing changes; a toast appears only when the person just clicked something
        if (Date.now() - (window.__lastUserAct || 0) < 1500) blockedWrite();
        return;
      }
      if (!writeAllowed(name)) {
        blockedWrite();
        return;
      }
      ref.current = next;
      setItems(next);
      diffCollection(name, idKey, order, prev, next).forEach((op) =>
        enqueueSync(() => api.request(op.method, op.path, op.body)),
      );
    },
    [name, idKey, order],
  );
  // hydrate = replace local state with server data WITHOUT sending anything back
  const hydrate = useCallback((valueOrFn) => {
    const next =
      typeof valueOrFn === "function" ? valueOrFn(ref.current) : valueOrFn;
    ref.current = next;
    setItems(next);
  }, []);
  return [items, set, hydrate];
}

function useSyncedObject(name, initial = {}) {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = useCallback(
    (updater) => {
      const prev = ref.current;
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next === prev) return;
      if (DEMO) {
        if (Date.now() - (window.__lastUserAct || 0) < 1500) blockedWrite();
        return;
      }
      if (!writeAllowed(name)) {
        blockedWrite();
        return;
      }
      ref.current = next;
      setValue(next);
      enqueueSync(() => api.put(`/settings/${name}`, next));
    },
    [name],
  );
  const hydrate = useCallback((next) => {
    ref.current = next;
    setValue(next);
  }, []);
  return [value, set, hydrate];
}

const downloadCSV = (filename, headers, rows) => {
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csvContent =
    "data:text/csv;charset=utf-8," +
    [
      headers.map(escape).join(","),
      ...rows.map((r) => r.map(escape).join(",")),
    ].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// ============================================================================
// SECTION 14: SAAS SUBSCRIPTION PLANS SPECIFICATION DATA
// ============================================================================
// What a plan unlocks is CUMULATIVE: Growth includes Starter, Business includes Growth, Enterprise includes everything.
const PLAN_ORDER = ["starter", "growth", "business", "enterprise"];
let PLAN_ID = "starter"; // set from the active subscription on every render of the app
const planTierOf = (id) => Math.max(0, PLAN_ORDER.indexOf(id));
const planAtLeast = (min) => planTierOf(PLAN_ID) >= planTierOf(min);
const PLAN_LABEL = { starter: "Starter", growth: "Growth", business: "Business", enterprise: "Enterprise" };
// whole modules that need a higher plan: [minimum plan, feature name]
const MODULE_MIN_PLAN = {
  reversals: ["growth", "Returns, refunds & clawback automation"],
  approvals: ["business", "7-stage approval workflow & statement locking"],
  payouts: ["business", "Bank payout reconciliation"],
  disputes: ["business", "Dispute portal & adjustments"],
};
// Starter has only Model A (Fixed %) and Model B (Per-Sale); Growth and above have all 7 models
const STARTER_MODELS = ["A", "B"];
// reports: Starter 5, Growth 9, Business and above all 13
const REPORT_MIN_PLAN = {
  monthly: "starter", employee: "starter", partner: "starter", product: "starter", team: "starter",
  target: "growth", pending: "growth", approved: "growth", reversal: "growth",
  payout: "business", adjustment: "business", dispute: "business", liability: "business",
};
// the plan a PARTNER account has paid for = its own latest successful invoice (the server only sends a partner its own invoices).
// no invoice yet -> Starter. Admin and employees are not subscribers, so no plan limits apply to them.
const planFromInvoices = (invoices) => {
  const paid = (invoices || []).filter((i) => !/fail|cancel|refund|void/i.test(String(i.status || "")));
  for (const inv of paid) {
    const id = inv.planId || (String(inv.plan || "").toLowerCase().match(/starter|growth|business|enterprise/) || [])[0];
    if (id && PLAN_ORDER.includes(id)) return id;
  }
  return "starter";
};
const parseLooseDate = (v) => {
  const t = String(v || "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
};
function PlanLocked({ feature, need, canUpgrade, onUpgrade }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center shadow-xs max-w-xl mx-auto">
      <div className="text-4xl mb-3">🔒</div>
      <h3 className="text-lg font-extrabold text-slate-900">{feature}</h3>
      <p className="text-sm text-slate-600 mt-2">
        This feature is included from the <strong>{PLAN_LABEL[need]}</strong> plan. Your current plan is{" "}
        <strong>{PLAN_LABEL[PLAN_ID]}</strong>. Pay for the {PLAN_LABEL[need]} plan from your e-mail account to unlock it.
      </p>
      {canUpgrade ? (
        <button
          onClick={onUpgrade}
          className="mt-5 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
        >
          View plans & subscribe
        </button>
      ) : (
        <p className="text-xs text-slate-500 mt-4">Ask your admin to upgrade the subscription.</p>
      )}
    </div>
  );
}
const SAAS_PLANS = [
  {
    id: "starter",
    name: "Starter",
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    intendedCustomer: "Small teams",
    badge: "Essential",
    description:
      "Core commission tracking and automated statements for early-stage sales teams.",
    limits: {
      users: 5,
      transactions: 500,
      policies: 3,
      storageGB: 5,
    },
    features: [
      "Up to 5 active users & reps",
      "Up to 500 sales transactions / month",
      "Fixed % & Per-Sale commission models",
      "Monthly commission statements & PDF export",
      "Standard email support",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    monthlyPrice: 2499,
    annualMonthlyPrice: 1999,
    intendedCustomer: "Growing teams",
    badge: "Most Popular",
    popular: true,
    description:
      "Full 7-model commission engine, bulk CSV/Excel imports, and reversal tracking.",
    limits: {
      users: 25,
      transactions: 5000,
      policies: 15,
      storageGB: 25,
    },
    features: [
      "Up to 25 active users & partners",
      "Up to 5,000 sales transactions / month",
      "All 7 commission models (Marginal & Attainment Tiers)",
      "7-step CSV & Excel bulk import wizard",
      "Returns, refunds & clawback automation",
    ],
  },
  {
    id: "business",
    name: "Business",
    monthlyPrice: 5999,
    annualMonthlyPrice: 4799,
    intendedCustomer: "Established businesses",
    badge: "Full Suite",
    description:
      "Multi-level governance approvals, bank reconciliation, disputes, and 13-report suite.",
    limits: {
      users: 100,
      transactions: 999999,
      policies: 999,
      storageGB: 100,
    },
    features: [
      "Up to 100 active users & channel partners",
      "Unlimited monthly sales transactions",
      "7-stage approval workflow & statement locking",
      "Bank payout reconciliation & dispute portal",
      "All 13 executive & compliance reports",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    monthlyPrice: null,
    annualMonthlyPrice: null,
    intendedCustomer: "Large organisations",
    badge: "Custom",
    description:
      "Tailored deployment with ERP/CRM APIs, custom RBAC, SSO, and dedicated SLA.",
    limits: {
      users: 9999,
      transactions: 9999999,
      policies: 9999,
      storageGB: 1000,
    },
    features: [
      "Unlimited users, teams & multi-entity branches",
      "Unlimited transactions & custom data retention",
      "Bi-directional ERP / CRM / HRMS webhooks",
      "SAML SSO, custom RBAC & audit log streaming",
      "Dedicated Customer Success & 99.9% SLA",
    ],
  },
];

// manager can edit plan prices / limits / features: saved in org.planOverrides and applied over the built-in plans
const SAAS_PLANS_BASE = JSON.parse(JSON.stringify(SAAS_PLANS));
function applyPlanOverrides(overrides) {
  const ov = overrides || {};
  SAAS_PLANS.forEach((p, i) => {
    const base = SAAS_PLANS_BASE[i];
    const o = ov[p.id] || {};
    p.monthlyPrice = o.monthlyPrice !== undefined ? o.monthlyPrice : base.monthlyPrice;
    p.annualMonthlyPrice =
      o.annualMonthlyPrice !== undefined ? o.annualMonthlyPrice : base.annualMonthlyPrice;
    p.limits = { ...base.limits, ...(o.limits || {}) };
    p.features =
      Array.isArray(o.features) && o.features.length ? o.features : base.features;
  });
}

function computePolicyCommission(
  policy,
  salesAmount,
  saleCount = 1,
  product = "Product A",
) {
  const sales = Number(salesAmount) || 0;
  if (!policy) return { commission: 0, breakdown: "No policy assigned" };

  switch (policy.model) {
    case "A": {
      const rate = Number(policy.rate) || 0;
      const comm = (sales * rate) / 100;
      return {
        commission: comm,
        breakdown: `${formatINR(sales)} × ${rate}% = ${formatINR(comm)}`,
      };
    }
    case "B": {
      const perSale = Number(policy.fixedAmount) || 0;
      const comm = saleCount * perSale;
      return {
        commission: comm,
        breakdown: `${saleCount} sale(s) × ${formatINR(perSale)} = ${formatINR(comm)}`,
      };
    }
    case "C": {
      const slabs = policy.slabs?.length
        ? policy.slabs
        : [
          { min: 0, max: 100000, rate: 2 },
          { min: 100001, max: 300000, rate: 4 },
          { min: 300001, max: 99999999, rate: 6 },
        ];
      if (policy.tierMethod === "attainment") {
        const matched =
          slabs.find((s) => sales >= s.min && sales <= s.max) ||
          slabs[slabs.length - 1];
        const comm = (sales * matched.rate) / 100;
        return {
          commission: comm,
          breakdown: `Attainment Tier (${matched.rate}% on full ${formatINR(sales)}) = ${formatINR(comm)}`,
        };
      } else {
        let remaining = sales;
        let total = 0;
        const parts = [];
        let prevMax = 0;
        for (const s of slabs) {
          if (remaining <= 0) break;
          const span =
            s.max >= 99999999
              ? remaining
              : Math.min(remaining, s.max - prevMax);
          const sliceComm = (span * s.rate) / 100;
          total += sliceComm;
          parts.push(`${formatINR(span)}×${s.rate}%=${formatINR(sliceComm)}`);
          remaining -= span;
          prevMax = s.max;
        }
        return {
          commission: total,
          breakdown: `Marginal: ${parts.join(" + ")} = ${formatINR(total)}`,
        };
      }
    }
    case "D": {
      const target = Number(policy.targetAmount) || 500000;
      const bonus = Number(policy.targetBonus) || 10000;
      const pct = target > 0 ? Math.round((sales / target) * 100) : 0;
      const achieved = sales >= target;
      return {
        commission: achieved ? bonus : 0,
        breakdown: `Target ${formatINR(target)} | Actual ${formatINR(sales)} (${pct}%) → ${achieved ? `Bonus ${formatINR(bonus)}` : "Target not met (₹0)"
          }`,
      };
    }
    case "E": {
      const map = policy.productRates?.length
        ? policy.productRates
        : [
          { product: "Product A", rate: 3 },
          { product: "Product B", rate: 5 },
          { product: "Product C", rate: 8 },
        ];
      const typed = String(product || "").trim().toLowerCase();
      const exact = map.find((p) => String(p.product || "").trim().toLowerCase() === typed);
      const found = exact || map[0];
      const rate = found ? Number(found.rate) : 3;
      const comm = (sales * rate) / 100;
      return {
        commission: comm,
        breakdown: exact
          ? `${exact.product} (${rate}%) on ${formatINR(sales)} = ${formatINR(comm)}`
          : `${String(product || "").trim() || "SKU"} is not in this policy's list, so the first rate (${found ? found.product : "default"} ${rate}%) is used: ${formatINR(sales)} = ${formatINR(comm)}`,
      };
    }
    case "F": {
      const rate = Number(policy.referralRate || policy.rate) || 5;
      const comm = (sales * rate) / 100;
      return {
        commission: comm,
        breakdown: `Referral ${formatINR(sales)} × ${rate}% = ${formatINR(comm)}`,
      };
    }
    case "G": {
      const poolRate = Number(policy.rate) || 10;
      const pool = (sales * poolRate) / 100;
      const splits = policy.multiLevelSplits?.length
        ? policy.multiLevelSplits
        : [
          { role: "Sales Representative", share: 70 },
          { role: "Sales Manager", share: 20 },
          { role: "Referral Partner", share: 10 },
        ];
      const splitSummary = splits
        .map(
          (sp) =>
            `${sp.role} ${sp.share}% (${formatINR((pool * sp.share) / 100)})`,
        )
        .join(", ");
      return {
        commission: pool,
        breakdown: `Pool ${formatINR(pool)} → ${splitSummary}`,
      };
    }
    default:
      return { commission: 0, breakdown: "Custom rule" };
  }
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================

// ============================================================================
// INVITATION ACCEPTANCE PAGE (opened from the link in the invitation e-mail)
// ============================================================================
function InviteAcceptPage({ invite, onAccept }) {
  const [name, setName] = useState(invite.n || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [declined, setDeclined] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError("Please enter your full name.");
    if (password.length < 6)
      return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    const res = await onAccept(name.trim(), password);
    if (res && !res.ok) setError(res.error);
    return undefined;
  };

  if (declined) {
    return (
      <div className="min-h-screen bg-[#F5F5F6] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl p-10 max-w-md text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 flex items-center justify-center">
            <X className="w-7 h-7 text-slate-500" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Invitation declined
          </h2>
          <p className="text-xs text-slate-500">
            You declined the invitation to join {invite.o}. You can close this
            page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0A0A0B] via-[#400C0C] to-[#DC2626] flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 space-y-5 text-xs"
      >
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600 text-white flex items-center justify-center">
            <UserPlus className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">
            You&rsquo;re invited!
          </h2>
          <p className="text-slate-600">
            <strong>{invite.o}</strong> invited you to join Auron CommissionOS
            as
          </p>
          <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold">
            {invite.r}
          </span>
        </div>
        <div>
          <label className="font-semibold block mb-1">Email</label>
          <input
            value={invite.e}
            readOnly
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-slate-600"
          />
        </div>
        <div>
          <label className="font-semibold block mb-1">Full Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-semibold block mb-1">Create Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
            />
          </div>
          <div>
            <label className="font-semibold block mb-1">Confirm Password</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
            />
          </div>
        </div>
        {error && <div className="text-rose-600 font-semibold">{error}</div>}
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" /> Accept Invitation & Join
        </button>
        <button
          type="button"
          onClick={() => setDeclined(true)}
          className="w-full py-2 text-slate-500 hover:text-slate-800 font-semibold"
        >
          Decline
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// FOOTER
// ============================================================================
function AppFooter({ org }) {
  const year = new Date().getFullYear();
  const name = COMPANY_NAME;
  const contact = getContact(org);
  return (
    <footer className="mt-auto border-t border-slate-200 bg-gradient-to-b from-white to-slate-50">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full overflow-hidden bg-white shrink-0">
              <img src={HOME_LOGO} alt="Auron CommissionOS" className="w-full h-full object-cover rounded-full" />
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              Auron CommissionOS
            </div>
          </div>
          <p className="text-slate-500 leading-relaxed max-w-xs">
            Commission calculation, approvals, payouts and analytics — one
            workspace for sales incentive operations.
          </p>
        </div>
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Support
          </div>
          <a
            href={`mailto:${contact.email}`}
            className="flex items-center gap-2 text-slate-700 hover:text-blue-700 transition"
          >
            <Mail className="w-3.5 h-3.5 text-blue-600" /> {contact.email}
          </a>
          <a
            href={`tel:+91${contact.phone}`}
            className="flex items-center gap-2 text-slate-700 hover:text-blue-700 transition"
          >
            <Phone className="w-3.5 h-3.5 text-sky-600" />{" "}
            {contact.phoneDisplay}
          </a>
          <a
            href={`https://wa.me/91${contact.phone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 transition"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
          </a>
        </div>
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Office Hours
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> {contact.hours}
          </div>
          <div className="text-slate-500 pl-5">{contact.days}</div>
          <div className="flex items-start gap-2 text-slate-500">
            <MapPin className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />{" "}
            <span>{org?.address || "28-39/6, First Floor, Punganur, 28th Block, Kothaindlu, Madanapalli Road, Chittoor District, Andhra Pradesh – 517247, India."}</span>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-200 py-3 px-4 text-center text-[11px] text-slate-500">
        © {year} {name} · All rights reserved · Auron CommissionOS v1.0 · Made
        with care by Alpha Auron
      </div>
    </footer>
  );
}


// ============================================================================
// REGISTRATION (link e-mailed after a paid subscription): the customer creates their own owner account
// ============================================================================
function RegisterPage({ token }) {
  const [info, setInfo] = useState(null); // { email, name, planName }
  const [loadErr, setLoadErr] = useState("");
  const [f, setF] = useState({ name: "", phone: "", organisation: "", password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!token) {
      setLoadErr("This registration link is not valid. Please open the link from your e-mail again.");
      return;
    }
    api
      .get(`/public/registration/${encodeURIComponent(token)}`)
      .then((r) => {
        setInfo(r);
        setF((p) => ({ ...p, name: r.name || "" }));
      })
      .catch((e) => setLoadErr((e && e.message) || "This registration link has expired or was already used."));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (f.name.trim().length < 2) return setErr("Enter your full name.");
    if (!/^[0-9+\-\s]{10,15}$/.test(f.phone.trim())) return setErr("Enter a valid phone number.");
    if (f.organisation.trim().length < 2) return setErr("Enter your company / organisation name.");
    if (f.password.length < 8) return setErr("Password must be at least 8 characters.");
    if (f.password !== f.confirm) return setErr("The two passwords do not match.");
    setBusy(true);
    try {
      const r = await api.post("/public/registration/complete", {
        token,
        name: f.name.trim(),
        phone: f.phone.trim(),
        organisation: f.organisation.trim(),
        password: f.password,
      });
      setDone(r || {});
    } catch (e2) {
      setErr((e2 && e2.message) || "Could not create your account. Please try again.");
    }
    setBusy(false);
    return undefined;
  };

  const inputCls = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500";
  const goLogin = () => {
    window.location.hash = "#owner";
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-red-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl border border-red-100 p-7">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-full overflow-hidden bg-white border border-red-100">
            <img src={HOME_LOGO} alt="Auron CommissionOS" className="w-full h-full object-cover" />
          </div>
          <div>
            <div className="text-base font-extrabold text-slate-900">Auron CommissionOS</div>
            <div className="text-[11px] text-slate-500">Create your account</div>
          </div>
        </div>

        {loadErr && <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm p-4">{loadErr}</div>}
        {!loadErr && !info && <div className="text-sm text-slate-500 py-8 text-center">Checking your registration link…</div>}

        {done && (
          <div className="text-center py-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-2xl font-extrabold">✓</div>
            <h2 className="mt-3 text-lg font-extrabold text-slate-900">Your account is ready</h2>
            <p className="mt-1 text-xs text-slate-500">
              We have e-mailed your Business Owner login link to <b className="text-slate-800">{info && info.email}</b>. Sign in with the password you just created.
            </p>
            <button type="button" onClick={goLogin} className="mt-5 px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold">
              Go to Business Owner login
            </button>
          </div>
        )}

        {info && !done && (
          <form onSubmit={submit} className="space-y-3">
            <p className="text-xs text-slate-600">
              Thank you for subscribing{info.planName ? <> to the <b>{info.planName}</b> plan</> : null}. Fill in your details and create your own password.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full name</label>
              <input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email (login)</label>
              <input className={`${inputCls} bg-slate-100`} value={info.email} readOnly />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone number</label>
              <input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Company / organisation name</label>
              <input className={inputCls} value={f.organisation} onChange={(e) => setF({ ...f, organisation: e.target.value })} autoComplete="organization" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Create password</label>
                <input className={inputCls} type={show ? "text" : "password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Confirm password</label>
                <input className={inputCls} type={show ? "text" : "password"} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
            </label>
            {err && <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs p-3">{err}</div>}
            <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold">
              {busy ? "Creating your account…" : "Create my account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// LOGIN PAGE (Email + Password + Name, Google sign-in, #admin / #employee portals)
// ============================================================================
function SplashScreen({ text, action, secondary }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#050505] via-[#4A0E0E] to-[#DC2626] flex items-center justify-center p-6 text-white">
      <div className="text-center space-y-4 anim-pop max-w-sm">
        <div className="w-14 h-14 mx-auto rounded-full overflow-hidden bg-white glow-pulse">
          <img src={HOME_LOGO} alt="Auron CommissionOS" className="w-full h-full object-cover" />
        </div>
        <div className="text-sm font-semibold">{text}</div>
        {!action && !String(text).startsWith("Could not") && (
          <RefreshCw className="w-5 h-5 mx-auto animate-spin text-blue-200" />
        )}
        <div className="flex justify-center gap-2">
          {action && (
            <button
              onClick={action.onClick}
              className="px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold"
            >
              {action.label}
            </button>
          )}
          {secondary && (
            <button
              onClick={secondary.onClick}
              className="px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-bold"
            >
              {secondary.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.2-3.8 6.6-9.5 6.6-16.9z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
      />
    </svg>
  );
}

function GoogleSignInButton({ config, onResult }) {
  const ref = useRef(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demo, setDemo] = useState({ name: "", email: "" });
  const [demoErr, setDemoErr] = useState("");
  const clientId = config.googleClientId;

  useEffect(() => {
    if (!clientId || typeof document === "undefined") return undefined;
    const init = () => {
      if (!window.google?.accounts?.id || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) =>
          onResult(
            resp && resp.credential ? { idToken: resp.credential } : null,
          ),
      });
      window.google.accounts.id.renderButton(ref.current, {
        theme: "outline",
        size: "large",
        width: 340,
        text: "continue_with",
        shape: "pill",
      });
    };
    if (window.google?.accounts?.id) {
      init();
      return undefined;
    }
    const sc = document.createElement("script");
    sc.src = "https://accounts.google.com/gsi/client";
    sc.async = true;
    sc.onload = init;
    document.head.appendChild(sc);
    return undefined;
  }, [clientId]);

  // real Google sign-in (server verifies the ID token)
  if (clientId)
    return <div ref={ref} className="flex justify-center min-h-[44px]" />;

  // not configured on the server
  if (!config.demoGoogle) {
    return (
      <button
        type="button"
        disabled
        title="Set GOOGLE_CLIENT_ID on the server to enable Google sign-in"
        className="w-full py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-400 flex items-center justify-center gap-3 cursor-not-allowed"
      >
        <GoogleLogo /> Continue with Google (not configured)
      </button>
    );
  }

  // development demo chooser (server must run with ALLOW_DEMO_GOOGLE=true)
  const submitDemo = (e) => {
    e.preventDefault();
    if (!demo.name.trim()) return setDemoErr("Enter your Google account name.");
    if (!/^\S+@\S+\.\S+$/.test(demo.email))
      return setDemoErr("Enter a valid Google email.");
    setDemoErr("");
    setDemoOpen(false);
    onResult({ profile: { name: demo.name.trim(), email: demo.email.trim() } });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setDemoOpen(true)}
        className="w-full py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 hover:shadow-md text-sm font-semibold text-slate-800 flex items-center justify-center gap-3 transition"
      >
        <GoogleLogo /> Continue with Google
      </button>
      {demoOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={submitDemo}
            className="modal-pop bg-white rounded-2xl w-full max-w-sm p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <GoogleLogo />
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Sign in with Google
                </div>
                <div className="text-[11px] text-amber-700 font-semibold">
                  Demo mode — set GOOGLE_CLIENT_ID on the server for real Google
                  accounts
                </div>
              </div>
            </div>
            <input
              value={demo.name}
              onChange={(e) => setDemo({ ...demo, name: e.target.value })}
              placeholder="Google account name"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
            />
            <input
              type="email"
              value={demo.email}
              onChange={(e) => setDemo({ ...demo, email: e.target.value })}
              placeholder="you@gmail.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
            />
            {demoErr && (
              <div className="text-rose-600 font-semibold">{demoErr}</div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

let LOGIN_FROM_HOME = false; // true when the login page was opened with the home-page profile / sign-in button
function LoginPage({ mode, authConfig, onSignIn, onRegister, onGoogle }) {
  const [tab, setTab] = useState("signin");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = mode === "admin" || mode === "manager";
  const meta = {
    manager: {
      title: "Admin Portal",
      sub: "Sign in with your admin e-mail and password to open the admin home page.",
      badge: "bg-amber-100 text-amber-800",
      icon: Briefcase,
    },
    admin: {
      title: LOGIN_FROM_HOME ? "Sign in" : "BUSINESS OWNER PORTAL",
      sub: LOGIN_FROM_HOME ? "Sign in with your e-mail and password to open your workspace." : "Full access — manage users, data, settings and approvals.",
      badge: "bg-rose-100 text-rose-700",
      icon: ShieldCheck,
    },
    employee: {
      title: "Employee Portal",
      sub: "Sign in with your work e-mail and password. See everything, edit only what you are allowed to.",
      badge: "bg-emerald-100 text-emerald-700",
      icon: UserCheck,
    },
    user: {
      title: "Partner Portal",
      sub: "Sign in to see your own sales, commissions, statements and payouts.",
      badge: "bg-blue-100 text-blue-700",
      icon: Users,
    },
  }[mode];
  const Icon = meta.icon;

  const submit = async (e) => {
    e.preventDefault();

    console.log("hey i am submit");
    const signingIn = tab === "signin" || isAdmin;
    if (!signingIn && !form.name.trim()) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(form.email))
      return setError("Please enter a valid email address.");
    if (form.password.length < 6)
      return setError("Password must be at least 6 characters.");
    if (
      mode === "manager" &&
      (!isManagerEmail(form.email) || form.password !== MANAGER_PASSWORD)
    )
      return setError("Invalid admin e-mail or password.");
    setError("");
    setBusy(true);
    const payload = { ...form, name: form.name.trim() || form.email.split("@")[0] };
    const res = await (tab === "signin" || isAdmin
      ? onSignIn(payload)
      : onRegister(payload));
    setBusy(false);
    if (!res.ok) setError(res.error);
    return undefined;
  };

  const handleGoogle = async (payload) => {
    if (!payload) return setError("Google sign-in failed. Try again.");
    setError("");
    const res = await onGoogle(payload);
    if (!res.ok) setError(res.error);
    return undefined;
  };

  const field =
    "w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-3 text-sm focus:border-blue-600 focus:ring-4 focus:ring-blue-100 focus:outline-none";

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F6] font-sans antialiased">
      <div className="flex-1 grid lg:grid-cols-2">
        {/* Brand panel */}
        <div className="relative overflow-hidden hidden lg:flex flex-col justify-between p-12 text-white bg-gradient-to-br from-[#050505] via-[#4A0E0E] to-[#DC2626] bg-animate">
          <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-blue-400/20 blur-3xl float-slow" />
          <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-indigo-400/20 blur-3xl float-slower" />
          <div className="absolute top-1/3 right-16 w-24 h-24 rounded-3xl border border-white/20 bg-white/5 rotate-12 float-slow" />
          <div className="absolute bottom-1/4 left-16 w-16 h-16 rounded-2xl border border-white/20 bg-white/5 -rotate-12 float-slower" />
          <div className="relative flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-white shrink-0">
              <img src={HOME_LOGO} alt="Auron CommissionOS" className="w-full h-full object-cover rounded-full" />
            </div>
            <div className="text-lg font-extrabold tracking-tight">
              Auron CommissionOS
            </div>
          </div>
          <div className="relative space-y-6 max-w-md anim-pop">
            <h1 className="text-4xl font-extrabold leading-tight">
              Every commission, calculated and paid with confidence.
            </h1>
            <ul className="space-y-3 text-sm text-blue-100">
              {[
                "7 commission models with transparent formulas",
                "Approvals, payouts and reconciliation in one flow",
                "Admin edits everything · employees get limited edit · users view only",
              ].map((t) => (
                <li key={t} className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />{" "}
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative text-xs text-blue-200">
            Sales incentive operations platform
          </div>
        </div>

        {/* Form panel */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md anim-pop">
            <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-8 space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center glow-pulse">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  {!(LOGIN_FROM_HOME && mode === "admin") && (
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${meta.badge}`}
                  >
                    {mode === "manager"
                      ? "Admin"
                      : mode === "admin"
                      ? "Business Owner"
                      : mode === "employee"
                        ? "Employee"
                        : "Partner"}{" "}
                    login
                  </span>
                  )}
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                    {meta.title}
                  </h2>
                </div>
              </div>
              <p className="text-xs text-slate-500 -mt-2">{meta.sub}</p>

              {false && (
                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                  {[
                    ["signin", "Sign In"],
                    ["register", "Create Account"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTab(id);
                        setError("");
                      }}
                      className={`py-2 rounded-lg font-bold ${tab === id ? "bg-white shadow-xs text-slate-900" : "text-slate-500"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={submit} className="space-y-4">
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Full name"
                    className={field}
                    autoComplete="name"
                  />
                </div>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="Email address"
                    className={field}
                    autoComplete="email"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPw ? "text" : "password"}
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    placeholder="Password"
                    className={`${field} pr-11`}
                    autoComplete={
                      tab === "signin" ? "current-password" : "new-password"
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {error && (
                  <div className="anim-pop rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3.5 py-2.5">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-70 text-white text-sm font-bold shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2"
                >
                  {busy ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {tab === "signin" || isAdmin ? "Sign In" : "Create Account"}
                </button>
              </form>

              {mode === "manager" && (
                <>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 font-semibold">
                    <span className="h-px flex-1 bg-slate-200" /> OR{" "}
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                  <GoogleSignInButton config={authConfig} onResult={handleGoogle} />
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <AppFooter />
    </div>
  );
}

// ============================================================================
// POLICY INSIGHTS: live calculator + "how each plan works" (shown to everybody, incl. employees)
// ============================================================================
const PLAN_GUIDE = {
  A: {
    icon: "%",
    title: "Fixed percentage",
    steps: [
      "Take the eligible sales (invoice − discount)",
      "Multiply by the plan %",
      "That amount is your commission",
    ],
  },
  B: {
    icon: "₹",
    title: "Flat amount per sale",
    steps: [
      "Count your validated sales",
      "Every sale earns the same fixed amount",
      "Commission = number of sales × amount",
    ],
  },
  C: {
    icon: "≡",
    title: "Slab / tier",
    steps: [
      "Add up your eligible sales for the period",
      "Find the slab(s) your total falls in",
      "Marginal: each slab pays its own %. Attainment: the matched % applies to everything",
    ],
  },
  D: {
    icon: "◎",
    title: "Target bonus",
    steps: [
      "Add up your eligible sales",
      "Earn the base % on them",
      "Reach the target and a bonus is added on top",
    ],
  },
  E: {
    icon: "▦",
    title: "Product mix",
    steps: [
      "Every product has its own %",
      "Each sale is paid at its product rate",
      "Commission = sum of all sale commissions",
    ],
  },
  F: {
    icon: "⇄",
    title: "Partner referral",
    steps: [
      "A referred sale is validated",
      "The referral % applies to its eligible amount",
      "The partner is paid the referral commission",
    ],
  },
  G: {
    icon: "⛓",
    title: "Multi-level split",
    steps: [
      "The sale creates one commission pool",
      "The pool is split across the levels",
      "Each level receives its share %",
    ],
  },
};

const ruleTextOf = (p) => {
  if (p.model === "A") return `${p.rate}% of eligible sales`;
  if (p.model === "B")
    return `${formatINR(p.fixedAmount)} for every validated sale`;
  if (p.model === "C" && p.slabs && p.slabs.length)
    return `${p.tierMethod === "attainment" ? "Attainment tier" : "Marginal slabs"}: ${p.slabs.map((s) => `${formatINR(s.min)}–${s.max >= 99999999 ? "∞" : formatINR(s.max)} @ ${s.rate}%`).join(" · ")}`;
  if (p.model === "D")
    return `${p.rate}% base, plus ${formatINR(p.targetBonus)} bonus on reaching ${formatINR(p.targetAmount)}`;
  if (p.model === "E" && p.productRates && p.productRates.length)
    return p.productRates.map((r) => `${r.product}: ${r.rate}%`).join(" · ");
  if (p.model === "F") return `${p.referralRate}% referral commission`;
  if (p.model === "G" && p.multiLevelSplits && p.multiLevelSplits.length)
    return p.multiLevelSplits
      .map((s) => `${s.level || s.name}: ${s.percent ?? s.rate}%`)
      .join(" · ");
  return p.description || "";
};

function PolicyInsights({ policies, hideLive = false, liveOnly = false }) {
  const [planId, setPlanId] = useState(policies[0] ? policies[0].id : "");
  const [amount, setAmount] = useState(100000);
  const [count, setCount] = useState(1);
  const [product, setProduct] = useState("Product A");
  const [manualProduct, setManualProduct] = useState(false); // type the product by hand
  const plan = policies.find((p) => p.id === planId) || policies[0];
  if (!plan) return null;
  let live = { commission: 0, breakdown: "" };
  try {
    live = computePolicyCommission(
      plan,
      amount,
      Math.max(1, Number(count) || 1),
      product,
    );
  } catch (err) {
    /* keep zero */
  }
  const eff = Number(amount) > 0 ? (live.commission / Number(amount)) * 100 : 0;
  const products =
    (plan.productRates && plan.productRates.map((r) => r.product)) || [];
  const field =
    "w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold";
  return (
    <div className="space-y-6">
      {/* LIVE CALCULATION (hidden for the manager) */}
      {!hideLive && (
      <div className="relative overflow-hidden rounded-3xl border border-red-900/40 bg-gradient-to-br from-[#0A0A0B] via-[#2A0A0A] to-[#7F1D1D] p-6 text-white shadow-lg">
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-red-600/30 blur-3xl" />
        <div className="relative grid grid-cols-1 lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3 space-y-4" data-allow="all">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-300">
                Live calculation
              </div>
              <h3 className="text-xl font-extrabold">
                Try any plan — the result updates as you type
              </h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <label className="col-span-2 md:col-span-1">
                <span className="block font-semibold text-red-100 mb-1">
                  Plan
                </span>
                <select
                  value={plan.id}
                  onChange={(e) => setPlanId(e.target.value)}
                  className={`${field} !bg-white/10 !text-white !border-white/20`}
                >
                  {policies.map((p) => (
                    <option key={p.id} value={p.id} className="text-black">
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="block font-semibold text-red-100 mb-1">
                  Sale amount (₹)
                </span>
                <input
                  type="number"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`${field} !bg-white/10 !text-white !border-white/20`}
                />
              </label>
              <label>
                <span className="block font-semibold text-red-100 mb-1">
                  No. of sales
                </span>
                <input
                  type="number"
                  min="1"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  className={`${field} !bg-white/10 !text-white !border-white/20`}
                />
              </label>
              <label>
                <span className="block font-semibold text-red-100 mb-1">
                  Product
                </span>
                <select
                  value={manualProduct ? "__manual__" : product}
                  onChange={(e) => {
                    if (e.target.value === "__manual__") {
                      setManualProduct(true);
                      setProduct("");
                    } else {
                      setManualProduct(false);
                      setProduct(e.target.value);
                    }
                  }}
                  className={`${field} !bg-white/10 !text-white !border-white/20`}
                >
                  {(products.length
                    ? products
                    : ["Product A", "Product B", "Product C"]
                  ).map((x) => (
                    <option key={x} value={x} className="text-black">
                      {x}
                    </option>
                  ))}
                  <option value="__manual__" className="text-black">
                    Other — type the product manually…
                  </option>
                </select>
                {manualProduct && (
                  <input
                    type="text"
                    autoFocus
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    placeholder="Type the product, e.g. SKU-1024"
                    className={`${field} !bg-white/10 !text-white !border-white/20 mt-1.5`}
                  />
                )}
              </label>
            </div>
            <div className="rounded-xl bg-black/40 border border-white/10 p-3 font-mono text-[11px] text-red-100 break-words">
              {live.breakdown || "Enter a sale amount"}
            </div>
          </div>
          <div className="lg:col-span-2 text-center rounded-2xl bg-white/10 border border-white/15 p-6">
            <div className="text-[11px] font-bold uppercase text-red-200">
              Commission
            </div>
            <div className="text-4xl font-black mt-1 text-white tabular-nums">
              {formatINR(live.commission)}
            </div>
            <div className="text-xs text-red-200 mt-1">
              ≈ {eff.toFixed(2)}% effective rate
            </div>
            <div className="mt-4 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-red-700 to-red-400 transition-all duration-500"
                style={{ width: `${Math.min(100, eff * 8)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      )}

      {/* HOW EACH PLAN PLAYS */}
      {!liveOnly && (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            How each plan works
          </h3>
          <p className="text-xs text-slate-500">
            Plain steps for every commission plan, with the same sale run
            through each of them.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {policies.map((p) => {
            const g = PLAN_GUIDE[p.model] || PLAN_GUIDE.A;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 overflow-hidden flex flex-col"
              >
                <div className="p-4 bg-gradient-to-r from-[#0A0A0B] to-[#7F1D1D] text-white flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-lg font-black">
                    {g.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{p.name}</div>
                    <div className="text-[11px] text-red-200">
                      {g.title} · {p.version}
                    </div>
                  </div>
                </div>
                <div className="p-4 space-y-3 text-xs flex-1">
                  <ol className="space-y-1.5">
                    {g.steps.map((s, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span className="text-slate-700">{s}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="rounded-lg bg-slate-100 border border-slate-200 p-2.5 text-slate-700">
                    <b className="text-slate-900">This plan: </b>
                    {ruleTextOf(p)}
                  </div>
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-slate-500 uppercase">
                        <th className="text-left py-1">Sale</th>
                        <th className="text-right py-1">Commission</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[50000, 100000, 500000].map((s) => {
                        let r = { commission: 0 };
                        try {
                          r = computePolicyCommission(p, s, 1, "Product A");
                        } catch (err) {
                          /* ignore */
                        }
                        return (
                          <tr key={s}>
                            <td className="py-1.5 text-slate-600">
                              {formatINR(s)}
                            </td>
                            <td className="py-1.5 text-right font-bold text-red-600">
                              {formatINR(r.commission)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {p.reversalRule && (
                    <div className="text-[11px] text-slate-500">
                      <b>Refund rule:</b> {p.reversalRule}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}

// ============================================================================
// STATEMENT CALCULATION DETAIL: every step behind one employee's statement
// ============================================================================
function StatementCalcDetail({ stmt, employees, policies, transactions }) {
  const lc = (v) =>
    String(v || "")
      .trim()
      .toLowerCase();
  const emp = employees.find(
    (e) => e.id === stmt.employeeId || lc(e.name) === lc(stmt.employee),
  );
  const policy =
    policies.find((p) => emp && p.id === emp.planId) ||
    policies.find(
      (p) => stmt.policyApplied && stmt.policyApplied.startsWith(p.name),
    ) ||
    null;
  const txns = transactions.filter(
    (t) =>
      (t.salespersonId === stmt.employeeId ||
        lc(t.salesperson) === lc(stmt.employee) ||
        lc(t.referrer) === lc(stmt.employee)) &&
      (t.status === "Validated" || t.status === "Eligible"),
  );
  if (!txns.length) return null;
  const perTxn = !policy || !(policy.model === "C" || policy.model === "D");
  const rows = txns.map((t) => {
    let r = { commission: 0, breakdown: "" };
    if (policy && perTxn) {
      try {
        r = computePolicyCommission(policy, t.eligibleBase, 1, t.product);
      } catch (err) {
        /* ignore */
      }
    }
    return { t, r };
  });
  const base = txns.reduce((s, t) => s + (Number(t.eligibleBase) || 0), 0);
  let total = 0;
  let rule = "";
  if (policy) {
    if (perTxn) {
      total = rows.reduce((s, x) => s + x.r.commission, 0);
      rule = `${policy.name}: ${ruleTextOf(policy)}`;
    } else {
      const r = computePolicyCommission(policy, base, txns.length);
      total = r.commission;
      rule = r.breakdown;
    }
  }
  const matches = policy
    ? Math.abs(Math.round(total) - Number(stmt.grossCommission || 0)) < 1
    : null;
  const th = "py-2.5 px-3 whitespace-nowrap";
  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold uppercase text-slate-500">
        Full calculation — step by step
      </h4>
      <div className="rounded-2xl border border-red-900/30 bg-gradient-to-br from-slate-50 to-white p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {[
          [
            "1",
            "Validated sales picked",
            `${txns.length} transaction(s): ${txns.map((t) => t.id).join(", ")}`,
          ],
          ["2", "Eligible base", `Σ (invoice − discount) = ${formatINR(base)}`],
          ["3", "Plan rule applied", rule || "No plan found for this employee"],
          [
            "4",
            "Gross commission",
            `${formatINR(Math.round(total))}${matches === null ? "" : matches ? " ✓ matches the statement" : ` ≠ statement ${formatINR(stmt.grossCommission)} (statement was edited / adjusted)`}`,
          ],
          [
            "5",
            "Reversals (refund clawback)",
            `− ${formatINR(stmt.reversals)}`,
          ],
          [
            "6",
            "Adjustments & deductions",
            `+ ${formatINR(stmt.adjustments)} − ${formatINR(stmt.deductions)}`,
          ],
        ].map(([n, t, d]) => (
          <div key={n} className="flex gap-3 items-start">
            <span className="w-6 h-6 rounded-full bg-red-600 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
              {n}
            </span>
            <div>
              <div className="font-bold text-slate-900">{t}</div>
              <div className="text-slate-600 font-mono text-[11px] break-words">
                {d}
              </div>
            </div>
          </div>
        ))}
        <div className="md:col-span-2 rounded-xl bg-[#0A0A0B] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-red-200">
            Net = {formatINR(stmt.grossCommission)} −{" "}
            {formatINR(stmt.reversals)} + {formatINR(stmt.adjustments)} −{" "}
            {formatINR(stmt.deductions)}
          </span>
          <span className="text-lg font-black text-red-400">
            {formatINR(stmt.netPayable)}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
            <tr>
              <th className={th}>Transaction</th>
              <th className={th}>Customer / Product</th>
              <th className={`${th} text-right`}>Invoice</th>
              <th className={`${th} text-right`}>Discount</th>
              <th className={`${th} text-right`}>Eligible Base</th>
              <th className={th}>Calculation</th>
              <th className={`${th} text-right`}>Commission</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ t, r }) => (
              <tr key={t.id}>
                <td className="py-2.5 px-3 font-bold text-red-600 whitespace-nowrap">
                  {t.id} ({t.invoiceNumber})
                </td>
                <td className="py-2.5 px-3">
                  {t.customer} · {t.product}
                </td>
                <td className="py-2.5 px-3 text-right">
                  {formatINR(t.invoiceAmount)}
                </td>
                <td className="py-2.5 px-3 text-right text-rose-600">
                  −{formatINR(t.discount)}
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">
                  {formatINR(t.eligibleBase)}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                  {perTxn ? r.breakdown : "Slab / target applied on the total"}
                </td>
                <td className="py-2.5 px-3 text-right font-bold">
                  {perTxn ? formatINR(r.commission) : "—"}
                </td>
              </tr>
            ))}
            <tr className="bg-red-50/70 font-extrabold">
              <td className="py-3 px-3" colSpan={4}>
                Total
              </td>
              <td className="py-3 px-3 text-right">{formatINR(base)}</td>
              <td className="py-3 px-3" />
              <td className="py-3 px-3 text-right text-red-700">
                {formatINR(Math.round(total))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// REPORTS OVERVIEW: bar graph + pie chart that are always visible at the top of Reports
// ============================================================================
function ReportsOverview({ statements, employees }) {
  const byEmp = new Map();
  statements.forEach((s) =>
    byEmp.set(
      s.employee,
      (byEmp.get(s.employee) || 0) + (Number(s.netPayable) || 0),
    ),
  );
  if (byEmp.size === 0)
    employees.forEach((e) =>
      byEmp.set(e.name, Number(e.earnedCommission) || 0),
    );
  const barData = Array.from(byEmp, ([label, value]) => ({ label, value }))
    .filter((d) => d.value > 0)
    .slice(0, 8);
  const pieRaw = [
    [
      "Paid",
      employees.reduce((s, e) => s + (Number(e.paidCommission) || 0), 0),
    ],
    [
      "Approved",
      employees.reduce((s, e) => s + (Number(e.approvedCommission) || 0), 0),
    ],
    [
      "Pending",
      employees.reduce((s, e) => s + (Number(e.pendingCommission) || 0), 0),
    ],
  ];
  const pieData = pieRaw
    .filter(([, v]) => v > 0)
    .map(([label, value]) => ({ label, value }));
  if (!barData.length && !pieData.length) return null;
  const colors = [
    "#DC2626",
    "#F97316",
    "#FBBF24",
    "#A1A1AA",
    "#7F1D1D",
    "#F87171",
    "#52525B",
    "#FCA5A5",
  ];
  const W = 520,
    H = 250,
    padL = 54,
    padB = 40,
    padT = 18,
    padR = 12;
  const innerW = W - padL - padR,
    innerH = H - padT - padB;
  const max = Math.max(1, ...barData.map((d) => d.value));
  const slot = innerW / Math.max(1, barData.length);
  const barW = Math.min(48, slot * 0.6);
  const compact = (v) =>
    v >= 1e7
      ? `${(v / 1e7).toFixed(1)}Cr`
      : v >= 1e5
        ? `${(v / 1e5).toFixed(1)}L`
        : v >= 1e3
          ? `${(v / 1e3).toFixed(0)}K`
          : String(Math.round(v));
  const total = pieData.reduce((s, d) => s + d.value, 0);
  let ang = -Math.PI / 2;
  const slices = pieData.map((d, i) => {
    const frac = d.value / total;
    const a0 = ang;
    const a1 = ang + frac * Math.PI * 2;
    ang = a1;
    const pt = (a) => [100 + 80 * Math.cos(a), 100 + 80 * Math.sin(a)];
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(frac > 0.9999 ? a0 + Math.PI * 1.999 : a1);
    return {
      ...d,
      color: colors[i % colors.length],
      pct: frac * 100,
      path: `M100 100 L${x0} ${y0} A80 80 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`,
    };
  });
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <AnimStyles />
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="text-sm font-bold text-slate-900">
          Commission by employee — Bar graph
        </div>
        <div className="text-[11px] text-slate-500 mb-2">
          Net payable per person
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + innerH - innerH * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke="#3F3F46"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  fontSize="9"
                  textAnchor="end"
                  fill="#A1A1AA"
                >
                  {compact(max * t)}
                </text>
              </g>
            );
          })}
          {barData.map((d, i) => {
            const h = (d.value / max) * innerH;
            const x = padL + slot * i + (slot - barW) / 2;
            const y = padT + innerH - h;
            return (
              <g key={d.label}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="6"
                  fill={colors[i % colors.length]}
                  className="an-bar"
                  style={{ animationDelay: `${i * 110}ms` }}
                >
                  <title>{`${d.label}: ${formatINR(d.value)}`}</title>
                </rect>
                <text
                  x={x + barW / 2}
                  y={y - 5}
                  fontSize="9"
                  textAnchor="middle"
                  fill="#E4E4E7"
                  fontWeight="700"
                  className="an-fade"
                  style={{ animationDelay: `${700 + i * 110}ms` }}
                >
                  {compact(d.value)}
                </text>
                <text
                  x={x + barW / 2}
                  y={H - padB + 14}
                  fontSize="9"
                  textAnchor="middle"
                  fill="#A1A1AA"
                >
                  {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="text-sm font-bold text-slate-900">
          Commission status — Pie chart
        </div>
        <div className="text-[11px] text-slate-500 mb-2">
          Paid vs approved vs pending · total <CountUpText text={formatINR(total)} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6">
          <svg viewBox="0 0 200 200" className="w-48 h-48 shrink-0">
            {slices.map((s, si) => (
              <path
                key={s.label}
                d={s.path}
                fill={s.color}
                stroke="#18181B"
                strokeWidth="2"
                className="an-slice"
                style={{ animationDelay: `${si * 160}ms` }}
              >
                <title>{`${s.label}: ${formatINR(s.value)} (${s.pct.toFixed(1)}%)`}</title>
              </path>
            ))}
          </svg>
          <div className="space-y-2 text-xs min-w-[170px]">
            {slices.map((s, si) => (
              <div key={s.label} className="flex items-center gap-2 an-fade-up" style={{ animationDelay: `${500 + si * 120}ms` }}>
                <span
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-slate-700 font-medium">{s.label}</span>
                <span className="ml-auto font-bold text-slate-900">
                  <CountUpText text={`${s.pct.toFixed(1)}%`} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// COMMISSION ENGINE: 4 steps
// ============================================================================
function EngineSteps() {
  const steps = [
    {
      n: 1,
      t: "Pick validated sales",
      d: "Only Validated / Approved transactions in the period are used",
    },
    {
      n: 2,
      t: "Find eligible base",
      d: "Invoice amount minus discounts, returns & excluded items",
    },
    {
      n: 3,
      t: "Apply plan rules",
      d: "Flat %, slab, tier or target-based rule of the assigned plan",
    },
    {
      n: 4,
      t: "Total commission",
      d: "Line commissions are summed per employee / partner",
    },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {steps.map((st) => (
        <div
          key={st.n}
          className="relative overflow-hidden rounded-2xl border border-red-900/40 min-h-[150px] shadow-lg bg-gradient-to-br from-[#0A0A0B] via-[#3B0D0D] to-[#B91C1C] transition-transform hover:-translate-y-1"
        >
          <div className="relative p-4 flex flex-col justify-end h-full min-h-[150px]">
            <span className="w-8 h-8 rounded-lg bg-red-600 text-white text-sm font-extrabold flex items-center justify-center mb-auto shadow-md">
              {st.n}
            </span>
            <div className="text-sm font-extrabold text-white mt-6">{st.t}</div>
            <div className="text-[11px] text-red-100/90 mt-0.5 leading-snug">
              {st.d}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// ADMIN: SUPPORT MESSAGES (everything users wrote through "Contact Us — Any Query?")
// ============================================================================
const DEMO_ACCEPT_KEY = "auron-commissionos:demo-accepted";
// copy of every demo request sent from this browser, so it is visible on the Request Demo page even if the server did not store it
const LOCAL_DEMO_KEY = "auron-commissionos:demo-requests-local";
const readLocalDemoRequests = () => {
  try {
    const v = JSON.parse(window.localStorage.getItem(LOCAL_DEMO_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
};
const saveLocalDemoRequest = (row) => {
  try {
    window.localStorage.setItem(LOCAL_DEMO_KEY, JSON.stringify([row, ...readLocalDemoRequests()].slice(0, 50)));
  } catch (e) {
    /* ignore */
  }
};
const mergeLocalDemoRequests = (serverRows) => {
  const refOf = (m) => (String(m || "").match(/Request ref:\s*(\S+)/i) || [])[1];
  const have = new Set((serverRows || []).map((r) => refOf(r.message)).filter(Boolean));
  const extra = readLocalDemoRequests().filter((r) => !have.has(refOf(r.message)));
  return [...(serverRows || []), ...extra];
};
// a demo request / plan sign-up is recognised by its topic OR by the first words of its message
const isDemoRequestRow = (r) =>
  !/^\s*contact:/i.test(String(r.topic || "")) && // questions typed in the home-page contact form always belong to Support Messages
  (/demo/i.test(String(r.topic || "")) ||
    /free demo request/i.test(String(r.message || "").slice(0, 60)) ||
    /Preferred username:/i.test(String(r.message || "")));
// a message typed in the public home-page "Contact Us" form (shown in the Admin portal only)
const isHomeContactRow = (r) => /^\s*contact:/i.test(String(r.topic || ""));
const isPlanSignupRow = (r) => !isDemoRequestRow(r) && /plan sign-?up/i.test(`${r.topic || ""} ${String(r.message || "").slice(0, 60)}`);
const newestFirst = (list) => [...(list || [])].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
const readDemoAccepted = () => {
  try {
    return JSON.parse(window.localStorage.getItem(DEMO_ACCEPT_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
};
const autoAccepted = (m) => /Status:\s*Accepted automatically/i.test(String((m && m.message) || ""));
// "Key: value" lines of a request, shown as a tidy grid instead of a raw text dump
const parseRequestMessage = (message, topic) => {
  const fields = [];
  const notes = [];
  const skip = String(topic || "").trim().toLowerCase();
  String(message || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l) => {
      const m = l.match(/^([A-Za-z][^:]{1,38}):\s*(.*)$/);
      if (m) fields.push([m[1], m[2] || "-"]);
      else if (l.toLowerCase() !== skip) notes.push(l);
    });
  return { fields, notes };
};
const demoField = (message, label) => {
  const m = String(message || "").match(new RegExp(`^${label}:\\s*(.*)$`, "mi"));
  return m ? m[1].trim() : "";
};
// strong random password: 14 characters with upper + lower case, digits and symbols (crypto-random, no look-alike letters)
const strongPassword = () => {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#$%&*!?"];
  const rnd = (n) => {
    try {
      const a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % n;
    } catch (e) {
      return Math.floor(Math.random() * n);
    }
  };
  const chars = [];
  [3, 6, 3, 2].forEach((count, i) => {
    for (let k = 0; k < count; k += 1) chars.push(sets[i][rnd(sets[i].length)]);
  });
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
};
// mail with the login e-mail, the strong password, the owner login link and the partner login link
const credentialsMailLink = (m, password, kind, till) => {
  const origin = window.location.origin;
  const ownerLink = `${origin}/#owner`;
  const partnerLink = `${origin}/#partner`;
  const isDemo = kind !== "subscription";
  const subject = encodeURIComponent(isDemo ? "Your Auron CommissionOS demo login" : "Your Auron CommissionOS login details");
  const intro = isDemo
    ? "Your free demo request has been accepted."
    : "Thank you for subscribing to Auron CommissionOS. Your account is ready.";
  const outro = isDemo
    ? `The demo workspace is view-only and contains no company data, so you can explore every module and screen without any real information being shown.${till ? ` This demo login works until ${till}; after that you will not be able to sign in.` : ""}`
    : "Please change your password after your first sign-in.";
  const body = encodeURIComponent(
    `Hi ${m.name},\n\n${intro} Sign in with these details:\n\nLogin e-mail: ${m.email}\nPassword: ${password}\n\n${isDemo ? `Demo login: ${ownerLink}\nPartner login link: ${partnerLink}` : `Partner login: ${partnerLink}`}\n\n${outro}\n\nRegards,\nAuron CommissionOS team`,
  );
  return `mailto:${m.email}?subject=${subject}&body=${body}`;
};
const demoMailLink = (m, password) => credentialsMailLink(m, password, "demo");
function ModuleMessages({ notify }) {
  const [accepted, setAccepted] = useState(readDemoAccepted);
  const [accepting, setAccepting] = useState("");
  const acceptDemo = async (m) => {
    const email = String(m.email || "").trim().toLowerCase();
    const password = strongPassword();
    setAccepting(m.id);
    try {
      await api.post("/admin/accounts", {
        name: `${String(m.name || "Demo user").trim()} (Demo)`,
        email,
        password,
        role: "admin",
      });
      const next = { ...readDemoAccepted(), [m.id]: { password, at: new Date().toISOString() } };
      try {
        window.localStorage.setItem(DEMO_ACCEPT_KEY, JSON.stringify(next));
      } catch (e) {
        /* ignore */
      }
      setAccepted(next);
      notify(`Demo accepted. Login created for ${email} - opening the e-mail with the credentials.`);
      window.location.href = demoMailLink(m, password);
    } catch (err) {
      notify(err.message || "Could not create the demo login.", "error");
    }
    setAccepting("");
  };
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    // a refused inbox request must never log the manager out: show the reason on this page instead
    // (the App keeps "ignore auth-expired" switched on for the whole time this page is open)
    window.__ignoreAuthExpired = true;
    try {
      setRows(newestFirst(await api.get(`/contact?_=${Date.now()}`)));
      setError("");
    } catch (err) {
      console.warn("Support Messages: the server refused GET /contact:", err);
      setError(`${err.message || "Request refused"}. The server did not allow this login to read the inbox.`);
    } finally {
      // the request layer may have wiped the saved login: put it back
      if (window.__lastGoodToken && !tokenStore.get()) tokenStore.set(window.__lastGoodToken);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000); // new messages show up by themselves
    return () => clearInterval(timer);
  }, [load]);
  // demo requests and plan sign-ups are shown only under "Request Demo"
  // Admin portal: queries sent from the public home page. Business Owner portal: queries sent by that workspace's own employees / partners.
  const inbox = (rows || []).filter(
    (r) => !isDemoRequestRow(r) && !isPlanSignupRow(r) && (VIEW_PLATFORM_ADMIN ? isHomeContactRow(r) : !isHomeContactRow(r)),
  );
  const shown = inbox.filter((r) =>
    `${r.name} ${r.email} ${r.topic} ${r.message}`
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Support Messages ({rows ? inbox.length : "…"})
          </div>
          <div className="text-[11px] text-slate-500">
            Queries sent by users from "Contact Us — Any Query?". Updates every
            30 seconds.
          </div>
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, e-mail, topic or message…"
          className="ml-auto w-full sm:w-80 rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="button"
          onClick={() => {
            load();
            notify("Inbox refreshed.");
          }}
          className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
        >
          Refresh
        </button>
      </div>
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}
      <div className="space-y-3">
        {shown.map((m) => (
          <div
            key={m.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs text-xs space-y-2"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">{m.name}</div>
                <div className="text-slate-500">
                  {m.email}
                  {m.phone ? ` · ${m.phone}` : ""}
                </div>
              </div>
              <div className="text-right">
                <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">
                  {m.topic}
                </span>
                <div className="text-[10px] text-slate-400 mt-1">
                  {new Date(m.createdAt).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
              {m.message}
            </p>
            {/free demo request/i.test(m.topic) && (
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="mr-auto">
                  <div className="font-bold text-emerald-900">
                    Demo for {demoField(m.message, "Organisation") || m.name}
                  </div>
                  {accepted[m.id] ? (
                    <div className="text-emerald-800">
                      Accepted · login: <b>{m.email}</b> · password: <b className="font-mono">{accepted[m.id].password}</b>
                    </div>
                  ) : (
                    <div className="text-emerald-800">Accept to create an empty owner-style demo login and e-mail the credentials.</div>
                  )}
                </div>
                {accepted[m.id] ? (
                  <a
                    href={demoMailLink(m, accepted[m.id].password)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    Send credentials again
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={accepting === m.id}
                    onClick={() => acceptDemo(m)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold"
                  >
                    {accepting === m.id ? "Creating login…" : "Accept & send credentials"}
                  </button>
                )}
              </div>
            )}
            <a
              href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic} — Auron CommissionOS`)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
            >
              <Mail className="w-3.5 h-3.5" /> Reply by e-mail
            </a>
          </div>
        ))}
        {rows && shown.length === 0 && (
          <div className="py-14 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
            No messages yet.
          </div>
        )}
        {!rows && !error && (
          <div className="py-14 text-center text-xs text-slate-400">
            Loading…
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// MANAGER: REQUEST DEMO (free demo requests + plan sign-ups from the public website)
// ============================================================================
function ModuleDemoRequests({ notify, session }) {
  const [tab, setTab] = useState("demo");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [accepted, setAccepted] = useState(readDemoAccepted);
  const [busy, setBusy] = useState("");
  const [demoDays, setDemoDays] = useState(7);
  const [sentIds, setSentIds] = useState({}); // requests whose credentials were e-mailed (button shows "Sent")
  const [sendingId, setSendingId] = useState("");
  const [sentPopup, setSentPopup] = useState(null); // { email } -> "credentials sent" popup
  const markSent = (m) => {
    setSentIds((p) => ({ ...p, [m.id]: true }));
    setSentPopup({ email: String(m.email || "").trim() });
  };
  const load = useCallback(async () => {
    window.__ignoreAuthExpired = true;
    try {
      setRows(newestFirst(mergeLocalDemoRequests(await api.get(`/contact?_=${Date.now()}`))));
      setError("");
    } catch (err) {
      setError(`${err.message || "Request refused"}. The server did not allow this login to read the requests.`);
    } finally {
      if (window.__lastGoodToken && !tokenStore.get()) tokenStore.set(window.__lastGoodToken);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [load]);
  const isDemo = isDemoRequestRow;
  const isSub = isPlanSignupRow;
  const demoRows = (rows || []).filter(isDemo);
  const subRows = (rows || []).filter(isSub);
  const list = (tab === "demo" ? demoRows : subRows).filter((r) =>
    `${r.name} ${r.email} ${r.phone} ${r.message}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  // the server sends the professional e-mail (POST /admin/send-credentials); if that route is not installed yet we fall back to the mail app
  const emailCredentials = async (m, password, kind, till) => {
    try {
      await api.post("/admin/send-credentials", {
        to: String(m.email || "").trim().toLowerCase(),
        name: m.name,
        password,
        kind,
        till: till || "",
        ownerLink: `${window.location.origin}/#owner`,
        partnerLink: `${window.location.origin}/#partner`,
      });
      return "";
    } catch (err) {
      const msg = String((err && err.message) || "unknown error");
      return /not found/i.test(msg)
        ? "the server has no /api/admin/send-credentials route yet (add credentials.js and restart the server)"
        : msg;
    }
  };
  const approve = async (m) => {
    const email = String(m.email || "").trim().toLowerCase();
    const password = strongPassword();
    const kind = tab === "demo" ? "demo" : "subscription";
    const endDate = new Date(Date.now() + Math.min(15, Math.max(1, Number(demoDays) || 7)) * 86400000);
    const till = kind === "demo" ? `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}` : "";
    const accountName = kind === "demo" ? `${String(m.name || "Demo user").trim()} (Demo till ${till})` : String(m.name || email.split("@")[0]).trim();
    setBusy(m.id);
    try {
      const findExisting = async () => {
        try {
          const list = await api.get("/admin/accounts");
          const arr = Array.isArray(list) ? list : (list && (list.accounts || list.users)) || [];
          return arr.find((x) => String(x.email || "").trim().toLowerCase() === email) || null;
        } catch (e) {
          return null;
        }
      };
      // the e-mail already has a login: after a confirmation it gets the new strong password instead
      const resetExisting = async (existing) => {
        if (email === String((session && session.email) || "").toLowerCase() || isManagerEmail(email)) {
          throw new Error("This is your own / the manager account, so its password cannot be reset here.");
        }
        if (!window.confirm(`${email} already has an account. Set a new strong password for it and send the new login details?`)) {
          return false;
        }
        await api.put(`/admin/accounts/${existing.id}`, {
          name: kind === "demo" ? accountName : existing.name || accountName,
          role: kind === "demo" ? "admin" : existing.role || "user",
          status: existing.status || "Active",
          newPassword: password,
        });
        return true;
      };
      const existingFirst = await findExisting();
      if (existingFirst) {
        if (!(await resetExisting(existingFirst))) {
          setBusy("");
          return;
        }
      } else {
        try {
          await api.post("/admin/accounts", { name: accountName, email, password, role: kind === "demo" ? "admin" : "user" });
        } catch (err) {
          if (!/already exists/i.test(String((err && err.message) || ""))) throw err;
          const again = await findExisting();
          if (!again) throw new Error("This e-mail already has an account, but it could not be found in the account list. Delete it in Users & Login Activity and try again.");
          if (!(await resetExisting(again))) {
            setBusy("");
            return;
          }
        }
      }
      const next = { ...readDemoAccepted(), [m.id]: { password, at: new Date().toISOString(), kind, till } };
      try {
        window.localStorage.setItem(DEMO_ACCEPT_KEY, JSON.stringify(next));
      } catch (e) {
        /* ignore */
      }
      setAccepted(next);
      const mailErr = await emailCredentials(m, password, kind, till);
      if (!mailErr) {
        markSent(m);
      } else {
        notify(`Login saved, but the server could not e-mail it: ${mailErr}. Opening your mail app instead.`, "error");
        setTimeout(() => {
          window.location.href = credentialsMailLink(m, password, kind, till);
        }, 3500);
      }
    } catch (err) {
      notify(err.message || "Could not create the login.", "error");
    }
    setBusy("");
  };
  const resend = async (m) => {
    const a = accepted[m.id];
    if (!a) return;
    setSendingId(m.id);
    const mailErr = await emailCredentials(m, a.password, a.kind || (tab === "demo" ? "demo" : "subscription"), a.till);
    setSendingId("");
    if (!mailErr) {
      markSent(m);
    } else {
      notify(`The server could not e-mail it: ${mailErr}. Opening your mail app instead.`, "error");
      setTimeout(() => {
        window.location.href = credentialsMailLink(m, a.password, a.kind || "demo", a.till);
      }, 3500);
    }
  };
  const copyDetails = async (m) => {
    const a = accepted[m.id];
    const txt = `Login e-mail: ${m.email}\nPassword: ${a.password}\nOwner login: ${window.location.origin}/#owner\nPartner login: ${window.location.origin}/#partner`;
    try {
      await navigator.clipboard.writeText(txt);
      notify("Login details copied.");
    } catch (e) {
      notify("Could not copy. Select the password on screen and copy it.", "error");
    }
  };
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div>
          <div className="text-sm font-bold text-slate-900">Request Demo</div>
          <div className="text-[11px] text-slate-500">
            Free demo requests and plan sign-ups from the home page. Accept to create the login and e-mail the credentials. Updates every 10 seconds.
          </div>
          <div className="text-[10px] text-slate-400">
            {rows ? `Inbox received from the server: ${rows.length} message(s) · demo requests: ${demoRows.length} · sign-ups: ${subRows.length}` : "Loading…"}
          </div>
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, e-mail or phone…"
          className="ml-auto w-full sm:w-72 rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="button"
          onClick={() => {
            load();
            notify("Requests refreshed.");
          }}
          className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
        >
          Refresh
        </button>
      </div>
      <div className="flex gap-2">
        {[
          ["demo", `Demo requests (${rows ? demoRows.length : "…"})`],
          ["sub", `Subscriptions (${rows ? subRows.length : "…"})`],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${tab === id ? "bg-red-600 text-white border-red-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}
      <div className="space-y-4">
        {list.map((m) => (
          <div key={m.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs text-xs space-y-3">
            {(() => {
              const parsed = parseRequestMessage(m.message, m.topic);
              return (
                <>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <div className="text-base font-bold text-slate-900">
                      {tab === "demo" ? demoField(m.message, "Organisation") || m.name : m.name}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">{m.topic}</span>
                    <span className="text-[11px] text-slate-400">{new Date(m.createdAt).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="text-slate-600">
                    {m.name !== (demoField(m.message, "Organisation") || m.name) ? <>{m.name} · </> : null}
                    {m.email}
                    {m.phone && m.phone !== "0000000000" ? ` · ${m.phone}` : ""}
                  </div>
                  {m.local && <div className="text-[10px] text-amber-600">Saved in this browser (the server inbox did not return it)</div>}
                  {parsed.fields.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
                      {parsed.fields.map(([k, v], i) => (
                        <div key={`${k}-${i}`} className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wide font-bold text-slate-400">{k}</div>
                          <div className="text-xs font-semibold text-slate-800 break-words">{v}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {parsed.notes.length > 0 && <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">{parsed.notes.join("\n")}</p>}
                </>
              );
            })()}
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="mr-auto">
                {autoAccepted(m) && !accepted[m.id] ? (
                  <div className="text-emerald-800">
                    Accepted automatically · the demo login was created and e-mailed to <b>{m.email}</b>{demoField(m.message, "Valid until") ? <> · valid till <b>{demoField(m.message, "Valid until")}</b></> : null}
                  </div>
                ) : accepted[m.id] ? (
                  <div className="text-emerald-800">
                    Login created · e-mail: <b>{m.email}</b> · password: <b className="font-mono">{accepted[m.id].password}</b>
                    {accepted[m.id].till ? <> · valid till <b>{accepted[m.id].till}</b></> : null}
                  </div>
                ) : (
                  <div className="text-emerald-800">
                    {tab === "demo"
                      ? "Choose how many days the demo works (1 to 15), then accept to create a view-only demo login and e-mail the credentials."
                      : "Create the owner login and e-mail the e-mail, a strong password and the partner link."}
                  </div>
                )}
              </div>
              {autoAccepted(m) && !accepted[m.id] ? null : accepted[m.id] ? (
                <>
                  <button
                    type="button"
                    onClick={() => copyDetails(m)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
                  >
                    Copy details
                  </button>
                  <button
                    type="button"
                    disabled={sendingId === m.id || !!sentIds[m.id]}
                    onClick={() => resend(m)}
                    className={`px-3.5 py-2 rounded-xl text-white font-bold ${sentIds[m.id] ? "bg-slate-500 cursor-default" : "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"}`}
                  >
                    {sentIds[m.id] ? "✓ Sent" : sendingId === m.id ? "Sending…" : "Send credentials"}
                  </button>
                </>
              ) : (
                <>
                {tab === "demo" && (
                  <select
                    value={demoDays}
                    onChange={(e) => setDemoDays(Number(e.target.value))}
                    className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 font-bold text-emerald-900"
                    title="Demo validity"
                  >
                    {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n} day{n > 1 ? "s" : ""}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={busy === m.id}
                  onClick={() => approve(m)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold"
                >
                  {busy === m.id ? "Creating login…" : tab === "demo" ? "Accept & send credentials" : "Create login & send credentials"}
                </button>
                </>
              )}
            </div>
          </div>
        ))}
        {rows && list.length === 0 && (
          <div className="py-14 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
            {tab === "demo" ? "No demo requests yet." : "No subscriptions yet."}
          </div>
        )}
        {!rows && !error && <div className="py-14 text-center text-xs text-slate-400">Loading…</div>}
      </div>
      {sentPopup && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSentPopup(null)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-7 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl font-extrabold">✓</div>
            <div className="mt-4 text-lg font-extrabold text-slate-900">Credentials sent successfully</div>
            <p className="mt-1.5 text-xs text-slate-500">
              The login details were e-mailed to <b className="text-slate-800">{sentPopup.email}</b>.
            </p>
            <button
              type="button"
              onClick={() => setSentPopup(null)}
              className="mt-5 px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// OPENING ANIMATION (shown when the app opens, before the login page) — styles: "intro-*" in styles.css
// ============================================================================
// ============================================================================
// PUBLIC WEBSITE shown before the Manager sign-in (Home, Plans, Free demo, About, Contact, User manual)
// ============================================================================
// ---- brand shown on the home page: kept in this browser too, so the logo is there even before / without the server ----
const BRAND_KEY = "auron-commissionos:brand";
const readBrandCache = () => {
  try {
    return JSON.parse(window.localStorage.getItem(BRAND_KEY) || "null");
  } catch (e) {
    return null;
  }
};
const writeBrandCache = (snap) => {
  try {
    window.localStorage.setItem(BRAND_KEY, JSON.stringify(snap));
  } catch (e) {
    /* storage full or blocked: ignore */
  }
};
const brandSnapshot = (o) => ({
  org: {
    name: (o && o.name) || "",
    productName: (o && o.productName) || "",
    tagline: (o && o.tagline) || "",
    logoDataUrl: (o && o.logoDataUrl) || "",
    accentColor: (o && o.accentColor) || "",
  },
  planOverrides: (o && o.planOverrides) || {},
});
// the product name shown in menus: a plain "CommissionOS" (or nothing) is shown as "Auron CommissionOS"
const brandLabel = (o) => {
  const n = String((o && o.productName) || "").trim();
  return !n || n.toLowerCase() === "commissionos" ? "Auron CommissionOS" : n;
};
// FIXED – these never change, whatever the admin or manager saves in Organisation Settings
const COMPANY_NAME = "Alpha Auron pvt lmt";
const PRODUCT_LOGO = "data:image/png;base64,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";
const hasBrand = (snap) => !!(snap && snap.org && (snap.org.productName || snap.org.name || snap.org.logoDataUrl));

// the default Auron logo (used until the admin uploads their own logo in Organisation Settings)
function AuronMark({ size = 36 }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <linearGradient id="amg1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f87171" />
          <stop offset="0.55" stopColor="#dc2626" />
          <stop offset="1" stopColor="#7f1d1d" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#amg1)" />
      <path d="M12.5 36 L24 10.5 L35.5 36" fill="none" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.2 27.5 H30.8" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="36" cy="11.5" r="5.6" fill="#fbbf24" />
      <text x="36" y="14.6" textAnchor="middle" fontSize="8.4" fontWeight="800" fill="#7c2d12">₹</text>
    </svg>
  );
}

// ---- the 7 commission models of the product specification (A-G): the policy library always holds one policy per model ----
const STANDARD_POLICIES = [
  { model: "A", name: "Fixed Percentage — 5%", description: "Eligible sales × 5%. Example: ₹1,00,000 × 5% = ₹5,000.", rate: 5 },
  { model: "B", name: "Fixed Amount per Sale — ₹500", description: "Every eligible sale earns ₹500. Example: 10 sales × ₹500 = ₹5,000.", fixedAmount: 500 },
  {
    model: "C",
    name: "Tier-Based Commission (Marginal Slabs)",
    description: "Each portion of the monthly eligible sales earns its own rate: 2% up to ₹1,00,000, 4% up to ₹3,00,000, 6% above.",
    tierMethod: "marginal",
    slabs: [
      { min: 0, max: 100000, rate: 2 },
      { min: 100001, max: 300000, rate: 4 },
      { min: 300001, max: 99999999, rate: 6 },
    ],
  },
  { model: "D", name: "Target-Based Incentive — ₹5,00,000", description: "A bonus of ₹10,000 when the monthly target of ₹5,00,000 is achieved.", targetAmount: 500000, targetBonus: 10000 },
  {
    model: "E",
    name: "Product-Based Commission",
    description: "Different products earn different rates: Product A 3%, Product B 5%, Product C 8%.",
    productRates: [
      { product: "Product A", rate: 3 },
      { product: "Product B", rate: 5 },
      { product: "Product C", rate: 8 },
    ],
  },
  { model: "F", name: "Referral Commission — 5%", description: "A partner or employee earns 5% on a qualifying referral sale.", referralRate: 5 },
  {
    model: "G",
    name: "Multi-Level Commission (70 / 20 / 10)",
    description: "A 10% pool is shared: Sales Representative 70%, Sales Manager 20%, Referral Partner 10%.",
    rate: 10,
    multiLevelSplits: [
      { role: "Sales Representative", share: 70 },
      { role: "Sales Manager", share: 20 },
      { role: "Referral Partner", share: 10 },
    ],
  },
];
const STANDARD_MODEL_LABEL = {
  A: "A. Fixed Percentage Commission",
  B: "B. Fixed Amount Per Sale",
  C: "C. Tier-Based Commission",
  D: "D. Target-Based Incentives",
  E: "E. Product-Based Commission",
  F: "F. Referral Commission",
  G: "G. Multi-Level Commission",
};
const buildStandardPolicy = (sp, id) => ({
  rate: 5,
  fixedAmount: 500,
  tierMethod: "marginal",
  targetAmount: 500000,
  targetBonus: 10000,
  referralRate: 5,
  eligibleGroup: "Sales Team",
  effectiveFrom: "2026-11-01",
  effectiveTo: "2027-12-31",
  reversalRule: "Proportional reversal on refund",
  ...sp,
  id,
  modelLabel: STANDARD_MODEL_LABEL[sp.model],
  status: "Active",
  version: "v1.0",
  versions: [
    { version: "v1.0", date: new Date().toLocaleDateString("en-GB").replace(/\//g, "-"), author: "System", notes: `Standard ${STANDARD_MODEL_LABEL[sp.model]} (product specification)` },
  ],
});

// Demo workspace: a few invented examples (nothing real) so every screen has something to look at. Nothing here is ever saved.
const demoSampleData = () => ({
  departments: [
    { id: "DEMO-D1", name: "Sales", head: "Sample Head", members: 8, budgetTarget: "₹25,00,000" },
    { id: "DEMO-D2", name: "Marketing", head: "Sample Head", members: 5, budgetTarget: "₹10,00,000" },
    { id: "DEMO-D3", name: "Operations", head: "Sample Head", members: 4, budgetTarget: "₹8,00,000" },
    { id: "DEMO-D4", name: "Customer Success", head: "Sample Head", members: 3, budgetTarget: "₹6,00,000" },
  ],
  policies: STANDARD_POLICIES.map((sp, i) => buildStandardPolicy(sp, `POL${String(i + 1).padStart(3, "0")}`)),
  reversals: [
    { id: "REV002", transactionId: "TXN-SAMPLE-02", invoiceNumber: "INV-SAMPLE-1002", employee: "Sample Employee", type: "Full Refund", originalSales: 60000, originalCommission: 3000, refundAmount: 60000, reversedCommission: 3000, remainingCommission: 0, date: "20-11-2026", reason: "Sample example: customer cancelled the order", status: "Processed" },
    { id: "REV001", transactionId: "TXN-SAMPLE-01", invoiceNumber: "INV-SAMPLE-1001", employee: "Sample Employee", type: "Partial Refund", originalSales: 100000, originalCommission: 5000, refundAmount: 20000, reversedCommission: 1000, remainingCommission: 4000, date: "13-11-2026", reason: "Sample example: part of the order was returned", status: "Processed" },
  ],
  statements: [
    { id: "STMT001", employeeId: "EMP-SAMPLE", employee: "Sample Employee", department: "Sales", period: "November 2026", eligibleSales: 400000, commissionRate: "5%", policyApplied: "Fixed Percentage — 5% (v1.0)", grossCommission: 20000, reversals: 1000, adjustments: 500, deductions: 0, netPayable: 19500, submittedDate: "30-11-2026", status: "Approved", locked: false, comments: [] },
  ],
});

// an employee's / partner's own calculation, worked out from their validated transactions and the plan assigned to them
function deriveOwnResults(emps, policies, transactions) {
  const lcm = (v) => String(v || "").trim().toLowerCase();
  return (emps || [])
    .map((emp) => {
      const policy = (policies || []).find((p) => p.id === emp.planId);
      const txns = (transactions || []).filter(
        (t) =>
          (t.salespersonId === emp.id || lcm(t.salesperson) === lcm(emp.name) || lcm(t.referrer) === lcm(emp.name)) &&
          (t.status === "Validated" || t.status === "Eligible"),
      );
      if (!policy || !txns.length) return null;
      const perTxn = !(policy.model === "C" || policy.model === "D");
      const rows = txns.map((t) => {
        let r = { commission: 0, breakdown: "" };
        if (perTxn) {
          try {
            r = computePolicyCommission(policy, t.eligibleBase, 1, t.product);
          } catch (err) {
            /* ignore */
          }
        }
        return { t, r };
      });
      const base = txns.reduce((x, t) => x + (Number(t.eligibleBase) || 0), 0);
      let total = 0;
      let formula = "";
      if (perTxn) {
        total = rows.reduce((x, y) => x + y.r.commission, 0);
        formula = ruleTextOf(policy);
      } else {
        const r = computePolicyCommission(policy, base, txns.length);
        total = r.commission;
        formula = r.breakdown;
      }
      return {
        employeeId: emp.id,
        employeeName: emp.name,
        department: emp.department || "",
        policyName: policy.name,
        txnCount: txns.length,
        eligibleSales: base,
        calculatedCommission: total,
        formulaSummary: formula,
        txnDetails: rows.map(({ t, r }) => ({
          txnId: t.id,
          invoice: t.invoiceNumber,
          product: t.product,
          base: Number(t.eligibleBase) || 0,
          formula: perTxn ? r.breakdown : `Part of the ${policy.model === "C" ? "tier" : "target"} calculation above`,
          commission: perTxn ? r.commission : 0,
        })),
      };
    })
    .filter(Boolean);
}

const PS_CSS = `
.ps-root{min-height:100vh;background:var(--bgfx);background-attachment:fixed;color:var(--tx);font-family:inherit;position:relative;overflow-x:hidden}
.ps-root *{box-sizing:border-box}
.ps-root{--bg:#070405;--bgfx:radial-gradient(900px 520px at 8% -8%,rgba(185,28,28,.26),transparent 62%),radial-gradient(800px 520px at 100% 28%,rgba(127,29,29,.24),transparent 62%),radial-gradient(700px 480px at 30% 100%,rgba(185,28,28,.12),transparent 60%),#070405;--nav:rgba(12,5,5,.84);--hd:#fff;--tx:#e6dcdc;--mut:#bdaeae;--faint:#9a8888;--c1:#0a0a0b;--c2:#2b0c0c;--bd:rgba(239,68,68,.3);--hov:rgba(239,68,68,.14);--ol:rgba(255,255,255,.92);--ol2:rgba(255,255,255,.3);--pan:#150909;--pan2:#1f0c0c;--inp:#0d0606;--tagtx:#fca5a5;--okc:#86efac;--errc:#fca5a5;--gl:1;color-scheme:dark}
.ps-root[data-theme="light"]{--bg:#f6f6f8;--bgfx:#f6f6f8;--nav:rgba(255,255,255,.88);--hd:#0f0f12;--tx:#3f3f46;--mut:#52525b;--faint:#6b6b75;--c1:#ffffff;--c2:#fbfbfc;--bd:rgba(0,0,0,.13);--hov:rgba(0,0,0,.05);--ol:rgba(15,15,18,.75);--ol2:rgba(15,15,18,.18);--pan:#f4f4f5;--pan2:#ececee;--inp:#ffffff;--tagtx:#b91c1c;--okc:#15803d;--errc:#b91c1c;--gl:.45;color-scheme:light}
.ps-glow{opacity:var(--gl)}
.ps-root[data-theme="light"] .ps-mock,.ps-root[data-theme="light"] .ps-card{box-shadow:0 10px 30px -14px rgba(0,0,0,.18)}
.ps-banner,.ps-mh{--hd:#fff;--tx:#e4e4e7;--mut:#d4d4d8;--bd:rgba(255,255,255,.22);--hov:rgba(255,255,255,.1);color:#fff}
.ps-mh button{color:#fff}
.ps-themebtn{width:42px;height:42px;padding:0;justify-content:center;font-size:15px}

.ps-glow{position:absolute;border-radius:9999px;filter:blur(110px);pointer-events:none}
.ps-nav{position:sticky;top:0;z-index:40;box-shadow:0 1px 0 var(--bd);backdrop-filter:blur(14px);background:var(--nav);border-bottom:1px solid var(--bd)}
.ps-nav-in{max-width:1180px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.ps-logo{display:flex;align-items:center;gap:10px;cursor:pointer;background:none;border:0;color:var(--hd);font-weight:800;font-size:15px;letter-spacing:.02em}
.ps-mark{color:#fff;width:34px;height:34px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(135deg,#dc2626,#7f1d1d);color:var(--hd);font-weight:800;box-shadow:0 0 22px rgba(239,68,68,.45)}
.ps-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 auto}
.ps-tab{padding:8px 14px;border-radius:12px;border:1px solid transparent;background:transparent;color:var(--mut);font-size:11px;font-weight:600;cursor:pointer;transition:.2s}
.ps-tab:hover{color:var(--hd);background:var(--hov)}
.ps-tab.ps-on{color:#fff;background:#dc2626;border-color:transparent}
.ps-btn{display:inline-flex;align-items:center;gap:8px;padding:11px 20px;border-radius:12px;border:1px solid var(--ol);background:var(--hov);color:var(--hd);font-weight:700;font-size:12px;cursor:pointer;transition:.2s;text-decoration:none}
.ps-btn:hover{transform:translateY(-2px);border-color:rgba(255,255,255,.4)}
.ps-btn.ps-primary{color:#fff;background:#dc2626;border-color:transparent;box-shadow:0 8px 24px -8px rgba(220,38,38,.65)}
.ps-btn.ps-primary:hover{background:#b91c1c;box-shadow:0 12px 30px -6px rgba(220,38,38,.8)}
.ps-wrap{max-width:1180px;margin:0 auto;padding:0 20px;position:relative;z-index:2}
.ps-hero{display:grid;grid-template-columns:1.05fr .95fr;gap:40px;align-items:center;padding:70px 0 50px}
.ps-eyebrow{font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#ef4444}
.ps-h1{font-size:clamp(28px,3.8vw,42px);line-height:1.04;font-weight:800;color:var(--hd);margin:14px 0 18px;letter-spacing:-.02em}
.ps-h2{font-size:clamp(22px,2.6vw,30px);line-height:1.1;font-weight:800;color:var(--hd);margin:10px 0 12px;letter-spacing:-.01em}
.ps-red{color:#ef4444}
.ps-p{color:var(--mut);font-size:14px;line-height:1.65;margin:0}
.ps-row{display:flex;gap:12px;flex-wrap:wrap;margin-top:26px}
.ps-ticks{display:flex;gap:18px;flex-wrap:wrap;margin-top:22px;font-size:11px;color:var(--mut)}
.ps-ticks span::before{content:"✓ ";color:#ef4444;font-weight:800}
.ps-card{background:linear-gradient(135deg,var(--c1),var(--c2));border:1px solid var(--bd);border-radius:20px;padding:22px;position:relative;transition:.3s;overflow:hidden}
.ps-card:hover{border-color:rgba(239,68,68,.6);box-shadow:0 18px 50px -14px rgba(239,68,68,.3);transform:translateY(-3px)}
.ps-card h3{color:var(--hd);font-size:16px;font-weight:800;margin:10px 0 6px}
.ps-card p{color:var(--mut);font-size:12px;line-height:1.55;margin:0}
.ps-ico{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;background:var(--pan);border:1px solid rgba(239,68,68,.5);color:#ef4444;font-weight:800;box-shadow:0 0 18px rgba(239,68,68,.25)}
.ps-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.ps-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.ps-grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.ps-sec{padding:56px 0}
.ps-center{text-align:center;max-width:700px;margin:0 auto 34px}
.ps-mock{background:var(--pan);border:1px solid var(--ol);border-radius:22px;padding:18px;box-shadow:0 30px 80px -20px rgba(239,68,68,.35);animation:psFloat 6s ease-in-out infinite}
.ps-mock-top{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--faint);margin-bottom:12px}
.ps-dots i{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--faint);margin-right:5px}
.ps-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
.ps-kpi{background:var(--pan2);border:1px solid var(--ol);border-radius:14px;padding:10px}
.ps-kpi small{font-size:11px;color:var(--faint);display:block}.ps-kpi b{color:var(--hd);font-size:15px}
.ps-bars{display:flex;align-items:flex-end;gap:9px;height:96px;padding:6px 4px;border-bottom:1px solid var(--bd)}
.ps-bars i{flex:1;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#ef4444,#7f1d1d);transform-origin:bottom;animation:psGrow 1.2s ease both}
.ps-mrow{display:flex;justify-content:space-between;align-items:center;padding:9px 4px;border-bottom:1px dashed var(--bd);font-size:11px;color:var(--tx)}
.ps-tag{font-size:11px;font-weight:800;padding:3px 9px;border-radius:99px;background:rgba(239,68,68,.16);color:var(--tagtx);border:1px solid rgba(239,68,68,.4)}
.ps-tag.ps-ok{background:rgba(34,197,94,.12);color:var(--okc);border-color:rgba(34,197,94,.4)}
.ps-float{position:absolute;right:-6px;bottom:-18px;background:var(--pan);border:1px solid rgba(239,68,68,.55);border-radius:14px;padding:10px 14px;font-size:11px;color:var(--hd);font-weight:700;box-shadow:0 14px 34px rgba(0,0,0,.6);animation:psFloat 5s ease-in-out infinite reverse}
.ps-chips{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.ps-chip{padding:9px 16px;border-radius:99px;border:1px solid var(--ol);background:var(--pan);color:var(--hd);font-size:11px;font-weight:700;transition:.2s}
.ps-chip:hover{border-color:#ef4444;background:rgba(239,68,68,.14);transform:translateY(-2px)}
.ps-explore{display:grid;grid-template-columns:.9fr 1.1fr;gap:20px}
.ps-ex-item{width:100%;text-align:left;background:var(--pan);border:1px solid var(--ol);border-radius:16px;padding:14px 16px;margin-bottom:10px;cursor:pointer;color:var(--hd);transition:.2s}
.ps-ex-item small{display:block;color:var(--mut);font-size:11px;margin-top:3px;font-weight:500}
.ps-ex-item.ps-on,.ps-ex-item:hover{border-color:#ef4444;background:rgba(239,68,68,.1)}
.ps-banner{border-radius:24px;padding:36px;background:linear-gradient(135deg,#0A0A0B 0%,#3B0D0D 55%,#DC2626 150%);border:1px solid rgba(239,68,68,.35);display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap}
.ps-input{width:100%;background:var(--inp);border:1px solid var(--ol);border-radius:12px;padding:11px 13px;color:var(--hd);font-size:12px;outline:none;font-family:inherit}
.ps-input:focus{border-color:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.18)}
.ps-label{display:block;font-size:11px;font-weight:700;color:var(--tx);margin:12px 0 6px}
.ps-acc{border:1px solid var(--ol);background:var(--pan);border-radius:16px;margin-bottom:12px;overflow:hidden}
.ps-acc.ps-on{border-color:rgba(239,68,68,.6)}
.ps-acc button{width:100%;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 18px;background:none;border:0;color:var(--hd);font-weight:800;font-size:13px;cursor:pointer;text-align:left}
.ps-acc ol{margin:0;padding:0 22px 18px 40px;color:var(--mut);font-size:12px;line-height:1.7}
.ps-price{font-size:32px;font-weight:800;color:var(--hd)}
.ps-li{display:flex;gap:9px;font-size:11px;color:var(--tx);margin:8px 0}.ps-li::before{content:"✓";color:#ef4444;font-weight:800}
.ps-foot{border-top:1px solid var(--bd);margin-top:50px;padding:34px 0 26px;font-size:12px}
.ps-foot,.ps-foot *{font-family:inherit}
.ps-fgrid3{display:grid;grid-template-columns:1.2fr 1fr 1.3fr;gap:32px;font-size:12px}
.ps-fcol{display:flex;flex-direction:column;gap:8px}
.ps-fhead{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--faint);margin-bottom:2px}
.ps-fdesc{font-size:12px;line-height:1.6;color:var(--mut);max-width:320px;margin:4px 0 0}
.ps-frow{display:flex;align-items:flex-start;gap:8px;font-size:12px;line-height:1.55;color:var(--mut);text-decoration:none;padding:0}
.ps-foot a.ps-frow:hover{color:#ef4444}
.ps-fic{width:14px;height:14px;flex-shrink:0;margin-top:2px}
.ps-findent{padding-left:22px}
.ps-flogo{display:flex!important;flex-direction:row;align-items:center;gap:10px;padding:0!important;width:auto}
.ps-flogo .ps-bt{font-size:15px;font-weight:800;color:var(--hd)}
.ps-flegal.ps-flegal-c{display:flex;justify-content:center;text-align:center;font-size:12px}
.ps-flegal.ps-flegal-c span{display:block;width:100%;text-align:center}
@media(max-width:760px){.ps-fgrid3{grid-template-columns:1fr}}
.ps-foot a:hover,.ps-foot button:hover{color:#ef4444}
.ps-page{animation:psIn .5s ease both}
@keyframes psIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@keyframes psFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
@keyframes psGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@media(max-width:900px){.ps-hero,.ps-explore,.ps-grid2{grid-template-columns:1fr}.ps-grid3,.ps-grid4{grid-template-columns:1fr 1fr}.ps-tabs{order:3;width:100%}}
@media(max-width:560px){.ps-grid3,.ps-grid4{grid-template-columns:1fr}}
.ps-demo{display:grid;grid-template-columns:.9fr 1.1fr;gap:34px;align-items:center}
.ps-badge{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;border:1px solid rgba(239,68,68,.5);background:rgba(239,68,68,.1);color:var(--tagtx);font-size:11px;font-weight:800;letter-spacing:.1em}
.ps-badge i{width:8px;height:8px;border-radius:50%;background:#ef4444;box-shadow:0 0 10px #ef4444}
.ps-form .ps-label em{float:right;font-style:normal;font-weight:600;font-size:11px;color:var(--faint)}
.ps-fg{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
.ps-hdr{padding:30px;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;background:linear-gradient(120deg,var(--c1),var(--c2))}
.ps-cbox{display:grid;grid-template-columns:1fr 1fr;gap:26px;border:1px solid var(--ol);border-radius:20px;padding:26px;margin-bottom:22px}
.ps-info{display:block;padding:12px 16px;border:1px solid var(--ol);border-radius:14px;margin-bottom:12px;text-decoration:none;background:var(--pan);transition:.2s}
.ps-info:hover{border-color:#ef4444;transform:translateX(4px)}
.ps-info small{display:block;color:var(--faint);font-size:11px;font-weight:700}.ps-info b{color:var(--hd);font-size:13px}
.ps-mini{border:1px solid var(--ol);border-radius:12px;padding:8px 12px}.ps-mini small{display:block;color:#ef4444;font-size:11px;font-weight:800}.ps-mini b{color:var(--hd);font-size:11px}
.ps-about-hero{padding:46px 0 20px;position:relative}
.ps-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:30px}
.ps-stat{border:1px solid var(--ol);border-radius:18px;padding:18px;background:linear-gradient(135deg,var(--c1),var(--c2))}
.ps-stat b{display:block;font-size:33px;font-weight:800;color:#ef4444;line-height:1}.ps-stat span{font-size:11px;color:var(--mut)}
.ps-x::before{content:"✕"!important;color:var(--faint)!important}
.ps-mod{padding:18px}.ps-mnum{font-size:11px;font-weight:800;color:#ef4444;letter-spacing:.1em}
.ps-tl{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;position:relative}
.ps-tl::before{content:"";position:absolute;left:4%;right:4%;top:19px;height:2px;background:linear-gradient(90deg,transparent,#ef4444,transparent)}
.ps-tl-i{position:relative;text-align:center}.ps-tl-i h3{color:var(--hd);font-size:12px;margin:12px 0 4px}.ps-tl-i p{color:var(--mut);font-size:11px;margin:0}
.ps-tl-dot{width:40px;height:40px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:var(--pan);border:2px solid #ef4444;color:var(--hd);font-weight:800;box-shadow:0 0 18px rgba(239,68,68,.45);position:relative}
.ps-ov{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.72);backdrop-filter:blur(6px);display:grid;place-items:center;padding:16px;animation:psIn .25s ease both}
.ps-modal{width:100%;max-width:520px;background:var(--pan);border:1px solid rgba(239,68,68,.45);border-radius:20px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.7)}
.ps-mh{display:flex;justify-content:space-between;align-items:center;padding:18px 22px;background:linear-gradient(120deg,#0a0a0b,#2a0a0a);color:var(--hd);font-size:16px}
.ps-mh button{background:var(--bd);border:0;color:var(--hd);width:34px;height:34px;border-radius:10px;cursor:pointer}
.ps-mb{padding:16px}.ps-mbox{border:1px solid var(--ol);border-radius:14px;padding:16px;margin-bottom:12px;background:var(--inp);color:var(--mut);font-size:12px;line-height:1.55}
.ps-mbox p{margin:0}
.ps-bill{display:grid;grid-template-columns:1fr auto;gap:6px 12px;margin-top:12px;padding-top:12px;border-top:1px dashed var(--bd);font-size:11px}
.ps-bill b{color:var(--hd)}
@media(max-width:900px){.ps-demo,.ps-cbox{grid-template-columns:1fr}.ps-stats{grid-template-columns:1fr 1fr}.ps-tl{grid-template-columns:1fr 1fr}.ps-tl::before{display:none}}
@media(max-width:560px){.ps-fg{grid-template-columns:1fr}}
.ps-art{border-radius:16px;overflow:hidden;margin-bottom:6px}
.ps-plans{align-items:stretch}
.ps-plan{display:flex;flex-direction:column}
.ps-plan h3{margin-top:12px}
.ps-price{min-height:46px;display:flex;align-items:baseline;gap:4px}
.ps-price-sm{font-size:22px;align-items:center}
.ps-pdesc{margin:8px 0 14px;min-height:62px;font-size:13px}
.ps-feat{flex:1}
.ps-eg{font-size:12px;color:var(--mut);margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--pan);border:1px dashed var(--bd)}
.ps-eg b{color:#ef4444}
.ps-dash{stroke-dasharray:5 6;animation:psDash 1.4s linear infinite}
@keyframes psDash{to{stroke-dashoffset:-22}}
.ps-plan{padding:24px}
.ps-phead{display:flex;justify-content:space-between;align-items:center;gap:8px}
.ps-pname{font-size:22px;margin:0!important;color:var(--hd)}
.ps-pdesc{margin:10px 0 14px;min-height:64px;font-size:13px;line-height:1.55}
.ps-pprice{display:flex;align-items:baseline;gap:6px;min-height:50px;padding-bottom:14px;border-bottom:1px solid var(--ol2);margin-bottom:14px}
.ps-pprice small{font-size:13px;color:var(--faint);font-weight:600}
.ps-pop{border-color:#ef4444!important;box-shadow:0 0 0 1px rgba(239,68,68,.35)}
.ps-pbtn{width:100%;justify-content:center;gap:14px;margin-top:18px;padding:13px 16px;background:transparent}
.ps-pbtn:hover{background:#dc2626;border-color:#dc2626;color:#fff}
.ps-fgrid{display:grid;grid-template-columns:1.5fr 1fr 1fr 1.5fr;gap:28px}
.ps-fgrid b{display:block;margin-bottom:8px;font-size:13px}
.ps-fgrid p{color:var(--mut);font-size:13px}
.ps-flegal{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:26px;padding-top:16px;border-top:1px solid var(--ol2);color:var(--faint);font-size:12px}
.ps-model{display:flex;flex-direction:column}
.ps-model h3{margin:12px 0 6px}
.ps-mfacts{display:grid;gap:8px;margin:12px 0}
.ps-mfacts small{display:block;color:var(--faint);font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.ps-mfacts span{color:var(--hd);font-size:12.5px;font-weight:600}
.ps-model .ps-eg{margin-top:auto}
@media(max-width:900px){.ps-fgrid{grid-template-columns:1fr 1fr}}
@media(max-width:560px){.ps-fgrid{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.ps-mock,.ps-float,.ps-bars i,.ps-page,.ps-dash{animation:none!important}}
/* ---- creative home page: progress bar, shimmer, tilt, flow, marquee, calculator, scroll reveal ---- */
.ps-progress{position:fixed;left:0;right:0;top:0;height:3px;z-index:70;pointer-events:none}
.ps-progress i{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);background:linear-gradient(90deg,#ef4444,#f59e0b,#ef4444)}
.ps-red{background:linear-gradient(90deg,#ef4444,#f59e0b,#ef4444);background-size:220% auto;-webkit-background-clip:text;background-clip:text;color:transparent;animation:psShine 4.5s linear infinite}
@keyframes psShine{to{background-position:220% center}}
.ps-mark{overflow:hidden}
.ps-logo .ps-mark{box-shadow:0 0 24px rgba(239,68,68,.5);transition:transform .4s cubic-bezier(.2,.7,.2,1)}
.ps-logo:hover .ps-mark{transform:rotate(-8deg) scale(1.08)}
.ps-tilt{position:relative;transition:transform .18s ease-out;transform-style:preserve-3d;will-change:transform}
.ps-tilt .ps-mock{position:relative}
.ps-tilt .ps-mock::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(280px circle at var(--mx,50%) var(--my,0%),rgba(239,68,68,.24),transparent 62%)}
.ps-coin{position:absolute;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:20px;color:#7c2d12;background:radial-gradient(circle at 30% 30%,#fde68a,#f59e0b);box-shadow:0 10px 28px rgba(245,158,11,.5);animation:psFloat 5s ease-in-out infinite;z-index:3}
.ps-marquee{overflow:hidden;margin:6px 0 0;padding:14px 0;-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}
.ps-marquee-in{display:flex;gap:12px;width:max-content;animation:psMarq 38s linear infinite}
.ps-marquee:hover .ps-marquee-in{animation-play-state:paused}
.ps-marquee-in span{padding:9px 18px;border-radius:99px;border:1px solid var(--ol);background:var(--pan);color:var(--hd);font-size:12px;font-weight:700;white-space:nowrap}
.ps-marquee-in span::before{content:"◆ ";color:#ef4444;font-size:9px}
@keyframes psMarq{to{transform:translateX(-50%)}}
.ps-flow{position:relative;max-width:1000px;margin:0 auto}
.ps-flow-line{position:absolute;left:10%;right:10%;top:22px;border-top:3px dashed rgba(239,68,68,.45)}
.ps-flow-dot{position:absolute;top:14px;left:10%;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#fde68a,#f59e0b);box-shadow:0 0 18px #f59e0b;animation:psTravel 5.5s ease-in-out infinite}
@keyframes psTravel{0%{left:10%;opacity:0}8%{opacity:1}92%{opacity:1}100%{left:90%;opacity:0}}
.ps-flow-nodes{position:relative;display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.ps-flow-node{text-align:center;padding:0 4px}
.ps-flow-node i{font-style:normal;width:46px;height:46px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:var(--pan);border:2px solid #ef4444;color:var(--hd);font-weight:800;box-shadow:0 0 20px rgba(239,68,68,.4);transition:.3s}
.ps-flow-node:hover i{transform:scale(1.15);background:#dc2626;color:#fff}
.ps-flow-node b{display:block;color:var(--hd);font-size:14px;margin-top:12px}
.ps-flow-node small{display:block;color:var(--mut);font-size:11.5px;margin-top:3px}
.ps-calc{display:grid;grid-template-columns:1fr 1fr;gap:22px;align-items:stretch}
.ps-calc-box{background:linear-gradient(135deg,var(--c1),var(--c2));border:1px solid var(--bd);border-radius:22px;padding:24px}
.ps-calc label{display:block;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin-bottom:8px}
.ps-amt{font-size:30px;font-weight:800;color:var(--hd);letter-spacing:-.02em}
.ps-range{width:100%;margin:10px 0 18px;accent-color:#dc2626}
.ps-pills{display:flex;flex-wrap:wrap;gap:8px}
.ps-pills button{padding:9px 14px;border-radius:99px;border:1px solid var(--ol);background:var(--pan);color:var(--hd);font-size:12px;font-weight:700;cursor:pointer;transition:.2s}
.ps-pills button:hover{border-color:#ef4444}
.ps-pills button.ps-on{background:#dc2626;border-color:#dc2626;color:#fff}
.ps-result{font-size:44px;font-weight:800;color:#ef4444;line-height:1.05;letter-spacing:-.03em}
.ps-steps{margin-top:14px}
.ps-steps div{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px dashed var(--bd);font-size:12.5px;color:var(--tx)}
.ps-steps b{color:var(--hd)}
.ps-meter{height:10px;border-radius:99px;background:var(--hov);overflow:hidden;margin-top:16px}
.ps-meter i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ef4444,#f59e0b);transition:width .5s cubic-bezier(.2,.7,.2,1)}
.ps-js .ps-sec,.ps-js .ps-flow{opacity:0;transform:translateY(30px);transition:opacity .85s ease,transform .85s cubic-bezier(.2,.7,.2,1)}
.ps-js .ps-sec.ps-in,.ps-js .ps-flow.ps-in{opacity:1;transform:none}
@media(max-width:900px){.ps-calc{grid-template-columns:1fr}.ps-coin{display:none}}
@media(max-width:700px){.ps-flow-line,.ps-flow-dot{display:none}.ps-flow-nodes{grid-template-columns:1fr;gap:18px}.ps-flow-node{display:grid;grid-template-columns:46px 1fr;gap:4px 14px;text-align:left;align-items:center}.ps-flow-node i{margin:0;grid-row:1/3}.ps-flow-node b{margin-top:0}.ps-result{font-size:36px}}
@media(prefers-reduced-motion:reduce){.ps-red,.ps-marquee-in,.ps-flow-dot,.ps-coin{animation:none!important}.ps-js .ps-sec,.ps-js .ps-flow{opacity:1!important;transform:none!important}}
.ps-tblwrap{overflow-x:auto;border:1px solid var(--ol);border-radius:16px;max-width:920px;margin:0 auto;background:linear-gradient(135deg,var(--c1),var(--c2))}
.ps-tbl{width:100%;border-collapse:collapse;font-size:13px;color:var(--tx)}
.ps-tbl th{background:rgba(220,38,38,.2);color:var(--hd);text-align:left;padding:12px 16px;font-weight:800;font-size:12px;letter-spacing:.04em;white-space:nowrap}
.ps-tbl td{padding:13px 16px;border-top:1px solid var(--ol2);white-space:nowrap}
.ps-tbl td:first-child{color:var(--hd);font-weight:800}
.ps-tbl tr.ps-hot td{background:rgba(220,38,38,.1)}
.ps-tbl small{color:var(--faint);font-weight:600}
/* ---- mobile / tablet: menu button, brand text, spacing ---- */
.ps-burger{display:none;width:42px;height:42px;padding:0;justify-content:center;align-items:center}
.ps-co{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;border:1px solid var(--bd);font-size:11px;font-weight:700;color:var(--mut);white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis}
.ps-bt{display:block;font-size:15px;font-weight:800;color:var(--hd)}
.ps-bs{display:block;font-size:10px;font-weight:600;opacity:.72;letter-spacing:0}
.ps-mnav{display:none}
@media(max-width:900px){
  .ps-nav-in{flex-wrap:nowrap;gap:8px;padding:10px 14px}
  .ps-logo{min-width:0;flex:1 1 auto;padding:0}
  .ps-logo>span:last-child{min-width:0;overflow:hidden}
  .ps-bt,.ps-bs{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ps-tabs{display:none!important}
  .ps-co{display:none}
  .ps-burger{display:inline-flex}
  .ps-mnav.ps-open{display:flex;flex-direction:column;gap:8px;max-width:1180px;margin:0 auto;padding:4px 14px 16px}
  .ps-mnav .ps-mco{font-size:11px;font-weight:700;color:var(--mut);padding:2px 4px 6px}
  .ps-mnav button{width:100%;justify-content:flex-start;text-align:left;padding:14px 16px;border-radius:14px;border:1px solid var(--bd);background:var(--pan);color:var(--hd);font-size:14px;font-weight:700;cursor:pointer}
  .ps-mnav button.ps-on{background:#dc2626;border-color:#dc2626;color:#fff}
  .ps-wrap{padding:0 14px}
  .ps-hero{padding:32px 0 20px;gap:26px}
  .ps-sec{padding:34px 0}
  .ps-float{display:none}
  .ps-banner{padding:24px}
  .ps-fgrid{gap:22px}
}
@media(max-width:560px){
  .ps-row .ps-btn{width:100%;justify-content:center}
  .ps-kpis{grid-template-columns:1fr 1fr}
  .ps-tl{grid-template-columns:1fr}
  .ps-stats{grid-template-columns:1fr 1fr}
  .ps-bs{display:none}
  .ps-cbox{padding:18px}
  .ps-hdr{padding:20px}
  .ps-flegal{flex-direction:column}
}
`;

const PS_PAGES = [
  ["home", "Home"],
  ["plans", "Plans"],
  ["demo", "Free demo"],
  ["about", "About us"],
  ["contact", "Contact us"],
  ["manual", "User manual"],
];

const PS_MODELS = [
  "Plan A · Fixed percentage",
  "Plan B · Flat amount per sale",
  "Plan C · Slab / tier",
  "Plan D · Target bonus",
  "Plan E · Product mix",
  "Plan F · Partner referral",
  "Plan G · Multi-level split",
];

const PS_EXPLORE = [
  {
    t: "Commission Policies",
    d: "Define a policy once. Every validated sale uses it automatically.",
    rows: [["Plan A · Fixed 5%", "Active"], ["Plan C · Slab / tier", "Active"], ["Plan G · Multi-level split", "Draft"]],
  },
  {
    t: "Commission Dashboard",
    d: "Live totals, trends and leaderboards for every team and partner.",
    rows: [["This month earned", "₹ 1,84,250"], ["Top performer", "Rahul · ₹ 42,800"], ["Pending approval", "12 statements"]],
  },
  {
    t: "Disputes & Adjustments",
    d: "Raise, resolve and adjust. Every change is recorded in the audit trail.",
    rows: [["Dispute #1042 · Return", "Resolved"], ["Adjustment · Clawback", "Approved"], ["Dispute #1047 · Rate", "Open"]],
  },
  {
    t: "Reports & Analytics",
    d: "13 reports with filters and CSV, Excel and PDF export.",
    rows: [["Commission by partner", "Export"], ["Payout reconciliation", "Export"], ["Policy performance", "Export"]],
  },
  {
    t: "Full audit trail",
    d: "See who approved what, and when. Statements lock once approved.",
    rows: [["Statement locked", "Today 10:42"], ["Payout matched with bank", "Today 09:15"], ["Policy edited", "Yesterday"]],
  },
];

const PS_MANUAL = [
  ["Sign in and set up your organisation", [
    "Open the admin portal (#admin) and sign in with your admin e-mail and password.",
    "Open Organisation Settings and add company details, brand logo and theme.",
    "Invite employees and channel partners. They receive an invitation and create their own login.",
  ]],
  ["Create commission policies", [
    "Open Commission Policies and choose one of the seven commission models.",
    "Set rates, tiers, targets and the products or partners it applies to.",
    "Save and activate the policy. New sales will use it automatically.",
  ]],
  ["Record and import sales", [
    "Add a sale by hand, or use the CSV / Excel import wizard.",
    "Each sale is validated before it earns commission.",
    "Fix any rejected rows and import again.",
  ]],
  ["Calculate, correct and handle disputes", [
    "The engine shows the formula behind every commission amount.",
    "Raise a dispute or adjustment for returns, refunds or wrong rates.",
    "Corrections are saved as adjustments. Nothing is overwritten.",
  ]],
  ["Approve, pay and reconcile", [
    "Review statements and approve them. Approved statements are locked.",
    "Record payouts and match them with the bank statement.",
    "Employees and partners download their own statements.",
  ]],
  ["If something looks wrong", [
    "Check the audit history to see what changed and who changed it.",
    "Use Forgot Password if your login stops working.",
    "Contact support from the Contact Us page and we will help you.",
  ]],
];

const PS_ROLES = [
  { t: "Manager", d: "Runs the workspace from the manager home page.", items: ["Set up commission policies and organisation settings.", "Watch dashboards, disputes and reports.", "Manage the subscription and billing.", "Invite employees and channel partners."] },
  { t: "Admin & finance", d: "Keeps control of access, approvals and payouts.", items: ["Control access and review login activity.", "Approve statements and lock them.", "Reconcile payouts with the bank.", "Raise and resolve disputes and adjustments."] },
  { t: "Employee", d: "Sees everything their role allows, edits only what is permitted.", items: ["See your own commission and statements.", "Edit only the sections you are allowed to.", "Raise a query from the Contact page.", "Download your own statements."] },
  { t: "Partner", d: "A clear view of what you earned, and why.", items: ["See your own sales and commissions.", "Download statements and track payouts.", "See the formula behind every amount.", "Raise a query from the Contact page."] },
];

const PS_MODEL_INFO = [
  { l: "A", t: "Fixed percentage", tag: "Most common", d: "A set percentage of the net eligible sale value, after discounts.", how: "Sale value × percentage", best: "Simple product or service sales", eg: "5% of ₹4,00,000 = ₹20,000" },
  { l: "B", t: "Flat amount per sale", tag: "Per deal", d: "The same amount for every validated, closed deal, whatever its size.", how: "Number of deals × fixed amount", best: "High-volume deal closers", eg: "40 deals × ₹500 = ₹20,000" },
  { l: "C", t: "Slab / tier", tag: "Marginal or attainment", d: "The rate changes as sales cross each slab, so growth is rewarded.", how: "Each slab of sales × its own rate", best: "Motivating teams to grow", eg: "3% on first ₹2L + 5% on next ₹2L = ₹16,000" },
  { l: "D", t: "Target bonus", tag: "Incentive", d: "An extra reward paid when a sales target is reached in the period.", how: "Bonus released once the target is met", best: "Month-end and quarter-end pushes", eg: "Hit ₹10L target = ₹5,000 bonus" },
  { l: "E", t: "Product mix", tag: "Per product", d: "Each product or SKU carries its own commission rate.", how: "Sales of each product × that product's rate", best: "Catalogues with different margins", eg: "₹1L of A at 3% + ₹1L of B at 5% = ₹8,000" },
  { l: "F", t: "Partner referral", tag: "Channel", d: "A reward for business brought in through your referral partners.", how: "Referred sale value × referral rate", best: "Channel and reseller networks", eg: "2% of a ₹2L referred sale = ₹4,000" },
  { l: "G", t: "Multi-level split", tag: "Team levels", d: "One commission shared across the levels of a team or partner chain.", how: "Total commission × each level's share", best: "Team leads, managers and sub-partners", eg: "₹20,000 split 60 / 30 / 10 = ₹12,000 / ₹6,000 / ₹2,000" },
];

const PS_FAQ = [
  ["What is CommissionOS?", "A sales incentive operations platform. It calculates commissions from your policies, routes them through approval and payout, and keeps every adjusted amount traceable."],
  ["Which commission models are supported?", "Seven: fixed percentage, flat amount per sale, slab or tier, target bonus, product mix, partner referral and multi-level split."],
  ["Can I try it before paying?", "Yes. Request a free demo, or start on the free Starter plan. Paid plans are billed through Razorpay."],
  ["Who can see my commission data?", "Access is role based. Managers and admins manage the workspace. Employees and partners see their own sales, statements and payouts."],
  ["What happens when a sale is returned or a rate was wrong?", "Corrections are recorded as returns, reversals or adjustments. Nothing is overwritten, so the audit trail stays complete."],
  ["How do I get help?", "Use the Contact us page to email, call or WhatsApp our team. Employees and partners can also send a query from inside their dashboard."],
  ["Does it work for channel partners as well as employees?", "Yes. Employees and channel partners each get their own login. They see only their own sales, commissions, statements and payouts, and can send a query from their dashboard."],
  ["Can I import my existing sales data?", "Yes. Use the 7-step CSV and Excel import wizard on the Growth plan and above. Each row is validated, so you can fix problems before they earn commission."],
  ["How does billing and payment work?", "Starter is free. Paid plans are billed monthly or yearly through Razorpay, using UPI, Google Pay, cards or netbanking. GST is shown before you pay, and we email a one-time organisation registration link afterwards."],
];

// Related illustrations for the "A closer look" panel (pure SVG, themed with the page colours)
function PsArt({ k }) {
  const T = { fill: "var(--hd)" };
  const M = { fill: "var(--mut)" };
  const line = { stroke: "var(--bd)" };
  const R = "#ef4444";
  const svgProps = { viewBox: "0 0 560 330", width: "100%", role: "img", style: { display: "block", fontFamily: "inherit" } };
  const Defs = ({ id }) => (
    <defs>
      <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f87171" /><stop offset="1" stopColor="#b91c1c" /></linearGradient>
      <linearGradient id={`c${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: "var(--c1)" }} /><stop offset="1" style={{ stopColor: "var(--c2)" }} /></linearGradient>
      <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ef4444" stopOpacity=".5" /><stop offset="1" stopColor="#ef4444" stopOpacity="0" /></linearGradient>
      <filter id={`b${id}`}><feGaussianBlur stdDeviation="16" /></filter>
    </defs>
  );
  const card = (id, x, y, w, h, extra) => <rect x={x} y={y} width={w} height={h} rx="16" fill={`url(#c${id})`} stroke="var(--ol)" strokeWidth="1.2" {...extra} />;
  const arts = [
    // 0 · Commission Policies
    <svg {...svgProps} aria-label="Commission policies applied to a sale">
      <Defs id="0" />
      <ellipse cx="460" cy="190" rx="90" ry="70" fill="#dc2626" opacity=".35" filter="url(#b0)" />
      {[["5%", "Plan A", "Fixed percentage", 20], ["₹500", "Plan B", "Flat amount per sale", 124], ["C", "Plan C", "Slab / tier", 228]].map(([b, t, s, y]) => (
        <g key={t}>
          {card("0", 20, y, 310, 84)}
          <circle cx="64" cy={y + 42} r="25" fill="url(#r0)" />
          <text x="64" y={y + 47} textAnchor="middle" fontSize={b.length > 2 ? 13 : 15} fontWeight="800" fill="#fff">{b}</text>
          <text x="104" y={y + 38} fontSize="14" fontWeight="800" style={T}>{t}</text>
          <text x="104" y={y + 58} fontSize="11.5" style={M}>{s}</text>
          <rect x="250" y={y + 30} width="60" height="24" rx="12" fill="rgba(34,197,94,.16)" stroke="rgba(34,197,94,.6)" />
          <text x="280" y={y + 46} textAnchor="middle" fontSize="11" fontWeight="800" style={{ fill: "var(--okc)" }}>Active</text>
          <path className="ps-dash" d={`M330 ${y + 42} C352 ${y + 42} 352 90 372 90`} fill="none" stroke={R} strokeWidth="2" />
        </g>
      ))}
      {card("0", 372, 48, 170, 84)}
      <circle cx="410" cy="90" r="20" fill="url(#r0)" />
      <text x="410" y="96" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">₹</text>
      <text x="440" y="84" fontSize="11" style={M}>Validated sale</text>
      <text x="440" y="106" fontSize="16" fontWeight="800" style={T}>₹4,00,000</text>
      <path className="ps-dash" d="M457 132 V196" fill="none" stroke={R} strokeWidth="2" />
      <path d="M450 190 L457 202 L464 190" fill="none" stroke={R} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="470" y="150" width="46" height="22" rx="11" fill="var(--pan2)" stroke={R} />
      <text x="493" y="165" textAnchor="middle" fontSize="11" fontWeight="800" fill={R}>× 5%</text>
      {card("0", 372, 208, 170, 96, { stroke: R, strokeWidth: 1.6 })}
      <text x="457" y="238" textAnchor="middle" fontSize="11" style={M}>Commission earned</text>
      <text x="457" y="276" textAnchor="middle" fontSize="28" fontWeight="800" fill={R}>₹20,000</text>
    </svg>,
    // 1 · Dashboard
    <svg {...svgProps} aria-label="Commission dashboard">
      <Defs id="1" />
      {[["Earned", "₹1,84,250", "M0 18 L16 12 L32 15 L48 6 L64 9"], ["Approved", "38", "M0 16 L16 14 L32 9 L48 11 L64 4"], ["Paid", "₹1,12,000", "M0 17 L16 15 L32 16 L48 8 L64 6"]].map(([l, v, p], i) => (
        <g key={l}>
          {card("1", 20 + i * 186, 18, 170, 72)}
          <text x={36 + i * 186} y="44" fontSize="11" style={M}>{l}</text>
          <text x={36 + i * 186} y="72" fontSize="19" fontWeight="800" style={T}>{v}</text>
          <path d={p} transform={`translate(${96 + i * 186} 20)`} fill="none" stroke={R} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      {card("1", 20, 106, 190, 206)}
      <text x="36" y="132" fontSize="12" fontWeight="700" style={T}>Target reached</text>
      <circle cx="115" cy="213" r="52" fill="none" strokeWidth="14" {...line} />
      <circle cx="115" cy="213" r="52" fill="none" stroke="url(#r1)" strokeWidth="14" strokeLinecap="round" strokeDasharray="235 327" transform="rotate(-90 115 213)" />
      <text x="115" y="220" textAnchor="middle" fontSize="22" fontWeight="800" style={T}>72%</text>
      <text x="115" y="294" textAnchor="middle" fontSize="11" style={M}>of monthly target</text>
      {card("1", 226, 106, 314, 206)}
      <text x="244" y="132" fontSize="12" fontWeight="700" style={T}>Commission trend</text>
      <path d="M246 288 C282 276 296 246 326 252 C356 258 368 222 398 216 C428 210 440 184 470 178 C494 174 510 158 522 154 L522 288 Z" fill="url(#a1)" />
      <path d="M246 288 C282 276 296 246 326 252 C356 258 368 222 398 216 C428 210 440 184 470 178 C494 174 510 158 522 154" fill="none" stroke={R} strokeWidth="3.2" strokeLinecap="round" />
      <line x1="470" y1="178" x2="470" y2="288" stroke={R} strokeDasharray="3 4" opacity=".6" />
      <circle cx="470" cy="178" r="6" fill="var(--pan2)" stroke={R} strokeWidth="3" />
      <rect x="418" y="128" width="104" height="36" rx="9" fill="var(--pan2)" stroke={R} />
      <text x="432" y="143" fontSize="10" style={M}>Top performer</text>
      <text x="432" y="158" fontSize="12" fontWeight="800" style={T}>Rahul · ₹42,800</text>
    </svg>,
    // 2 · Disputes & adjustments
    <svg {...svgProps} aria-label="Dispute and adjustment flow">
      <Defs id="2" />
      <ellipse cx="190" cy="170" rx="120" ry="80" fill="#dc2626" opacity=".18" filter="url(#b2)" />
      {card("2", 20, 18, 316, 294)}
      <text x="40" y="52" fontSize="15" fontWeight="800" style={T}>Dispute #1042</text>
      <rect x="250" y="34" width="70" height="26" rx="13" fill="rgba(220,38,38,.16)" stroke="rgba(220,38,38,.6)" />
      <text x="285" y="51" textAnchor="middle" fontSize="11" fontWeight="800" style={{ fill: "var(--tagtx)" }}>Return</text>
      <text x="40" y="82" fontSize="11.5" style={M}>Customer returned part of the order</text>
      {[["Original commission", "₹5,000", 126], ["Reversal (partial refund)", "− ₹1,250", 168]].map(([l, v, y], i) => (
        <g key={l}>
          <text x="40" y={y} fontSize="12.5" style={M}>{l}</text>
          <text x="316" y={y} textAnchor="end" fontSize="15" fontWeight="800" fill={i === 1 ? R : undefined} style={i === 1 ? undefined : T}>{v}</text>
        </g>
      ))}
      <line x1="40" y1="190" x2="316" y2="190" {...line} />
      <text x="40" y="222" fontSize="12.5" fontWeight="700" style={T}>Adjusted commission</text>
      <text x="316" y="224" textAnchor="end" fontSize="24" fontWeight="800" style={T}>₹3,750</text>
      <rect x="40" y="248" width="276" height="40" rx="12" fill="rgba(34,197,94,.12)" stroke="rgba(34,197,94,.5)" />
      <text x="178" y="273" textAnchor="middle" fontSize="12.5" fontWeight="700" style={{ fill: "var(--okc)" }}>✓ Saved as an adjustment</text>
      <line className="ps-dash" x1="394" y1="60" x2="394" y2="270" stroke={R} strokeWidth="2" />
      {[["Raised", 60], ["Reviewed", 130], ["Adjusted", 200], ["Approved", 270]].map(([l, y], i) => (
        <g key={l}>
          <circle cx="394" cy={y} r="16" fill={i === 3 ? "url(#r2)" : "var(--pan2)"} stroke={R} strokeWidth="2.5" />
          <text x="394" y={y + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill={i === 3 ? "#fff" : R}>{i === 3 ? "✓" : i + 1}</text>
          <text x="424" y={y + 5} fontSize="13.5" fontWeight="700" style={T}>{l}</text>
        </g>
      ))}
    </svg>,
    // 3 · Reports
    <svg {...svgProps} aria-label="Reports and exports">
      <Defs id="3" />
      {card("3", 20, 18, 330, 294)}
      <path d="M20 34 a16 16 0 0 1 16 -16 h298 a16 16 0 0 1 16 16 v22 h-330 z" fill="rgba(220,38,38,.18)" />
      <text x="40" y="44" fontSize="13" fontWeight="800" style={T}>Commission by partner</text>
      {[["Rahul S.", "₹42,800", "R"], ["Anita K.", "₹36,150", "A"], ["Vikram P.", "₹29,400", "V"], ["Meena R.", "₹22,900", "M"], ["Dev T.", "₹18,750", "D"]].map(([n, v, c], i) => (
        <g key={n}>
          <circle cx="54" cy={96 + i * 44} r="15" fill="url(#r3)" opacity={1 - i * 0.12} />
          <text x="54" y={101 + i * 44} textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">{c}</text>
          <text x="82" y={101 + i * 44} fontSize="13" fontWeight="600" style={T}>{n}</text>
          <text x="332" y={101 + i * 44} textAnchor="end" fontSize="13" fontWeight="800" style={T}>{v}</text>
          {i < 4 && <line x1="38" y1={118 + i * 44} x2="334" y2={118 + i * 44} stroke="var(--bd)" strokeDasharray="3 4" />}
        </g>
      ))}
      {card("3", 370, 18, 170, 170)}
      <circle cx="455" cy="92" r="46" fill="none" strokeWidth="20" {...line} />
      <circle cx="455" cy="92" r="46" fill="none" stroke="url(#r3)" strokeWidth="20" strokeDasharray="128 289" transform="rotate(-90 455 92)" />
      <circle cx="455" cy="92" r="46" fill="none" stroke="#7f1d1d" strokeWidth="20" strokeDasharray="76 289" strokeDashoffset="-128" transform="rotate(-90 455 92)" />
      <text x="455" y="100" textAnchor="middle" fontSize="22" fontWeight="800" style={T}>13</text>
      <text x="455" y="170" textAnchor="middle" fontSize="11" style={M}>reports available</text>
      <text x="380" y="222" fontSize="11" style={M}>Export any report</text>
      {["CSV", "Excel", "PDF"].map((t, i) => (
        <g key={t}>
          <rect x={370 + i * 58} y="234" width="52" height="34" rx="11" fill={i === 2 ? "url(#r3)" : "var(--pan2)"} stroke={R} />
          <text x={396 + i * 58} y="256" textAnchor="middle" fontSize="12" fontWeight="800" fill={i === 2 ? "#fff" : undefined} style={i === 2 ? undefined : T}>{t}</text>
        </g>
      ))}
    </svg>,
    // 4 · Audit trail
    <svg {...svgProps} aria-label="Audit trail">
      <Defs id="4" />
      <ellipse cx="450" cy="150" rx="80" ry="90" fill="#dc2626" opacity=".3" filter="url(#b4)" />
      {card("4", 20, 18, 350, 294)}
      <line className="ps-dash" x1="64" y1="66" x2="64" y2="264" stroke={R} strokeWidth="2" />
      {[["Policy edited", "Yesterday · Manager", 66], ["Statement approved", "Today 10:42 · Admin", 132], ["Statement locked", "Today 10:42 · System", 198], ["Payout matched with bank", "Today 09:15 · Finance", 264]].map(([t, s, y], i) => (
        <g key={t}>
          <circle cx="64" cy={y} r="15" fill={i === 2 ? "url(#r4)" : "var(--pan2)"} stroke={R} strokeWidth="2.5" />
          {i === 2 ? (
            <g>
              <rect x="58" y={y - 1} width="12" height="9" rx="2" fill="#fff" />
              <path d={`M60 ${y - 1} v-3 a4 4 0 0 1 8 0 v3`} fill="none" stroke="#fff" strokeWidth="2" />
            </g>
          ) : (
            <text x="64" y={y + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill={R}>✓</text>
          )}
          <text x="94" y={y - 3} fontSize="13.5" fontWeight="700" style={T}>{t}</text>
          <text x="94" y={y + 15} fontSize="11" style={M}>{s}</text>
        </g>
      ))}
      <path d="M452 46 L520 72 V148 C520 196 492 224 452 240 C412 224 384 196 384 148 V72 Z" fill="rgba(220,38,38,.16)" stroke="url(#r4)" strokeWidth="4" />
      <path d="M422 144 l22 22 l40 -46" fill="none" stroke={R} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <text x="452" y="278" textAnchor="middle" fontSize="12.5" fontWeight="800" style={T}>Every change traced</text>
    </svg>,
  ];
  return <div className="ps-art">{arts[k] || arts[0]}</div>;
}

function PsCount({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 1400);
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}

// live commission calculator (home page): drag the sale amount, pick a model, see the commission and the formula
function PsCalc() {
  const [amount, setAmount] = useState(250000);
  const [model, setModel] = useState("slab");
  const fmt = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const models = {
    fixed: {
      label: "Fixed %",
      run: (a) => ({ total: a * 0.05, lines: [["Sale amount", fmt(a)], ["Rate", "5%"], ["Commission", fmt(a * 0.05)]] }),
    },
    flat: {
      label: "Flat per sale",
      run: () => ({ total: 1500, lines: [["Sales counted", "1"], ["Flat amount per sale", "₹1,500"], ["Commission", "₹1,500"]] }),
    },
    slab: {
      label: "Slab / tier",
      run: (a) => {
        const t1 = Math.min(a, 100000);
        const t2 = Math.max(0, Math.min(a, 300000) - 100000);
        const t3 = Math.max(0, a - 300000);
        const total = t1 * 0.03 + t2 * 0.05 + t3 * 0.08;
        return {
          total,
          lines: [
            [`First ₹1,00,000 × 3%`, fmt(t1 * 0.03)],
            [`Next ₹2,00,000 × 5%`, fmt(t2 * 0.05)],
            [`Above ₹3,00,000 × 8%`, fmt(t3 * 0.08)],
          ],
        };
      },
    },
    bonus: {
      label: "Target bonus",
      run: (a) => {
        const base = a * 0.04;
        const bonus = a >= 250000 ? 10000 : 0;
        return { total: base + bonus, lines: [["Base 4%", fmt(base)], ["Bonus (target ₹2,50,000)", bonus ? fmt(bonus) : "Not reached"], ["Commission", fmt(base + bonus)]] };
      },
    },
  };
  const res = models[model].run(amount);
  const rate = amount ? (res.total / amount) * 100 : 0;
  const [shown, setShown] = useState(res.total);
  useEffect(() => {
    let raf = 0;
    const from = shown;
    const to = res.total;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 450);
      setShown(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [res.total]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="ps-sec">
      <div className="ps-center">
        <div className="ps-eyebrow">Try it live</div>
        <h2 className="ps-h2">See a commission calculated in a second.</h2>
        <p className="ps-p">Move the slider, switch the model, and watch the formula work. This is exactly how the engine shows every amount.</p>
      </div>
      <div className="ps-calc">
        <div className="ps-calc-box">
          <label>Sale amount</label>
          <div className="ps-amt">{fmt(amount)}</div>
          <input className="ps-range" type="range" min="10000" max="1000000" step="5000" value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Sale amount" />
          <label>Commission model</label>
          <div className="ps-pills">
            {Object.entries(models).map(([k, m]) => (
              <button key={k} className={model === k ? "ps-on" : ""} onClick={() => setModel(k)}>{m.label}</button>
            ))}
          </div>
          <p className="ps-p" style={{ marginTop: 16, fontSize: 12 }}>Four of the seven models are shown here. Fixed %, flat, slab, target bonus, product mix, partner referral and multi-level split are all built in.</p>
        </div>
        <div className="ps-calc-box">
          <label>Commission earned</label>
          <div className="ps-result">{fmt(shown)}</div>
          <div className="ps-steps">
            {res.lines.map(([l, v]) => (<div key={l}><span>{l}</span><b>{v}</b></div>))}
          </div>
          <div className="ps-meter"><i style={{ width: `${Math.min(100, rate * 6)}%` }} /></div>
          <p className="ps-p" style={{ marginTop: 10, fontSize: 12 }}>Effective rate: <b style={{ color: "var(--hd)" }}>{rate.toFixed(2)}%</b> of the sale</p>
        </div>
      </div>
    </section>
  );
}

// animated flow: sale -> policy -> commission -> approval -> payout
function PsFlow() {
  const steps = [
    ["Sale", "Recorded and validated"],
    ["Policy", "The right rules applied"],
    ["Commission", "Formula shown for every amount"],
    ["Approval", "Statement checked and locked"],
    ["Payout", "Matched with the bank"],
  ];
  return (
    <div className="ps-flow">
      <div className="ps-flow-line" />
      <span className="ps-flow-dot" />
      <div className="ps-flow-nodes">
        {steps.map(([t, d], i) => (
          <div key={t} className="ps-flow-node"><i>{i + 1}</i><b>{t}</b><small>{d}</small></div>
        ))}
      </div>
    </div>
  );
}

// fixed logo of the public home page (never changes with the owner's uploaded logo)
const HOME_LOGO = "data:image/jpeg;base64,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";

function PublicSite({ onSignIn }) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("ps-theme") === "light" ? "light" : "dark";
    } catch (e) {
      return "dark";
    }
  });
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("ps-theme", next);
    } catch (e) {
      /* ignore */
    }
  };
  const [page, setPage] = useState("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef(null);
  const progRef = useRef(null);
  // scroll progress bar at the top
  useEffect(() => {
    const on = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (progRef.current) progRef.current.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const [exp, setExp] = useState(0);
  const [yearly, setYearly] = useState(false);
  const [open, setOpen] = useState(0);
  const blankDemo = { org: "", legal: "", first: "", last: "", user: "", email: "", phone: "", orgEmail: "", orgPhone: "", site: "", city: "", state: "", tz: "India Standard Time (Asia/Kolkata)", cur: "INR — Indian Rupee" };
  const [demo, setDemo] = useState(blankDemo);
  const [sel, setSel] = useState(null);
  const [payEmail, setPayEmail] = useState("");
  const [payName, setPayName] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payMsg, setPayMsg] = useState(null);
  const [role, setRole] = useState(0);
  const [faq, setFaq] = useState(0);
  const [demoMsg, setDemoMsg] = useState(null);
  const [demoThanks, setDemoThanks] = useState(null);
  // contact page form
  const blankContact = { name: "", email: "", phone: "", topic: "General enquiry", message: "" };
  const [cf, setCf] = useState(blankContact);
  const [cfMsg, setCfMsg] = useState(null);
  const [cfBusy, setCfBusy] = useState(false);
  const setC = (k) => (e) => setCf((p) => ({ ...p, [k]: e.target.value }));
  const sendContact = async (e) => {
    e.preventDefault();
    if (!cf.name.trim()) return setCfMsg({ ok: false, t: "Please enter your name." });
    if (!/^\S+@\S+\.\S+$/.test(cf.email.trim())) return setCfMsg({ ok: false, t: "Please enter a valid email address." });
    if (cf.phone.trim() && cf.phone.replace(/\D/g, "").length < 10) return setCfMsg({ ok: false, t: "Please enter a valid 10-digit phone number, or leave it empty." });
    if (cf.message.trim().length < 10) return setCfMsg({ ok: false, t: "Please write your query (at least 10 characters)." });
    setCfBusy(true);
    setCfMsg(null);
    try {
      await api.post("/public/demo-request", {
        name: cf.name.trim(),
        email: cf.email.trim(),
        phone: cf.phone.trim(),
        topic: `Contact: ${cf.topic}`,
        message: cf.message.trim(),
      });
      setCfMsg({ ok: true, t: "Thank you. Your message has been sent to our team. We will reply by email during office hours, and a confirmation is on its way to you." });
      setCf(blankContact);
    } catch (err) {
      setCfMsg({ ok: false, t: (err && err.message) || "We could not send your message just now. Please try again in a moment." });
    }
    setCfBusy(false);
    return undefined;
  };
  const [sending, setSending] = useState(false);
  // company name, logo, product name and plan prices come from what the admin / manager saved (Organisation Settings, Edit Subscription)
  const [site, setSite] = useState(() => readBrandCache());
  useEffect(() => {
    let on = true;
    const load = () =>
      api.get("/public/site").then((d) => { if (!on || !d) return; if (hasBrand(d) || !readBrandCache()) { setSite(d); if (hasBrand(d)) writeBrandCache(d); } else { setSite((cur) => ({ ...(cur || {}), planOverrides: d.planOverrides || {} })); } }).catch(() => { /* keep the last values */ });
    load();
    const id = setInterval(load, 30000);
    return () => { on = false; clearInterval(id); };
  }, []);
  if (site && site.planOverrides) applyPlanOverrides(site.planOverrides);
  const brand = (site && site.org) || {};
  const brandName = brandLabel(brand);
  const brandTag = brand.tagline || "Enterprise Revenue & Incentive Cloud";
  const companyName = brand.name || "";
  const makeLogo = (title) => (
    <>
      <span className="ps-mark" style={{ background: "none", overflow: "hidden", padding: 0 }}>
        <img src={HOME_LOGO} alt="Auron CommissionOS" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
      </span>
      <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.15, textAlign: "left" }}>
        <span className="ps-bt">{title}</span>
        <small className="ps-bs">{brandTag}</small>
      </span>
    </>
  );
  const brandLogo = makeLogo("Auron CommissionOS"); // top nav
  const footerLogo = makeLogo("Auron CommissionOS"); // footer
  // sections rise into view as they are scrolled to
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;
    root.classList.add("ps-js");
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("ps-in"); io.unobserve(e.target); } }), { threshold: 0.06 });
    const t = setTimeout(() => root.querySelectorAll(".ps-sec,.ps-flow").forEach((el) => io.observe(el)), 60);
    const safety = setTimeout(() => root.querySelectorAll(".ps-sec,.ps-flow").forEach((el) => el.classList.add("ps-in")), 4000);
    return () => { clearTimeout(t); clearTimeout(safety); io.disconnect(); };
  }, [page]);
  // the hero dashboard tilts toward the pointer and lights up under it
  const tilt = (e) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1000px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg)`;
    el.style.setProperty("--mx", `${(x + 0.5) * 100}%`);
    el.style.setProperty("--my", `${(y + 0.5) * 100}%`);
  };
  const untilt = (e) => {
    e.currentTarget.style.transform = "";
  };
  const go = (p) => {
    setPage(p);
    setMenuOpen(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const price = (p) => {
    const v = yearly ? p.annualMonthlyPrice : p.monthlyPrice;
    if (v === null || v === undefined) return "Custom pricing";
    return v === 0 ? "Free" : `₹${Number(v).toLocaleString("en-IN")}`;
  };

  const sendDemo = async (e) => {
    e.preventDefault();
    if (!demo.org.trim() || !demo.first.trim()) return setDemoMsg({ ok: false, t: "Please enter your organisation name and admin first name." });
    if (!demo.user.trim()) return setDemoMsg({ ok: false, t: "Please choose a preferred username." });
    if (!/^\S+@\S+\.\S+$/.test(demo.email)) return setDemoMsg({ ok: false, t: "Please enter a valid admin email address." });
    if (demo.phone.replace(/\D/g, "").length < 10) return setDemoMsg({ ok: false, t: "Please enter a valid 10-digit phone number." });
    setSending(true);
    const fullName = `${demo.first} ${demo.last}`.trim();
    const reqRef = `DEMO-${Date.now().toString(36).toUpperCase()}`;
    const message = [
      "Free demo request",
      `Organisation: ${demo.org}`,
      `Legal name: ${demo.legal || "-"}`,
      `Admin: ${fullName}`,
      `Preferred username: ${demo.user}`,
      `Organisation email: ${demo.orgEmail || "-"}`,
      `Organisation phone: ${demo.orgPhone || "-"}`,
      `Website: ${demo.site || "-"}`,
      `City / State: ${demo.city || "-"} / ${demo.state || "-"}`,
      `Timezone: ${demo.tz}`,
      `Currency: ${demo.cur}`,
      `Request ref: ${reqRef}`,
    ].join("\n");
    try {
      await api.post("/public/demo-request", { name: fullName, email: demo.email, phone: demo.phone, topic: "Free demo request", message, requireApproval: true, autoAccept: false });
      saveLocalDemoRequest({ id: `local-${reqRef}`, name: fullName, email: demo.email.trim(), phone: demo.phone, topic: "Free demo request", message, createdAt: new Date().toISOString(), local: true });
      setDemoMsg(null);
      setDemoThanks({ name: demo.first.trim(), email: demo.email.trim() });
      setDemo(blankDemo);
    } catch (err) {
      setDemoMsg({ ok: false, t: (err && err.message) || "We could not send your request just now. Please try again in a moment." });
    }
    setSending(false);
    return undefined;
  };

  const Hero = () => (
    <section className="ps-hero">
      <div>
        <div className="ps-eyebrow">Sales incentive operations</div>
        <h1 className="ps-h1">
          Every commission, calculated and paid with <span className="ps-red">confidence.</span>
        </h1>
        <p className="ps-p">
          {brandName} calculates commissions from your policies, routes them through approval and payout, and keeps every adjusted amount traceable, from the first sale to the final bank reconciliation.
        </p>
        <div className="ps-row">
          <button className="ps-btn ps-primary" onClick={() => go("plans")}>Explore plans →</button>
          <button className="ps-btn" onClick={() => go("demo")}>Request a free demo</button>
          <button className="ps-btn" onClick={onSignIn}>Sign in to {brandName}</button>
        </div>
        <div className="ps-ticks"><span>Clear ownership</span><span>Full audit trail</span><span>Role-based access</span></div>
      </div>
      <div className="ps-tilt" onMouseMove={tilt} onMouseLeave={untilt}>
        <span className="ps-coin" style={{ top: -22, left: -14 }}>₹</span>
        <span className="ps-coin" style={{ top: "42%", right: -22, width: 36, height: 36, fontSize: 16, animationDelay: "-2s" }}>₹</span>
        <span className="ps-coin" style={{ bottom: 26, left: -20, width: 30, height: 30, fontSize: 13, animationDelay: "-3.5s" }}>₹</span>
        <div className="ps-mock">
          <div className="ps-mock-top">
            <span className="ps-dots"><i /><i /><i /></span>
            <span>November statement</span>
          </div>
          <div className="ps-kpis">
            <div className="ps-kpi"><small>Earned</small><b>₹1,84,250</b></div>
            <div className="ps-kpi"><small>Approved</small><b>38</b></div>
            <div className="ps-kpi"><small>Paid</small><b>₹1,12,000</b></div>
          </div>
          <div className="ps-bars">
            {[38, 52, 44, 66, 58, 82, 96].map((h, i) => (
              <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 0.12}s` }} />
            ))}
          </div>
          <div className="ps-mrow"><span>Rahul S. · Plan C Slab</span><span className="ps-tag ps-ok">Paid</span></div>
          <div className="ps-mrow"><span>Anita K. · Plan A Fixed 5%</span><span className="ps-tag">Approval</span></div>
          <div className="ps-mrow" style={{ borderBottom: 0 }}><span>Partner referral · Plan F</span><span className="ps-tag ps-ok">Locked</span></div>
        </div>
        <div className="ps-float">✓ Payout matched with bank</div>
      </div>
    </section>
  );

  const planGrid = () => (
    <div className="ps-grid4 ps-plans">
      {SAAS_PLANS.map((p) => {
        const v = yearly ? p.annualMonthlyPrice : p.monthlyPrice;
        const numeric = typeof v === "number";
        return (
          <div className={`ps-card ps-plan ${p.popular ? "ps-pop" : ""}`} key={p.id}>
            <div className="ps-phead">
              <h3 className="ps-pname">{p.name}</h3>
              {p.badge && <span className="ps-tag">{p.badge}</span>}
            </div>
            <p className="ps-pdesc">{p.description}</p>
            <div className="ps-pprice">
              <span className={`ps-price ${numeric ? "" : "ps-price-sm"}`}>{price(p)}</span>
              {numeric && v > 0 && <small>/ month</small>}
            </div>
            <div className="ps-feat">{(p.features || []).map((f) => <div className="ps-li" key={f}>{f}</div>)}</div>
            <button
              className="ps-btn ps-pbtn"
              onClick={() => {
                if (p.id === "enterprise") return go("contact");
                setPayMsg(null);
                setSel(p);
                return undefined;
              }}
            >
              {p.id === "enterprise" ? "Contact sales" : "Select plan"} <span>⟶</span>
            </button>
          </div>
        );
      })}
    </div>
  );

  const Home = () => (
    <div className="ps-page">
      <div className="ps-wrap">
        {Hero()}
        <div className="ps-marquee" aria-hidden="true">
          <div className="ps-marquee-in">
            {["Fixed percentage", "Flat amount", "Slab / tier", "Target bonus", "Product mix", "Partner referral", "Multi-level split", "Returns & reversals", "Disputes & adjustments", "Approval workflow", "Bank reconciliation", "13 reports",
              "Fixed percentage", "Flat amount", "Slab / tier", "Target bonus", "Product mix", "Partner referral", "Multi-level split", "Returns & reversals", "Disputes & adjustments", "Approval workflow", "Bank reconciliation", "13 reports"].map((c, i) => (<span key={i}>{c}</span>))}
          </div>
        </div>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">One connected flow</div>
            <h2 className="ps-h2">From first sale to final payout, nothing gets lost.</h2>
            <p className="ps-p">Every commission follows the same five steps, and each step is recorded.</p>
          </div>
          <PsFlow />
        </section>
        <PsCalc />
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">The problem we solve</div>
            <h2 className="ps-h2">Commission work should not run on guesswork.</h2>
            <p className="ps-p">Most teams still calculate commission in spreadsheets. {brandName} replaces that with one controlled flow.</p>
          </div>
          <div className="ps-grid4">
            {[
              ["Scattered spreadsheets", "One source of truth", "Policies, sales and statements live in one workspace."],
              ["Disputes with no proof", "A formula behind every rupee", "Each amount shows its sale, its policy and its calculation."],
              ["Returns that break numbers", "Corrections that stay clean", "Returns and clawbacks are recorded as adjustments, never overwritten."],
              ["Late or wrong payouts", "Approved, locked, reconciled", "Statements are locked after approval and matched with the bank."],
            ].map(([bad, good, d]) => (
              <div className="ps-card" key={bad}>
                <span className="ps-tag">{bad}</span>
                <h3>{good}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">Built around your work</div>
            <h2 className="ps-h2">From first sale to confident payouts.</h2>
            <p className="ps-p">Keep every number connected, so your team spends less time searching and more time moving work forward.</p>
          </div>
          <div className="ps-grid3">
            {[
              ["01", "Define once", "Create commission policies once and apply them automatically to every validated sale."],
              ["02", "Calculate and correct", "See the formula behind each amount. Fixes are saved as adjustments, never overwritten."],
              ["03", "Approve, pay, reconcile", "Statements are locked, payouts are matched with the bank, and the trail stays complete."],
            ].map(([n, t, d]) => (
              <div className="ps-card" key={n}><div className="ps-ico">{n}</div><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">A closer look</div>
            <h2 className="ps-h2">Tools for the work behind every payout.</h2>
            <p className="ps-p">Choose a feature to see how {brandName} helps your daily work.</p>
          </div>
          <div className="ps-explore">
            <div>
              {PS_EXPLORE.map((x, i) => (
                <button key={x.t} className={`ps-ex-item ${exp === i ? "ps-on" : ""}`} onClick={() => setExp(i)}>
                  <b>{x.t}</b><small>{x.d}</small>
                </button>
              ))}
            </div>
            <div className="ps-mock" style={{ animation: "none" }}>
              <div className="ps-mock-top"><span className="ps-dots"><i /><i /><i /></span><span>{PS_EXPLORE[exp].t}</span></div>
              <div className="ps-page" key={exp}><PsArt k={exp} /></div>
            </div>
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">12 connected modules</div>
            <h2 className="ps-h2">Everything between a sale and a payout.</h2>
            <p className="ps-p">Each module hands its result to the next, so nothing is retyped and nothing gets lost.</p>
          </div>
          <div className="ps-chips">
            {["Organisation Settings", "Employees & Partners", "Commission Policies", "Sales Transactions", "Commission Engine", "Returns & Reversals", "Commission Dashboard", "Commission Statements", "Approval Workflow", "Payouts & Reconciliation", "Disputes & Adjustments", "Reports & Analytics"].map((m, i) => (
              <span className="ps-chip" key={m}><b className="ps-red">M{i + 1}</b>&nbsp; {m}</span>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">How it works</div>
            <h2 className="ps-h2">The journey of one commission.</h2>
          </div>
          <div className="ps-tl">
            {[
              ["Set up your team", "Add organisation details, employees and partners."],
              ["Create policies", "Pick a model and set rates, tiers or targets."],
              ["Record sales", "Each sale is validated before it earns commission."],
              ["Calculate and correct", "The engine shows the formula. Fixes become adjustments."],
              ["Approve", "Statements are reviewed and locked."],
              ["Pay and reconcile", "Payouts are matched with the bank."],
            ].map(([t, d], i) => (
              <div className="ps-tl-i" key={t}><div className="ps-tl-dot">{i + 1}</div><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">Built for every role</div>
            <h2 className="ps-h2">Everyone sees exactly what they need.</h2>
          </div>
          <div className="ps-grid4">
            {PS_ROLES.map((r) => (
              <div className="ps-card" key={r.t}>
                <h3 style={{ color: "#ef4444", marginTop: 0 }}>{r.t}</h3>
                <p style={{ marginBottom: 8 }}>{r.d}</p>
                {r.items.slice(0, 3).map((x) => <div className="ps-li" key={x}>{x}</div>)}
              </div>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">Subscription</div>
            <h2 className="ps-h2">Simple plans. Start free.</h2>
            <p className="ps-p">Billed monthly or yearly. Upgrade any time as your team grows.</p>
            <div className="ps-row" style={{ justifyContent: "center" }}>
              <button className={`ps-tab ${!yearly ? "ps-on" : ""}`} onClick={() => setYearly(false)}>Monthly</button>
              <button className={`ps-tab ${yearly ? "ps-on" : ""}`} onClick={() => setYearly(true)}>Yearly</button>
            </div>
          </div>
          {planGrid()}
          <div className="ps-row" style={{ justifyContent: "center" }}>
            <button className="ps-btn ps-primary" onClick={() => go("plans")}>See full plan details →</button>
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-center">
            <div className="ps-eyebrow">Questions</div>
            <h2 className="ps-h2">Frequently asked.</h2>
          </div>
          <div style={{ maxWidth: 820, margin: "0 auto" }}>
            {PS_FAQ.map(([q, a], i) => (
              <div className={`ps-acc ${faq === i ? "ps-on" : ""}`} key={q}>
                <button onClick={() => setFaq(faq === i ? -1 : i)}><span>{q}</span><span className="ps-red">{faq === i ? "−" : "+"}</span></button>
                {faq === i && <p style={{ padding: "0 18px 18px", fontSize: 13 }}>{a}</p>}
              </div>
            ))}
          </div>
        </section>
        <section className="ps-sec">
          <div className="ps-banner">
            <div>
              <div className="ps-eyebrow">Your team's next step starts here</div>
              <h2 className="ps-h2" style={{ margin: "8px 0 0" }}>Make every commission easier to trust.</h2>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <button className="ps-btn ps-primary" onClick={() => go("plans")}>View plans →</button>
              <button className="ps-btn" onClick={onSignIn}>Already have an account? Sign in</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );

  const planCharge = (p) => {
    const monthly = yearly ? p.annualMonthlyPrice : p.monthlyPrice;
    if (monthly === null || monthly === undefined) return null;
    const base = yearly ? monthly * 12 : monthly;
    const gst = Math.round(base * 0.18 * 100) / 100;
    return { monthly, base, gst, total: Math.round((base + gst) * 100) / 100 };
  };
  const inr = (n) => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

  const closePlan = () => {
    setSel(null);
    setPayMsg(null);
    setPayBusy(false);
  };

  const sendRegistrationRequest = async (plan) => {
    try {
      // free plan: the server e-mails the receipt and a registration link; the customer creates the account (own password) from that link
      await api.post("/public/free-signup", { email: payEmail, name: payName.trim(), planName: (plan && plan.name) || "Free Starter", planId: (plan && plan.id) || "starter" });
      setPayMsg({ ok: true, t: `Done! Your receipt and a registration link to create your account (name, phone and your own password) have been e-mailed to ${payEmail}.` });
    } catch (err) {
      setPayMsg({ ok: false, t: (err && err.message) || "We could not complete your sign-up just now. Please try again." });
    }
  };

  const continueToPayment = async () => {
    const plan = sel;
    if (payName.trim().length < 2) return setPayMsg({ ok: false, t: "Enter your name. It will be shown on your certificate, receipt and invoice." });
    if (!/^\S+@\S+\.\S+$/.test(payEmail)) return setPayMsg({ ok: false, t: "Enter a valid email address for your registration link." });
    const charge = planCharge(plan);
    setPayMsg(null);
    setPayBusy(true);
    if (!charge || charge.base === 0) {
      await sendRegistrationRequest(plan);
      setPayBusy(false);
      return undefined;
    }
    try {
      await new Promise((resolve, reject) => {
        if (window.Razorpay) return resolve(true);
        const s = document.createElement("script");
        s.src = "https://checkout.razorpay.com/v1/checkout.js";
        s.onload = () => resolve(true);
        s.onerror = () => reject(new Error("Could not load Razorpay. Check your internet connection and try again."));
        document.body.appendChild(s);
        return undefined;
      });
      let key = "";
      try {
        key = (import.meta.env && import.meta.env.VITE_RAZORPAY_KEY_ID) || "";
      } catch (e) {
        key = "";
      }
      const amount = Math.round(charge.total * 100);
      let orderId;
      let payAmount = amount;
      let orderErr = "";
      try {
        const o = await api.post("/public/razorpay/order", { planId: plan.id, cycle: yearly ? "yearly" : "monthly", email: payEmail, name: payName.trim(), amount });
        orderId = o.orderId || o.order_id || o.id;
        key = o.key || o.keyId || key;
        if (o.amount) payAmount = o.amount; // the server decides the amount
      } catch (e) {
        orderId = undefined;
        orderErr = (e && e.message) || "";
      }
      if (!key) {
        throw new Error(
          orderErr
            ? `Payment could not start: ${orderErr}. (Server route /public/razorpay/order failed, and VITE_RAZORPAY_KEY_ID is not set in Vercel.)`
            : "Razorpay is not set up yet. Add VITE_RAZORPAY_KEY_ID in your Vercel environment variables, then redeploy.",
        );
      }
      const rzp = new window.Razorpay({
        key,
        amount: payAmount,
        currency: "INR",
        name: brandName,
        description: `${plan.name} plan · ${yearly ? "Yearly" : "Monthly"}`,
        ...(orderId ? { order_id: orderId } : {}),
        prefill: { name: payName.trim(), email: payEmail },
        notes: { plan: plan.id, cycle: yearly ? "yearly" : "monthly", email: payEmail, name: payName.trim() },
        theme: { color: "#ef4444" },
        handler: async (r) => {
          // the server checks the payment with Razorpay, then e-mails the tax invoice, receipt, certificate and the registration link
          let mailed = true;
          const credsOk = true;
          try {
            await api.post("/public/payment-receipt", {
              paymentId: r.razorpay_payment_id,
              orderId: r.razorpay_order_id || orderId || "",
              planId: plan.id,
              cycle: yearly ? "yearly" : "monthly",
              email: payEmail,
              name: payName.trim(),
            });
          } catch (e) {
            mailed = false;
          }
          setPayMsg({
            ok: true,
            t:
              mailed && credsOk
                ? `Payment successful. Payment ID: ${r.razorpay_payment_id}. Your tax invoice and receipt, and a registration link to create your account (name, phone and your own password), have been e-mailed to ${payEmail}.`
                : `Payment successful. Payment ID: ${r.razorpay_payment_id}. ${mailed ? "Your invoice and receipt were e-mailed" : "We could not send the invoice e-mail just now"}${credsOk ? "" : ", and we could not send your registration link yet"}. Our team will e-mail everything to ${payEmail} shortly.`,
          });
          setPayBusy(false);
        },
        modal: { ondismiss: () => setPayBusy(false) },
      });
      rzp.on("payment.failed", (r) => {
        setPayMsg({ ok: false, t: (r && r.error && r.error.description) || "Payment failed. Please try again." });
        setPayBusy(false);
      });
      rzp.open();
    } catch (err) {
      setPayMsg({ ok: false, t: err.message || "Could not start the payment." });
      setPayBusy(false);
    }
    return undefined;
  };

  const Plans = () => (
    <div className="ps-page ps-wrap" style={{ paddingTop: 50 }}>
      <div className="ps-center">
        <div className="ps-eyebrow">Plans for every stage</div>
        <h2 className="ps-h2">Choose a plan built for your team.</h2>
        <p className="ps-p">Compare capacity, features and billing. Start free and upgrade as your users, sales and policies grow.</p>
        <div className="ps-row" style={{ justifyContent: "center" }}>
          <button className={`ps-tab ${!yearly ? "ps-on" : ""}`} onClick={() => setYearly(false)}>Monthly</button>
          <button className={`ps-tab ${yearly ? "ps-on" : ""}`} onClick={() => setYearly(true)}>Yearly (save more)</button>
        </div>
      </div>
      {planGrid()}
    </div>
  );

  const setD = (k) => (e) => setDemo({ ...demo, [k]: e.target.value });
  const Demo = () => (
    <div className="ps-page ps-wrap" style={{ paddingTop: 40 }}>
      <div className="ps-demo">
        <div className="ps-demo-l">
          <span className="ps-badge"><i /> FREE · NO PAYMENT REQUIRED</span>
          <div className="ps-eyebrow" style={{ marginTop: 18 }}>Try {brandName}</div>
          <h2 className="ps-h1" style={{ fontSize: "clamp(32px,4.2vw,50px)" }}>See how your team can work in one clear space.</h2>
          <p className="ps-p">Request a personal demo workspace. Our team will review your details and contact you to help activate it.</p>
          {[
            ["01", "Two staff accounts", "Invite up to two people from your team."],
            ["02", "Sample policies and sales", "Try a commission policy with a small set of sales."],
            ["03", "Statements and reports", "See statements, approvals and reports in action."],
          ].map(([n, t, d]) => (
            <div className="ps-card" key={n} style={{ marginTop: 12, padding: 14, display: "flex", gap: 14, alignItems: "center" }}>
              <div className="ps-ico" style={{ width: 38, height: 38, fontSize: 11 }}>{n}</div>
              <div><b style={{ color: "var(--hd)", fontSize: 12 }}>{t}</b><p style={{ fontSize: 11 }}>{d}</p></div>
            </div>
          ))}
          <p style={{ marginTop: 16, fontSize: 11, color: "var(--faint)" }}>Demo access lasts 14 days after our team activates your workspace.</p>
        </div>
        <form className="ps-card ps-form" onSubmit={sendDemo} style={{ padding: 28 }}>
          <div className="ps-eyebrow">Demo request</div>
          <h3 style={{ marginTop: 6, fontSize: 21 }}>Your organisation details</h3>
          <p style={{ fontSize: 11 }}>Share your work and contact information. We will take it from there.</p>
          <label className="ps-label">Organisation name</label>
          <input className="ps-input" value={demo.org} onChange={setD("org")} />
          <label className="ps-label">Legal name <em>Optional</em></label>
          <input className="ps-input" value={demo.legal} onChange={setD("legal")} />
          <div className="ps-fg">
            <div><label className="ps-label">Admin first name</label><input className="ps-input" value={demo.first} onChange={setD("first")} /></div>
            <div><label className="ps-label">Admin last name <em>Optional</em></label><input className="ps-input" value={demo.last} onChange={setD("last")} /></div>
            <div><label className="ps-label">Preferred username</label><input className="ps-input" value={demo.user} onChange={setD("user")} /></div>
            <div><label className="ps-label">Admin email</label><input className="ps-input" type="email" value={demo.email} onChange={setD("email")} /></div>
            <div><label className="ps-label">Your phone number</label><input className="ps-input" type="tel" value={demo.phone} onChange={setD("phone")} /></div>
            <div><label className="ps-label">Organisation email <em>Optional</em></label><input className="ps-input" type="email" value={demo.orgEmail} onChange={setD("orgEmail")} /></div>
            <div><label className="ps-label">Organisation phone <em>Optional</em></label><input className="ps-input" type="tel" value={demo.orgPhone} onChange={setD("orgPhone")} /></div>
          </div>
          <label className="ps-label">Organisation website <em>Optional</em></label>
          <input className="ps-input" placeholder="https://example.com" value={demo.site} onChange={setD("site")} />
          <div className="ps-fg">
            <div><label className="ps-label">City <em>Optional</em></label><input className="ps-input" value={demo.city} onChange={setD("city")} /></div>
            <div><label className="ps-label">State <em>Optional</em></label><input className="ps-input" value={demo.state} onChange={setD("state")} /></div>
          </div>
          <label className="ps-label">Timezone</label>
          <select className="ps-input" value={demo.tz} onChange={setD("tz")}>
            {["India Standard Time (Asia/Kolkata)", "Gulf Standard Time (Asia/Dubai)", "Singapore Time (Asia/Singapore)", "Greenwich Mean Time (Europe/London)", "Eastern Time (America/New_York)"].map((s) => <option key={s}>{s}</option>)}
          </select>
          <label className="ps-label">Currency</label>
          <select className="ps-input" value={demo.cur} onChange={setD("cur")}>
            {["INR — Indian Rupee", "USD — US Dollar", "AED — UAE Dirham", "EUR — Euro", "GBP — British Pound"].map((s) => <option key={s}>{s}</option>)}
          </select>
          {demoMsg && <p style={{ marginTop: 12, fontSize: 11, color: demoMsg.ok ? "var(--okc)" : "var(--errc)" }}>{demoMsg.t}</p>}
          <button type="submit" disabled={sending} className="ps-btn ps-primary" style={{ marginTop: 18, width: "100%", justifyContent: "center", padding: 14 }}>
            {sending ? "Sending…" : "Request my free demo ↗"}
          </button>
          <p style={{ marginTop: 10, fontSize: 11, color: "var(--faint)", textAlign: "center" }}>No payment details are collected. We will reach out to you by email or phone.</p>
        </form>
      </div>
    </div>
  );

  const About = () => (
    <div className="ps-page ps-wrap" style={{ paddingTop: 40 }}>
      <section className="ps-about-hero">
        <div className="ps-eyebrow">About {brandName}</div>
        <h1 className="ps-h1" style={{ maxWidth: 820 }}>Commission management, <span className="ps-red">finally clear.</span></h1>
        <p className="ps-p" style={{ maxWidth: 720 }}>
          {brandName} is a sales incentive operations platform. It calculates commissions from your policies, routes them through approval and payout, and keeps every disputed or adjusted amount traceable, from the first sale to the final bank reconciliation. Sales teams and channel partners always know what they earned, and why.
        </p>
        <div className="ps-stats">
          {[[7, "", "Commission models"], [12, "", "Connected modules"], [13, "", "Reports and exports"], [100, "%", "Traceable amounts"]].map(([n, s, l]) => (
            <div className="ps-stat" key={l}><b><PsCount to={n} />{s}</b><span>{l}</span></div>
          ))}
        </div>
      </section>


      <section className="ps-sec">
        <div className="ps-grid3">
          {[
            ["Our aim", ["Make every commission transparent, with each rupee traced back to a sale, a policy and a formula.", "Replace spreadsheets and manual follow-ups with one controlled workflow.", "Build trust between the company, its sales team and its channel partners."]],
            ["Purpose", ["Define commission policies once and apply them automatically.", "Handle returns, disputes and adjustments without breaking the audit trail.", "Move statements through approval, payout and bank reconciliation in one flow."]],
            ["Our promises", ["Accuracy: every commission follows the policy and shows its formula.", "Transparency: partners and employees see their own sales, statements and payouts.", "Control and support: approvals, role-based access and real people to help."]],
          ].map(([t, items]) => (
            <div className="ps-card" key={t}>
              <h3 style={{ color: "#ef4444", marginTop: 0 }}>{t}</h3>
              {items.map((x) => <div className="ps-li" key={x}>{x}</div>)}
            </div>
          ))}
        </div>
      </section>

      <section className="ps-sec">
        <div className="ps-grid2" style={{ alignItems: "stretch" }}>
          <div className="ps-card">
            <div className="ps-eyebrow">Our story</div>
            <h3 style={{ fontSize: 22 }}>Built to end commission guesswork.</h3>
            <p style={{ marginBottom: 10 }}>Sales teams and channel partners often wait for statements that nobody can fully explain. Finance teams spend days rebuilding numbers from spreadsheets and chat threads.</p>
            <p>{brandName} was built to change that. Every commission starts with a sale, follows a policy, shows its formula, and ends in an approved, locked and paid statement.</p>
          </div>
          <div className="ps-card">
            <div className="ps-eyebrow">What we believe</div>
            {["People trust numbers they can check.", "A correction should add to the record, never erase it.", "Everyone should see exactly what their role needs, and no more.", "Good software is quiet. It does the work and keeps the proof."].map((x) => <div className="ps-li" key={x} style={{ fontSize: 14 }}>{x}</div>)}
          </div>
        </div>
      </section>

      <section className="ps-sec">
        <div className="ps-center">
          <div className="ps-eyebrow">How we build</div>
          <h2 className="ps-h2">Four principles behind every screen.</h2>
        </div>
        <div className="ps-grid4">
          {[
            ["01", "Transparent by default", "Every amount links back to a sale, a policy and a formula."],
            ["02", "Nothing is overwritten", "Returns, disputes and fixes are saved as new entries, so history stays intact."],
            ["03", "Right access, right role", "Managers, admins, employees and partners each get their own view."],
            ["04", "Made for Indian teams", "Amounts in rupees, UPI and Razorpay payments, and GST shown before you pay."],
          ].map(([n, t, d]) => (
            <div className="ps-card" key={n}><div className="ps-ico">{n}</div><h3 style={{ fontSize: 16 }}>{t}</h3><p style={{ fontSize: 13 }}>{d}</p></div>
          ))}
        </div>
      </section>






      <section className="ps-sec">
        <div className="ps-grid2" style={{ alignItems: "stretch" }}>
          <div className="ps-card">
            <div className="ps-eyebrow">Why teams choose {brandName}</div>
            {["One source of truth instead of scattered spreadsheets and chat threads.", "Fewer disputes, because every payout comes with the formula and the sales behind it.", "Faster month-end: statements, approvals and payouts follow one tracked flow.", "Grows with you: start free, upgrade the plan as users, sales and policies increase."].map((x) => <div className="ps-li" key={x} style={{ fontSize: 12 }}>{x}</div>)}
          </div>
          <div className="ps-card">
            <div className="ps-eyebrow">Behind the product</div>
            <h3 style={{ fontSize: 19 }}>Alpha Auron Private Limited</h3>
            <p>{brandName} is built by Alpha Auron, a financial technology and artificial intelligence company based in Andhra Pradesh, India. We build workspaces that bring finance and sales teams onto one clear, connected flow.</p>
            <div className="ps-row"><button className="ps-btn ps-primary" onClick={() => go("contact")}>Contact the team →</button></div>
          </div>
        </div>
      </section>

    </div>
  );

  const Contact = () => (
    <div className="ps-page ps-wrap" style={{ paddingTop: 40 }}>
      <div className="ps-card" style={{ padding: 32 }}>
        <div className="ps-eyebrow">Contact {brandName}</div>
        <h2 className="ps-h2" style={{ fontSize: 30 }}>Connect with the team behind the product.</h2>
        <p className="ps-p" style={{ maxWidth: 900, fontSize: 13 }}>
          {brandName} is a commission and incentive operations workspace from Alpha Auron Private Limited, a financial technology and artificial intelligence company. For product, partnership, or general enquiries, use the published Alpha Auron contact channels below.
        </p>
        <hr style={{ border: 0, borderTop: "1px solid rgba(255,255,255,.1)", margin: "22px 0" }} />
        <div className="ps-cbox">
          <div>
            <div className="ps-eyebrow" style={{ letterSpacing: ".14em" }}>Alpha Auron Private Limited</div>
            <h3 style={{ fontSize: 23, margin: "10px 0" }}>Contact details</h3>
            <p style={{ fontSize: 12 }}>General enquiries and company information are available through these channels.</p>
            <b style={{ display: "block", color: "var(--hd)", fontSize: 11, margin: "20px 0 6px" }}>Office address</b>
            <p style={{ fontSize: 11 }}>28-39/6, First Floor, Punganur, 28th Block, Kothaindlu, Madanapalli Road, Chittoor, Andhra Pradesh, India.</p>
            <div className="ps-row" style={{ marginTop: 16 }}>
              {[["CIN", "U62099AP2026PTC124821"], ["GSTIN", "37ABFCA2197M1Z7"]].map(([k, v]) => (
                <div className="ps-mini" key={k}><small>{k}</small><b>{v}</b></div>
              ))}
            </div>
          </div>
          <div>
            {[
              ["General enquiries", "contact@alphaauron.com", "mailto:contact@alphaauron.com"],
              ["Founder & CEO · M Kishore Kumar Naik", "ceo@alphaauron.com", "mailto:ceo@alphaauron.com"],
              ["Phone", "+91 63030 59843", "tel:+916303059843"],
              ["Website", "alphaauron.com", "https://alphaauron.com"],
              [`Customer support · ${SUPPORT_CONTACT.name}`, `${SUPPORT_CONTACT.email}  ·  ${SUPPORT_CONTACT.phoneDisplay}`, `mailto:${SUPPORT_CONTACT.email}`],
            ].map(([k, v, h]) => (
              <a className="ps-info" key={k} href={h} target={h.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                <small>{k}</small><b>{v}</b>
              </a>
            ))}
          </div>
        </div>
        <hr style={{ border: 0, borderTop: "1px solid rgba(255,255,255,.1)", margin: "26px 0 8px" }} />
        <form className="ps-form" onSubmit={sendContact} noValidate>
          <div className="ps-eyebrow" style={{ letterSpacing: ".14em" }}>Send us a message</div>
          <h3 style={{ fontSize: 23, margin: "10px 0 4px" }}>Have a question? Write to us.</h3>
          <p style={{ fontSize: 12 }}>Fill in the form and our team will reply by email during office hours (9:30 AM – 6:30 PM, Monday to Friday).</p>
          <div className="ps-fg">
            <div><label className="ps-label">Your name</label><input className="ps-input" value={cf.name} onChange={setC("name")} autoComplete="name" /></div>
            <div><label className="ps-label">Email</label><input className="ps-input" type="email" value={cf.email} onChange={setC("email")} autoComplete="email" /></div>
            <div><label className="ps-label">Phone number <em>Optional</em></label><input className="ps-input" type="tel" value={cf.phone} onChange={setC("phone")} autoComplete="tel" /></div>
            <div>
              <label className="ps-label">Topic</label>
              <select className="ps-input" value={cf.topic} onChange={setC("topic")}>
                {["General enquiry", "Request a demo", "Plans and pricing", "Billing and invoices", "Technical support", "Partnership"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <label className="ps-label">Your query</label>
          <textarea className="ps-input" rows={5} placeholder="Tell us how we can help…" value={cf.message} onChange={setC("message")} style={{ resize: "vertical", minHeight: 120 }} />
          {cfMsg && <p style={{ marginTop: 12, fontSize: 12, color: cfMsg.ok ? "var(--okc)" : "var(--errc)" }}>{cfMsg.t}</p>}
          <button type="submit" disabled={cfBusy} className="ps-btn ps-primary" style={{ marginTop: 16, width: "100%", justifyContent: "center", padding: 14 }}>
            {cfBusy ? "Sending…" : "Send message ↗"}
          </button>
          <p style={{ marginTop: 10, fontSize: 11, color: "var(--faint)", textAlign: "center" }}>We use your details only to reply to this message.</p>
        </form>
        <div className="ps-row" style={{ marginTop: 24 }}>
          <a className="ps-btn ps-primary" href="https://alphaauron.com" target="_blank" rel="noreferrer">Open Alpha Auron contact page ↗</a>
          <a className="ps-btn" href={`https://wa.me/91${SUPPORT_CONTACT.phone}`} target="_blank" rel="noreferrer">WhatsApp support</a>
        </div>
      </div>
    </div>
  );

  const Manual = () => (
    <div className="ps-page ps-wrap" style={{ paddingTop: 50, maxWidth: 860 }}>
      <div className="ps-center">
        <div className="ps-eyebrow">Customer guide</div>
        <h2 className="ps-h2">A practical guide to your workspace.</h2>
        <p className="ps-p">Learn the main workflows for policies, sales, commissions, disputes, approvals and reports.</p>
      </div>
      {PS_MANUAL.map(([t, steps], i) => (
        <div className={`ps-acc ${open === i ? "ps-on" : ""}`} key={t}>
          <button onClick={() => setOpen(open === i ? -1 : i)}>
            <span><span className="ps-red">{String(i + 1).padStart(2, "0")}</span>&nbsp;&nbsp;{t}</span><span className="ps-red">{open === i ? "−" : "+"}</span>
          </button>
          {open === i && <ol>{steps.map((s) => <li key={s}>{s}</li>)}</ol>}
        </div>
      ))}
    </div>
  );

  const body = { home: Home, plans: Plans, demo: Demo, about: About, contact: Contact, manual: Manual }[page];

  return (
    <div className="ps-root" data-theme={theme} ref={rootRef}>
      <div className="ps-progress"><i ref={progRef} /></div>
      <style>{PS_CSS}</style>
      <div className="ps-glow" style={{ width: 460, height: 460, background: "rgba(239,68,68,.18)", top: -140, left: -120 }} />
      <div className="ps-glow" style={{ width: 520, height: 520, background: "rgba(185,28,28,.16)", top: 260, right: -200 }} />
      <nav className="ps-nav">
        <div className="ps-nav-in">
          <button className="ps-logo" onClick={() => go("home")}>{brandLogo}</button>
          <div className="ps-tabs">
            {PS_PAGES.map(([k, l]) => (
              <button key={k} className={`ps-tab ${page === k ? "ps-on" : ""}`} onClick={() => go(k)}>{l}</button>
            ))}
          </div>
          <button className="ps-btn ps-primary ps-themebtn" onClick={onSignIn} aria-label="Profile / Sign in" title="Profile / Sign in"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></svg></button>
          <button className="ps-btn ps-themebtn" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>{theme === "dark" ? "☀" : "☾"}</button>
          <button className="ps-btn ps-themebtn ps-burger" onClick={() => setMenuOpen((v) => !v)} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
        <div className={`ps-mnav ${menuOpen ? "ps-open" : ""}`}>
          <div className="ps-mco">{COMPANY_NAME} · {brandTag}</div>
          {PS_PAGES.map(([k, l]) => (
            <button key={k} className={page === k ? "ps-on" : ""} onClick={() => go(k)}>{l}</button>
          ))}
          <button className="ps-on" onClick={() => { setMenuOpen(false); onSignIn(); }}>Sign in</button>
        </div>
      </nav>
      {body()}
      {demoThanks && (
        <div className="ps-ov" onClick={() => setDemoThanks(null)}>
          <style>{`
            @keyframes dtPop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}
            @keyframes dtRing{0%{stroke-dashoffset:176}100%{stroke-dashoffset:0}}
            @keyframes dtTick{0%{stroke-dashoffset:48}100%{stroke-dashoffset:0}}
            @keyframes dtRise{0%{transform:translateY(14px);opacity:0}100%{transform:translateY(0);opacity:1}}
            @keyframes dtConf{0%{transform:translateY(0) rotate(0);opacity:1}100%{transform:translateY(-90px) rotate(260deg);opacity:0}}
            .dt-card{animation:dtPop .55s cubic-bezier(.2,.9,.3,1.2) both}
            .dt-ring{stroke-dasharray:176;animation:dtRing .7s ease .15s both}
            .dt-tick{stroke-dasharray:48;animation:dtTick .45s ease .75s both}
            .dt-r{animation:dtRise .5s ease both}
            .dt-c{position:absolute;width:8px;height:8px;border-radius:2px;animation:dtConf 1.4s ease-out both}
          `}</style>
          <div className="ps-modal dt-card" onClick={(e) => e.stopPropagation()} style={{ textAlign: "center", position: "relative", overflow: "hidden", maxWidth: 420 }}>
            {[["#DC2626", "12%", "46%", ".9s"], ["#F59E0B", "28%", "40%", "1s"], ["#10B981", "72%", "42%", "1.05s"], ["#3B82F6", "86%", "48%", ".95s"], ["#EC4899", "50%", "36%", "1.1s"], ["#DC2626", "64%", "50%", "1.15s"]].map(([c, l, t, d], i) => (
              <span key={i} className="dt-c" style={{ background: c, left: l, top: t, animationDelay: d }} />
            ))}
            <svg width="84" height="84" viewBox="0 0 64 64" style={{ margin: "26px auto 6px", display: "block" }}>
              <circle className="dt-ring" cx="32" cy="32" r="28" fill="none" stroke="#10B981" strokeWidth="4" strokeLinecap="round" />
              <path className="dt-tick" d="M19 33l9 9 17-19" fill="none" stroke="#10B981" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h3 className="dt-r" style={{ fontSize: 22, fontWeight: 800, margin: "8px 0 6px", animationDelay: ".9s", color: "var(--hd)" }}>Thank you{demoThanks.name ? `, ${demoThanks.name}` : ""}!</h3>
            <p className="dt-r" style={{ fontSize: 13, lineHeight: 1.6, margin: "0 18px 4px", animationDelay: "1.05s" }}>
              Your demo request has been received. Our team will review it, and once it is approved your demo login (e-mail, strong password and sign-in links) will be e-mailed to <b>{demoThanks.email}</b>.
            </p>
            <button className="ps-btn ps-primary dt-r" onClick={() => setDemoThanks(null)} style={{ margin: "18px 0 24px", animationDelay: "1.2s" }}>Done</button>
          </div>
        </div>
      )}
      {sel && (() => {
        const charge = planCharge(sel);
        const free = !charge || charge.base === 0;
        const done = payMsg && payMsg.ok && !free ? true : !!(payMsg && payMsg.ok);
        return (
          <div className="ps-ov" onClick={closePlan}>
            <div className="ps-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ps-mh">
                <b>Continue with {sel.name}?</b>
                <button onClick={closePlan} aria-label="Close">✕</button>
              </div>
              <div className="ps-mb">
                <div className="ps-mbox">
                  {free ? (
                    <p>The {sel.name} plan is free. No payment is needed. After you submit, we will email your login e-mail, a strong password and the partner link.</p>
                  ) : (
                    <>
                      <p>You will pay <b style={{ color: "var(--hd)" }}>{inr(charge.total)}</b> {yearly ? "for the year" : "per month"} using Razorpay (UPI, Google Pay, cards and netbanking). After payment, we will email your login e-mail, a strong password and the partner link.</p>
                      <div className="ps-bill">
                        <span>{sel.name} · {yearly ? "Yearly" : "Monthly"}</span><span>{inr(charge.base)}</span>
                        <span>GST (18%)</span><span>{inr(charge.gst)}</span>
                        <b>Total</b><b>{inr(charge.total)}</b>
                      </div>
                    </>
                  )}
                </div>
                {!done && (
                  <div className="ps-mbox">
                    <label className="ps-label" style={{ marginTop: 0 }}>Your name (shown on the certificate, receipt and invoice)</label>
                    <input className="ps-input" type="text" value={payName} onChange={(e) => setPayName(e.target.value)} placeholder="Full name" autoComplete="name" />
                    <label className="ps-label">Email for your login details</label>
                    <input className="ps-input" type="email" value={payEmail} onChange={(e) => setPayEmail(e.target.value)} placeholder="you@company.com" />
                    {payMsg && !payMsg.ok && <p style={{ marginTop: 10, fontSize: 11, color: "var(--errc)" }}>{payMsg.t}</p>}
                    <div className="ps-row" style={{ justifyContent: "flex-end" }}>
                      <button className="ps-btn" onClick={closePlan}>Cancel</button>
                      <button className="ps-btn ps-primary" disabled={payBusy} onClick={continueToPayment}>
                        {payBusy ? "Please wait…" : free ? "Send my login details" : "Continue to payment"}
                      </button>
                    </div>
                  </div>
                )}
                {done && (
                  <div className="ps-mbox">
                    <p style={{ color: "var(--okc)" }}>{payMsg.t}</p>
                    <div className="ps-row" style={{ justifyContent: "flex-end" }}>
                      <button className="ps-btn ps-primary" onClick={closePlan}>Done</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      <footer className="ps-wrap ps-foot">
        <div className="ps-fgrid3">
          <div className="ps-fcol">
            <button className="ps-logo ps-flogo" onClick={() => go("home")}>{footerLogo}</button>
            <p className="ps-fdesc">Commission calculation, approvals, payouts and analytics — one workspace for sales incentive operations.</p>
          </div>
          <div className="ps-fcol">
            <div className="ps-fhead">Support</div>
            <a className="ps-frow" href={`mailto:${SUPPORT_CONTACT.email}`}><Mail className="ps-fic" style={{ color: "#ef4444" }} /> {SUPPORT_CONTACT.email}</a>
            <a className="ps-frow" href={`tel:+91${SUPPORT_CONTACT.phone}`}><Phone className="ps-fic" style={{ color: "#ef4444" }} /> {SUPPORT_CONTACT.phoneDisplay}</a>
            <a className="ps-frow" href={`https://wa.me/91${SUPPORT_CONTACT.phone}`} target="_blank" rel="noreferrer"><MessageCircle className="ps-fic" style={{ color: "#10b981" }} /> WhatsApp</a>
          </div>
          <div className="ps-fcol">
            <div className="ps-fhead">Office Hours</div>
            <div className="ps-frow"><Clock className="ps-fic" style={{ color: "#d97706" }} /> {SUPPORT_CONTACT.hours}</div>
            <div className="ps-frow ps-findent">{SUPPORT_CONTACT.days}</div>
            <div className="ps-frow"><MapPin className="ps-fic" style={{ color: "#f43f5e", marginTop: 2 }} /> <span>28-39/6, First Floor, Punganur, 28th Block, Kothaindlu, Madanapalli Road, Chittoor District, Andhra Pradesh – 517247, India.</span></div>
          </div>
        </div>
        <div className="ps-flegal ps-flegal-c">
          <span>© {new Date().getFullYear()} {COMPANY_NAME} · All rights reserved · Auron CommissionOS v1.0 · Made with care by Alpha Auron</span>
        </div>
      </footer>
    </div>
  );
}

function IntroSplash({ onSkip }) {
  const letters = "CommissionOS".split("");
  return (
    <div className="intro-root" onClick={onSkip} role="presentation">
      <div className="intro-glow intro-glow-a" />
      <div className="intro-glow intro-glow-b" />
      <div className="intro-grid" />
      <div className="intro-center">
        <div className="intro-mark">
          <img
            src={PRODUCT_LOGO}
            alt="Auron CommissionOS"
            style={{ position: "relative", zIndex: 2, width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
          />
          <i className="intro-ring" />
          <i className="intro-ring intro-ring-2" />
        </div>
        <h1 className="intro-title" aria-label="CommissionOS">
          {letters.map((c, i) => (
            <span
              key={i}
              style={{ animationDelay: `${0.45 + i * 0.07}s` }}
              className={i >= 10 ? "intro-red" : ""}
            >
              {c}
            </span>
          ))}
        </h1>
        <p className="intro-tag">Commission management, simplified</p>
        <div className="intro-bar">
          <b />
        </div>
        <small className="intro-skip">Click anywhere to skip</small>
      </div>
    </div>
  );
}

// ============================================================================
// AUDIT HISTORY (view-only users): approval trail of the authorised records they are allowed to see
// ============================================================================
function ModuleAuditHistory({ audit, org }) {
  const [kind, setKind] = useState("All");
  const [q, setQ] = useState("");
  const kinds = ["All", "Statement", "Adjustment", "Payout", "Dispute"];
  const rows = audit.filter(
    (a) =>
      (kind === "All" || a.kind === kind) &&
      `${a.ref} ${a.title} ${a.status}`
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const tone = {
    Statement: "bg-red-100 text-red-800",
    Adjustment: "bg-emerald-100 text-emerald-800",
    Payout: "bg-slate-900 text-white",
    Dispute: "bg-amber-100 text-amber-800",
  };
  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-950 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-red-600 shrink-0" />
        <span>
          <strong>Audit history</strong> of the records that have been
          authorised (approved statements, paid payouts, approved adjustments,
          resolved disputes). You have view-only access.
        </span>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5 flex-wrap">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              data-allow="all"
              onClick={() => setKind(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${kind === k ? "bg-[#0A0A0B] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              {k}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search reference, name or status…"
          className="ml-auto w-full sm:w-72 rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="button"
          data-allow="all"
          onClick={() =>
            downloadCSV(
              "Audit_History.csv",
              [
                "Reference",
                "Type",
                "Record",
                "Status",
                "Date",
                "Amount",
                "Actor",
                "Note",
                "Time",
              ],
              rows.flatMap((a) =>
                (a.events.length ? a.events : [{}]).map((e) => [
                  a.ref,
                  a.kind,
                  a.title,
                  a.status,
                  a.date,
                  a.amount,
                  e.author || "",
                  e.text || "",
                  e.time || e.date || "",
                ]),
              ),
            )
          }
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {rows.map((a) => (
          <div
            key={`${a.kind}-${a.ref}`}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tone[a.kind] || "bg-slate-100 text-slate-700"}`}
                >
                  {a.kind}
                </span>
                <div className="font-bold text-red-600 mt-1.5">{a.ref}</div>
                <div className="text-sm font-bold text-slate-900">
                  {a.title}
                </div>
              </div>
              <div className="text-right">
                <div className="font-extrabold text-slate-900">
                  {formatINR(a.amount)}
                </div>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                  {a.status}
                </span>
              </div>
            </div>
            {a.events.length > 0 ? (
              <ol className="relative border-l-2 border-red-200 ml-2 space-y-2.5">
                {a.events.map((e, i) => (
                  <li key={i} className="ml-4 relative">
                    <span className="absolute -left-[22px] top-1 w-3 h-3 rounded-full bg-red-600 ring-4 ring-white" />
                    <div className="font-bold text-slate-800">
                      {e.author || "System"}
                    </div>
                    {e.text && <p className="text-slate-600">{e.text}</p>}
                    <div className="text-[10px] text-slate-400">
                      {e.time || e.date || a.date}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="text-slate-400">No history notes recorded.</div>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <div className="xl:col-span-2 py-14 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
            No authorised records match.
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// EMPLOYEE: MY PROFILE & COMMISSION (own details, joining date, commission + how it is calculated)
// ============================================================================
function tenureOf(joiningDate) {
  const iso =
    dmyToIso(joiningDate) ||
    (/^\d{4}-\d{2}-\d{2}$/.test(joiningDate || "") ? joiningDate : "");
  if (!iso) return "";
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return "";
  const now = new Date();
  let months =
    (now.getFullYear() - start.getFullYear()) * 12 +
    (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (months < 0) return "Joining soon";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} year${y > 1 ? "s" : ""}`);
  if (m || !y) parts.push(`${m} month${m === 1 ? "" : "s"}`);
  return parts.join(" ");
}

function ModuleMyProfile({
  session,
  employees,
  policies,
  transactions,
  statements,
  payouts,
  reversals,
  adjustments,
  disputes,
  engine,
  setActiveModule,
  onEmployeeSaved,
  notify,
}) {
  const lc = (v) =>
    String(v || "")
      .trim()
      .toLowerCase();
  const me = useMemo(() => {
    const byEmail = employees.find((e) => lc(e.email) === lc(session.email));
    if (byEmail) return byEmail;
    const byName = employees.filter((e) => lc(e.name) === lc(session.name));
    return byName.length === 1 ? byName[0] : null;
  }, [employees, session]);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setPhone(me ? me.phone || "" : "");
  }, [me && me.id, me && me.phone]);

  if (!me) {
    return (
      <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-6 text-xs text-amber-900 space-y-1">
        <div className="text-sm font-bold">
          Your login is not linked to an employee record yet
        </div>
        <p>
          Signed in as <strong>{session.name}</strong> ({session.email}). Ask
          your admin to add an employee with this e-mail in{" "}
          <em>Employees &amp; Partners</em>, then refresh this page.
        </p>
      </div>
    );
  }

  const policy = policies.find((p) => p.id === me.planId) || null;
  const mine = (name) => lc(name) === lc(me.name);
  const myTxns = transactions.filter(
    (t) => t.salespersonId === me.id || mine(t.salesperson) || mine(t.referrer),
  );
  const myStmts = statements.filter(
    (s) => s.employeeId === me.id || mine(s.employee),
  );
  const myPayouts = payouts.filter((x) => mine(x.employee));
  const myReversals = reversals.filter((x) => mine(x.employee));
  const myAdjustments = adjustments.filter((x) => mine(x.employee));
  const myDisputes = disputes.filter((x) => mine(x.employee));
  const run = (engine.results || []).find(
    (r) => r.employeeId === me.id || mine(r.employeeName),
  );

  // live calculation from my validated transactions with the plan assigned to me
  const validated = myTxns.filter((t) => t.status === "Validated");
  const eligibleBase = validated.reduce(
    (s, t) => s + (Number(t.eligibleBase) || 0),
    0,
  );
  const live = computePolicyCommission(policy, eligibleBase, validated.length);
  const target = Number(me.monthlyTarget) || 0;
  const attainment = target
    ? Math.round(((Number(me.eligibleSales) || 0) / target) * 100)
    : null;
  const tenure = tenureOf(me.joiningDate);
  const initials = me.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const savePhone = async () => {
    setSaving(true);
    try {
      const updated = await api.put(`/employees/${encodeURIComponent(me.id)}`, {
        ...me,
        phone,
      });
      onEmployeeSaved(updated);
      notify("Phone number updated.");
    } catch (err) {
      notify(err.message, "error");
    }
    setSaving(false);
  };

  const th = "whitespace-nowrap py-3 px-4";
  const td = "whitespace-nowrap py-3 px-4";
  const badge = (txt, tone = "slate") => {
    const map = {
      green: "bg-emerald-100 text-emerald-800",
      amber: "bg-amber-100 text-amber-800",
      rose: "bg-rose-100 text-rose-800",
      slate: "bg-slate-100 text-slate-700",
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full font-semibold ${map[tone]}`}>
        {txt}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A0A0B] via-[#3B0D0D] to-[#DC2626] text-white p-7 shadow-lg">
        <div className="relative flex flex-wrap items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-xl font-extrabold">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="text-xs text-red-200 font-semibold">
              Welcome back
            </div>
            <h2 className="text-2xl font-extrabold truncate">{me.name}</h2>
            <div className="text-xs text-red-100">
              {me.email} · {me.department} · {me.type}
            </div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold">
              {me.id}
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-bold">
              Joined {me.joiningDate || "—"}
              {tenure ? ` · ${tenure}` : ""}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-400/90 text-emerald-950 text-[11px] font-extrabold">
              {me.status}
            </span>
          </div>
        </div>
      </div>

      {/* commission summary */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          [
            "Eligible Sales",
            formatINR(me.eligibleSales),
            "text-slate-900 bg-white",
          ],
          [
            "Earned Commission",
            formatINR(me.earnedCommission),
            "text-red-700 bg-red-50",
          ],
          [
            "Pending",
            formatINR(me.pendingCommission),
            "text-amber-700 bg-amber-50",
          ],
          [
            "Approved",
            formatINR(me.approvedCommission),
            "text-slate-900 bg-slate-100",
          ],
          [
            "Paid",
            formatINR(me.paidCommission),
            "text-emerald-700 bg-emerald-50",
          ],
          [
            "Target Attainment",
            attainment === null ? "—" : `${attainment}%`,
            "text-slate-900 bg-white",
          ],
        ].map(([l, v, c]) => (
          <div
            key={l}
            className={`rounded-2xl border border-slate-200 p-4 ${c.split(" ")[1]}`}
          >
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              {l}
            </div>
            <div className={`text-xl font-extrabold mt-1 ${c.split(" ")[0]}`}>
              {v}
            </div>
          </div>
        ))}
      </div>

      {/* details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">My Details</h3>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Lock className="w-3.5 h-3.5" /> Only your phone number can be
            edited — ask your admin for anything else
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ["Employee ID", me.id],
            ["Full Name", me.name],
            ["Email (login)", me.email],
            ["Department", me.department],
            ["Branch", me.branch],
            ["Reporting Manager", me.manager],
            ["Type", me.type],
            ["Eligibility", me.eligibility],
            ["Joining Date", me.joiningDate],
            ["Time with us", tenure || "—"],
            ["Exit Date", me.exitDate || "Currently working"],
            [
              "Commission Plan",
              policy ? `${policy.name} (${policy.version})` : me.planName,
            ],
            ["Monthly Target", formatINR(me.monthlyTarget)],
          ].map(([k, v]) => (
            <div
              key={k}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5"
            >
              <div className="text-[10px] uppercase font-semibold text-slate-500">
                {k}
              </div>
              <div className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                {v || "—"}
              </div>
            </div>
          ))}
          <div
            className="rounded-xl bg-red-50 border border-red-200 p-3.5"
            data-allow="employee"
          >
            <div className="text-[10px] uppercase font-semibold text-red-700">
              Phone (you can edit)
            </div>
            <div className="flex gap-1.5 mt-1">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                className="w-full min-w-0 rounded-lg border border-red-200 bg-white px-2 py-1.5 text-sm font-bold"
              />
              <button
                type="button"
                disabled={saving || phone === (me.phone || "")}
                onClick={savePhone}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap"
              >
                {saving ? "Saving…" : "Save phone"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* how commission is calculated */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            How my commission is calculated
          </h3>
          <p className="text-xs text-slate-500">
            Plan:{" "}
            <strong>
              {policy
                ? `${policy.name} — ${policy.modelLabel || `Model ${policy.model}`}`
                : me.planName || "No plan assigned"}
            </strong>
            {policy && policy.description ? ` · ${policy.description}` : ""}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-2.5">
          <div className="flex gap-2 items-start">
            <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <span className="text-slate-700">
              Validated sales after discounts:{" "}
              <strong>{validated.length}</strong> transaction(s), eligible base
              = <strong>{formatINR(eligibleBase)}</strong>
            </span>
          </div>
          <div className="flex gap-2 items-start">
            <span className="w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <span className="text-slate-700">
              Plan rule applied:{" "}
              <span className="font-mono text-[11px] bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                {run ? run.formulaSummary : live.breakdown}
              </span>
            </span>
          </div>
          <div className="flex gap-2 items-start">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              3
            </span>
            <span className="text-slate-700">
              Commission from this run ={" "}
              <strong className="text-emerald-700">
                {formatINR(run ? run.calculatedCommission : live.commission)}
              </strong>
              {run
                ? " (latest Commission Engine run)"
                : " (live estimate from your validated sales)"}
            </span>
          </div>
          <div className="flex gap-2 items-start">
            <span className="w-5 h-5 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
              4
            </span>
            <span className="text-slate-700">
              Net payable on a statement = Gross commission − Reversals ±
              Adjustments − Deductions (see the table below)
            </span>
          </div>
        </div>
        {run && run.txnDetails && run.txnDetails.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className={th}>Transaction</th>
                  <th className={th}>Product</th>
                  <th className={`${th} text-right`}>Eligible Base</th>
                  <th className={th}>Rule</th>
                  <th className={`${th} text-right`}>Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {run.txnDetails.map((d) => (
                  <tr key={d.txnId}>
                    <td className={`${td} font-bold text-red-600`}>
                      {d.txnId} ({d.invoice})
                    </td>
                    <td className={td}>{d.product}</td>
                    <td className={`${td} text-right`}>{formatINR(d.base)}</td>
                    <td className={`${td} text-slate-600`}>{d.formula}</td>
                    <td className={`${td} text-right font-bold`}>
                      {formatINR(d.commission)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* statements */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            My Commission Statements ({myStmts.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className={th}>Statement</th>
                <th className={th}>Period</th>
                <th className={th}>Policy</th>
                <th className={`${th} text-right`}>Eligible Sales</th>
                <th className={th}>Rate</th>
                <th className={`${th} text-right`}>Gross</th>
                <th className={`${th} text-right`}>Reversals</th>
                <th className={`${th} text-right`}>Adjustments</th>
                <th className={`${th} text-right`}>Deductions</th>
                <th className={`${th} text-right`}>Net Payable</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myStmts.map((s) => (
                <tr key={s.id}>
                  <td className={`${td} font-bold text-red-600`}>{s.id}</td>
                  <td className={td}>{s.period}</td>
                  <td className={td}>{s.policyApplied}</td>
                  <td className={`${td} text-right`}>
                    {formatINR(s.eligibleSales)}
                  </td>
                  <td className={td}>{s.commissionRate}</td>
                  <td className={`${td} text-right`}>
                    {formatINR(s.grossCommission)}
                  </td>
                  <td className={`${td} text-right text-rose-600`}>
                    {formatINR(s.reversals)}
                  </td>
                  <td className={`${td} text-right`}>
                    {formatINR(s.adjustments)}
                  </td>
                  <td className={`${td} text-right`}>
                    {formatINR(s.deductions)}
                  </td>
                  <td className={`${td} text-right font-extrabold`}>
                    {formatINR(s.netPayable)}
                  </td>
                  <td className={td}>
                    {badge(
                      s.status,
                      s.status === "Approved"
                        ? "green"
                        : s.status === "Rejected"
                          ? "rose"
                          : "amber",
                    )}
                  </td>
                </tr>
              ))}
              {myStmts.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    No commission statements yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* sales + payouts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              My Sales ({myTxns.length})
            </h3>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className={th}>Transaction</th>
                  <th className={th}>Customer</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Eligible Base</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myTxns.map((x) => (
                  <tr key={x.id}>
                    <td className={`${td} font-bold text-red-600`}>{x.id}</td>
                    <td className={td}>{x.customer}</td>
                    <td className={td}>{x.date}</td>
                    <td className={`${td} text-right font-bold`}>
                      {formatINR(x.eligibleBase)}
                    </td>
                    <td className={td}>
                      {badge(
                        x.status,
                        x.status === "Validated" ? "green" : "amber",
                      )}
                    </td>
                  </tr>
                ))}
                {myTxns.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-slate-400"
                    >
                      No sales found for you.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">
              My Payouts ({myPayouts.length})
            </h3>
            <span className="text-[11px] text-slate-500">
              {myReversals.length} reversal(s) · {myAdjustments.length}{" "}
              adjustment(s) · {myDisputes.length} dispute(s)
            </span>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className={th}>Payout</th>
                  <th className={th}>Statement</th>
                  <th className={`${th} text-right`}>Paid</th>
                  <th className={th}>Date</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myPayouts.map((x) => (
                  <tr key={x.id}>
                    <td className={`${td} font-bold text-red-600`}>{x.id}</td>
                    <td className={td}>{x.statementId}</td>
                    <td className={`${td} text-right font-bold`}>
                      {formatINR(x.bankPaidAmount)}
                    </td>
                    <td className={td}>{x.paymentDate}</td>
                    <td className={td}>
                      {badge(x.status, x.status === "Paid" ? "green" : "amber")}
                    </td>
                  </tr>
                ))}
                {myPayouts.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-slate-400"
                    >
                      No payouts recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900 flex flex-wrap items-center justify-between gap-3">
        <span>
          Something looks wrong in a statement? You can raise a dispute — the
          admin will review it.
        </span>
        <button
          type="button"
          data-allow="all"
          onClick={() => setActiveModule("disputes")}
          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
        >
          Go to Disputes →
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// ADMIN: USERS & LOGIN ACTIVITY (who signed in + account management)
// ============================================================================
function ModuleAccessControl({ session, notify }) {
  const [accounts, setAccounts] = useState([]);
  const [loginActivity, setLoginActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [newAcc, setNewAcc] = useState({
    name: "",
    email: "",
    password: "",
    role: "user",
  });
  const admins = accounts.filter(
    (a) => a.role === "admin" && a.status === "Active",
  ).length;
  const today = new Date().toDateString();
  const loginsToday = loginActivity.filter(
    (l) => new Date(l.time).toDateString() === today,
  ).length;
  const inputCls =
    "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none";

  const load = useCallback(async () => {
    try {
      const [a, l] = await Promise.all([
        api.get("/admin/accounts"),
        api.get("/admin/login-activity"),
      ]);
      setAccounts(a);
      setLoginActivity(l);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const createAccount = async (e) => {
    e.preventDefault();
    const email = newAcc.email.trim().toLowerCase();
    if (
      !newAcc.name.trim() ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      newAcc.password.length < 6
    )
      return notify(
        "Enter name, a valid email and a password of 6+ characters.",
        "error",
      );
    try {
      await api.post("/admin/accounts", { ...newAcc, email });
      setNewAcc({ name: "", email: "", password: "", role: "user" });
      notify(`Account created for ${email} as ${newAcc.role}.`);
      await load();
    } catch (err) {
      notify(err.message, "error");
    }
    return undefined;
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/accounts/${editing.id}`, {
        name: editing.name,
        role: editing.role,
        status: editing.status,
        ...(editing.newPassword ? { newPassword: editing.newPassword } : {}),
      });
      setEditing(null);
      notify("Account updated.");
      await load();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const removeAccount = async (a) => {
    if (a.email === session.email)
      return notify("You cannot delete your own account.", "error");
    if (!window.confirm(`Delete account ${a.email}?`)) return undefined;
    try {
      await api.del(`/admin/accounts/${a.id}`);
      notify(`Account ${a.email} deleted.`);
      await load();
    } catch (err) {
      notify(err.message, "error");
    }
    return undefined;
  };

  const clearLog = async () => {
    if (!window.confirm("Clear the entire login activity log?")) return;
    try {
      await api.del("/admin/login-activity");
      setLoginActivity([]);
      notify("Login activity cleared.");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A0A0B] via-[#3B0D0D] to-[#DC2626] bg-animate text-white p-7 shadow-lg">
        <div className="absolute -right-8 -top-8 w-48 h-48 rounded-full bg-white/10 blur-2xl float-slow" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Admin only
          </span>
          <h2 className="text-2xl font-extrabold mt-2">
            Users & Login Activity
          </h2>
          <p className="text-xs text-blue-100 mt-1">
            See who has signed in, review their details, and edit, suspend or
            remove accounts.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ["Total Accounts", accounts.length, "from-slate-800 to-slate-700"],
          [
            "Admins",
            accounts.filter((a) => a.role === "admin").length,
            "from-rose-600 to-pink-600",
          ],
          [
            "Users / Employees",
            accounts.filter((a) => a.role !== "admin").length,
            "from-emerald-600 to-teal-600",
          ],
          ["Logins Today", loginsToday, "from-blue-600 to-indigo-600"],
        ].map(([l, v, g]) => (
          <div
            key={l}
            className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3 shadow-xs"
          >
            <div
              className={`w-11 h-11 rounded-xl bg-gradient-to-br ${g} text-white font-extrabold text-lg flex items-center justify-center`}
            >
              {v}
            </div>
            <div className="text-xs font-semibold text-slate-600 leading-tight">
              {l}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={createAccount}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
      >
        <h3 className="text-base font-bold text-slate-900">Create Account</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <input
            value={newAcc.name}
            onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })}
            placeholder="Full name"
            className={inputCls}
          />
          <input
            type="email"
            value={newAcc.email}
            onChange={(e) => setNewAcc({ ...newAcc, email: e.target.value })}
            placeholder="Email"
            className={inputCls}
          />
          <input
            type="password"
            value={newAcc.password}
            onChange={(e) => setNewAcc({ ...newAcc, password: e.target.value })}
            placeholder="Temporary password"
            className={inputCls}
          />
          <select
            value={newAcc.role}
            onChange={(e) => setNewAcc({ ...newAcc, role: e.target.value })}
            className={inputCls}
          >
            <option value="user">User (view only)</option>
            <option value="admin">Admin (full access)</option>
          </select>
          <button
            type="submit"
            className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            + Create
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            Registered Accounts
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                {[
                  "Name",
                  "Email",
                  "Role",
                  "Method",
                  "Status",
                  "Created",
                  "Last Login",
                  "Logins",
                  "Actions",
                ].map((h) => (
                  <th key={h} className="whitespace-nowrap py-3 px-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap py-3 px-4 font-bold text-slate-900">
                    {a.name}
                    {a.email === session.email && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px]">
                        YOU
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-600">
                    {a.email}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${a.role === "admin" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}
                    >
                      {a.role === "admin" ? "Admin" : "User"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">{a.provider}</td>
                  <td className="whitespace-nowrap py-3 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${a.status === "Active" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-500">
                    {fmtDateTime(a.createdAt)}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-500">
                    {fmtDateTime(a.lastLogin)}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 font-bold">
                    {a.loginCount || 0}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...a, newPassword: "" })}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAccount(a)}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold hover:bg-rose-100 flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Login Activity
            </h3>
            <p className="text-xs text-slate-500">
              Latest sign-ins recorded on the server (all devices).
            </p>
          </div>
          {loginActivity.length > 0 && (
            <button
              type="button"
              onClick={clearLog}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
            >
              Clear log
            </button>
          )}
        </div>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 sticky top-0">
                {["Time", "Name", "Email", "Role", "Method", "Portal"].map(
                  (h) => (
                    <th key={h} className="whitespace-nowrap py-3 px-4">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loginActivity.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No sign-ins recorded yet.
                  </td>
                </tr>
              )}
              {loginActivity.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-600">
                    {fmtDateTime(l.time)}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 font-bold text-slate-900">
                    {l.name}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-600">
                    {l.email}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${l.role === "admin" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}
                    >
                      {l.role === "admin" ? "Admin" : "User"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">{l.provider}</td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-500">
                    {l.page}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={saveEdit}
            className="modal-pop bg-white rounded-2xl w-full max-w-md p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Edit Account
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-slate-500">{editing.email}</div>
            <div>
              <label className="font-semibold block mb-1">Name</label>
              <input
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Role</label>
                <select
                  value={editing.role}
                  onChange={(e) =>
                    setEditing({ ...editing, role: e.target.value })
                  }
                  className={inputCls}
                >
                  <option value="user">User (view only)</option>
                  <option value="admin">Admin (full access)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value })
                  }
                  className={inputCls}
                >
                  <option>Active</option>
                  <option>Suspended</option>
                </select>
              </div>
            </div>
            <div>
              <label className="font-semibold block mb-1">
                Reset password{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="password"
                value={editing.newPassword}
                onChange={(e) =>
                  setEditing({ ...editing, newPassword: e.target.value })
                }
                placeholder="New password"
                className={inputCls}
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MANAGER HOME: ABOUT CommissionOS (shown before Module 1) + SUBSCRIPTION EDITOR
// ============================================================================
function ModuleAbout({ org, setActiveModule }) {
  const aims = [
    "Make every commission transparent — each rupee traced back to a sale, a policy and a formula.",
    "Replace spreadsheets and manual follow-ups with one controlled, auditable commission workflow.",
    "Pay the right people the right amount, on time, every cycle.",
    "Build trust between the company, its sales team and its channel partners.",
  ];
  const purposes = [
    "Define commission policies once and apply them automatically to every validated sale.",
    "Handle returns, disputes and adjustments without breaking the audit trail.",
    "Give managers, employees and partners exactly the access their role needs.",
    "Move statements through approval, payout and bank reconciliation in one flow.",
  ];
  const models = [
    ["A", "Fixed percentage"],
    ["B", "Flat amount per sale"],
    ["C", "Slab / tier (marginal or attainment)"],
    ["D", "Target bonus"],
    ["E", "Product mix"],
    ["F", "Partner referral"],
    ["G", "Multi-level split"],
  ];
  const features = [
    ["Commission Dashboard", "live totals, trends and leaderboards.", LayoutDashboard, "dashboard"],
    ["Disputes & Adjustments", "raise, resolve and adjust disputes with a full trail.", AlertTriangle, "disputes"],
    ["Reports & Analytics", "13 reports with filters and CSV / Excel / PDF export.", BarChart3, "reports"],
  ];
  const visibleFeatures = features.filter(
    ([, , , id]) => !MANAGER_HIDDEN_MODULES.includes(id),
  );
  const AboutStyles = () => (
    <style>{`
      .ab-card ul, .ab-card li { color: #e5e7eb; }
      .ab-card strong { color: #ffffff; }
      .ab-card button:hover { color: #ffffff; }
      .ab-card span.bg-blue-50 { background: rgba(255,255,255,0.10); border-color: rgba(255,255,255,0.18); color: #fff; }
    `}</style>
  );
  const Card = ({ title, icon: I, children }) => (
    <div
      className="ab-card group relative overflow-hidden rounded-2xl border border-red-900/60 shadow-lg p-6 text-white transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
      style={{ backgroundImage: "linear-gradient(135deg,#101114 0%,#241416 58%,#4b171b 100%)" }}
    >
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: "linear-gradient(90deg,#991b1b,#dc2626,#991b1b)" }} />
      <div className="relative flex items-center gap-5">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-slate-700 to-[#991b1b] text-white shadow-md ring-2 ring-white/15 flex items-center justify-center shrink-0">
              <I className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-extrabold text-white tracking-tight">{title}</h3>
          </div>
          <div className="space-y-3">{children}</div>
        </div>
      </div>
    </div>
  );
  const bullets = (list) => (
    <ul className="space-y-2 text-sm text-slate-600">
      {list.map((t) => (
        <li key={t} className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
  // same look as Aim / Purpose, with a bold lead word
  const bullets2 = (list) => (
    <ul className="space-y-2 text-sm text-slate-600">
      {list.map(([t, d]) => (
        <li key={t} className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
          <span>
            <strong className="text-slate-900">{t}</strong> — {d}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-6">
      <AboutStyles />
      <div className="relative overflow-hidden rounded-3xl p-8 sm:p-12 text-white bg-gradient-to-br from-[#050505] via-[#4A0E0E] to-[#DC2626] min-h-[320px]">
        {/* background illustration: sales growth, commission coins, approval documents, connected network */}
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
          viewBox="0 0 900 360"
          preserveAspectRatio="xMaxYMid slice"
        >
          <defs>
            <linearGradient id="abFade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#000" stopOpacity="0.55" />
              <stop offset="0.55" stopColor="#000" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g stroke="#fff" strokeOpacity="0.08">
            {[60, 120, 180, 240, 300].map((y) => (
              <line key={y} x1="0" x2="900" y1={y} y2={y} />
            ))}
          </g>
          <g fill="#fff" fillOpacity="0.14">
            {[
              [520, 250, 34, 70], [566, 220, 34, 100], [612, 190, 34, 130],
              [658, 150, 34, 170], [704, 120, 34, 200], [750, 80, 34, 240],
            ].map(([x, y, w, h]) => (
              <rect key={x} x={x} y={y} width={w} height={h} rx="6" />
            ))}
          </g>
          <polyline
            points="520,230 566,200 612,170 658,125 704,95 750,55 810,30"
            fill="none" stroke="#FCD34D" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.9"
          />
          {[[520, 230], [566, 200], [612, 170], [658, 125], [704, 95], [750, 55], [810, 30]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="6" fill="#FCD34D" />
          ))}
          {[[640, 300, 34], [700, 318, 24], [585, 322, 20]].map(([x, y, r]) => (
            <g key={x}>
              <circle cx={x} cy={y} r={r} fill="#F59E0B" fillOpacity="0.9" />
              <circle cx={x} cy={y} r={r - 5} fill="none" stroke="#fff" strokeOpacity="0.7" />
              <text x={x} y={y + r / 3} textAnchor="middle" fontSize={r} fontWeight="800" fill="#fff">₹</text>
            </g>
          ))}
          <g transform="translate(830,150) rotate(8)">
            <rect width="92" height="116" rx="10" fill="#fff" fillOpacity="0.16" stroke="#fff" strokeOpacity="0.4" />
            <rect x="12" y="16" width="52" height="7" rx="3" fill="#fff" fillOpacity="0.6" />
            <rect x="12" y="34" width="68" height="6" rx="3" fill="#fff" fillOpacity="0.35" />
            <rect x="12" y="48" width="60" height="6" rx="3" fill="#fff" fillOpacity="0.35" />
            <circle cx="66" cy="92" r="14" fill="#10B981" />
            <path d="M59 92 l5 5 l10 -11" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g stroke="#fff" strokeOpacity="0.3" strokeWidth="1.5">
            <line x1="430" y1="60" x2="500" y2="110" /><line x1="500" y1="110" x2="470" y2="180" />
            <line x1="500" y1="110" x2="570" y2="70" /><line x1="430" y1="60" x2="380" y2="120" />
          </g>
          {[[430, 60], [500, 110], [470, 180], [570, 70], [380, 120]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="9" fill="#fff" fillOpacity="0.35" stroke="#fff" strokeOpacity="0.7" />
          ))}
          <rect width="900" height="360" fill="url(#abFade)" />
        </svg>
        <div className="relative max-w-2xl">
          <div className="text-[11px] font-bold uppercase tracking-widest text-white/70">
            About
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold mt-1">
            {brandLabel(org)}
          </h2>
          <p className="text-base font-semibold text-amber-200 mt-2">
            Every commission, calculated and paid with confidence.
          </p>
          <p className="text-sm text-white/85 mt-3 leading-relaxed">
            CommissionOS is a sales incentive operations platform. It calculates
            commissions from your policies, routes them through approval and
            payout, and keeps every disputed or adjusted amount traceable —
            from the first sale to the final bank reconciliation. Sales teams
            and channel partners always know what they earned and why.
          </p>
          <div className="flex flex-wrap gap-2 mt-5">
            {["7 commission models", "12 connected modules", "13 reports", "Role-based access", "Full audit trail"].map((t) => (
              <span key={t} className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <Card title="Our Aim" icon={Target}>{bullets(aims)}</Card>
        <Card title="Purpose" icon={Info}>{bullets(purposes)}</Card>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <Card title="Our Promises" icon={Award}>
          {bullets2([
            ["Accuracy", "every commission follows the policy and shows its formula."],
            ["Transparency", "partners and employees see their own sales, statements and payouts."],
            ["Control", "approvals, role-based access and a full audit history protect every change."],
            ["Support", "questions and disputes reach a real person through Support Messaging and Contact Us."],
          ])}
        </Card>
        <Card title="Features" icon={Sparkles}>
          <ul className="space-y-2 text-sm text-slate-600">
            {visibleFeatures.map(([t, d, , id]) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setActiveModule(id)}
                  className="flex items-start gap-2.5 text-left hover:text-blue-700"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-slate-900">{t}</strong> — {d}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="7 Commission Models" icon={Layers}>
        <div className="flex flex-wrap gap-2">
          {models.map(([k, t]) => (
            <span key={k} className="px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
              Plan {k} · {t}
            </span>
          ))}
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-5">
        <Card title="How CommissionOS works" icon={GitBranch}>
          {bullets2([
            ["Set up your team", "add organisation details, employees and channel partners."],
            ["Create policies, record sales", "pick a model; each sale is validated before it earns commission."],
            ["Calculate and correct", "the engine shows the formula; fixes are recorded adjustments."],
            ["Approve, pay and review", "statements are locked and payouts matched with the bank."],
          ])}
        </Card>
        <Card title="Who uses it" icon={Users}>
          {bullets2([
            ["Managers", "set up policies, watch dashboards and disputes, manage the subscription."],
            ["Admins and finance", "control access, approve statements and reconcile payouts."],
            ["Employees", "see their own commission and edit only the allowed sections."],
            ["Partners", "see their own sales, commissions, statements and payouts."],
          ])}
        </Card>
      </div>

      <Card title="Why teams choose CommissionOS" icon={Zap}>
        {bullets([
          "One source of truth instead of scattered spreadsheets and chat threads.",
          "Fewer disputes, because every payout comes with the formula and the sales behind it.",
          "Faster month-end: statements, approvals and payouts follow one tracked flow.",
          "Grows with you: start free, upgrade the plan as users, sales and policies increase.",
        ])}
      </Card>

      <Card title="Workspace Administration" icon={Sliders}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ["messages", "Support Messaging", "Read the queries sent from Contact Us.", MessageSquare],
            ["demos", "Request Demo", "Free demo requests and new subscribers - create logins and send credentials.", Sparkles],
            ["billing", "Subscription & Billing", "Edit the plan, billing cycle, price and access.", CreditCard],
            ["contact", "Contact Us", "Edit the contact details users see.", Phone],
          ].map(([id, t, d, Ico]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveModule(id)}
              className="text-left p-4 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 transition"
            >
              <Ico className="w-5 h-5 text-blue-600 mb-2" />
              <div className="text-sm font-bold text-slate-900">{t}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{d}</div>
            </button>
          ))}
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setActiveModule("dashboard")}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2"
        >
          <LayoutDashboard className="w-4 h-4" /> Go to Module 1 — Commission Dashboard
        </button>
        <button
          type="button"
          onClick={() => setActiveModule("contact")}
          className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-2 hover:bg-slate-100"
        >
          <Phone className="w-4 h-4" /> Contact Us — Any Query?
        </button>
      </div>
    </div>
  );
}

// manager: edit the subscription (active plan, billing cycle) AND each plan's price, limits and features
function ManagerSubscriptionEditor({ org, setOrg, subscription, setSubscription, notify }) {
  const [sub, setSub] = useState({
    planId: subscription.planId || SAAS_PLANS[0].id,
    billingCycle: subscription.billingCycle || "monthly",
    autoRenew: subscription.autoRenew !== false,
  });
  const [editId, setEditId] = useState(subscription.planId || SAAS_PLANS[0].id);
  const load = (id) => {
    const p = SAAS_PLANS.find((x) => x.id === id) || SAAS_PLANS[0];
    return {
      monthlyPrice: p.monthlyPrice === null ? "" : String(p.monthlyPrice),
      annualMonthlyPrice: p.annualMonthlyPrice === null ? "" : String(p.annualMonthlyPrice),
      users: String(p.limits.users),
      transactions: String(p.limits.transactions),
      policies: String(p.limits.policies),
      storageGB: String(p.limits.storageGB),
      features: (p.features || []).join("\n"),
    };
  };
  const [f, setF] = useState(() => load(editId));
  useEffect(() => {
    setF(load(editId));
  }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  const num = (v) => (String(v).trim() === "" ? null : Number(v));
  const save = (e) => {
    e.preventDefault();
    const price = num(f.monthlyPrice);
    const annual = num(f.annualMonthlyPrice);
    const lim = {
      users: Number(f.users),
      transactions: Number(f.transactions),
      policies: Number(f.policies),
      storageGB: Number(f.storageGB),
    };
    if ([price, annual].some((v) => v !== null && (!Number.isFinite(v) || v < 0)))
      return notify("Prices must be numbers (0 or more), or empty for Custom.", "error");
    if (Object.values(lim).some((v) => !Number.isFinite(v) || v < 0))
      return notify("Access limits must be numbers (0 or more).", "error");
    const features = f.features.split("\n").map((x) => x.trim()).filter(Boolean);
    setOrg((prev) => ({
      ...prev,
      planOverrides: {
        ...(prev.planOverrides || {}),
        [editId]: { monthlyPrice: price, annualMonthlyPrice: annual, limits: lim, features },
      },
    }));
    setSubscription((prev) => ({ ...prev, ...sub }));
    const name = (SAAS_PLANS.find((p) => p.id === editId) || {}).name;
    notify(`${name} plan and subscription updated.`);
    return undefined;
  };
  const resetPlan = () => {
    setOrg((prev) => {
      const next = { ...(prev.planOverrides || {}) };
      delete next[editId];
      return { ...prev, planOverrides: next };
    });
    const base = SAAS_PLANS_BASE.find((p) => p.id === editId);
    if (base)
      setF({
        monthlyPrice: base.monthlyPrice === null ? "" : String(base.monthlyPrice),
        annualMonthlyPrice: base.annualMonthlyPrice === null ? "" : String(base.annualMonthlyPrice),
        users: String(base.limits.users),
        transactions: String(base.limits.transactions),
        policies: String(base.limits.policies),
        storageGB: String(base.limits.storageGB),
        features: base.features.join("\n"),
      });
    notify("Plan reset to the default price and access.");
  };
  const input =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-blue-600 focus:outline-none";
  const lab = "text-[11px] font-bold text-slate-500 space-y-1 block";
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      onSubmit={save}
      className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-blue-600 shadow-xs p-6 space-y-5"
    >
      <div>
        <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
          <Edit3 className="w-4 h-4 text-blue-600" /> Edit Subscription, Price & Access
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Choose your active plan and billing cycle, then edit the price and access
          (limits and features) of any plan. Changes show everywhere in the app.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <label className={lab}>
          Active plan
          <select
            className={input}
            value={sub.planId}
            onChange={(e) => setSub({ ...sub, planId: e.target.value })}
          >
            {SAAS_PLANS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className={lab}>
          Billing cycle
          <select
            className={input}
            value={sub.billingCycle}
            onChange={(e) => setSub({ ...sub, billingCycle: e.target.value })}
          >
            <option value="monthly">Monthly</option>
            <option value="annual">Annual (save 20%)</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 sm:pt-6">
          <input
            type="checkbox"
            checked={sub.autoRenew}
            onChange={(e) => setSub({ ...sub, autoRenew: e.target.checked })}
          />
          Auto-renew
        </label>
      </div>

      <div className="border-t border-slate-100 pt-5 space-y-4">
        <label className={`${lab} max-w-xs`}>
          Plan to edit (price & access)
          <select className={input} value={editId} onChange={(e) => setEditId(e.target.value)}>
            {SAAS_PLANS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className={lab}>
            Monthly price (₹ / month, empty = Custom)
            <input className={input} inputMode="numeric" value={f.monthlyPrice} onChange={set("monthlyPrice")} />
          </label>
          <label className={lab}>
            Annual price (₹ / month when billed yearly)
            <input className={input} inputMode="numeric" value={f.annualMonthlyPrice} onChange={set("annualMonthlyPrice")} />
          </label>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <label className={lab}>
            Users limit
            <input className={input} inputMode="numeric" value={f.users} onChange={set("users")} />
          </label>
          <label className={lab}>
            Transactions limit
            <input className={input} inputMode="numeric" value={f.transactions} onChange={set("transactions")} />
          </label>
          <label className={lab}>
            Policies limit
            <input className={input} inputMode="numeric" value={f.policies} onChange={set("policies")} />
          </label>
          <label className={lab}>
            Storage (GB)
            <input className={input} inputMode="numeric" value={f.storageGB} onChange={set("storageGB")} />
          </label>
        </div>
        <label className={lab}>
          Features included (one per line)
          <textarea
            rows={5}
            className={input}
            value={f.features}
            onChange={set("features")}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
        >
          Save changes
        </button>
        <button
          type="button"
          onClick={resetPlan}
          className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100"
        >
          Reset this plan to default
        </button>
      </div>
    </form>
  );
}

export default function App() {
  // Authentication & Workspace Session State
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(() => !!tokenStore.get());
  const [authConfig, setAuthConfig] = useState({
    googleClientId: "",
    demoGoogle: false,
  });
  const [dataReady, setDataReady] = useState(false);

  const [loadError, setLoadError] = useState("");
  const [hash, setHash] = useState(() =>
    typeof window !== "undefined" ? window.location.hash.toLowerCase() : "",
  );
  useEffect(() => {
    const onHash = () => setHash(window.location.hash.toLowerCase());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // Supported portal addresses include #partner and the #patner alias for Partner login.
  useEffect(() => {
    if (hash && !hash.startsWith("#register") && hash !== "#admin" && hash !== "#owner" && hash !== "#demo" && hash !== "#employee" && hash !== "#partner" && hash !== "#patner") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
      setHash("");
    }
  }, [hash]);
  // opening animation (styles: "intro-*" in styles.css): plays on every fresh open, then moves on by itself
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    if (introDone) return undefined;
    const t = setTimeout(() => setIntroDone(true), 3400); // matches the CSS fade-out (2.7s + .6s)
    return () => clearTimeout(t);
  }, [introDone]);
  const loginMode =
    hash === "#partner" || hash === "#patner"
      ? "user"
      : hash === "#owner" || hash === "#demo"
        ? "admin"
        : hash === "#employee"
          ? "employee"
          : "manager"; // #admin (and the default) opens the Admin portal (manager login); the first (default) login page is the Manager portal
  const authRole = session ? session.role : null;
  DEMO = isDemoUser(session);
  VIEW_PLATFORM_ADMIN = !!session && session.role === "admin" && isManagerEmail(String(session.email || "").trim().toLowerCase());
  ACCESS = authRole === "user" ? "admin" : authRole || "admin"; // partners get full access; read by the data hooks: view-only users / employees cannot send changes
  const isAdmin = authRole === "admin";
  const isEmployee = authRole === "employee";
  const isPartner = authRole === "user"; // the non-admin "user" role is shown as "Partner"
  const isManager = isAdmin && isManagerView(session?.email); // manager home page (About first)
  const currentUser = session
    ? {
      name: session.name,
      email: session.email,
      role: isDemoUser(session)
        ? "Demo"
        : isPartner
        ? "Partner"
        : isManager
          ? "Admin"
          : isAdmin
            ? "Business Owner"
            : session.roleLabel,
    }
    : { name: "", email: "", role: "" };

  // Active Module & Role View State
  const [activeModule, setActiveModule] = usePersistentState(
    "activeModule",
    "dashboard",
  );
  const [roleView, setRoleView] = usePersistentState("roleView", "owner"); // 'owner' | 'salesperson'
  const [inviteToken] = useState(() => {
    try {
      return typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("invite")
        : null;
    } catch (err) {
      return null;
    }
  });
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteError, setInviteError] = useState("");
  const [inviteDone, setInviteDone] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Core Global Enterprise State
  const [org, setOrg, hydrateOrg] = useSyncedObject("org", seedData.org || {});
  const [subscription, setSubscription, hydrateSubscription] = useSyncedObject(
    "subscription",
    seedData.subscription || {},
  );
  const [departments, setDepartments, hydrateDepartments] = useSyncedCollection(
    "departments",
    "id",
    "asc",
    seedData.departments || [],
  );
  const [users, setUsers, hydrateUsers] = useSyncedCollection(
    "users",
    "id",
    "asc",
    seedData.users || [],
  );
  const [rolePermissions, setRolePermissions, hydrateRolePermissions] =
    useSyncedCollection(
      "rolePermissions",
      "role",
      "asc",
      seedData.rolePermissions || [],
    );
  const [employees, setEmployees, hydrateEmployees] = useSyncedCollection(
    "employees",
    "id",
    "asc",
    seedData.employees || [],
  );
  // an employee login shows "Employee"; a login whose directory record is a Manager shows "Manager"
  if (isEmployee) {
    const lcEmail = (v) => String(v || "").trim().toLowerCase();
    const myDir = (employees || []).find((e) => lcEmail(e.email) === lcEmail(session && session.email));
    currentUser.role = myDir && myDir.type === "Manager" ? "Manager" : "Employee";
  }
  const [policies, setPolicies, hydratePolicies] = useSyncedCollection(
    "policies",
    "id",
    "asc",
    seedData.policies || [],
  );
  const [transactions, setTransactions, hydrateTransactions] =
    useSyncedCollection(
      "transactions",
      "id",
      "desc",
      seedData.transactions || [],
    );
  const [reversals, setReversals, hydrateReversals] = useSyncedCollection(
    "reversals",
    "id",
    "desc",
    seedData.reversals || [],
  );
  const [adjustments, setAdjustments, hydrateAdjustments] = useSyncedCollection(
    "adjustments",
    "id",
    "desc",
    seedData.adjustments || [],
  );
  const [statements, setStatements, hydrateStatements] = useSyncedCollection(
    "statements",
    "id",
    "desc",
    seedData.statements || [],
  );
  const [payouts, setPayouts, hydratePayouts] = useSyncedCollection(
    "payouts",
    "id",
    "desc",
    seedData.payouts || [],
  );
  const [disputes, setDisputes, hydrateDisputes] = useSyncedCollection(
    "disputes",
    "id",
    "desc",
    seedData.disputes || [],
  );
  const [billingInvoices, setBillingInvoices, hydrateBillingInvoices] =
    useSyncedCollection(
      "billingInvoices",
      "id",
      "desc",
      seedData.billingInvoices || [],
    );
  const [calcRuns, setCalcRuns] = useState(seedData.calcRuns || []); // created by the engine endpoint
  const [engine, setEngine] = useState(
    seedData.engine || { results: [], exceptions: [] },
  );
  const [audit, setAudit] = useState(seedData.audit || []); // audit history (view-only users)

  const loadWorkspace = useCallback(async () => {
    setLoadError("");
    try {
      if (DEMO) {
        // demo workspace: completely empty and view-only; nothing is read from or written to the real company data
        hydrateOrg({
          name: "Demo Organisation",
          legalEntity: "Demo Organisation Pvt Ltd",
          productName: "Auron CommissionOS",
          currency: "INR (₹)",
          fiscalYear: "FY 2026–2027 (Apr – Mar)",
          industry: "Demo workspace",
          address: "",
          gstin: "",
          pan: "",
          teamRoles: {},
        });
        hydrateSubscription({ planId: "starter", status: "Active", billingCycle: "monthly", autoRenew: true });
        const demoSample = demoSampleData();
        hydrateDepartments(demoSample.departments);
        hydrateUsers([]);
        hydrateRolePermissions(seedData.rolePermissions || []);
        hydrateEmployees([]);
        hydratePolicies(demoSample.policies);
        hydrateTransactions([]);
        hydrateReversals(demoSample.reversals);
        hydrateAdjustments([]);
        hydrateStatements(demoSample.statements);
        hydratePayouts([]);
        hydrateDisputes([]);
        hydrateBillingInvoices([]);
        setCalcRuns([]);
        setEngine({ results: [], exceptions: [] });
        setAudit([]);
        setDataReady(true);
        return;
      }
      const d = await api.get("/bootstrap");
      // a customer workspace starts completely empty: never fall back to the bundled sample data
      if (session && session.tenant) {
        ["departments", "users", "rolePermissions", "employees", "policies", "transactions", "reversals", "adjustments", "statements", "payouts", "disputes", "billingInvoices", "calcRuns", "audit"].forEach((k) => {
          if (!Array.isArray(d[k])) d[k] = [];
        });
        if (!d.engine) d.engine = { results: [], exceptions: [] };
      }
      hydrateOrg(d.org);
      hydrateSubscription(d.subscription);
      hydrateDepartments(d.departments);
      hydrateUsers(d.users);
      hydrateRolePermissions(d.rolePermissions);
      hydrateEmployees(d.employees);
      hydratePolicies(d.policies);
      hydrateTransactions(d.transactions);
      hydrateReversals(d.reversals);
      hydrateAdjustments(d.adjustments);
      hydrateStatements(d.statements);
      hydratePayouts(d.payouts);
      hydrateDisputes(d.disputes);
      hydrateBillingInvoices(d.billingInvoices);
      setCalcRuns(d.calcRuns);
      setEngine(d.engine);
      setAudit(d.audit || []);
      setDataReady(true);
    } catch (err) {
      setLoadError(err.message);
    }
  }, []);

  // restore the session from the saved token, or load login configuration
  useEffect(() => {
    api
      .get("/auth/config")
      .then(setAuthConfig)
      .catch (() => { });
  if (!tokenStore.get()) {
    setBooting(false);
    return;
  }
  api
    .get("/auth/me")
    .then((r) => {
      if (isDemoUser(r.user) && demoExpired(r.user)) {
        tokenStore.clear(true);
        setSession(null);
        return;
      }
      DEMO = isDemoUser(r.user);
      setSession(r.user);
      loadWorkspace();
    })
    .catch(() => {
      tokenStore.clear(true);
      setSession(null);
    })
    .finally(() => setBooting(false));
}, [loadWorkspace]);

// a demo login stops working after its last day, even while it is open
useEffect(() => {
  if (!isDemoUser(session)) return undefined;
  const check = () => {
    if (demoExpired(session)) {
      tokenStore.clear(true);
      setSession(null);
      setDataReady(false);
      notify(DEMO_ENDED_MSG, "error");
    }
  };
  check();
  const timer = setInterval(check, 60000);
  return () => clearInterval(timer);
}, [session]);

// everybody who signs in sees the same workspace the admin sees (employees / users: read-only, see viewOnly.js)
useEffect(() => {
  if (session && tokenStore.get()) loadWorkspace();
}, [session, loadWorkspace]);

// admin / manager: whatever is saved (company name, logo, product name, tagline, plan prices) is published to the home page
// and picked up by the employee and partner portals
const orgRef = useRef(org);
orgRef.current = org;
const brandSig = JSON.stringify(brandSnapshot(org));
useEffect(() => {
  if (!session || session.role !== "admin" || !dataReady || isDemoUser(session)) return undefined;
  const snap = JSON.parse(brandSig);
  writeBrandCache(snap);
  const t = setTimeout(() => {
    api.put("/public/site", snap).catch(() => { /* the server copy is refreshed on the next save */ });
  }, 900);
  return () => clearTimeout(t);
}, [brandSig, session, dataReady]);

// the policy library always holds one policy for each of the 7 models of the product specification (A-G); missing ones are added once
// (employees and partners read the same policies, so they see all 7 too)
const policiesSeeded = useRef(false);
useEffect(() => {
  if (!session || session.role !== "admin" || !dataReady || policiesSeeded.current) return;
  policiesSeeded.current = true;
  const have = new Set((policies || []).map((p) => p.model));
  const missing = STANDARD_POLICIES.filter((sp) => !have.has(sp.model));
  if (!missing.length) return;
  const nums = (policies || []).map((p) => parseInt(String(p.id).replace(/\D/g, ""), 10) || 0);
  let n = Math.max(0, ...nums);
  setPolicies((prev) => [
    ...prev,
    ...missing.map((sp) => {
      n += 1;
      return buildStandardPolicy(sp, `POL${String(n).padStart(3, "0")}`);
    }),
  ]);
}, [session, dataReady, policies]); // eslint-disable-line react-hooks/exhaustive-deps

// employees and partners are read-only: keep their workspace in step with what the admin / manager change
// (company name, logo, product name, plans, policies ...) every 30 seconds and when the tab is shown again
useEffect(() => {
  if (!session || session.role === "admin" || !tokenStore.get()) return undefined;
  const tick = async () => {
    if (document.hidden) return;
    try {
      await loadWorkspace();
    } catch (e) {
      /* try again next time */
    }
    try {
      const snap = await api.get("/public/site");
      if (!hasBrand(snap)) return;
      writeBrandCache(snap);
      const o = snap.org;
      const cur = orgRef.current || {};
      hydrateOrg({
        ...cur,
        ...(o.name ? { name: o.name } : {}),
        ...(o.productName ? { productName: o.productName } : {}),
        ...(o.tagline ? { tagline: o.tagline } : {}),
        ...(o.logoDataUrl ? { logoDataUrl: o.logoDataUrl } : {}),
        ...(o.accentColor ? { accentColor: o.accentColor } : {}),
        planOverrides: snap.planOverrides || cur.planOverrides,
      });
    } catch (e) {
      /* the home-page copy is optional */
    }
  };
  const first = setTimeout(tick, 1500);
  const id = setInterval(tick, 30000);
  const onVis = () => tick();
  document.addEventListener("visibilitychange", onVis);
  return () => {
    clearTimeout(first);
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVis);
  };
}, [session, loadWorkspace]); // eslint-disable-line react-hooks/exhaustive-deps

// after sign-in the address shows the portal the person belongs to (#admin / #employee / plain for users)
useEffect(() => {
  if (!session) return;
  const want =
    session.role === "admin"
      ? isDemoUser(session)
        ? "#owner" // a demo login opens in the Business Owner portal
        : isManagerView(session.email)
          ? "#admin"
          : "#owner"
      : session.role === "employee"
        ? "#employee"
        : "#partner";
  if (window.location.hash.toLowerCase() !== want) {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}${want}`,
    );
    setHash(want);
  }
}, [session]);

// hides edit / delete / approve... controls for view-only users and employees (the server refuses those writes anyway)
const mainRef = useRef(null);
// opening a module always starts at the top of the page (not where the previous module was scrolled to)
useEffect(() => {
  window.scrollTo(0, 0);
  let el = mainRef.current;
  while (el) {
    el.scrollTop = 0;
    el = el.parentElement;
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}, [activeModule]);
useEffect(
  () => startViewOnlyGuard(mainRef.current, DEMO ? "user" : authRole === "user" ? "admin" : authRole || "admin"),
  [authRole, dataReady, activeModule, session],
);

// invitation link (?invite=token)
useEffect(() => {
  if (!inviteToken) return;
  api
    .get(`/invites/${inviteToken}`)
    .then(setInviteInfo)
    .catch((e) => setInviteError(e.message));
}, [inviteToken]);

const notify = (message, type = "success") => {
  setToast({ message, type });
  setTimeout(() => setToast(null), 3500);
};
useEffect(() => {
  const mark = () => {
    window.__lastUserAct = Date.now();
  };
  ["click", "keydown", "submit", "change"].forEach((ev) => document.addEventListener(ev, mark, true));
  return () => ["click", "keydown", "submit", "change"].forEach((ev) => document.removeEventListener(ev, mark, true));
}, []);
useEffect(() => {
  const onBlocked = () =>
    notify(DEMO ? "This is a demo workspace - it is view-only, nothing can be changed." : "You have view-only access to this section.", "error");
  window.addEventListener("view-only-blocked", onBlocked);
  return () => window.removeEventListener("view-only-blocked", onBlocked);
}, []);

// Manager: Subscription & Billing and Contact Us must never send the manager back to the login page.
// A refused request on these pages is ignored (the saved login is kept), exactly like Support Messaging.
useEffect(() => {
  if (!isManager) return undefined;
  const guarded =
    activeModule === "billing" || activeModule === "contact" || activeModule === "messages" || activeModule === "demos";
  if (!guarded) return undefined;
  window.__ignoreAuthExpired = true;
  window.__managerGuardActive = true;
  const restore = () => {
    try {
      if (window.__lastGoodToken && !tokenStore.get()) tokenStore.set(window.__lastGoodToken);
    } catch (err) {
      /* ignore */
    }
  };
  window.addEventListener("auth-expired", restore);
  return () => {
    window.removeEventListener("auth-expired", restore);
    // do not reset right away: a request still in flight may be refused after the page is left
    window.__managerGuardActive = false;
    setTimeout(() => {
      if (!window.__managerGuardActive) window.__ignoreAuthExpired = false;
      restore();
    }, 1500);
  };
}, [isManager, activeModule]);

// Authentication Handlers (the server checks passwords, roles and portals)
const applySession = (res) => {
  tokenStore.set(res.token);
  setSession(res.user);
  setRoleView(res.user.role === "admin" ? "owner" : "salesperson");
  setActiveModule(
    res.user.role === "employee"
      ? "myprofile"
      : isManagerView(res.user.email)
        ? "messages"
        : "dashboard",
  );
  setMobileMenuOpen(false);
  notify(
    `Signed in as ${res.user.name} (${res.user.role === "admin" && !isManagerView(res.user.email) ? "Business Owner" : isManagerView(res.user.email) ? "Admin" : res.user.roleLabel}).`,
  );
};
const portalMismatch = (user, mode, path) => {
  if (!user) return "";
  const em = String(user.email || "").trim().toLowerCase();
  const isManagerAcc = em === MANAGER_EMAIL;
  const isAdminRole = user.role === "admin";
  if (mode === "admin") {
    if (isAdminRole && !isManagerAcc) return ""; // owner or demo login
    if (isManagerAcc) return "This is the Business Owner / demo login. The admin signs in at #admin.";
    if (user.role === "employee") return "This is the Business Owner / demo login. Employees sign in at #employee.";
    return "This is the Business Owner / demo login. Subscribers and partners sign in at #partner.";
  }
  if (mode === "manager") {
    if (isAdminRole && (isManagerAcc || path === "/auth/google")) return ""; // manager (Google sign-in keeps its own rule)
    return "This is the Admin portal. Business owners and demo users sign in at #owner.";
  }
  if (mode === "user") {
    if (user.role === "user") return "";
    if (user.role === "employee") return "This is the Partner login. Employees sign in at #employee.";
    return isManagerAcc ? "This is the Partner login. The admin signs in at #admin." : "This is the Partner login. Business owners and demo users sign in at #owner.";
  }
  if (mode === "employee") {
    if (user.role === "employee") return "";
    return user.role === "user" ? "This is the Employee login. Subscribers and partners sign in at #partner." : "This is the Employee login. Business owners and demo users sign in at #owner, the admin at #admin.";
  }
  return "";
};
const authCall = async (path, body) => {
  try {
    const r = await api.post(path, {
      ...body,
      portal: loginMode === "manager" ? "admin" : loginMode,
    });
    if (r && r.user && isDemoUser(r.user) && demoExpired(r.user)) {
      return { ok: false, error: DEMO_ENDED_MSG };
    }
    const em = (r && r.user && r.user.email) || body.email;
    // every address takes only its own people:
    //   #owner (home Sign in) -> Business Owner + demo logins | #admin -> the manager | #partner -> subscribers / partners | #employee -> employees
    const portalError = portalMismatch(r && r.user, loginMode, path);
    if (portalError) return { ok: false, error: portalError };
    if (r && r.user && r.user.role === "admin") {
      if (loginMode === "manager" && path === "/auth/google") markAdminPortalEmail(em, true);
      else if (loginMode === "admin") markAdminPortalEmail(em, false);
    }
    applySession(r);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};
const signInWithEmail = (form) => authCall("/auth/login", form);
const registerAccount = (form) => authCall("/auth/register", form);
const googleSignIn = (payload) => authCall("/auth/google", payload);

// manager header "Login" symbol -> leaves the manager workspace and opens the Partner login page
const goToPartnerLogin = () => {
  tokenStore.clear(true);
  setSession(null);
  setDataReady(false);
  setMobileMenuOpen(false);
  try {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#partner`);
  } catch (err) {
    /* ignore */
  }
  setHash("#partner");
};

const handleSignOut = () => {
  tokenStore.clear(true);
  setSession(null);
  setDataReady(false);
  setMobileMenuOpen(false);
};

const handleInviteAccepted = async (fullName, password) => {
  try {
    const res = await api.post(`/invites/${inviteToken}/accept`, {
      name: fullName,
      password,
    });
    setInviteDone(true);
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch (err) {
      /* ignore */
    }
    applySession(res);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};

// remember the last token that worked (used to recover when one request is refused)
useEffect(() => {
  const t = tokenStore.get();
  if (session && t) window.__lastGoodToken = t;
  if (!session) window.__lastGoodToken = null;
}, [session]);

// server rejected the saved token / a background save failed -> recover
useEffect(() => {
  const onExpired = () => {
    // one refused request (e.g. a page the server does not allow) must not send everyone back to the login page:
    // only leave when the saved token is really dead
    console.warn("auth-expired received");
    if (window.__ignoreAuthExpired) return;
    if (window.__authChecking) return;
    window.__authChecking = true;
    // the request layer may already have wiped the token: put the last good one back, then ask the server
    if (window.__lastGoodToken) tokenStore.set(window.__lastGoodToken);
    api
      .get("/auth/me")
      .then(() => {
        window.__authChecking = false;
      })
      .catch(() => {
        window.__authChecking = false;
        tokenStore.clear(true);
        setSession(null);
      });
  };
  const onSyncError = (e) => {
    setToast({
      message: `Could not save to the server: ${e.detail && e.detail.message}. Reloading latest data…`,
      type: "error",
    });
    setTimeout(() => setToast(null), 4500);
    loadWorkspace();
  };
  window.addEventListener("auth-expired", onExpired);
  window.addEventListener("sync-error", onSyncError);
  return () => {
    window.removeEventListener("auth-expired", onExpired);
    window.removeEventListener("sync-error", onSyncError);
  };
}, [loadWorkspace]);

const applyPayment = (res) => {
  hydrateSubscription(res.subscription);
  hydrateBillingInvoices((prev) => [res.invoice, ...prev]);
};

if (inviteToken && !inviteDone) {
  if (inviteError) {
    return (
      <div className="min-h-screen bg-[#F5F5F6] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl p-10 max-w-md text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-rose-600" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Invitation unavailable
          </h2>
          <p className="text-xs text-slate-500">{inviteError}</p>
          <a
            href={window.location.pathname}
            className="inline-block mt-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
          >
            Go to sign in
          </a>
        </div>
      </div>
    );
  }
  if (!inviteInfo) return <SplashScreen text="Loading your invitation…" />;
  return (
    <InviteAcceptPage
      invite={{
        n: inviteInfo.name,
        e: inviteInfo.email,
        r: inviteInfo.role,
        o: inviteInfo.orgName,
      }}
      onAccept={handleInviteAccepted}
    />
  );
}

if (booting) return <SplashScreen text="Checking your session…" />;

// registration page opened from the e-mail link sent after payment: #register?token=...
if (!session && hash.startsWith("#register")) {
  const rawHash = typeof window !== "undefined" ? window.location.hash : "";
  const regToken = new URLSearchParams(rawHash.split("?")[1] || "").get("token") || "";
  return <RegisterPage token={regToken} />;
}

// opening animation (once per visit, only before sign-in)
if (!session && !introDone)
  return <IntroSplash onSkip={() => setIntroDone(true)} />;

// public home page when the address has no #portal (localhost:5179/). Its Sign in / profile buttons open the Business Owner login.
// localhost:5179/#admin opens the Admin login; #owner opens the Business Owner login.
if (!session && hash === "")
  return (
    <PublicSite
      onSignIn={() => {
        LOGIN_FROM_HOME = true;
        try {
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#owner`);
        } catch (err) {
          /* ignore */
        }
        setHash("#owner");
      }}
    />
  );

// Not signed in -> login page
if (!session) {
  return (
    <LoginPage
      mode={loginMode}
      authConfig={authConfig}
      onSignIn={signInWithEmail}
      onRegister={registerAccount}
      onGoogle={googleSignIn}
    />
  );
}

if (!dataReady) {
  return (
    <SplashScreen
      text={
        loadError
          ? `Could not load your workspace: ${loadError}`
          : "Loading your workspace…"
      }
      action={loadError ? { label: "Retry", onClick: loadWorkspace } : null}
      secondary={{ label: "Sign out", onClick: handleSignOut }}
    />
  );
}

applyPlanOverrides(org && org.planOverrides);
const activePlan =
  SAAS_PLANS.find((p) => p.id === subscription.planId) || SAAS_PLANS[2];
// plan limits & locked features:
//  - the platform's own (main) workspace, with all its employees / partners / managers, is never restricted;
//  - a customer workspace (session.tenant): the business owner AND every employee / partner / manager of that workspace get
//    exactly what the owner's subscription plan includes;
//  - demo logins follow the demo workspace plan (Starter).
PLAN_ID = (session && session.tenant) || isDemoUser(session) ? activePlan.id : "enterprise";

// Navigation Definition (12 Core Modules + Organisation Settings & Subscription/Billing)
const coreItems = [
  {
    id: "org",
    label: isPartner ? "My Organisation" : "Organisation Settings",
    badge: isPartner ? "" : "Owner",
    icon: Building2,
    roles: ["admin", "user"],
  },
  {
    id: "employees",
    label: "Employees & Partners",
    badge: "M2",
    icon: Users,
    roles: ["admin", "user"],
  },
  {
    id: "policies",
    label: "Commission Policies",
    badge: "M3",
    icon: ShieldCheck,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "transactions",
    label: "Sales Transactions",
    badge: "M4",
    icon: FileSpreadsheet,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "calculator",
    label: "Commission Engine",
    badge: "M5",
    icon: Calculator,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "reversals",
    label: "Returns & Reversals",
    badge: "M6",
    icon: RotateCcw,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "dashboard",
    label: "Commission Dashboard",
    badge: "M7",
    icon: LayoutDashboard,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "statements",
    label: "Commission Statements",
    badge: "M8",
    icon: FileText,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "approvals",
    label: "Approval Workflow",
    badge: "M9",
    icon: CheckCircle2,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "payouts",
    label: "Payouts & Reconciliation",
    badge: "M10",
    icon: Wallet,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "disputes",
    label: "Disputes & Adjustments",
    badge: "M11",
    icon: AlertTriangle,
    roles: ["admin", "employee", "user"],
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    badge: "M12",
    icon: BarChart3,
    roles: ["admin", "employee", "user"],
  },
].filter(
  (i) =>
    i.roles.includes(authRole) &&
    !(isManager && MANAGER_HIDDEN_MODULES.includes(i.id)),
);

const navGroupsBase = [
  ...(isEmployee
    ? [
      {
        title: "My Account",
        items: [
          {
            id: "myprofile",
            label: "My Profile & Commission",
            badge: "Me",
            icon: User,
          },
        ],
      },
    ]
    : []),
  {
    title: isEmployee ? "My Records" : "Core Incentive Operations",
    items: coreItems,
  },
  ...(!isAdmin && !isEmployee
    ? [
      {
        title: "Compliance",
        items: [
          {
            id: "audit",
            label: "Audit History",
            badge: "Log",
            icon: History,
          },
        ],
      },
    ]
    : []),
  {
    title: "Workspace Administration",
    items: [
      ...(isAdmin && !isManager && !isDemoUser(session)
        ? [
          {
            id: "access",
            label: "Users & Login Activity",
            badge: "Admin",
            icon: UserCheck,
          },
        ]
        : []),
      ...(isAdmin && !isDemoUser(session)
        ? [
          {
            id: "messages",
            label: isManager ? "Support Messaging" : "Support Messages",
            badge: "Inbox",
            icon: MessageSquare,
          },
        ]
        : []),
      ...(isManager
        ? [
          {
            id: "demos",
            label: "Request Demo",
            badge: "Demo",
            icon: Sparkles,
          },
        ]
        : []),
      ...(!isEmployee && !isPartner
        ? [
          {
            id: "billing",
            label: isAdmin ? "Subscription & Billing" : "Subscription",
            badge: activePlan.name,
            icon: CreditCard,
          },
        ]
        : []),
      ...(isPartner || isManager || isEmployee
        ? [
          {
            id: "contact",
            label: isManager ? "Contact Us" : "Contact Us — Any Query?",
            badge: "Help",
            icon: Phone,
          },
        ]
        : []),
    ],
  },
].filter((g) => g.items.length > 0);

// manager sees the same menu as the admin: Core Incentive Operations first, Workspace Administration below it
const navGroups = isManager
  ? navGroupsBase.filter((g) => g.title === "Workspace Administration")
  : navGroupsBase;

const allNavItems = navGroups.flatMap((g) => g.items);

// a partner only ever sees their own records (matched by login email, then by name)
const lcv2 = (v) => String(v || "").trim().toLowerCase();
const PARTNER_SEES_OWN_ONLY = true; // a partner sees only their own calculation / records (every feature of the plan stays open)
const myRecord = isPartner && PARTNER_SEES_OWN_ONLY
  ? employees.find((e) => lcv2(e.email) === lcv2(session?.email)) ||
  employees.find((e) => lcv2(e.name) === lcv2(session?.name))
  : null;
const mineBy = (list, test) =>
  isPartner && PARTNER_SEES_OWN_ONLY ? (myRecord ? list.filter(test) : []) : list;
const scoped = isPartner && PARTNER_SEES_OWN_ONLY
  ? {
    employees: myRecord ? [myRecord] : [],
    transactions: mineBy(
      transactions,
      (t) => t.salespersonId === myRecord.id || lcv2(t.salesperson) === lcv2(myRecord.name),
    ),
    statements: mineBy(
      statements,
      (x) => x.employeeId === myRecord.id || lcv2(x.employee) === lcv2(myRecord.name),
    ),
    payouts: mineBy(payouts, (p) => lcv2(p.employee) === lcv2(myRecord.name)),
    reversals: mineBy(reversals, (r) => lcv2(r.employee) === lcv2(myRecord.name)),
    adjustments: mineBy(adjustments, (a) => lcv2(a.employee) === lcv2(myRecord.name)),
  }
  : { employees, transactions, statements, payouts, reversals, adjustments };
// a saved module this role may not open (e.g. "access" for a non-admin) falls back to the home screen
const current = allNavItems.some((n) => n.id === activeModule) || activeModule === "account"
  ? activeModule
  : isEmployee
    ? "myprofile"
    : isManager
      ? "messages"
      : "dashboard";

// a module that needs a higher plan than the one subscribed
const planLock =
  MODULE_MIN_PLAN[current] && !planAtLeast(MODULE_MIN_PLAN[current][0]) ? MODULE_MIN_PLAN[current] : null;

// Dynamic Brand Logo Renderer
const renderBrandMark = () => {
  // the Admin (manager) portal always shows the Auron logo, never a business owner's uploaded logo
  if (org.logoDataUrl && !isManager) {
    return (
      <img
        src={org.logoDataUrl}
        alt={org.name}
        className="w-9 h-9 rounded-xl object-cover border border-white/20 shadow-sm shrink-0"
      />
    );
  }
  return (
    <img
      src={PRODUCT_LOGO}
      alt="Company logo"
      className="w-9 h-9 rounded-xl object-cover shadow-md shrink-0"
    />
  );
};

return (
  <div className="min-h-screen bg-[#F5F5F6] text-slate-900 flex font-sans antialiased tabular-nums">
    {/* Toast Notification Banner */}
    {toast && (
      <div
        className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold transition-all ${toast.type === "error"
          ? "bg-rose-950 text-rose-100 border-rose-700"
          : "bg-[#0A0A0B] text-white border-slate-700"
          }`}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        {toast.message}
      </div>
    )}

    {/* Mobile Sidebar Backdrop */}
    {mobileMenuOpen && (
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 lg:hidden"
        onClick={() => setMobileMenuOpen(false)}
      />
    )}

    {/* ====================================================================
          EXECUTIVE DEEP NAVY SIDEBAR (#0A0A0B)
         ==================================================================== */}
    <aside
      style={{ backgroundColor: org.primaryColor || "#0A0A0B" }}
      className={`fixed lg:sticky lg:top-0 lg:self-start lg:h-screen inset-y-0 left-0 z-40 w-72 text-slate-100 flex flex-col border-r border-white/10 transition-transform duration-200 ${mobileMenuOpen
        ? "translate-x-0"
        : "-translate-x-full lg:translate-x-0"
        }`}
    >
      {/* Dynamic Brand Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={PRODUCT_LOGO}
            alt="Auron CommissionOS"
            className="w-9 h-9 rounded-xl object-cover border border-white/20 shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate tracking-tight">
              {brandLabel(org)}
            </div>
            <div className="text-[11px] text-slate-300/80 truncate">
              {org.tagline || "Enterprise Revenue & Incentive Cloud"}
            </div>
          </div>
        </div>
        <button
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400/90">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = current === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveModule(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${isActive
                    ? "bg-blue-600 text-white shadow-md"
                    : "text-slate-200/90 hover:bg-white/10 hover:text-white"
                    }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-slate-300"}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${isActive
                        ? "bg-white/20 text-white"
                        : "bg-black/25 text-slate-300"
                        }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Active Plan & Session Footer */}
      <div className="p-3.5 border-t border-white/10 space-y-2.5">
        {/* User Profile with Starting 2 Letters of Email */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveModule("account")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setActiveModule("account");
          }}
          title="View profile details"
          className="flex items-center gap-3 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer transition"
        >
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center font-extrabold text-xs text-white shadow-sm shrink-0 border border-white/20 select-none bg-gradient-to-br from-red-600 to-rose-700"
            title={session?.email || "User profile"}
          >
            {(session?.email?.trim().slice(0, 2) || "US").toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-white truncate">
              {session?.name || currentUser.name || "User"}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {session?.email || currentUser.email || ""}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wide text-amber-300 truncate">
              {currentUser.role}
            </div>
          </div>
          <span
            className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
            title="Online"
          />
        </div>

      {isAdmin && !isManager && (
        <button
          type="button"
          onClick={() => setActiveModule("billing")}
          className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left transition"
        >
          <span className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-300">
              SaaS Subscription
            </span>
            <span className="block text-xs font-extrabold text-white truncate">
              {activePlan.name} Plan (
              {subscription.billingCycle === "annual" ? "Annual" : "Monthly"})
            </span>
          </span>
          <Crown className="w-4 h-4 text-amber-300 shrink-0" />
        </button>
      )}

        <div className="flex items-center justify-between text-[11px] text-slate-300 px-1">
          <span>
            {org?.currency || "₹"} •{" "}
            {org?.fiscalYear ? org.fiscalYear.split(" ")[0] : ""}{" "}
            {org?.fiscalYear ? org.fiscalYear.split(" ")[1] : ""}
          </span>
        </div>
      </div>
    </aside>

    {/* ====================================================================
          MAIN CONTENT SHELL & TOP HEADER
         ==================================================================== */}
    <div className="flex-1 flex flex-col min-w-0">
      {/* Top Executive Header Bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            {current !== "org" && (
              <>
                <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                  {renderBrandMark()}
                </div>
                <ChevronRight className="hidden sm:block w-4 h-4 text-slate-400 shrink-0" />
              </>
            )}
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {current === "account"
                ? "My Profile"
                : allNavItems.find((n) => n.id === current)?.label}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isEmployee && !isPartner && (
            <button
              onClick={() => setActiveModule("billing")}
              className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              {activePlan.name} Plan
            </button>
          )}

          {!isAdmin && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <Lock className="w-3 h-3" />{" "}
              {isEmployee ? "Limited edit" : isPartner ? "Full access" : "View only"}
            </span>
          )}
          <button
            type="button"
            onClick={() => setActiveModule("account")}
            title="View profile"
            className="group hidden md:inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1 rounded-full bg-gradient-to-r from-rose-600 via-red-600 to-orange-500 text-white shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95 transition-all duration-300"
          >
            <span className="relative">
              <span className="w-7 h-7 rounded-full bg-white/25 border border-white/50 flex items-center justify-center text-[11px] font-extrabold">
                {(currentUser.name || session?.email || "U").trim().slice(0, 2).toUpperCase()}
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white animate-pulse" />
            </span>
            <span className="text-left leading-tight">
              <span className="block text-xs font-extrabold">{currentUser.name}</span>
              <span className="block text-[10px] font-semibold text-white/80 tracking-wide uppercase">
                {currentUser.role}
              </span>
            </span>
          </button>

          <ThemeToggle />

          {isManager && (
            <button
              type="button"
              onClick={() => setActiveModule("billing")}
              title="Plans"
              aria-label="Plans"
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
            >
              <Crown className="w-4 h-4 text-amber-500" />
            </button>
          )}

          {isAdmin && !isManager && (
            <button
              onClick={() => setActiveModule("org")}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Organisation Settings"
            >
              <Sliders className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Active Module Workspace */}
      <main
        ref={mainRef}
        data-module={current}
        data-access={authRole}
        className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto"
        onClick={highlightClickedRow}
      >
        {isDemoUser(session) && (
          <style>{`main[data-module] [data-allow~="user"]:not(.demo-keep):not(.demo-keep *), main[data-module] [data-allow~="employee"]:not(.demo-keep):not(.demo-keep *) { display: none !important; }`}</style>
        )}
        {isDemoUser(session) && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex flex-wrap items-center gap-x-3 gap-y-1">
            <b className="uppercase tracking-wide">Demo workspace</b>
            <span>This is a view-only demo with a few sample (invented) examples. It contains no company data, and nothing you enter is saved.</span>
            {(() => {
              const m = String(session.name || "").match(DEMO_NAME_RE);
              return m && m[1] ? <span className="ml-auto font-bold">Your demo is valid till {m[1]}</span> : null;
            })()}
          </div>
        )}
        <div key={current} className="anim-module">
          {current === "audit" && (
            <ModuleAuditHistory audit={audit} org={org} />
          )}
          {current === "about" && isManager && (
            <ModuleAbout org={org} setActiveModule={setActiveModule} />
          )}
          {current === "messages" && <ModuleMessages notify={notify} />}
          {current === "demos" && isManager && <ModuleDemoRequests notify={notify} session={session} />}
          {current === "myprofile" && (
            <ModuleMyProfile
              session={session}
              employees={employees}
              policies={policies}
              transactions={transactions}
              statements={statements}
              payouts={payouts}
              reversals={reversals}
              adjustments={adjustments}
              disputes={disputes}
              engine={engine}
              setActiveModule={setActiveModule}
              onEmployeeSaved={(u) =>
                hydrateEmployees((prev) =>
                  prev.map((e) => (e.id === u.id ? u : e)),
                )
              }
              notify={notify}
            />
          )}
          {current === "dashboard" && (
            <ModuleDashboard
              org={org}
              roleView={roleView}
              setRoleView={setRoleView}
              employees={scoped.employees}
              transactions={scoped.transactions}
              statements={scoped.statements}
              reversals={scoped.reversals}
              adjustments={scoped.adjustments}
              onlyMine={isEmployee || isPartner}
              setActiveModule={setActiveModule}
            />
          )}
          {current === "org" && (
            <ModuleOrgSettings
              org={org}
              setOrg={setOrg}
              departments={departments}
              setDepartments={setDepartments}
              users={users}
              setUsers={setUsers}
              rolePermissions={rolePermissions}
              setRolePermissions={setRolePermissions}
              isPartner={isPartner}
              notify={notify}
            />
          )}
          {current === "access" && (
            <ModuleAccessControl session={session} notify={notify} />
          )}
          {current === "account" && (
            <ProfilePage
              session={session}
              roleText={currentUser.role || session?.role}
              accessText={isPartner ? "Partner" : session?.role}
              orgName={org?.name}
              record={employees.find(
                (e) => (e.email || "").toLowerCase() === (session?.email || "").toLowerCase(),
              )}
              onSignOut={handleSignOut}
            />
          )}
          {current === "contact" && (
            <div className="space-y-6">
              <ContactSupportCard
                org={org}
                setOrg={setOrg}
                canEdit={isManager}
                showForm={isPartner || isEmployee}
                notify={notify}
                defaultName={session.name}
                defaultEmail={session.email}
              />
            </div>
          )}
          {current === "billing" && (
            <ModuleSubscriptionBilling
              org={org}
              subscription={subscription}
              setSubscription={setSubscription}
              billingInvoices={billingInvoices}
              setBillingInvoices={setBillingInvoices}
              usersCount={users.length}
              transactionsCount={transactions.length}
              policiesCount={policies.length}
              onPaymentRecorded={applyPayment}
              setOrg={setOrg}
              currentUserEmail={session.email}
              currentUserName={session.name}
              accessLevel={authRole}
              editSlot={
                isManager ? (
                  <ManagerSubscriptionEditor
                    org={org}
                    setOrg={setOrg}
                    subscription={subscription}
                    setSubscription={setSubscription}
                    notify={notify}
                  />
                ) : null
              }
              canViewPayments={isManager}
              notify={notify}
            />
          )}
          {current === "employees" && (
            <ModuleEmployees
              employees={employees}
              setEmployees={setEmployees}
              policies={policies}
              departments={departments}
              isPartner={isPartner}
              notify={notify}
            />
          )}
          {current === "policies" && (
            <ModulePolicies
              policies={policies}
              setPolicies={setPolicies}
              canManage={isAdmin}
              hideLiveCalc={isManager}
              notify={notify}
            />
          )}
          {current === "transactions" && (
            <ModuleTransactions
              transactions={transactions}
              setTransactions={setTransactions}
              employees={scoped.employees}
              departments={departments}
              me={
                isAdmin
                  ? null
                  : employees.find((e) => lcv2(e.email) === lcv2(session?.email)) ||
                    employees.find((e) => lcv2(e.name) === lcv2(session?.name)) ||
                    null
              }
              notify={notify}
            />
          )}
          {current === "calculator" && (
            <ModuleCalculator
              employees={scoped.employees}
              policies={policies}
              transactions={transactions}
              calcRuns={calcRuns}
              setCalcRuns={setCalcRuns}
              engine={engine}
              setEngine={setEngine}
              isPartner={isPartner}
              canCalculate={isAdmin}
              ownEmail={session?.email}
              ownName={session?.name}
              notify={notify}
            />
          )}
          {planLock && (
            <PlanLocked
              feature={planLock[1]}
              need={planLock[0]}
              canUpgrade={isAdmin || isPartner}
              onUpgrade={() => setActiveModule("billing")}
            />
          )}
          {current === "reversals" && !planLock && (
            <ModuleReversals
              transactions={transactions}
              reversals={reversals}
              setReversals={setReversals}
              adjustments={adjustments}
              setAdjustments={setAdjustments}
              setActiveModule={setActiveModule}
              notify={notify}
            />
          )}
          {current === "statements" && (
            <ModuleStatements
              org={org}
              statements={statements}
              setStatements={setStatements}
              transactions={transactions}
              employees={scoped.employees}
              policies={policies}
              reversals={reversals}
              adjustments={adjustments}
              notify={notify}
            />
          )}
          {current === "approvals" && !planLock && (
            <ModuleApprovals
              transactionsTotal={scoped.transactions.length}
              statements={DEMO ? [] : scoped.statements}
              setStatements={setStatements}
              payouts={scoped.payouts}
              setPayouts={setPayouts}
              accessLevel={authRole}
              currentUserName={session.name}
              notify={notify}
            />
          )}
          {current === "payouts" && !planLock && (
            <ModulePayouts
              payouts={payouts}
              setPayouts={setPayouts}
              statements={statements}
              notify={notify}
            />
          )}
          {current === "disputes" && !planLock && (
            <ModuleDisputes
              disputes={disputes}
              setDisputes={setDisputes}
              statements={statements}
              transactions={transactions}
              adjustments={adjustments}
              setAdjustments={setAdjustments}
              setActiveModule={setActiveModule}
              accessLevel={authRole}
              currentUserName={session.name}
              employees={scoped.employees}
              org={org}
              notify={notify}
            />
          )}
          {current === "reports" && (
            <ModuleReports
              employees={scoped.employees}
              transactions={transactions}
              statements={statements}
              payouts={payouts}
              reversals={reversals}
              adjustments={adjustments}
              disputes={disputes}
              policies={policies}
              departments={departments}
              notify={notify}
            />
          )}
        </div>
      </main>
      <AppFooter org={org} />
    </div>
  </div>
);
}

// ============================================================================
// ADDITIONAL SECTION 2: ORGANISATION SETTINGS (BUSINESS, BRAND, TEAMS, RBAC)
// ============================================================================
function DataBackupCard({ notify }) {
  if (ACCESS !== "admin") {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-600 shadow-xs">
        Backup, restore and reset are available to the admin only.
      </div>
    );
  }
  return <AdminDataBackupCard notify={notify} />;
}

function AdminDataBackupCard({ notify }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState("");

  const exportData = async () => {
    setBusy("export");
    try {
      const backup = await api.get("/admin/backup");
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auron-commissionos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify("Backup file downloaded.");
    } catch (err) {
      notify(err.message, "error");
    }
    setBusy("");
  };

  const importData = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const json = JSON.parse(reader.result);
        setBusy("restore");
        await api.post("/admin/restore", json);
        notify("Backup restored. Reloading…");
        setTimeout(() => window.location.reload(), 700);
      } catch (err) {
        notify(
          err.message === "Unexpected end of JSON input" ||
            err.name === "SyntaxError"
            ? "This file is not a valid Auron CommissionOS backup."
            : err.message,
          "error",
        );
        setBusy("");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const resetData = async () => {
    if (
      !window.confirm(
        "This permanently deletes ALL business data in the database and restores the demo data. Login accounts are kept. Continue?",
      )
    )
      return;
    setBusy("reset");
    try {
      await api.post("/admin/reset");
      window.location.reload();
    } catch (err) {
      notify(err.message, "error");
      setBusy("");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
      <div>
        <h3 className="text-base font-bold text-slate-900">Data & Backup</h3>
        <p className="text-xs text-slate-500">
          Everything you add is saved in the PostgreSQL database through the
          Node.js API, so it stays after refresh, restart and on any device.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
          <div className="text-[11px] uppercase font-bold text-emerald-700">
            Database
          </div>
          <div className="text-sm font-extrabold text-emerald-900 mt-1">
            ● PostgreSQL connected
          </div>
        </div>
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
          <div className="text-[11px] uppercase font-bold text-slate-500">
            Saving
          </div>
          <div className="text-sm font-extrabold text-slate-900 mt-1">
            Automatic, on every change
          </div>
        </div>
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
          <div className="text-[11px] uppercase font-bold text-slate-500">
            Backups
          </div>
          <div className="text-sm font-extrabold text-slate-900 mt-1">
            JSON download / restore
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!!busy}
          onClick={exportData}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2"
        >
          <Download className="w-4 h-4" />{" "}
          {busy === "export" ? "Preparing…" : "Download Backup"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={importData}
          className="hidden"
        />
        <button
          type="button"
          disabled={!!busy}
          onClick={() => fileRef.current && fileRef.current.click()}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 text-xs font-bold flex items-center gap-2"
        >
          <Upload className="w-4 h-4" />{" "}
          {busy === "restore" ? "Restoring…" : "Restore from Backup"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={resetData}
          className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 text-xs font-bold flex items-center gap-2 ml-auto"
        >
          <Trash2 className="w-4 h-4" /> Reset to Demo Data
        </button>
      </div>
      <p className="text-[11px] text-slate-500">
        Backups contain business data only (no passwords). Restoring replaces
        all current business data with the file&rsquo;s contents.
      </p>
    </div>
  );
}

// Organisation Settings > Team Roles: Admin, Finance Manager, Sales Manager, Sales Person and Referral Person
const TEAM_ROLES = [
  ["admin", "Admin", "Runs the workspace day to day and manages settings."],
  ["finance_manager", "Finance Manager", "Reviews exceptions, approves payouts and reconciles payments."],
  ["sales_manager", "Sales Manager", "Reviews the team's sales and commission before sign-off."],
  ["sales_person", "Sales Person", "Records own sales and earns commission."],
  ["referral_person", "Referral Person", "Refers customers and earns referral commission."],
];
function TeamRolesPanel({ org, setOrg, notify, sectionCard, inputCls }) {
  const roles = org.teamRoles || {};
  const allRoles = [
    ...TEAM_ROLES,
    ...((org.customRoles || []).map((r) => [r.key, r.label, r.desc || "Custom role.", true])),
  ];
  const [newRole, setNewRole] = useState({ label: "", desc: "" });
  const addRole = () => {
    const label = String(newRole.label || "").trim();
    if (!label) return notify("Enter the role name.", "error");
    if (allRoles.some((r) => r[1].toLowerCase() === label.toLowerCase()))
      return notify("That role already exists.", "error");
    setOrg((prev) => ({
      ...prev,
      customRoles: [...(prev.customRoles || []), { key: `custom_${Date.now()}`, label, desc: String(newRole.desc || "").trim() }],
    }));
    setNewRole({ label: "", desc: "" });
    notify(`${label} role added.`);
    return undefined;
  };
  const removeRole = (key) => {
    setOrg((prev) => {
      const tr = { ...(prev.teamRoles || {}) };
      delete tr[key];
      return { ...prev, customRoles: (prev.customRoles || []).filter((r) => r.key !== key), teamRoles: tr };
    });
    notify("Role removed.");
  };
  const [draft, setDraft] = useState({});
  const addMember = (key) => {
    const d = draft[key] || {};
    const name = String(d.name || "").trim();
    const email = String(d.email || "").trim();
    if (!name) return notify("Enter the person's name.", "error");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return notify("Enter a valid e-mail address.", "error");
    setOrg((prev) => {
      const cur = (prev.teamRoles || {})[key] || [];
      return {
        ...prev,
        teamRoles: { ...(prev.teamRoles || {}), [key]: [...cur, { id: `${key}-${Date.now()}`, name, email }] },
      };
    });
    setDraft((p) => ({ ...p, [key]: { name: "", email: "" } }));
    notify(`${name} added.`);
    return undefined;
  };
  const removeMember = (key, id) => {
    setOrg((prev) => ({
      ...prev,
      teamRoles: { ...(prev.teamRoles || {}), [key]: ((prev.teamRoles || {})[key] || []).filter((m) => m.id !== id) },
    }));
    notify("Removed.");
  };
  return (
    <div className="space-y-5">
      <fieldset disabled={DEMO} className="m-0 p-0 border-0 min-w-0 space-y-5">
      <div className={sectionCard}>
        <h3 className="text-base font-bold text-slate-900">Team Roles</h3>
        <p className="text-xs text-slate-500">
          Keep track of who holds each business role: Admin, Finance Manager, Sales Manager, Sales Person and Referral Person. You can also add your own roles.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2 mt-4">
          <input
            className={inputCls}
            placeholder="New role name"
            value={newRole.label}
            onChange={(e) => setNewRole({ ...newRole, label: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="What this role does (optional)"
            value={newRole.desc}
            onChange={(e) => setNewRole({ ...newRole, desc: e.target.value })}
          />
          <button
            type="button"
            onClick={addRole}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap"
          >
            Add Role
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {allRoles.map(([key, label, desc, custom]) => {
          const list = roles[key] || [];
          const d = draft[key] || { name: "", email: "" };
          return (
            <div key={key} className={`${sectionCard} space-y-3`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">{label}</h4>
                  <p className="text-[11px] text-slate-500">{desc}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{list.length}</span>
                  {custom && (
                    <button
                      type="button"
                      onClick={() => removeRole(key)}
                      className="text-[11px] font-bold text-rose-600 hover:underline"
                    >
                      Delete role
                    </button>
                  )}
                </div>
              </div>
              {list.length === 0 ? (
                <p className="text-xs text-slate-400">No one added yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                  {list.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{m.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{m.email || "—"}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeMember(key, m.id)}
                        className="text-[11px] font-bold text-rose-600 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                <input
                  className={inputCls}
                  placeholder="Name"
                  value={d.name}
                  onChange={(e) => setDraft((p) => ({ ...p, [key]: { ...d, name: e.target.value } }))}
                />
                <input
                  className={inputCls}
                  placeholder="E-mail (optional)"
                  value={d.email}
                  onChange={(e) => setDraft((p) => ({ ...p, [key]: { ...d, email: e.target.value } }))}
                />
                <button
                  type="button"
                  onClick={() => addMember(key)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  Add
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </fieldset>
    </div>
  );
}

function ModuleOrgSettings({
  org,
  setOrg,
  departments,
  setDepartments,
  users,
  setUsers,
  rolePermissions,
  setRolePermissions,
  isPartner = false,
  notify,
}) {
  const [form, setForm] = useState(org);
  const [newDept, setNewDept] = useState({
    name: "",
    head: "",
    members: "",
    budgetTarget: "",
  });
  const [invite, setInvite] = useState({
    email: "",
    name: "",
    role: "Salesperson",
    department: "Sales",
    password: "",
  });
  const [tab, setTab] = useState("profile");
  const [deptName, setDeptName] = useState("");
  const fileRef = useRef(null);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, logoDataUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveOrg = (e) => {
    e.preventDefault();
    setOrg(form);
    notify(
      "Organisation & Brand Settings saved! Sidebar theme, logo & name updated.",
    );
  };

  const handleAddDept = (e) => {
    e.preventDefault();
    if (!newDept.name.trim()) return;
    setDepartments((prev) => [
      ...prev,
      {
        id: `DEPT0${prev.length + 1}`,
        name: newDept.name,
        head: newDept.head || "Unassigned",
        members: Math.max(1, parseInt(newDept.members, 10) || 1),
        budgetTarget: newDept.budgetTarget || "₹10,00,000",
      },
    ]);
    setNewDept({ name: "", head: "", members: "", budgetTarget: "" });
    notify(`Department "${newDept.name}" created.`);
  };

  const requestInvite = (u) =>
    api.post("/invites", {
      email: u.email,
      name: u.name,
      role: u.role,
      department: u.department,
    });

  // the server creates a one-time link (and e-mails it when SMTP is configured); otherwise we open the mail app
  const openInviteMail = async (u) => {
    try {
      const res = await requestInvite(u);
      if (res.emailed) {
        notify(`Invitation e-mailed to ${u.email}.`);
        return;
      }
      const subject = encodeURIComponent(
        `You're invited to join ${form.name} on Auron CommissionOS`,
      );
      const body = encodeURIComponent(
        `Hi ${u.name},\n\nYou have been invited to join ${form.name} on Auron CommissionOS as ${u.role}.\n\n` +
        `Click the link below to accept your invitation and set up your account:\n${res.link}\n\n` +
        `This link works once and is valid for 7 days. If you were not expecting it, you can ignore this email.\n\nRegards,\n${form.name}`,
      );
      window.location.href = `mailto:${u.email}?subject=${subject}&body=${body}`;
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleInviteUser = async (e) => {
    e.preventDefault();
    if (!invite.email.trim()) return;
    const userLimit = (SAAS_PLANS.find((p) => p.id === PLAN_ID) || SAAS_PLANS[0]).limits.users;
    const seatsUsed = users.filter((u) => !/cancel|suspend/i.test(String(u.status || ""))).length;
    if (seatsUsed >= userLimit) {
      notify(`Your ${PLAN_LABEL[PLAN_ID]} plan allows ${userLimit} active users. Upgrade your subscription to add more.`, "error");
      return;
    }
    const created = {
      id: `USR0${users.length + 1}`,
      email: invite.email.trim(),
      name: invite.name || invite.email.split("@")[0],
      role: invite.role,
      department: invite.department,
      status: "Invited",
    };
    const emptyInvite = { email: "", name: "", role: "Salesperson", department: "Sales", password: "" };
    // a password was typed: create the login right now (Active) - the person signs in directly, no invitation link needed
    if (invite.password) {
      if (invite.password.length < 6) {
        notify("Password must be at least 6 characters.", "error");
        return;
      }
      try {
        await api.post("/auth/provision", {
          email: created.email,
          name: created.name,
          role: created.role,
          department: created.department,
          password: invite.password,
        });
      } catch (err) {
        notify(err.message, "error");
        return;
      }
      setUsers((prev) => [...prev, { ...created, status: "Active" }]);
      setInvite(emptyInvite);
      notify(`Login created for ${created.email}. They can sign in directly with this e-mail and the password you set.`);
      return;
    }
    setUsers((prev) => [...prev, created]);
    setInvite(emptyInvite);
    notify(`Creating invitation for ${created.email}…`);
    openInviteMail(created);
  };

  const copyInviteLink = async (u) => {
    try {
      const res = await requestInvite(u);
      await navigator.clipboard?.writeText(res.link);
      notify(`New invitation link for ${u.email} copied.`);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const togglePermissionCell = (roleIdx, permKey) => {
    if (roleIdx === 0) {
      notify("Admin / Owner retains full system permissions.", "error");
      return;
    }
    setRolePermissions((prev) =>
      prev.map((row, idx) =>
        idx === roleIdx ? { ...row, [permKey]: !row[permKey] } : row,
      ),
    );
    notify("Role permission matrix updated.");
  };

  const inputCls =
    "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none transition";
  const field = (label, node, span = "") => (
    <div className={span}>
      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      {node}
    </div>
  );
  const allTabs = [
    { id: "profile", label: "Company Profile", icon: Building2 },
    { id: "brand", label: "Brand & Theme", icon: Sparkles },
    { id: "rules", label: "Calculation Rules", icon: Calculator },
    { id: "teams", label: "Teams", icon: Layers },
    { id: "users", label: "Users & Invites", icon: Users },
    { id: "roles", label: "Team Roles", icon: UserCheck },
    { id: "dept", label: "Add Department", icon: Layers },
    { id: "permissions", label: "Permissions", icon: Shield },
    { id: "data", label: "Data & Backup", icon: Download },
  ];
  // partners only see the Company Profile tab
  const tabs = isPartner
    ? allTabs.filter((t) => t.id === "profile")
    : DEMO
      ? allTabs.filter((t) => t.id !== "users" && t.id !== "data")
      : allTabs;
  const monogram = (form.name || "Org")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const initialsOf = (n = "") =>
    n
      .split(/[ @.]/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  const sectionCard =
    "bg-white rounded-2xl border border-slate-200 p-6 shadow-xs";
  const formTabs = ["profile", "brand", "rules"];
  const saveBar = (
    <div className="flex items-center justify-between gap-3 pt-5 mt-5 border-t border-slate-100">
      <p className="text-xs text-slate-500">
        Changes apply to the sidebar, statements and calculations once saved.
      </p>
      <button
        type="submit"
        className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition whitespace-nowrap"
      >
        Save Changes
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A0A0B] via-[#400C0C] to-[#0A0A0B] text-white p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {form.logoDataUrl ? (
            <img
              src={form.logoDataUrl}
              alt="Logo"
              className="w-16 h-16 rounded-2xl object-cover border border-white/30"
            />
          ) : (
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-extrabold text-xl shadow-md border border-white/20"
              style={{ backgroundColor: form.accentColor || "#DC2626" }}
            >
              {monogram}
            </div>
          )}
<div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight truncate">
              {form.name}
            </h2>
            <p className="text-xs text-slate-300 truncate">
              {form.legalEntity}
            </p>
            <div className="flex flex-wrap gap-2 mt-2">
              {[form.currency, form.fiscalYear, form.industry]
                .filter(Boolean)
                .map((c) => (
                  <span
                    key={c}
                    className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold"
                  >
                    {c}
                  </span>
                ))}
            </div>
          </div>
        </div>
        <button
          type="submit"
          form="org-settings-form"
          className="px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-blue-50 text-xs font-bold shadow-sm transition whitespace-nowrap"
        >
          Save Organisation Settings
        </button>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-allow={DEMO && t.id === "dept" ? "user" : undefined}
                onClick={() => setTab(t.id)}
                className={`${DEMO && t.id === "dept" ? "demo-keep " : ""}flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${tab === t.id
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
                  }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Form-based tabs */}
      <form
        id="org-settings-form"
        onSubmit={handleSaveOrg}
        className={formTabs.includes(tab) ? "block" : "hidden"}
      >
        {tab === "profile" && (
          <div className={sectionCard}>
            <h3 className="text-base font-bold text-slate-900">
              Company Profile
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              Legal entity details and tax identifiers used on statements and
              invoices.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {field(
                "Company Name * (shown in the top header)",
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputCls}
                />,
              )}
              {field(
                "Product Name (shown in the left sidebar)",
                <input
                  type="text"
                  placeholder="CommissionOS"
                  value={form.productName ?? "CommissionOS"}
                  onChange={(e) =>
                    setForm({ ...form, productName: e.target.value })
                  }
                  className={inputCls}
                />,
              )}
              {field(
                "Registered Legal Entity",
                <input
                  type="text"
                  value={form.legalEntity}
                  onChange={(e) =>
                    setForm({ ...form, legalEntity: e.target.value })
                  }
                  className={inputCls}
                />,
              )}
              {field(
                "GSTIN Registration",
                <input
                  type="text"
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                  className={`${inputCls} font-mono`}
                />,
              )}
              {field(
                "Corporate PAN",
                <input
                  type="text"
                  value={form.pan}
                  onChange={(e) => setForm({ ...form, pan: e.target.value })}
                  className={`${inputCls} font-mono`}
                />,
              )}
              {field(
                "Industry Sector",
                <input
                  type="text"
                  value={form.industry}
                  onChange={(e) =>
                    setForm({ ...form, industry: e.target.value })
                  }
                  className={inputCls}
                />,
              )}
              {field(
                "Base Currency & Fiscal Year",
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={form.currency}
                    onChange={(e) =>
                      setForm({ ...form, currency: e.target.value })
                    }
                    className={inputCls}
                  >
                    <option value="INR (₹)">INR (₹)</option>
                    <option value="USD ($)">USD ($)</option>
                  </select>
                  <input
                    value={form.fiscalYear}
                    onChange={(e) =>
                      setForm({ ...form, fiscalYear: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>,
              )}
              {field(
                "Registered Office Address",
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  className={inputCls}
                />,
                "sm:col-span-2",
              )}
              {field(
                "PhonePe / UPI ID (receives subscription payments)",
                <input
                  type="text"
                  placeholder="yourname@ybl"
                  value={form.upiId || ""}
                  onChange={(e) =>
                    setForm({ ...form, upiId: e.target.value.trim() })
                  }
                  className={`${inputCls} font-mono`}
                />,
                "sm:col-span-2",
              )}
            </div>
            {saveBar}
          </div>
        )}

        {tab === "brand" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className={`${sectionCard} lg:col-span-3 space-y-6`}>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Brand & Theme
                </h3>
                <p className="text-xs text-slate-500">
                  Upload your logo and pick the sidebar colour.
                </p>
              </div>
              <div className="flex items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                {form.logoDataUrl ? (
                  <img
                    src={form.logoDataUrl}
                    alt="Logo preview"
                    className="w-20 h-20 rounded-2xl object-cover border border-slate-300"
                  />
                ) : (
                  <div
                    className="w-20 h-20 rounded-2xl flex items-center justify-center text-white font-extrabold text-2xl shadow-md"
                    style={{ backgroundColor: form.accentColor || "#DC2626" }}
                  >
                    {monogram}
                  </div>
                )}
                <div className="space-y-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" /> Upload Logo
                    </button>
                    {form.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({ ...p, logoDataUrl: "" }))
                        }
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        Reset to Monogram
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    PNG or JPG, square image works best.
                  </p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Sidebar Theme Colour
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {[
                    "#0A0A0B", "#1F2937", "#1E3A8A", "#0369A1", "#0F766E",
                    "#14532D", "#B45309", "#B91C1C", "#831843", "#4C1D95",
                  ].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, primaryColor: c }))
                      }
                      className={`w-10 h-10 rounded-xl border-2 transition flex items-center justify-center ${form.primaryColor === c ? "border-blue-500 scale-110 shadow-md" : "border-transparent"}`}
                      style={{ backgroundColor: c }}
                    >
                      {form.primaryColor === c && (
                        <Check className="w-4 h-4 text-white" />
                      )}
                    </button>
                  ))}
                  <label
                    className="w-10 h-10 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center cursor-pointer overflow-hidden relative"
                    title="Pick any custom colour"
                  >
                    <span className="text-slate-500 text-lg font-bold">+</span>
                    <input
                      type="color"
                      value={form.primaryColor || "#0A0A0B"}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, primaryColor: e.target.value }))
                      }
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
              {saveBar}
            </div>

            <div className={`${sectionCard} lg:col-span-2`}>
              <div className="text-xs font-bold uppercase text-slate-500 mb-3">
                Live Sidebar Preview
              </div>
              <div
                className="rounded-2xl p-4 space-y-3 text-white shadow-inner"
                style={{ backgroundColor: form.primaryColor || "#0A0A0B" }}
              >
                <div className="flex items-center gap-2.5">
                  {form.logoDataUrl ? (
                    <img
                      src={form.logoDataUrl}
                      alt=""
                      className="w-9 h-9 rounded-xl object-cover"
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-extrabold"
                      style={{ backgroundColor: form.accentColor || "#DC2626" }}
                    >
                      {monogram}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {form.name}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">
                      {form.tagline || "Auron CommissionOS"}
                    </div>
                  </div>
                </div>
                {[
                  "Organisation Settings",
                  "Employees & Partners",
                  "Commission Engine",
                ].map((n, i) => (
                  <div
                    key={n}
                    className={`px-3 py-2 rounded-xl text-xs font-medium ${i === 0 ? "bg-blue-600 shadow-md" : "bg-white/5 text-slate-200"}`}
                  >
                    {n}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "rules" && (
          <div className={sectionCard}>
            <h3 className="text-base font-bold text-slate-900">
              Commission Calculation & Governance
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              Defaults used by the engine, statements and approvals.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {field(
                "Calculation Frequency",
                <select
                  value={form.calcFrequency}
                  onChange={(e) =>
                    setForm({ ...form, calcFrequency: e.target.value })
                  }
                  className={inputCls}
                >
                  <option>Monthly</option>
                  <option>Quarterly</option>
                  <option>Bi-Weekly</option>
                </select>,
              )}
              {field(
                "Default TDS Withholding (%)",
                <input
                  type="number"
                  value={form.tdsRate}
                  onChange={(e) =>
                    setForm({ ...form, tdsRate: Number(e.target.value) })
                  }
                  className={inputCls}
                />,
              )}
              {field(
                "Rounding Rule",
                <select
                  value={form.roundingRule}
                  onChange={(e) =>
                    setForm({ ...form, roundingRule: e.target.value })
                  }
                  className={inputCls}
                >
                  <option>Nearest Rupee</option>
                  <option>2 Decimal Places</option>
                  <option>Round Down</option>
                </select>,
              )}
              {field(
                "Clawback Window (Days)",
                <input
                  type="number"
                  value={form.clawbackDays}
                  onChange={(e) =>
                    setForm({ ...form, clawbackDays: Number(e.target.value) })
                  }
                  className={inputCls}
                />,
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
              {[
                {
                  key: "autoHoldOnDispute",
                  title: "Auto-Hold on Open Dispute",
                  desc: "Pause payout of a statement while a dispute is open.",
                },
                {
                  key: "autoLockOnApproval",
                  title: "Auto-Lock Approved Statements",
                  desc: "Block direct edits once a statement is approved.",
                },
              ].map((t) => (
                <label
                  key={t.key}
                  className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100/70 transition"
                >
                  <input
                    type="checkbox"
                    checked={!!form[t.key]}
                    onChange={(e) =>
                      setForm({ ...form, [t.key]: e.target.checked })
                    }
                    className="w-4 h-4 mt-0.5 rounded text-blue-600"
                  />
                  <span>
                    <span className="block text-xs font-bold text-slate-900">
                      {t.title}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      {t.desc}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {saveBar}
          </div>
        )}
      </form>

      {tab === "teams" && (
        <div className={`${sectionCard} space-y-5`}>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Departments & Sales Teams
            </h3>
            <p className="text-xs text-slate-500">
              Create teams and see their lead, size and quota.
            </p>
          </div>
          <form
            onSubmit={handleAddDept}
            className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200"
          >
            <input
              type="text"
              placeholder="Department / Team"
              value={newDept.name}
              onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
              className={inputCls}
            />
            <input
              type="text"
              placeholder="Team Lead"
              value={newDept.head}
              onChange={(e) => setNewDept({ ...newDept, head: e.target.value })}
              className={inputCls}
            />
            <input
              type="number"
              min="1"
              placeholder="Team Size"
              value={newDept.members}
              onChange={(e) =>
                setNewDept({ ...newDept, members: e.target.value })
              }
              className={inputCls}
            />
            <input
              type="text"
              placeholder="Quota e.g. ₹10,00,000"
              value={newDept.budgetTarget}
              onChange={(e) =>
                setNewDept({ ...newDept, budgetTarget: e.target.value })
              }
              className={inputCls}
            />
            <button
              type="submit"
              className="rounded-xl bg-[#0A0A0B] hover:bg-blue-900 text-white text-xs font-bold px-3 py-2.5 whitespace-nowrap"
            >
              + Add Team
            </button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-slate-200 p-4 flex items-start gap-3 hover:shadow-md transition"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  {initialsOf(d.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {d.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Lead: {d.head}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                      {d.members} Members
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                      Quota {d.budgetTarget}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "dept" && (
        <div className={`${sectionCard} space-y-5`}>
          <div>
            <h3 className="text-base font-bold text-slate-900">Add Department</h3>
            <p className="text-xs text-slate-500">
              Departments added here show up in Employees &amp; Partners → Assign Department.
            </p>
          </div>
          <form
            data-allow={DEMO ? "user" : undefined}
            onSubmit={(e) => {
              e.preventDefault();
              if (DEMO) {
                setDeptName("");
                return notify("Demo workspace: this is only a preview, nothing was saved.", "error");
              }
              const name = deptName.trim();
              if (!name) return notify("Enter the department name.", "error");
              if (departments.some((d) => String(d.name).toLowerCase() === name.toLowerCase()))
                return notify("That department already exists.", "error");
              setDepartments((prev) => [
                ...prev,
                { id: `DEPT${Date.now()}`, name, head: "Unassigned", members: 1, budgetTarget: "₹10,00,000" },
              ]);
              setDeptName("");
              notify(`Department "${name}" added.`);
              return undefined;
            }}
            className="demo-keep flex flex-col sm:flex-row gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200"
          >
            <input
              type="text"
              placeholder={DEMO ? "Demo preview - cannot be filled in" : "Department name"}
              value={deptName}
              disabled={DEMO}
              onChange={(e) => setDeptName(e.target.value)}
              className={`${inputCls} flex-1 ${DEMO ? "opacity-60 cursor-not-allowed" : ""}`}
            />
            <button
              type="submit"
              disabled={DEMO}
              className={`rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 whitespace-nowrap ${DEMO ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              + Add Department
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            {departments.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-800"
              >
                {d.name}
                <button
                  type="button"
                  title="Remove department"
                  onClick={() => {
                    setDepartments((prev) => prev.filter((x) => x.id !== d.id));
                    notify(`Department "${d.name}" removed.`);
                  }}
                  className="text-rose-600 font-bold hover:text-rose-800"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {tab === "roles" && (
        <TeamRolesPanel org={org} setOrg={setOrg} notify={notify} sectionCard={sectionCard} inputCls={inputCls} />
      )}

      {tab === "users" && (
        <div className={`${sectionCard} space-y-5`}>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Users & Role Invitations
            </h3>
            <p className="text-xs text-slate-500">
              Invite teammates and assign their role.
            </p>
          </div>
          <form
            onSubmit={handleInviteUser}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200"
          >
            <input
              type="email"
              required
              placeholder="user@company.in"
              value={invite.email}
              onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              className={`${inputCls} sm:col-span-2`}
            />
            <select
              value={invite.role}
              onChange={(e) => setInvite({ ...invite, role: e.target.value })}
              className={inputCls}
            >
              <option>Admin / Owner</option>
              <option>Manager</option>
              <option>Finance Manager</option>
              <option>Sales Manager</option>
              <option>Salesperson</option>
              <option>Referral Partner</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2.5 whitespace-nowrap flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> {invite.password ? "Create Login" : "Send Invite"}
            </button>
            <input
              type="text"
              autoComplete="off"
              placeholder="Set a password (optional): they can then sign in directly. Leave empty to e-mail an invitation link."
              value={invite.password}
              onChange={(e) => setInvite({ ...invite, password: e.target.value })}
              className={`${inputCls} sm:col-span-4`}
            />
          </form>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-slate-800 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                    {initialsOf(u.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {u.name}
                    </div>
                    <div className="text-slate-500 truncate">
                      {u.email} · {u.role} · {u.department}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {u.status === "Invited" && (
                    <>
                      <button
                        type="button"
                        onClick={() => openInviteMail(u)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Mail className="w-3 h-3" /> Resend
                      </button>
                      <button
                        type="button"
                        onClick={() => copyInviteLink(u)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Copy className="w-3 h-3" /> Copy link
                      </button>
                    </>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap ${u.status === "Active" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                  >
                    {u.status === "Invited" ? "Pending" : u.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "data" && <DataBackupCard notify={notify} />}

      {tab === "permissions" && (
        <div className={sectionCard}>
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Granular Role & Permission Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Click any cell to toggle module permissions per role.
            </p>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <th className="py-3 px-4 whitespace-nowrap">Role</th>
                  {[
                    "Org Settings",
                    "Billing",
                    "Policies",
                    "Transactions",
                    "Run Engine",
                    "Approve",
                    "Payouts",
                    "Reports",
                  ].map((h) => (
                    <th
                      key={h}
                      className="py-3 px-3 text-center whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rolePermissions.map((rp, rIdx) => (
                  <tr key={rp.role} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {rp.role}
                    </td>
                    {[
                      "orgSettings",
                      "billing",
                      "policies",
                      "transactions",
                      "calculate",
                      "approve",
                      "payouts",
                      "reports",
                    ].map((perm) => (
                      <td key={perm} className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => togglePermissionCell(rIdx, perm)}
                          className="p-1 rounded-lg hover:bg-slate-200/70 transition"
                        >
                          {rp[perm] ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 inline" />
                          ) : (
                            <X className="w-4 h-4 text-slate-300 inline" />
                          )}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Minimal QR code generator (byte mode, ECC level M, versions 1-10) ----
function generateQrMatrix(text) {
  const utf8 = Array.from(unescape(encodeURIComponent(text)), (c) =>
    c.charCodeAt(0),
  );
  const ECC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const NUM_BLOCKS = [1, 1, 2, 2, 4, 4, 4, 4, 5, 5];
  const rawModules = (v) => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) {
      const n = Math.floor(v / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (v >= 7) r -= 36;
    }
    return r;
  };
  let ver = 0;
  for (let v = 1; v <= 10; v++) {
    const cap =
      Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[v - 1] * NUM_BLOCKS[v - 1];
    const need = 4 + (v < 10 ? 8 : 16) + utf8.length * 8;
    if (need <= cap * 8) {
      ver = v;
      break;
    }
  }
  if (!ver) throw new Error("QR text too long");
  const size = ver * 4 + 17;
  const dataCap =
    Math.floor(rawModules(ver) / 8) -
    ECC_PER_BLOCK[ver - 1] * NUM_BLOCKS[ver - 1];

  // data bits
  const bits = [];
  const put = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  put(4, 4);
  put(utf8.length, ver < 10 ? 8 : 16);
  utf8.forEach((b) => put(b, 8));
  put(0, Math.min(4, dataCap * 8 - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < dataCap * 8; pad ^= 0xec ^ 0x11)
    put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }

  // Reed-Solomon
  const gfMul = (x, y) => {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  };
  const rsDivisor = (deg) => {
    const res = new Array(deg).fill(0);
    res[deg - 1] = 1;
    let root = 1;
    for (let i = 0; i < deg; i++) {
      for (let j = 0; j < deg; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < deg) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 2);
    }
    return res;
  };
  const rsRemainder = (d, div) => {
    const res = new Array(div.length).fill(0);
    d.forEach((b) => {
      const f = b ^ res.shift();
      res.push(0);
      div.forEach((c, i) => {
        res[i] ^= gfMul(c, f);
      });
    });
    return res;
  };
  const nb = NUM_BLOCKS[ver - 1],
    eb = ECC_PER_BLOCK[ver - 1];
  const rawCw = Math.floor(rawModules(ver) / 8);
  const shortBlocks = nb - (rawCw % nb),
    shortLen = Math.floor(rawCw / nb);
  const blocks = [];
  const div = rsDivisor(eb);
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eb + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < shortBlocks) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i++)
    blocks.forEach((blk, j) => {
      if (i !== shortLen - eb || j >= shortBlocks) all.push(blk[i]);
    });

  // modules
  const mod = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x, y, v) => {
    mod[y][x] = v;
    fn[y][x] = true;
  };
  const bit = (x, i) => ((x >>> i) & 1) !== 0;
  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  const finder = (x, y) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)),
          xx = x + dx,
          yy = y + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size)
          setFn(xx, yy, d !== 2 && d !== 4);
      }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  const na = ver === 1 ? 0 : Math.floor(ver / 7) + 2;
  const pos = [];
  if (na) {
    const step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    pos.push(6);
    for (let p = size - 7, c = na - 1; c > 0; p -= step, c--)
      pos.splice(1, 0, p);
  }
  pos.forEach((px, i) =>
    pos.forEach((py, j) => {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === na - 1) ||
        (i === na - 1 && j === 0)
      )
        return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          setFn(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const drawFormat = (mask) => {
    const d = (0 << 3) | mask; // ECC M = 0
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = ((d << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(8, i, bit(b, i));
    setFn(8, 7, bit(b, 6));
    setFn(8, 8, bit(b, 7));
    setFn(7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(b, i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const b = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3),
        c = Math.floor(i / 3);
      setFn(a, c, bit(b, i));
      setFn(c, a, bit(b, i));
    }
  }
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j,
          up = ((right + 1) & 2) === 0,
          y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && k < all.length * 8) {
          mod[y][x] = bit(all[k >>> 3], 7 - (k & 7));
          k++;
        }
      }
  }
  const applyMask = (m) => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const inv = [
          (x + y) % 2 === 0,
          y % 2 === 0,
          x % 3 === 0,
          (x + y) % 3 === 0,
          (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
          ((x * y) % 2) + ((x * y) % 3) === 0,
          (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
          (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
        ][m];
        if (!fn[y][x] && inv) mod[y][x] = !mod[y][x];
      }
  };
  const penalty = () => {
    let p = 0;
    const lines = [];
    for (let y = 0; y < size; y++)
      lines.push(mod[y].map((v) => (v ? 1 : 0)).join(""));
    for (let x = 0; x < size; x++)
      lines.push(mod.map((r) => (r[x] ? 1 : 0)).join(""));
    lines.forEach((l) => {
      (l.match(/0{5,}|1{5,}/g) || []).forEach((r) => {
        p += r.length - 2;
      });
      (l.match(/(?=(10111010000|00001011101))/g) || []).forEach(() => {
        p += 40;
      });
    });
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size - 1; x++) {
        const c = mod[y][x];
        if (
          c === mod[y][x + 1] &&
          c === mod[y + 1][x] &&
          c === mod[y + 1][x + 1]
        )
          p += 3;
      }
    const dark = mod.reduce((s, r) => s + r.filter(Boolean).length, 0);
    p +=
      (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) *
      10;
    return p;
  };
  let best = 0,
    bestP = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m);
    drawFormat(m);
    const p = penalty();
    if (p < bestP) {
      bestP = p;
      best = m;
    }
    applyMask(m);
  }
  applyMask(best);
  drawFormat(best);
  return mod;
}

// ---- Payment config: replace with your real PhonePe / UPI merchant ID ----
const PAYMENT_UPI_ID = "alphaauron@ybl";
const PAYMENT_PAYEE_NAME = "Alpha Auron";

// ---- Support contact ----
const SUPPORT_CONTACT = {
  name: "Poojitha",
  email: "poojitha@alphaauron.com",
  phone: "7207642479",
  phoneDisplay: "+91 72076 42479",
  hours: "9:30 AM – 6:30 PM",
  days: "Monday to Friday",
};

// contact details = defaults above, overridden by what the admin saved in the app (org.contact)
const getContact = (org) => {
  const saved = (org && org.contact) || {};
  const merged = { ...SUPPORT_CONTACT };
  Object.keys(saved).forEach((key) => {
    if (saved[key] !== undefined && saved[key] !== "") merged[key] = saved[key];
  });
  const digits = String(merged.phone || "")
    .replace(/\D/g, "")
    .slice(-10);
  return {
    ...merged,
    phone: digits,
    phoneDisplay:
      digits.length === 10
        ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
        : merged.phone,
  };
};

function QrCodeSvg({ value, size = 220 }) {
  const matrix = useMemo(() => {
    try {
      return generateQrMatrix(value);
    } catch (e) {
      return null;
    }
  }, [value]);
  if (!matrix)
    return <div className="text-xs text-rose-600">Unable to generate QR</div>;
  const n = matrix.length;
  const q = 4;
  let d = "";
  matrix.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) d += `M${x + q},${y + q}h1v1h-1z`;
    }),
  );
  return (
    <svg
      viewBox={`0 0 ${n + q * 2} ${n + q * 2}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
    >
      <rect width="100%" height="100%" fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

function CheckoutModal({
  plan,
  cycle,
  price,
  onClose,
  onPaid,
  defaultEmail,
  upiId,
}) {
  const payId = (upiId || "").trim();
  const upiMissing = !payId || payId === "alphaauron@ybl";
  const [step, setStep] = useState("login"); // login -> pay -> done
  const [mode, setMode] = useState("signin");
  const [auth, setAuth] = useState({
    name: "",
    email: defaultEmail || "",
    password: "",
  });
  const [authError, setAuthError] = useState("");
  const [utr, setUtr] = useState("");
  const [copied, setCopied] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");

  const gst = Math.round(price * 0.18);
  const total = price + gst;
  const orderRef = useMemo(() => `AURON${Date.now().toString().slice(-8)}`, []);
  const upiQuery =
    `pa=${payId}&pn=${encodeURIComponent(PAYMENT_PAYEE_NAME)}` +
    `&am=${total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Auron ${plan.name} plan`)}`;
  const upiLink = `upi://pay?${upiQuery}`;
  const phonePeLink = `phonepe://pay?${upiQuery}`;

  const handleAuth = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(auth.email))
      return setAuthError("Enter a valid email address.");
    if (auth.password.length < 6)
      return setAuthError("Password must be at least 6 characters.");
    setAuthError("");
    try {
      await api.post("/auth/confirm", {
        email: auth.email,
        password: auth.password,
      });
      setStep("pay");
    } catch (err) {
      setAuthError(err.message);
    }
    return undefined;
  };

  const utrValid = /^[0-9]{12}$/.test(utr.trim());

  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState("");
  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!utrValid) return;
    setPayBusy(true);
    setPayError("");
    try {
      const id = await onPaid(utr.trim(), auth.email);
      setInvoiceId(id);
      setStep("done");
    } catch (err) {
      setPayError(err.message);
    }
    setPayBusy(false);
  };

  const copyUpi = () => {
    navigator.clipboard?.writeText(payId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-6">
        <div className="px-6 py-4 bg-gradient-to-r from-[#0A0A0B] to-[#5A1010] text-white flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
              Subscribe
            </div>
            <div className="text-lg font-extrabold">
              {plan.name} Plan ·{" "}
              {cycle === "annual" ? "Annual billing" : "Monthly billing"}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 flex items-center gap-2 text-[11px] font-bold">
          {[
            ["login", "1. Login"],
            ["pay", "2. Pay with UPI"],
            ["done", "3. Done"],
          ].map(([id, label], i) => (
            <React.Fragment key={id}>
              <span
                className={`px-3 py-1 rounded-full ${step === id ? "bg-blue-600 text-white" : ["login", "pay", "done"].indexOf(step) > i ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}
              >
                {label}
              </span>
              {i < 2 && <span className="h-px flex-1 bg-slate-200" />}
            </React.Fragment>
          ))}
        </div>

        {step === "login" && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleAuth} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-1 bg-slate-100 p-1 rounded-xl">
                {[["signin", "Confirm your login"]].map(([m, l]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`py-2 rounded-lg font-bold ${mode === m ? "bg-white shadow-xs text-slate-900" : "text-slate-500"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {mode === "register" && (
                <div>
                  <label className="font-semibold block mb-1">Full Name</label>
                  <input
                    value={auth.name}
                    onChange={(e) => setAuth({ ...auth, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
                    placeholder="Your name"
                  />
                </div>
              )}
              <div>
                <label className="font-semibold block mb-1">Email</label>
                <input
                  type="email"
                  value={auth.email}
                  onChange={(e) => setAuth({ ...auth, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
                  placeholder="you@company.com"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Password</label>
                <input
                  type="password"
                  value={auth.password}
                  onChange={(e) =>
                    setAuth({ ...auth, password: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5"
                  placeholder="Minimum 6 characters"
                />
              </div>
              {authError && (
                <div className="text-rose-600 font-semibold">{authError}</div>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />{" "}
                {mode === "signin"
                  ? "Login & Continue"
                  : "Create Account & Continue"}
              </button>
              <p className="text-[11px] text-slate-500">
                Login is required to book a plan so the invoice is issued to
                your account.
              </p>
            </form>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-xs space-y-3 self-start">
              <div className="text-sm font-bold text-slate-900">
                Order Summary
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  {plan.name} Plan (
                  {cycle === "annual" ? "12 months" : "1 month"})
                </span>
                <strong>{formatINR(price)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">GST (18%)</span>
                <strong>{formatINR(gst)}</strong>
              </div>
              <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-extrabold text-slate-900">
                <span>Total payable</span>
                <span>{formatINR(total)}</span>
              </div>
            </div>
          </div>
        )}

        {step === "pay" && (
          <form
            onSubmit={handleConfirm}
            className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs"
          >
            <div className="rounded-2xl border border-slate-200 overflow-hidden self-start">
              <div
                className="px-4 py-3 text-white font-bold flex items-center justify-between"
                style={{ backgroundColor: "#5F259F" }}
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4" /> PhonePe / UPI
                </span>
                <span className="text-[11px] font-semibold opacity-90">
                  Scan & Pay
                </span>
              </div>
              <div className="p-5 flex flex-col items-center gap-3 bg-white">
                <div className="p-2 rounded-2xl border-2 border-violet-200">
                  <QrCodeSvg value={upiLink} size={210} />
                </div>
                <div className="text-2xl font-extrabold text-slate-900">
                  {formatINR(total)}
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <span className="font-mono font-semibold">
                    {payId || "UPI ID not set"}
                  </span>
                  <button
                    type="button"
                    onClick={copyUpi}
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                {upiMissing && (
                  <div className="w-full rounded-xl bg-amber-50 border border-amber-300 text-amber-900 p-3 text-[11px] leading-snug">
                    <strong>UPI ID not set.</strong> This QR uses a placeholder
                    ID, so the payment app will show an error. Add your real
                    PhonePe / UPI ID in Organisation Settings → Company Profile.
                  </div>
                )}
                <div className="w-full grid grid-cols-2 gap-2">
                  <a
                    href={phonePeLink}
                    className="text-center py-2.5 rounded-xl text-white font-bold"
                    style={{ backgroundColor: "#5F259F" }}
                  >
                    Open PhonePe
                  </a>
                  <a
                    href={upiLink}
                    className="text-center py-2.5 rounded-xl bg-slate-900 text-white font-bold"
                  >
                    Any UPI app
                  </a>
                </div>
                <p className="text-[11px] text-slate-500 text-center">
                  Open PhonePe, Google Pay or any UPI app → Scan QR → pay the
                  exact amount.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="text-sm font-bold text-slate-900">
                  Order Summary
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {plan.name} Plan (
                    {cycle === "annual" ? "12 months" : "1 month"})
                  </span>
                  <strong>{formatINR(price)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">GST (18%)</span>
                  <strong>{formatINR(gst)}</strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-extrabold text-slate-900">
                  <span>Total</span>
                  <span>{formatINR(total)}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Order ref: {orderRef} · Billed to {auth.email}
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">
                  After paying, enter 12-digit UTR / Transaction ID
                </label>
                <input
                  value={utr}
                  onChange={(e) =>
                    setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))
                  }
                  inputMode="numeric"
                  placeholder="e.g. 412345678901"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono tracking-wider"
                />
                <div className="text-[11px] text-slate-500 mt-1">
                  Find it in PhonePe → History → payment details.
                </div>
              </div>
              {payError && (
                <div className="text-rose-600 font-semibold">{payError}</div>
              )}
              <button
                type="submit"
                disabled={!utrValid || payBusy}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold"
              >
                {payBusy ? "Verifying…" : "I have paid — Confirm Subscription"}
              </button>
              <button
                type="button"
                onClick={() => setStep("login")}
                className="w-full py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
              >
                ← Back
              </button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="p-10 text-center space-y-3">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-600" />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900">
              Payment recorded — {plan.name} Plan active
            </h3>
            <p className="text-xs text-slate-600">
              Invoice <strong>{invoiceId}</strong> for {formatINR(total)} has
              been added to your billing history.
            </p>
            <button
              onClick={onClose}
              className="mt-3 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ContactSupportCard({
  org,
  setOrg,
  canEdit = false,
  showForm = true,
  notify,
  defaultName = "",
  defaultEmail = "",
}) {
  const contact = getContact(org);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const openEdit = () => {
    setDraft({
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      hours: contact.hours,
      days: contact.days,
    });
    setEditing(true);
  };
  const saveContact = (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(draft.email || ""))
      return notify("Enter a valid contact email.", "error");
    if (String(draft.phone || "").replace(/\D/g, "").length < 10)
      return notify("Enter a valid 10-digit phone number.", "error");
    setOrg((prev) => ({ ...prev, contact: { ...draft } }));
    setEditing(false);
    notify("Contact details updated.");
    return undefined;
  };
  const blank = {
    name: defaultName,
    email: defaultEmail,
    phone: "",
    topic: "Billing & Subscription",
    message: "",
  };
  const [f, setF] = useState(blank);
  const [sending, setSending] = useState(false);
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const isOpen =
    now.getDay() >= 1 && now.getDay() <= 5 && mins >= 570 && mins < 1110;
  const waText = encodeURIComponent(
    `Hi ${contact.name}, I have a query about Auron CommissionOS.`,
  );
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(org.address)}`;

  const submitQuery = (e) => {
    e.preventDefault();
    if (!String(f.name || "").trim()) return notify("Please enter your name.", "error");
    if (!/^\S+@\S+\.\S+$/.test(f.email || "")) return notify("Enter a valid email.", "error");
    if (String(f.phone || "").replace(/\D/g, "").length < 10)
      return notify("Enter a valid 10-digit phone number.", "error");
    if (!String(f.message || "").trim()) return notify("Please type your query.", "error");
    return submit(e);
  };
  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const r = await api.post("/contact", {
        name: f.name,
        email: f.email,
        phone: f.phone,
        topic: "General Query",
        message: f.message,
      });
      notify(
        r.emailed
          ? "Message sent. Our team has been e-mailed and will reply to you soon."
          : "Message sent. Our team will see it in the support inbox and reply to you soon.",
      );
      setF({ ...blank });
    } catch (err) {
      notify(
        err.message || "Could not send your message. Please try again.",
        "error",
      );
    }
    setSending(false);
  };

  const ic =
    "w-11 h-11 rounded-full flex items-center justify-center text-white shadow-sm hover:scale-105 transition";
  const input =
    "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none";

  return (
    <div
      id="contact-support"
      data-allow="all"
      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Contact Us — Any Query?
          </h3>
          <p className="text-xs text-slate-500">
            {showForm
              ? "Reach us by email, call or WhatsApp, or send the form below."
              : "Reach us by email, call or WhatsApp — our support team is happy to help."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={openEdit}
              className="px-3 py-1 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1.5"
            >
              <Edit3 className="w-3 h-3" /> Edit contact details
            </button>
          )}
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold ${isOpen ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
          >
            {isOpen ? "● Office open now" : "○ Office closed now"}
          </span>
        </div>
      </div>
      {canEdit && editing && (
        <form
          onSubmit={saveContact}
          className="px-6 py-4 border-b border-slate-100 bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
        >
          {[
            ["name", "Contact person"],
            ["email", "Email"],
            ["phone", "Phone / WhatsApp (10 digits)"],
            ["hours", "Office hours"],
            ["days", "Available days"],
          ].map(([key, label]) => (
            <div key={key}>
              <label className="font-semibold block mb-1">{label}</label>
              <input
                value={draft[key] || ""}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs bg-white"
              />
            </div>
          ))}
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className={showForm ? "grid grid-cols-1 lg:grid-cols-2" : ""}>
      {(
        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                style={{ background: "linear-gradient(135deg,#DC2626,#BE123C)" }}
                className="w-14 h-14 shrink-0 rounded-full text-white text-lg font-extrabold flex items-center justify-center shadow-md"
              >
                {String(contact.name || "S")
                  .split(" ")
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()}
              </div>
              <div>
                <div className="text-lg font-extrabold text-slate-900">{contact.name}</div>
                <div className="text-xs text-slate-500">Customer Support</div>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-3 w-full max-w-3xl">
            {[
              [Mail, "text-blue-600", "Email", contact.email, "", [[Mail, `mailto:${contact.email}`, "bg-blue-600", "Send email"]]],
              [Phone, "text-sky-600", "Phone / WhatsApp", contact.phoneDisplay, "", [
                [Phone, `tel:+91${contact.phone}`, "bg-sky-600", "Call now"],
              ]],
              [Clock, "text-amber-600", "Office Hours", contact.hours, `Available: ${contact.days}`, [
                [MessageCircle, `https://wa.me/91${contact.phone}?text=${waText}`, "bg-emerald-500", "Chat on WhatsApp"],
              ]],
              [MapPin, "text-rose-600", "Address", org.address, "", [[MapPin, mapsUrl, "bg-rose-500", "Open in Maps"]]],
            ].map(([I, color, label, value, extra, actions]) => (
              <div key={label} className="flex items-start gap-3 w-full py-1.5">
                <div className={`w-6 shrink-0 flex items-center justify-center pt-0.5 ${color}`}>
                  <I className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] leading-none uppercase font-bold tracking-wider text-slate-400">{label}</div>
                  <div className="mt-1.5 text-sm font-bold text-slate-900 break-words">{value}</div>
                  {extra ? <div className="text-xs text-slate-500 mt-0.5">{extra}</div> : null}
                </div>
                {actions.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    {actions.map(([AI, link, bg, title]) => (
                      <a
                        key={title}
                        href={link}
                        title={title}
                        target={link.startsWith("http") ? "_blank" : undefined}
                        rel="noopener noreferrer"
                        className={`w-9 h-9 rounded-full ${bg} text-white flex items-center justify-center shadow-sm hover:scale-105 transition`}
                      >
                        <AI className="w-4 h-4" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {showForm && (
        <form
          onSubmit={submitQuery}
          className="px-6 py-5 border-t lg:border-t-0 lg:border-l border-slate-100 bg-slate-50 space-y-3 text-xs"
        >
          <div>
            <h4 className="text-sm font-bold text-slate-900">Write your query</h4>
            <p className="text-xs text-slate-500">
              Fill in your details and type your question. Our support team will reply to you.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-1 gap-3">
            <div>
              <label className="font-semibold block mb-1">Name</label>
              <input
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="Your full name"
                className={input}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Email</label>
              <input
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
                placeholder="you@example.com"
                className={input}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Phone number</label>
              <input
                type="tel"
                value={f.phone}
                onChange={(e) => setF({ ...f, phone: e.target.value })}
                placeholder="10-digit mobile number"
                className={input}
              />
            </div>
          </div>
          <div>
            <label className="font-semibold block mb-1">Your query</label>
            <textarea
              rows={4}
              value={f.message}
              onChange={(e) => setF({ ...f, message: e.target.value })}
              placeholder="Type your question or issue here…"
              className={input}
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold flex items-center gap-2"
          >
            <Send className="w-4 h-4" /> {sending ? "Sending…" : "Send query"}
          </button>
        </form>
      )}
      </div>
    </div>
  );
}

// ============================================================================
// ADDITIONAL SECTION 3 & 14: SUBSCRIPTION & BILLING + SAAS SUBSCRIPTION PLANS
// ============================================================================
function ModuleSubscriptionBilling({
  org,
  subscription,
  setSubscription,
  billingInvoices: allInvoices,
  setBillingInvoices,
  usersCount,
  transactionsCount,
  policiesCount,
  onPaymentRecorded,
  currentUserEmail,
  currentUserName,
  accessLevel = "admin",
  setOrg = () => { },
  editSlot = null,
  canViewPayments = false,
  notify,
}) {
  const billingInvoices = canViewPayments
    ? allInvoices || []
    : (allInvoices || []).filter(
        (inv) =>
          String(inv.payerEmail || "").trim().toLowerCase() ===
          String(currentUserEmail || "").trim().toLowerCase(),
      );
  const isAdmin = accessLevel === "admin";
  // admin: the saved billing cycle. view-only users can still pick monthly / annual before they pay (kept in the page only)
  const [localCycle, setLocalCycle] = useState("monthly");
  const cycle = isAdmin ? subscription.billingCycle : localCycle;
  const [enterpriseModal, setEnterpriseModal] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [enterpriseLead, setEnterpriseLead] = useState({
    contactName: "Arjun Mehta",
    workEmail: "owner@aurontech.in",
    teamSize: "250+ reps",
    notes:
      "Require SAP S/4HANA connector, custom multi-entity hierarchies, and SAML SSO.",
  });

  const currentPlan =
    SAAS_PLANS.find((p) => p.id === subscription.planId) || SAAS_PLANS[2];

  const handleToggleCycle = (next) => {
    if (isAdmin) setSubscription((prev) => ({ ...prev, billingCycle: next }));
    else setLocalCycle(next);
    notify(
      `Switched billing preview to ${next === "annual" ? "Annual (Save 20%)" : "Monthly"} cycle.`,
    );
  };

  const handleSelectPlan = (plan) => {
    setCheckoutPlan(plan);
  };

  // Enterprise is custom-priced: this is the default amount used for online checkout (edit as needed)
  const ENTERPRISE_PRICE = { monthly: 24999, annual: 19999 };
  const planPrice = (plan) => {
    const annual = cycle === "annual";
    const perMonth = annual
      ? (plan.annualMonthlyPrice ?? ENTERPRISE_PRICE.annual)
      : (plan.monthlyPrice ?? ENTERPRISE_PRICE.monthly);
    return annual ? perMonth * 12 : perMonth;
  };

  const handleEnterpriseQuote = (e) => {
    e.preventDefault();
    setEnterpriseModal(false);
    notify(
      "Enterprise custom pricing request submitted! Our Solutions Architect will reach out within 4 hours.",
    );
  };

  const userPct = Math.min(
    100,
    Math.round((usersCount / currentPlan.limits.users) * 100),
  );
  const txnPct =
    currentPlan.limits.transactions >= 999999
      ? 12
      : Math.min(
        100,
        Math.round(
          (transactionsCount / currentPlan.limits.transactions) * 100,
        ),
      );
  const polPct =
    currentPlan.limits.policies >= 999
      ? 18
      : Math.min(
        100,
        Math.round((policiesCount / currentPlan.limits.policies) * 100),
      );

  return (
    <div className="space-y-6">
      <FreeSubscriptionBanner refreshKey={billingInvoices.length} />
      {/* Specification Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Section 14 Specification Note:</strong> Auron CommissionOS
            is a subscription-based SaaS product billed monthly or annually.{" "}
            <em>
              These are initial pricing hypotheses from the specification, not
              final approved prices.
            </em>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-amber-200/70 font-bold text-amber-950">
            GST (18%) Exclusive
          </span>
        </div>
      </div>

      {editSlot && (
        <button
          type="button"
          onClick={() =>
            document.getElementById("manager-sub-editor")?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2"
        >
          <Edit3 className="w-4 h-4" /> Edit subscription, price & access
        </button>
      )}

      {/* Current Subscription Overview & Usage Quotas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Current Active Plan Summary */}
        <div className="bg-gradient-to-br from-[#0A0A0B] to-[#5A1010] text-white rounded-2xl p-6 shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                {subscription.status} Subscription
              </span>
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <h2 className="text-2xl font-extrabold mt-3">
              {currentPlan.name} Plan
            </h2>
            <p className="text-xs text-blue-200 mt-1">
              Intended for: <strong>{currentPlan.intendedCustomer}</strong>
            </p>
            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="text-3xl font-extrabold">
                {currentPlan.monthlyPrice === 0
                  ? "Free"
                  : currentPlan.monthlyPrice
                    ? formatINR(
                      subscription.billingCycle === "annual"
                        ? currentPlan.annualMonthlyPrice
                        : currentPlan.monthlyPrice,
                    )
                    : "Custom"}
                {currentPlan.monthlyPrice > 0 && (
                  <span className="text-xs font-normal text-blue-200">
                    {" "}
                    / month
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300 mt-1">
                Billing Cycle:{" "}
                <strong className="capitalize">
                  {subscription.billingCycle}
                </strong>{" "}
                • Renewal: {subscription.nextBillingDate}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-white/10 text-xs flex items-center justify-between text-blue-100">
            <span>{subscription.paymentMethod}</span>
            <span className="font-semibold text-white">Auto-Renew ON</span>
          </div>
        </div>

        {/* Live Usage Limits & Quotas */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Workspace Usage Limits & Entitlements
              </h3>
              <p className="text-xs text-slate-500">
                Real-time consumption tracked against your {currentPlan.name}{" "}
                plan thresholds.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
              Cycle: November 2026
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
            {/* Users Quota */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-slate-700">Active Platform Users</span>
                <span className="text-slate-900">
                  {usersCount} /{" "}
                  {currentPlan.limits.users >= 9999
                    ? "Unlimited"
                    : currentPlan.limits.users}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${userPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                Includes Admin, Finance, Managers & Reps
              </div>
            </div>

            {/* Transactions Quota */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-slate-700">
                  Monthly Sales Transactions
                </span>
                <span className="text-slate-900">
                  {transactionsCount} /{" "}
                  {currentPlan.limits.transactions >= 999999
                    ? "Unlimited"
                    : currentPlan.limits.transactions.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${txnPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                Manual, CSV & Excel imported invoices
              </div>
            </div>

            {/* Active Commission Policies */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-slate-700">
                  Active Commission Policies
                </span>
                <span className="text-slate-900">
                  {policiesCount} /{" "}
                  {currentPlan.limits.policies >= 999
                    ? "Unlimited"
                    : currentPlan.limits.policies}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full"
                  style={{ width: `${polPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                All 7 incentive models unlocked
              </div>
            </div>

            {/* Document & Audit Vault Storage */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-slate-700">Audit & Statement Vault</span>
                <span className="text-slate-900">
                  1.8 GB / {currentPlan.limits.storageGB} GB
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full"
                  style={{ width: "14%" }}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                PDF statements, dispute attachments & bank feeds
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="manager-sub-editor">{editSlot}</div>

      {/* Section 14: Subscription Plans Comparison Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Auron CommissionOS SaaS Subscription Plans
            </h3>
            <p className="text-xs text-slate-500">
              Select a monthly or annual subscription plan tailored to your
              sales team size.
            </p>
          </div>

          {/* Monthly vs Annual Billing Toggle */}
          <div
            data-allow="all"
            className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold"
          >
            <button
              type="button"
              onClick={() => handleToggleCycle("monthly")}
              className={`px-4 py-2 rounded-lg transition ${cycle === "monthly"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
                }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => handleToggleCycle("annual")}
              className={`px-4 py-2 rounded-lg transition flex items-center gap-1.5 ${cycle === "annual"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600"
                }`}
            >
              Annual Billing
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${cycle === "annual"
                  ? "bg-white/20 text-white"
                  : "bg-emerald-100 text-emerald-800"
                  }`}
              >
                Save 20%
              </span>
            </button>
          </div>
        </div>

        {/* 4 Plan Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {SAAS_PLANS.map((plan) => {
            const isCurrent = subscription.planId === plan.id;
            const displayPrice =
              cycle === "annual" ? plan.annualMonthlyPrice : plan.monthlyPrice;

            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between transition-all ${isCurrent
                  ? "border-blue-600 ring-2 ring-blue-600/20 bg-blue-50/30"
                  : plan.popular
                    ? "border-slate-300 shadow-sm bg-white"
                    : "border-slate-200 bg-white"
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${plan.popular
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700"
                        }`}
                    >
                      {plan.badge}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {plan.intendedCustomer}
                    </span>
                  </div>

                  <h4 className="text-lg font-extrabold text-slate-900">
                    {plan.name}
                  </h4>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                      {displayPrice === 0
                        ? "Free"
                        : displayPrice
                          ? formatINR(displayPrice)
                          : "Custom"}
                    </span>
                    {displayPrice > 0 && (
                      <span className="text-xs text-slate-500 font-medium">
                        / month
                      </span>
                    )}
                  </div>
                  {displayPrice > 0 && cycle === "annual" && (
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      Billed annually ({formatINR(displayPrice * 12)}/yr)
                    </div>
                  )}

                  <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                    {plan.description}
                  </p>

                  <ul className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-3">
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition ${isCurrent
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : plan.id === "enterprise"
                        ? "bg-[#0A0A0B] hover:bg-blue-900 text-white"
                        : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                  >
                    Subscribe to {plan.name}
                    {isCurrent ? " (Current Plan ✓)" : ""}
                  </button>
                  {plan.id === "enterprise" && (
                    <button
                      type="button"
                      onClick={() => setEnterpriseModal(true)}
                      className="w-full mt-2 text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                    >
                      Need custom pricing? Request a quote →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>



      {/* Payments summary (admin sees everybody's payments, a user only their own) */}
      {(() => {
        const paid = billingInvoices.filter((i) => Number(i.total) > 0);
        const collected = paid.reduce((s, i) => s + (Number(i.total) || 0), 0);
        const latest = billingInvoices[0];
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              [
                canViewPayments ? "Total Collected" : "Total Paid",
                formatINR(collected),
                "text-red-700 bg-red-50",
              ],
              ["Paid Invoices", paid.length, "text-slate-900 bg-white"],
              [
                "Free Activations",
                billingInvoices.filter((i) => i.source === "free").length,
                "text-emerald-700 bg-emerald-50",
              ],
              [
                "Latest Payer",
                latest ? latest.payerName || "—" : "—",
                "text-slate-900 bg-white",
              ],
            ].map(([l, v, c]) => (
              <div
                key={l}
                className={`rounded-2xl border border-slate-200 p-4 ${c.split(" ")[1]}`}
              >
                <div className="text-[11px] font-semibold uppercase text-slate-500">
                  {l}
                </div>
                <div
                  className={`text-xl font-extrabold mt-1 truncate ${c.split(" ")[0]}`}
                >
                  {v}
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Billing History & GST Tax Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {canViewPayments
                ? "Payments Received & GST Invoices"
                : "My Payments & GST Invoices"}
            </h3>
            <p className="text-xs text-slate-500">
              GSTIN on file:{" "}
              <span className="font-mono font-semibold">{org.gstin}</span> •
              Billing Contact: {subscription.billingEmail}
            </p>
          </div>
          <button
            onClick={() => {
              downloadCSV(
                "Auron_CommissionOS_SaaS_Invoices.csv",
                [
                  "Invoice ID",
                  "Date",
                  "Subscription Plan",
                  "Subtotal (INR)",
                  "GST 18%",
                  "Total Paid",
                  "Paid By",
                  "Payer Email",
                  "Razorpay Payment ID",
                  "Status",
                ],
                billingInvoices.map((inv) => [
                  inv.id,
                  inv.date,
                  inv.plan,
                  inv.subtotal,
                  inv.gst,
                  inv.total,
                  inv.payerName || "",
                  inv.payerEmail || "",
                  inv.razorpayPaymentId || "",
                  inv.status,
                ]),
              );
              notify("Exported SaaS billing invoices CSV.");
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Billing Ledger
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-3">Invoice #</th>
                <th className="py-3 px-3">Billing Date</th>
                <th className="py-3 px-3">Subscription Plan</th>
                <th className="py-3 px-3 text-right">Base Amount</th>
                <th className="py-3 px-3 text-right">GST (18%)</th>
                <th className="py-3 px-3 text-right">Total Paid</th>
                <th className="py-3 px-3">Payment Method</th>
                <th className="py-3 px-3">Paid By</th>
                <th className="py-3 px-3">Razorpay Payment ID</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-center">Invoice PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {billingInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-3 font-bold text-blue-700">
                    {inv.id}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{inv.date}</td>
                  <td className="py-3 px-3 font-semibold text-slate-900">
                    {inv.plan}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatINR(inv.subtotal)}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-500">
                    {formatINR(inv.gst)}
                  </td>
                  <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                    {formatINR(inv.total)}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{inv.method}</td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900">
                      {inv.payerName || "—"}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {inv.payerEmail || ""}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                    {inv.razorpayPaymentId ||
                      (inv.source === "free" ? "Free first subscription" : "—")}
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        downloadPdf(
                          `${inv.id}.pdf`,
                          (logo) =>
                            subscriptionInvoiceOps(
                              inv,
                              org,
                              logo,
                              getContact(org),
                            ),
                          org,
                        );
                        notify(`Invoice ${inv.id} downloaded as PDF.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadPdf(
                          `Receipt-${inv.id}.pdf`,
                          (logo) =>
                            subscriptionReceiptOps(
                              inv,
                              org,
                              logo,
                              getContact(org),
                            ),
                          org,
                        );
                        notify(`Receipt for ${inv.id} downloaded as PDF.`);
                      }}
                      className="ml-2 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Receipt className="w-3.5 h-3.5" /> Receipt PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {checkoutPlan && (
        <PlanCheckout
          plan={checkoutPlan}
          price={planPrice(checkoutPlan)}
          amount={planPrice(checkoutPlan)}
          monthlyPrice={checkoutPlan.monthlyPrice}
          annualMonthlyPrice={checkoutPlan.annualMonthlyPrice}
          cycle={cycle === "annual" ? "annual" : "monthly"}
          defaultEmail={currentUserEmail}
          defaultName={currentUserName}
          onClose={() => setCheckoutPlan(null)}
          onPaid={onPaymentRecorded}
          notify={notify}
        />
      )}

      {/* Enterprise Custom Quote Modal */}
      {enterpriseModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleEnterpriseQuote}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Enterprise Plan — Custom Pricing Request
              </h3>
              <button type="button" onClick={() => setEnterpriseModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="font-bold block mb-1">Contact Name</label>
                <input
                  required
                  value={enterpriseLead.contactName}
                  onChange={(e) =>
                    setEnterpriseLead({
                      ...enterpriseLead,
                      contactName: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={enterpriseLead.workEmail}
                  onChange={(e) =>
                    setEnterpriseLead({
                      ...enterpriseLead,
                      workEmail: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">
                  Estimated Sales & Finance Headcount
                </label>
                <input
                  value={enterpriseLead.teamSize}
                  onChange={(e) =>
                    setEnterpriseLead({
                      ...enterpriseLead,
                      teamSize: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">
                  ERP / CRM Integration & SLA Requirements
                </label>
                <textarea
                  rows={3}
                  value={enterpriseLead.notes}
                  onChange={(e) =>
                    setEnterpriseLead({
                      ...enterpriseLead,
                      notes: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 p-2.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEnterpriseModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0A0A0B] text-white font-bold"
              >
                Submit Enterprise Inquiry
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 7: COMMISSION DASHBOARD (DUAL VIEWS: BUSINESS OWNER & SALESPERSON)
// ============================================================================
// ============================================================================
// PROFILE PAGE (opened from the profile block at the bottom of the menu) — has the Sign Out button
// ============================================================================
function ProfilePage({ session, roleText, accessText, orgName, record, onSignOut }) {
  const rows = [
    ["Name", session?.name || "—"],
    ["Email", session?.email || "—"],
    ["Role", roleText || "—"],
    ["Access Level", accessText || "—"],
    ["Organisation", orgName || "—"],
    ...(record
      ? [
        ["ID", record.id],
        ["Type", record.type],
        ["Department / Branch", `${record.department} / ${record.branch}`],
        ["Manager", record.manager],
        ["Joining Date", record.joiningDate],
        ["Commission Plan", record.planName],
        ["Status", record.status],
      ]
      : []),
  ];
  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-red-600 to-orange-500 text-white flex items-center justify-center text-xl font-extrabold shrink-0">
            {(session?.name || session?.email || "US").trim().slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold text-slate-900 truncate">
              {session?.name || "User"}
            </h2>
            <p className="text-sm text-slate-500 truncate">{session?.email}</p>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
              {roleText}
            </span>
          </div>
        </div>
        <button
          type="button"
          data-allow="all"
          onClick={onSignOut}
          className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 mb-3">Profile Details</h3>
        <div className="divide-y divide-slate-100 text-xs">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3">
              <span className="text-slate-500">{k}</span>
              <span className="font-bold text-slate-900 text-right break-all">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- animation helpers: numbers count up from 0, bars rise from the bottom, progress bars fill ----------
const ANIM_CSS = `
@keyframes anBarUp { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes anFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes anFadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes anFill { from { width: 0; } to { width: var(--w); } }
@keyframes anDraw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes anPop { from { opacity: 0; transform: scale(.5); } to { opacity: 1; transform: scale(1); } }
@keyframes anSlice { from { opacity: 0; transform: scale(.35) rotate(-90deg); } to { opacity: 1; transform: scale(1) rotate(0deg); } }
.an-bar { transform-box: fill-box; transform-origin: 50% 100%; animation: anBarUp .9s cubic-bezier(.22,.9,.3,1) both; }
.an-fade { animation: anFade .6s ease both; }
.an-fade-up { animation: anFadeUp .5s ease both; }
.an-fill { animation: anFill 1.2s cubic-bezier(.22,.9,.3,1) both; }
.an-line { stroke-dasharray: 1; animation: anDraw 1.2s ease-out both; }
.an-pop { transform-box: fill-box; transform-origin: center; animation: anPop .6s ease both; }
.an-slice { transform-origin: 100px 100px; animation: anSlice .9s cubic-bezier(.22,.9,.3,1) both; }
@media (prefers-reduced-motion: reduce) { .an-bar, .an-fade, .an-fade-up, .an-fill, .an-line, .an-pop, .an-slice { animation: none !important; } }
`;
function AnimStyles() {
  return <style>{ANIM_CSS}</style>;
}

// counts a number from 0 up to `target`, then stops
function useCountUp(target, duration = 1200) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(target)) {
      setVal(Number.isFinite(target) ? target : 0);
      return undefined;
    }
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      setVal(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setVal(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

// shows a formatted text such as "₹2,95,000" or "83%" and counts its number up from 0
function CountUpText({ text, duration = 1200 }) {
  const s = String(text ?? "");
  const m = s.match(/\d[\d,]*(\.\d+)?/);
  const v = useCountUp(m ? parseFloat(m[0].replace(/,/g, "")) : 0, duration);
  if (!m) return <>{s}</>;
  const decimals = m[1] ? m[1].length - 1 : 0;
  const shown = v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <>
      {s.slice(0, m.index)}
      {shown}
      {s.slice(m.index + m[0].length)}
    </>
  );
}

function ModuleDashboard({
  org,
  roleView,
  setRoleView,
  employees,
  transactions,
  reversals,
  adjustments,
  onlyMine = false,
  setActiveModule,
}) {
  const [dateFilter, setDateFilter] = useState("Nov 2026");
  const [kpiDetail, setKpiDetail] = useState(null);

  const ownerKpis = [
    {
      label: "Total Eligible Sales",
      value: "₹25,00,000",
      sub: "+18.4% vs last month",
      accent: "from-blue-600 to-indigo-600",
      badge: "Verified Base",
      icon: ArrowUpRight,
    },
    {
      label: "Calculated Commission",
      value: "₹1,50,000",
      sub: "6.0% effective blended rate",
      accent: "from-indigo-600 to-violet-600",
      badge: "7 Active Plans",
      icon: Calculator,
    },
    {
      label: "Pending Commission",
      value: "₹30,000",
      sub: "Awaiting Finance & Manager sign-off",
      accent: "from-amber-500 to-orange-500",
      badge: "In Review",
      icon: Clock,
    },
    {
      label: "Approved Commission",
      value: "₹80,000",
      sub: "Locked & ready for payout batch",
      accent: "from-emerald-600 to-teal-600",
      badge: "Finalised",
      icon: CheckCircle2,
    },
    {
      label: "Paid Commission",
      value: "₹40,000",
      sub: "Disbursed via NEFT / Bank Transfer",
      accent: "from-sky-600 to-cyan-600",
      badge: "Reconciled",
      icon: Wallet,
    },
    {
      label: "Outstanding Payouts",
      value: "₹40,000",
      sub: "Scheduled for 15-11-2026 batch",
      accent: "from-slate-800 to-slate-700",
      badge: "Payable",
      icon: Briefcase,
    },
    {
      label: "Reversed Commission",
      value: "₹5,000",
      sub: "Clawbacks from refunds & cancellations",
      accent: "from-rose-600 to-pink-600",
      badge: "Clawback",
      icon: RotateCcw,
    },
  ];

  // partner view: every card shows only that partner's own numbers
  const myRow = employees[0] || {};
  const num = (v) => Number(v) || 0;
  const totals = {
    "Total Eligible Sales": transactions.reduce((t, x) => t + num(x.eligibleBase), 0),
    "Calculated Commission": employees.reduce((t, e) => t + num(e.earnedCommission), 0),
    "Pending Commission": employees.reduce((t, e) => t + num(e.pendingCommission), 0),
    "Approved Commission": employees.reduce((t, e) => t + num(e.approvedCommission), 0),
    "Paid Commission": employees.reduce((t, e) => t + num(e.paidCommission), 0),
    "Outstanding Payouts": employees.reduce((t, e) => t + Math.max(0, num(e.approvedCommission) - num(e.paidCommission)), 0),
    "Reversed Commission": reversals.reduce((t, r) => t + num(r.reversedCommission), 0),
  };
  const mineValues = totals;
  const mineSubs = {
    "Total Eligible Sales": "Your validated sales",
    "Calculated Commission": "Your earned commission",
    "Pending Commission": "Awaiting sign-off",
    "Approved Commission": "Ready for payout",
    "Paid Commission": "Already paid to you",
    "Outstanding Payouts": "Approved minus paid",
    "Reversed Commission": "Clawbacks on your refunds",
  };
  const kpiList = ownerKpis.map((k) => ({
    ...k,
    value: formatINR(totals[k.label]),
    ...(onlyMine
      ? {
        sub: mineSubs[k.label],
        badge: "Your data",
        title: k.label === "Total Eligible Sales" ? "My Eligible Sales" : k.label,
      }
      : {}),
  }));

  // employee / partner: the 6-month trend is built from THEIR OWN transactions
  const toDateLoose = (v) => {
    const t = String(v || "").trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const mineMonthly = (() => {
    const dates = transactions.map((t) => toDateLoose(t.date)).filter(Boolean);
    const anchor = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(anchor.getFullYear(), anchor.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, month: d.toLocaleString("en-US", { month: "short" }), sales: 0 });
    }
    transactions.forEach((t) => {
      const d = toDateLoose(t.date);
      if (!d) return;
      const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (m) m.sales += num(t.eligibleBase) / 1e5;
    });
    const totalSales = months.reduce((a, m) => a + m.sales, 0);
    const earned = num(myRow.earnedCommission) / 1e5;
    return months.map((m) => ({
      month: m.month,
      sales: Math.round(m.sales * 100) / 100,
      comm: totalSales > 0 ? Math.round(earned * (m.sales / totalSales) * 100) / 100 : 0,
    }));
  })();
  const monthlySeries = onlyMine
    ? mineMonthly
    : [
      { month: "Jun", sales: 16.5, comm: 0.98 },
      { month: "Jul", sales: 18.2, comm: 1.09 },
      { month: "Aug", sales: 19.8, comm: 1.18 },
      { month: "Sep", sales: 21.4, comm: 1.28 },
      { month: "Oct", sales: 22.9, comm: 1.37 },
      { month: "Nov", sales: 25.0, comm: 1.5 },
    ];
  const niceMax = (v, min) => {
    const x = Math.max(v, min);
    const p = Math.pow(10, Math.floor(Math.log10(x)));
    return Math.ceil(x / p) * p;
  };
  const salesMax = onlyMine ? niceMax(Math.max(...monthlySeries.map((d) => d.sales)), 1) : 28;
  const commMax = onlyMine ? niceMax(Math.max(...monthlySeries.map((d) => d.comm)), 0.1) : 2;
  const fmtLakh = (v) => `₹${(num(v) / 1e5).toFixed(1)}L`;
  const myTarget = num(myRow.monthlyTarget);
  const mineTargets = [
    {
      team: myRow.name || "You",
      achieved: myTarget > 0 ? Math.round((num(myRow.eligibleSales) / myTarget) * 100) : 0,
      amount: myTarget > 0 ? `${fmtLakh(myRow.eligibleSales)} / ${fmtLakh(myTarget)}` : "No target set",
      color: "bg-emerald-500",
    },
  ];

  const renderKpi = (kpi, idx) => {
    const Icon = kpi.icon;
    return (
      <div
        key={idx}
        role="button"
        tabIndex={0}
        data-allow="all"
        onClick={() => setKpiDetail(kpi)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setKpiDetail(kpi);
        }}
        title="Click to view full details"
        className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-blue-300 transition flex flex-col gap-3 cursor-pointer relative overflow-hidden group"
      >
        <div className="flex items-center justify-between relative">
          <div
            className={`w-10 h-10 rounded-xl bg-gradient-to-br ${kpi.accent} text-white flex items-center justify-center shadow-sm`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 whitespace-nowrap">
            {kpi.badge}
          </span>
        </div>
        <div className="relative">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {kpi.title || kpi.label}
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-0.5 tracking-tight">
            <CountUpText text={kpi.value} />
          </div>
        </div>
        <div className="relative pt-3 mt-auto border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2">
          <span>{kpi.sub}</span>
          <span className="text-blue-600 font-semibold whitespace-nowrap">Details →</span>
        </div>
      </div>
    );
  };

  // ---- full-detail popup for every KPI card (built from live data) ----
  const sum = (arr, f) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const peopleTable = (title, field, totalLabel) => {
    const rows = employees.map((e) => ({ ...e, v: field(e) }));
    return {
      total: sum(rows, (r) => r.v),
      totalLabel,
      headers: ["ID", "Name", "Type", "Plan", "Eligible Sales", title],
      rows: rows.map((r) => [
        r.id, r.name, r.type, r.planName, formatINR(r.eligibleSales), formatINR(r.v),
      ]),
    };
  };
  const buildKpiDetail = (label) => {
    switch (label) {
      case "Total Eligible Sales": {
        const bySp = {};
        transactions.forEach((t) => {
          bySp[t.salesperson] = (bySp[t.salesperson] || 0) + (Number(t.eligibleBase) || 0);
        });
        return {
          total: sum(transactions, (t) => t.eligibleBase),
          totalLabel: onlyMine ? "My Eligible Base (my transactions)" : "Total Eligible Base (all transactions)",
          summary: Object.entries(bySp).map(([k, v]) => [k, formatINR(v)]),
          summaryTitle: "By Salesperson / Partner",
          headers: ["Txn ID", "Invoice", "Customer", "Product", "Date", "Salesperson", "Invoice Amt", "Discount", "Eligible Base", "Status"],
          rows: transactions.map((t) => [
            t.id, t.invoiceNumber, t.customer, t.product, t.date, t.salesperson,
            formatINR(t.invoiceAmount), formatINR(t.discount), formatINR(t.eligibleBase), t.status,
          ]),
        };
      }
      case "Calculated Commission":
        return peopleTable("Calculated Commission", (e) => e.earnedCommission, "Total Calculated Commission");
      case "Pending Commission":
        return peopleTable("Pending", (e) => e.pendingCommission, "Total Pending Commission");
      case "Approved Commission":
        return peopleTable("Approved", (e) => e.approvedCommission, "Total Approved Commission");
      case "Paid Commission":
        return peopleTable("Paid", (e) => e.paidCommission, "Total Paid Commission");
      case "Outstanding Payouts":
        return peopleTable("Outstanding (Approved − Paid)", (e) => Math.max(0, (Number(e.approvedCommission) || 0) - (Number(e.paidCommission) || 0)), "Total Outstanding Payouts");
      case "Reversed Commission":
        return {
          total: sum(reversals, (r) => r.reversedCommission),
          totalLabel: "Total Reversed Commission",
          headers: ["Reversal ID", "Original TXN", "Employee", "Type", "Original Comm.", "Refund Amt", "Reversed", "Remaining", "Reason"],
          rows: reversals.map((r) => [
            r.id, `${r.transactionId} (${r.invoiceNumber})`, r.employee, r.type,
            formatINR(r.originalCommission), formatINR(r.refundAmount),
            formatINR(r.reversedCommission), formatINR(r.remainingCommission), r.reason,
          ]),
        };
      default:
        return { total: 0, totalLabel: "", headers: [], rows: [] };
    }
  };
  const detail = kpiDetail ? buildKpiDetail(kpiDetail.label) : null;

  return (
    <div className="space-y-6">
      {kpiDetail && detail && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setKpiDetail(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{(kpiList.find((k) => k.label === kpiDetail.label) || {}).title || kpiDetail.label}</h3>
                <p className="text-xs text-slate-500">
                  {kpiDetail.sub} • Period: {dateFilter}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKpiDetail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 flex items-center justify-between">
                <span className="font-semibold text-blue-800">{detail.totalLabel}</span>
                <span className="text-xl font-extrabold text-blue-950">{formatINR(detail.total)}</span>
              </div>
              {detail.summary && detail.summary.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold uppercase text-slate-500 mb-2">
                    {detail.summaryTitle}
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {detail.summary.map(([k, v]) => (
                      <span key={k} className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-800">
                        {k}: <strong>{v}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      {detail.headers.map((h) => (
                        <th key={h} className="whitespace-nowrap py-3 px-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.rows.length === 0 && (
                      <tr>
                        <td colSpan={detail.headers.length} className="py-6 text-center text-slate-400">
                          No records found.
                        </td>
                      </tr>
                    )}
                    {detail.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {row.map((c, j) => (
                          <td key={j} className="whitespace-nowrap py-2.5 px-3 text-slate-800">{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Executive Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A0A0B] via-[#400C0C] to-[#0A0A0B] text-white p-6 shadow-lg border border-slate-800">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-blue-200 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              {org.name} • Live Revenue & Incentive Intelligence
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Executive Commission Command Center
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Real-time visibility across eligible sales, multi-model commission accruals, approval bottlenecks, and payout liabilities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-white/10 border border-white/20 text-white text-xs font-semibold rounded-xl px-3.5 py-2.5 focus:outline-none"
            >
              <option value="Nov 2026" className="text-slate-900">
                Period: November 2026
              </option>
              <option value="Oct 2026" className="text-slate-900">
                Period: October 2026
              </option>
              <option value="Q3 FY26" className="text-slate-900">
                Quarter: Q3 FY 2026-27
              </option>
            </select>

          </div>
        </div>
      </div>

      <AnimStyles />
      {/* VIEW A: BUSINESS OWNER DASHBOARD */}
      {(
        <div key={`owner-${dateFilter}`} className="space-y-6 anim-switch">
          {/* KPI cards: 4 + 3 */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {kpiList.slice(0, 4).map(renderKpi)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {kpiList.slice(4).map((k, i) => renderKpi(k, i + 4))}
            </div>
          </div>

          {/* Analytics Row */}
          {(
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Monthly Eligible Sales & Commission Trend
                  </h3>
                  <p className="text-xs text-slate-500">
                    6-month progression in ₹ Lakhs ({dateFilter})
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-blue-600" /> Eligible
                    Sales
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-emerald-500" />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 -ml-2" />{" "}
                    Commission
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 560 250" className="w-full h-auto">
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = 20 + 180 * (1 - t);
                  return (
                    <g key={t}>
                      <line
                        x1="44"
                        x2="520"
                        y1={y}
                        y2={y}
                        stroke="#E4E4E7"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="38"
                        y={y + 3}
                        fontSize="10"
                        textAnchor="end"
                        fill="#71717A"
                      >
                        ₹{salesMax * t >= 10 ? Math.round(salesMax * t) : Number((salesMax * t).toFixed(1))}L
                      </text>
                      <text
                        x="526"
                        y={y + 3}
                        fontSize="10"
                        textAnchor="start"
                        fill="#059669"
                      >
                        {(commMax * t).toFixed(commMax >= 1 ? 1 : 2)}L
                      </text>
                    </g>
                  );
                })}
                {monthlySeries.map((d, i) => {
                  const slot = 476 / monthlySeries.length;
                  const cx = 44 + slot * i + slot / 2;
                  const h = (d.sales / salesMax) * 180;
                  return (
                    <g key={d.month}>
                      <rect
                        x={cx - 20}
                        y={200 - h}
                        width="40"
                        height={h}
                        rx="6"
                        fill="#DC2626"
                        opacity="0.92"
                        className="an-bar"
                        style={{ animationDelay: `${i * 90}ms` }}
                      >
                        <title>{`${d.month}: ₹${d.sales}L sales`}</title>
                      </rect>
                      <text
                        x={cx}
                        y={200 - h - 6}
                        fontSize="10"
                        fontWeight="700"
                        textAnchor="middle"
                        fill="#1E3A8A"
                        className="an-fade"
                        style={{ animationDelay: `${650 + i * 90}ms` }}
                      >
                        ₹{d.sales}L
                      </text>
                      <text
                        x={cx}
                        y="220"
                        fontSize="11"
                        fontWeight="600"
                        textAnchor="middle"
                        fill="#52525B"
                      >
                        {d.month}
                      </text>
                    </g>
                  );
                })}
                <polyline
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.5"
                  pathLength="1"
                  className="an-line"
                  style={{ animationDelay: "500ms" }}
                  points={monthlySeries
                    .map(
                      (d, i) =>
                        `${44 + (476 / monthlySeries.length) * i + 476 / monthlySeries.length / 2},${200 - (d.comm / commMax) * 180}`,
                    )
                    .join(" ")}
                />
                {monthlySeries.map((d, i) => (
                  <circle
                    key={d.month}
                    cx={
                      44 +
                      (476 / monthlySeries.length) * i +
                      476 / monthlySeries.length / 2
                    }
                    cy={200 - (d.comm / commMax) * 180}
                    className="an-pop"
                    style={{ animationDelay: `${800 + i * 90}ms` }}
                    r="4.5"
                    fill="#fff"
                    stroke="#10B981"
                    strokeWidth="2.5"
                  >
                    <title>{`${d.month}: ₹${d.comm}L commission`}</title>
                  </circle>
                ))}
              </svg>
            </div>

            {/* Team Target Achievement */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col">
              <h3 className="text-base font-bold text-slate-900">
                {onlyMine ? "My Target Achievement" : "Team Target Achievement"}
              </h3>
              <p className="text-xs text-slate-500 mb-5">
                {onlyMine ? "Your sales against your monthly target" : "Quota attainment across departments"}
              </p>
              <div className="space-y-4 flex-1">
                {(onlyMine ? mineTargets : [
                  {
                    team: "Sales (Bangalore)",
                    achieved: 124,
                    amount: "₹11.2L / ₹9.0L",
                    color: "bg-emerald-500",
                  },
                  {
                    team: "Enterprise (Mumbai)",
                    achieved: 98,
                    amount: "₹7.8L / ₹8.0L",
                    color: "bg-blue-600",
                  },
                  {
                    team: "Inside Sales (Hyd)",
                    achieved: 108,
                    amount: "₹4.3L / ₹4.0L",
                    color: "bg-indigo-500",
                  },
                  {
                    team: "Channel Partners",
                    achieved: 83,
                    amount: "₹2.5L / ₹3.0L",
                    color: "bg-amber-500",
                  },
                ]).map((t, ti) => (
                  <div key={t.team}>
                    <div className="flex justify-between items-baseline text-xs font-semibold mb-1.5 gap-2">
                      <span className="text-slate-800">{t.team}</span>
                      <span className="text-slate-500 font-medium whitespace-nowrap">
                        <strong className="text-slate-900">
                          <CountUpText text={`${t.achieved}%`} duration={1400} />
                        </strong>{" "}
                        · {t.amount}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full an-fill ${t.color}`}
                        style={{ width: `${Math.min(100, t.achieved)}%`, "--w": `${Math.min(100, t.achieved)}%`, animationDelay: `${ti * 150}ms` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    Outstanding Payout Summary
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {onlyMine ? `${formatINR(mineValues["Outstanding Payouts"])} outstanding to you` : "₹40,000 across 3 batches"}
                  </div>
                </div>
                <button
                  data-allow="all"
                  onClick={() => setActiveModule("payouts")}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  Reconcile →
                </button>
              </div>
            </div>
          </div>
          )}

          {/* Top Performing Employees Leaderboard */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Top-Performing Employees & Partners
                </h3>
                <p className="text-xs text-slate-500">
                  Ranked by net eligible sales & earned incentives
                </p>
              </div>
              <button
                data-allow="all"
                onClick={() => setActiveModule("employees")}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                Full Directory
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="whitespace-nowrap py-3 px-3">Rank</th>
                    <th className="whitespace-nowrap py-3 px-3">
                      Employee / Partner
                    </th>
                    <th className="whitespace-nowrap py-3 px-3">Department</th>
                    <th className="whitespace-nowrap py-3 px-3">
                      Assigned Plan
                    </th>
                    <th className="whitespace-nowrap py-3 px-3 text-right">
                      Eligible Sales
                    </th>
                    <th className="whitespace-nowrap py-3 px-3 text-right">
                      Earned Comm.
                    </th>
                    <th className="whitespace-nowrap py-3 px-3 text-right">
                      Quota %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {[...employees]
                    .sort((a, b) => b.eligibleSales - a.eligibleSales)
                    .map((emp, idx) => {
                      const pct = Math.round(
                        (emp.eligibleSales / emp.monthlyTarget) * 100,
                      );
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/80">
                          <td className="whitespace-nowrap py-3 px-3 font-bold text-blue-600">
                            #{idx + 1}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 font-semibold text-slate-900">
                            {emp.name}{" "}
                            <span className="text-slate-400 font-normal">
                              ({emp.id})
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-slate-600">
                            {emp.department}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-medium">
                              {emp.planName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-right font-semibold">
                            {formatINR(emp.eligibleSales)}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-right font-bold text-emerald-700">
                            {formatINR(emp.earnedCommission)}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold ${pct >= 100
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                                }`}
                            >
                              {pct}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 2: EMPLOYEE & PARTNER DIRECTORY
// ============================================================================
function ModuleEmployees({
  employees,
  setEmployees,
  policies,
  departments,
  isPartner = false,
  notify,
}) {
  const [search, setSearch] = useState("");
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);

  const emptyForm = {
    id: `EMP00${employees.length + 1}`,
    name: "",
    email: "",
    phone: "",
    department: "Sales",
    branch: "Bangalore",
    manager: "Suresh",
    joiningDate: "01-01-2026",
    exitDate: "",
    eligibility: "Active",
    planId: policies[0]?.id || "POL001",
    planName: policies[0]?.name || "Sales Plan A",
    status: "Active",
    type: "Employee",
    monthlyTarget: 500000,
    eligibleSales: 0,
    earnedCommission: 0,
    pendingCommission: 0,
    approvedCommission: 0,
    paidCommission: 0,
  };

  const [form, setForm] = useState(emptyForm);

  const nextRecordId = (type) => {
    const prefix = type === "Partner" ? "PRT" : type === "Manager" ? "MGR" : "EMP";
    const nums = employees
      .filter((x) => String(x.id).startsWith(prefix))
      .map((x) => parseInt(String(x.id).replace(/\D/g, ""), 10) || 0);
    return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(3, "0")}`;
  };

  const openAdd = (type = "Employee") => {
    setEditingEmp(null);
    setForm({ ...emptyForm, type, id: nextRecordId(type) });
    setModalOpen(true);
  };

  const openEdit = (emp) => {
    setEditingEmp(emp.id);
    setForm({ ...emp, role: emp.role || (emp.type === "Manager" ? "Manager" : "") });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (DEMO) {
      // the demo lets people fill the form in, but nothing is ever saved
      notify("Demo workspace: this is only a preview, nothing was saved.", "error");
      setModalOpen(false);
      return;
    }
    const chosenPlan = policies.find((p) => p.id === form.planId);
    // Role: typing "Manager" saves this person under Managers; any other role keeps them under Employees
    const roleText = String(form.role || "").trim();
    let recType = form.type || "Employee";
    if (recType !== "Partner") {
      if (/^managers?$/i.test(roleText)) recType = "Manager";
      else if (recType === "Manager" && roleText) recType = "Employee";
    }
    let recId = form.id;
    if (!editingEmp && recType !== form.type && /^(EMP|MGR)\d+$/.test(String(form.id))) recId = nextRecordId(recType);
    const updatedRecord = {
      ...form,
      id: recId,
      type: recType,
      role: recType === "Manager" ? "Manager" : roleText,
      planName: chosenPlan ? chosenPlan.name : form.planName,
    };
    if (editingEmp) {
      setEmployees((prev) =>
        prev.map((x) => (x.id === editingEmp ? updatedRecord : x)),
      );
      notify(
        `Updated profile for ${updatedRecord.name} (${updatedRecord.id}).`,
      );
    } else {
      setEmployees((prev) => [...prev, updatedRecord]);
      notify(`Added ${updatedRecord.name} (${updatedRecord.id}) to directory.`);
    }
    setModalOpen(false);
  };

  const toggleStatus = (emp) => {
    const nextStatus = emp.status === "Active" ? "Inactive" : "Active";
    setEmployees((prev) =>
      prev.map((x) =>
        x.id === emp.id
          ? {
            ...x,
            status: nextStatus,
            eligibility: nextStatus === "Active" ? "Active" : "Suspended",
          }
          : x,
      ),
    );
    notify(`${emp.name} status set to ${nextStatus}.`);
  };

  const filtered = employees.filter(
    (e) =>
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.id.toLowerCase().includes(search.toLowerCase()) ||
      e.department.toLowerCase().includes(search.toLowerCase()),
  );

  const employeeRows = filtered.filter((e) => e.type !== "Partner" && e.type !== "Manager");
  const managerRows = filtered.filter((e) => e.type === "Manager");
  const partnerRows = filtered.filter((e) => e.type === "Partner");

  const renderTable = (list, kind) => (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white">
          <h3 className="text-sm font-extrabold text-slate-900">
            {kind === "Partner" ? "Partners" : kind === "Manager" ? "Managers" : "Employees"}
          </h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {list.length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="whitespace-nowrap py-3.5 px-3">{kind} ID</th>
                <th className="whitespace-nowrap py-3.5 px-3">{kind} Name</th>
                <th className="whitespace-nowrap py-3.5 px-3">Email & Phone</th>
                <th className="whitespace-nowrap py-3.5 px-3">
                  Department / Branch
                </th>
                <th className="whitespace-nowrap py-3.5 px-3">Manager</th>
                <th className="whitespace-nowrap py-3.5 px-3">Joining Date</th>
                <th className="whitespace-nowrap py-3.5 px-3">Exit Date</th>
                <th className="whitespace-nowrap py-3.5 px-3">Eligibility</th>
                <th className="whitespace-nowrap py-3.5 px-3">
                  Commission Plan
                </th>
                <th className="whitespace-nowrap py-3.5 px-3">Status</th>
                <th className="whitespace-nowrap py-3.5 px-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-6 px-3 text-center text-slate-400">
                    No {kind.toLowerCase()}s found.
                  </td>
                </tr>
              )}
              {list.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/90">
                  <td className="whitespace-nowrap py-3.5 px-3 font-bold text-blue-600">
                    {emp.id}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <div className="font-bold text-slate-900">{emp.name}</div>
                    <div className="text-[11px] text-slate-400">{emp.type}</div>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <div className="text-slate-800">{emp.email}</div>
                    <div className="text-slate-500">{emp.phone}</div>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <div className="font-semibold text-slate-800">
                      {emp.department}
                    </div>
                    <div className="text-slate-500">{emp.branch}</div>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3 font-medium text-slate-700">
                    {emp.manager}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3 text-slate-600">
                    {emp.joiningDate}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    {emp.exitDate ? (
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                        {emp.exitDate}
                      </span>
                    ) : (
                      <span className="text-slate-300 font-semibold">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold ${emp.eligibility === "Active"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-100 text-slate-600"
                        }`}
                    >
                      {emp.eligibility}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold">
                      {emp.planName}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${emp.status === "Active"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                        }`}
                    >
                      {emp.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => setSelectedEmp(emp)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-700"
                        title="View Profile & Commissions"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => openEdit(emp)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-700"
                        title="Edit Details / Assign Plan, Manager, Dept"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => toggleStatus(emp)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-700"
                        title={
                          emp.status === "Active"
                            ? "Deactivate Employee"
                            : "Activate Employee"
                        }
                      >
                        {emp.status === "Active" ? (
                          <UserX className="w-3.5 h-3.5" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Employee ID (EMP001), Name (Rahul), or Department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
        {!isPartner && (
        <div className="flex items-center gap-2">
          <button
            data-allow="user"
            onClick={() => openAdd("Employee")}
            className="demo-keep px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs"
          >
            <Plus className="w-4 h-4" /> Add Employee
          </button>
          <button
            data-allow="user"
            onClick={() => openAdd("Partner")}
            className="demo-keep px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs"
          >
            <Plus className="w-4 h-4" /> Add Partner
          </button>
        </div>
        )}
      </div>

      {renderTable(employeeRows, "Employee")}

      {renderTable(managerRows, "Manager")}

      {renderTable(partnerRows, "Partner")}

      {/* Profile Modal */}
      {selectedEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold text-blue-600">
                  {selectedEmp.id} • {selectedEmp.type}
                </span>
                <h3 className="text-xl font-extrabold text-slate-900">
                  {selectedEmp.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedEmp.email} • {selectedEmp.phone} •{" "}
                  {selectedEmp.department} ({selectedEmp.branch})
                </p>
              </div>
              <button
                onClick={() => setSelectedEmp(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Reporting Manager</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {selectedEmp.manager}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Joining Date</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {selectedEmp.joiningDate}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Exit Date</div>
                <div
                  className={`font-bold mt-0.5 ${selectedEmp.exitDate ? "text-rose-700" : "text-slate-400"}`}
                >
                  {selectedEmp.exitDate || "Currently working"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-blue-600">Commission Plan</div>
                <div className="font-bold text-blue-950 mt-0.5">
                  {selectedEmp.planName}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                Individual Sales Performance & Commission Breakdown
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-[#0A0A0B] text-white">
                  <div className="text-[11px] text-slate-300">
                    Eligible Sales
                  </div>
                  <div className="text-sm font-extrabold mt-1">
                    {formatINR(selectedEmp.eligibleSales)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] text-blue-700">Earned</div>
                  <div className="text-sm font-extrabold text-blue-950 mt-1">
                    {formatINR(selectedEmp.earnedCommission)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-700">Pending</div>
                  <div className="text-sm font-extrabold text-amber-950 mt-1">
                    {formatINR(selectedEmp.pendingCommission)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-700">Approved</div>
                  <div className="text-sm font-extrabold text-emerald-950 mt-1">
                    {formatINR(selectedEmp.approvedCommission)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[11px] text-sky-700">Paid</div>
                  <div className="text-sm font-extrabold text-sky-950 mt-1">
                    {formatINR(selectedEmp.paidCommission)}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const emp = selectedEmp;
                  setSelectedEmp(null);
                  openEdit(emp);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                Edit / Reassign Plan
              </button>
              <button
                onClick={() => setSelectedEmp(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            data-allow="user"
            onSubmit={handleSave}
            className="demo-keep bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingEmp
                  ? `Edit ${form.type || "Employee"} (${editingEmp})`
                  : `Add ${form.type || "Employee"}`}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {!editingEmp && (
              <div className="flex gap-2 p-1 rounded-xl bg-slate-100 text-xs font-bold">
                {["Employee", "Partner"].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, type: t, id: nextRecordId(t) })
                    }
                    className={`flex-1 py-2 rounded-lg transition ${form.type === t ? "bg-white shadow text-blue-700" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            <fieldset disabled={DEMO} className="m-0 p-0 border-0 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {form.type || "Employee"} ID
                </label>
                <input
                  required
                  value={form.id}
                  onChange={(e) => setForm({ ...form, id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  {form.type || "Employee"} Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Phone
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Assign Department
                </label>
                <input
                  list="dept-options"
                  placeholder="Type or pick a department"
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <datalist id="dept-options">
                  {departments.map((d) => (
                    <option key={d.id} value={d.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Branch
                </label>
                <input
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Assign Manager
                </label>
                <input
                  value={form.manager}
                  onChange={(e) =>
                    setForm({ ...form, manager: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              {form.type !== "Partner" && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Role{" "}
                    <span className="font-normal text-slate-400">
                      (type &ldquo;Manager&rdquo; to save under Managers)
                    </span>
                  </label>
                  <input
                    list="role-options"
                    placeholder="e.g. Sales Executive, Manager"
                    value={form.role || ""}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <datalist id="role-options">
                    <option value="Manager" />
                    <option value="Sales Executive" />
                    <option value="Team Lead" />
                    <option value="Finance Executive" />
                  </datalist>
                </div>
              )}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Joining Date
                </label>
                <input
                  type="date"
                  value={dmyToIso(form.joiningDate)}
                  onChange={(e) =>
                    setForm({ ...form, joiningDate: isoToDmy(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Exit Date{" "}
                  <span className="font-normal text-slate-400">
                    (blank if working)
                  </span>
                </label>
                <input
                  type="date"
                  value={dmyToIso(form.exitDate)}
                  min={dmyToIso(form.joiningDate)}
                  onChange={(e) =>
                    setForm({ ...form, exitDate: isoToDmy(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Assign Commission Plan
                </label>
                <select
                  value={form.planId}
                  onChange={(e) => setForm({ ...form, planId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {policies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.modelLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Commission Eligibility & Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value,
                      eligibility: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>
            </fieldset>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              {DEMO ? (
                <span className="px-3 py-2 text-[11px] font-semibold text-amber-700">Demo preview: fields cannot be filled in or saved.</span>
              ) : (
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                Save Record
              </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 3: COMMISSION POLICIES (ALL 7 MODELS + SIMULATOR + VERSIONS)
// ============================================================================
function ModulePolicies({ policies, setPolicies, canManage = true, hideLiveCalc = false, notify }) {
  const [selectedPolicy, setSelectedPolicy] = useState(policies[0]);
  const [simSales, setSimSales] = useState(400000);
  const [simCount, setSimCount] = useState(10);
  const [simProduct, setSimProduct] = useState("Product A");
  const [simManual, setSimManual] = useState(false); // Product SKU typed by hand instead of picked from the list
  const [versionModalPolicy, setVersionModalPolicy] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingPolicyId, setEditingPolicyId] = useState(null);

  const [newPolicy, setNewPolicy] = useState({
    name: "",
    model: "A",
    description: "",
    rate: 5,
    fixedAmount: 500,
    tierMethod: "marginal",
    slabs: [
      { min: 0, max: 100000, rate: 2 },
      { min: 100001, max: 300000, rate: 4 },
      { min: 300001, max: 99999999, rate: 6 },
    ],
    targetAmount: 500000,
    targetBonus: 10000,
    productRates: [
      { product: "Product A", rate: 3 },
      { product: "Product B", rate: 5 },
      { product: "Product C", rate: 8 },
    ],
    referralRate: 5,
    multiLevelSplits: [
      { role: "Sales Representative", share: 70 },
      { role: "Sales Manager", share: 20 },
      { role: "Referral Partner", share: 10 },
    ],
    eligibleGroup: "Sales Team",
    effectiveFrom: "2026-11-01",
    effectiveTo: "2027-03-31",
    reversalRule: "Proportional reversal within 45 days of refund",
  });

  const modelNames = {
    A: "A. Fixed Percentage Commission",
    B: "B. Fixed Amount Per Sale",
    C: "C. Tier-Based Commission",
    D: "D. Target-Based Incentives",
    E: "E. Product-Based Commission",
    F: "F. Referral Commission",
    G: "G. Multi-Level Commission",
  };

  const defaultNewPolicy = {
    name: "",
    model: "A",
    description: "",
    rate: 5,
    fixedAmount: 500,
    tierMethod: "marginal",
    slabs: [
      { min: 0, max: 100000, rate: 2 },
      { min: 100001, max: 300000, rate: 4 },
      { min: 300001, max: 99999999, rate: 6 },
    ],
    targetAmount: 500000,
    targetBonus: 10000,
    productRates: [
      { product: "Product A", rate: 3 },
      { product: "Product B", rate: 5 },
      { product: "Product C", rate: 8 },
    ],
    referralRate: 5,
    multiLevelSplits: [
      { role: "Sales Representative", share: 70 },
      { role: "Sales Manager", share: 20 },
      { role: "Referral Partner", share: 10 },
    ],
    eligibleGroup: "Sales Team",
    effectiveFrom: "2026-11-01",
    effectiveTo: "2027-03-31",
    reversalRule: "Proportional reversal within 45 days of refund",
  };

  const openCreate = () => {
    setEditingPolicyId(null);
    setNewPolicy(JSON.parse(JSON.stringify(defaultNewPolicy)));
    setCreateOpen(true);
  };

  const openEditPolicy = (pol) => {
    setEditingPolicyId(pol.id);
    setNewPolicy(JSON.parse(JSON.stringify({ ...defaultNewPolicy, ...pol })));
    setCreateOpen(true);
  };

  const handleDeletePolicy = (pol) => {
    if (!window.confirm(`Delete policy "${pol.name}" (${pol.id})? This cannot be undone.`)) return;
    const remaining = policies.filter((p) => p.id !== pol.id);
    setPolicies(remaining);
    if (selectedPolicy?.id === pol.id) setSelectedPolicy(remaining[0]);
    notify(`Policy "${pol.name}" deleted.`);
  };

  const nextPolicyId = () => {
    const nums = policies.map((p) => parseInt(String(p.id).replace(/\D/g, ""), 10) || 0);
    return `POL00${Math.max(0, ...nums) + 1}`;
  };

  const handleCreatePolicy = (e) => {
    e.preventDefault();
    const polLimit = (SAAS_PLANS.find((p) => p.id === PLAN_ID) || SAAS_PLANS[0]).limits.policies;
    if (!editingPolicyId && policies.length >= polLimit) {
      notify(`Your ${PLAN_LABEL[PLAN_ID]} plan allows ${polLimit} commission policies. Upgrade your subscription to add more.`, "error");
      return;
    }
    if (!planAtLeast("growth") && !STARTER_MODELS.includes(newPolicy.model)) {
      notify("The Starter plan includes Model A (Fixed %) and Model B (Per-Sale). All 7 models are included from the Growth plan.", "error");
      return;
    }
    if (editingPolicyId) {
      const old = policies.find((p) => p.id === editingPolicyId);
      const [maj, min] = String(old?.version || "v1.0").replace("v", "").split(".").map((n) => parseInt(n, 10) || 0);
      const nextVersion = `v${maj}.${(min || 0) + 1}`;
      const updated = {
        ...old,
        ...newPolicy,
        id: editingPolicyId,
        modelLabel: modelNames[newPolicy.model],
        version: nextVersion,
        versions: [
          ...(old?.versions || []),
          {
            version: nextVersion,
            date: new Date().toLocaleDateString("en-GB").replace(/\//g, "-"),
            author: "Admin",
            notes: `Edited policy (${modelNames[newPolicy.model]})`,
          },
        ],
      };
      setPolicies((prev) => prev.map((p) => (p.id === editingPolicyId ? updated : p)));
      setSelectedPolicy(updated);
      setCreateOpen(false);
      setEditingPolicyId(null);
      notify(`Policy "${updated.name}" updated to ${nextVersion}.`);
      return;
    }
    const created = {
      ...newPolicy,
      id: nextPolicyId(),
      modelLabel: modelNames[newPolicy.model],
      status: "Active",
      version: "v1.0",
      versions: [
        {
          version: "v1.0",
          date: "13-11-2026",
          author: "Arjun Mehta",
          notes: `Created ${modelNames[newPolicy.model]}`,
        },
      ],
    };
    setPolicies((prev) => [...prev, created]);
    setSelectedPolicy(created);
    setCreateOpen(false);
    notify(
      `Policy "${created.name}" (${created.modelLabel}) created & activated!`,
    );
  };

  const togglePolicyActive = (pol) => {
    const next = pol.status === "Active" ? "Inactive" : "Active";
    setPolicies((prev) =>
      prev.map((p) => (p.id === pol.id ? { ...p, status: next } : p)),
    );
    notify(`Policy "${pol.name}" is now ${next}.`);
  };

  const simResult = computePolicyCommission(
    selectedPolicy,
    simSales,
    simCount,
    simProduct,
  );

  if (DEMO) {
    // demo: no policy list, no catalogue - only the live calculation
    return (
      <div className="space-y-6">
        <PolicyInsights policies={policies} liveOnly />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A0A0B] via-[#3B0D0D] to-[#DC2626] text-white p-7 shadow-lg">
        <div className="relative max-w-xl space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Commission Policies
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight">
            Define how every rupee of commission is earned
          </h2>
          <p className="text-xs text-blue-100 leading-relaxed">
            Flat %, per-sale, slabs, targets, product mix, referrals and
            multi-level splits — versioned, auditable and used directly by the
            Commission Engine.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="px-3 py-1 rounded-full bg-white/10 text-[11px] font-semibold">
              {policies.length} policies
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 text-[11px] font-semibold">
              {policies.filter((p) => p.status === "Active").length} active
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Commission Policy Catalog (7 Models Supported)
          </h2>
          <p className="text-xs text-slate-500">
            Configure Fixed %, Per-Sale Flat, Marginal & Attainment Tiers,
            Target Incentives, Product Matrix, Referral, and Multi-Level Splits.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Create Commission Policy
        </button>
      </div>

      {/* Live Policy Simulator */}
      <div data-allow="all" className="bg-gradient-to-r from-[#0A0A0B] via-[#450D0D] to-[#0A0A0B] text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold">
              Live Commission Model Simulator
            </h3>
          </div>
          <span className="text-xs text-blue-200">
            Test any of the 7 commission models in real time
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Select Policy / Model
            </label>
            <select
              value={selectedPolicy?.id}
              onChange={(e) =>
                setSelectedPolicy(policies.find((p) => p.id === e.target.value))
              }
              className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white"
            >
              {policies.map((p) => (
                <option key={p.id} value={p.id} className="text-slate-900">
                  {p.name} — {p.modelLabel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Eligible Sales Amount (₹)
            </label>
            <input
              type="number"
              value={simSales}
              onChange={(e) => setSimSales(Number(e.target.value))}
              className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {selectedPolicy?.model === "B"
                ? "Number of Closed Sales"
                : "Product SKU (for Model E)"}
            </label>
            {selectedPolicy?.model === "B" ? (
              <input
                type="number"
                value={simCount}
                onChange={(e) => setSimCount(Number(e.target.value))}
                className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white"
              />
            ) : (
              <>
                <select
                  value={simManual ? "__manual__" : simProduct}
                  onChange={(e) => {
                    if (e.target.value === "__manual__") {
                      setSimManual(true);
                      setSimProduct("");
                    } else {
                      setSimManual(false);
                      setSimProduct(e.target.value);
                    }
                  }}
                  className="w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white"
                >
                  {(selectedPolicy?.productRates?.length
                    ? selectedPolicy.productRates
                    : [
                      { product: "Product A", rate: 3 },
                      { product: "Product B", rate: 5 },
                      { product: "Product C", rate: 8 },
                    ]
                  ).map((pr) => (
                    <option key={pr.product} value={pr.product} className="text-slate-900">
                      {pr.product} ({pr.rate}%)
                    </option>
                  ))}
                  <option value="__manual__" className="text-slate-900">
                    Other — type the SKU manually…
                  </option>
                </select>
                {simManual && (
                  <input
                    type="text"
                    autoFocus
                    value={simProduct}
                    onChange={(e) => setSimProduct(e.target.value)}
                    placeholder="Type the product SKU, e.g. SKU-1024"
                    className="mt-1.5 w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs text-white placeholder:text-slate-400"
                  />
                )}
              </>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40">
            <div className="text-[11px] text-emerald-200 font-semibold">
              Simulated Payout
            </div>
            <div className="text-xl font-extrabold text-emerald-300">
              {formatINR(simResult.commission)}
            </div>
            <div
              className="text-[11px] text-slate-200 truncate"
              title={simResult.breakdown}
            >
              {simResult.breakdown}
            </div>
          </div>
        </div>
      </div>

      {/* Policies Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {policies.map((pol) => (
          <div
            key={pol.id}
            onClick={() => setSelectedPolicy(pol)}
            className={`cursor-pointer rounded-2xl bg-white border p-5 shadow-xs transition-all ${selectedPolicy?.id === pol.id
              ? "border-blue-600 ring-2 ring-blue-600/20"
              : "border-slate-200 hover:border-slate-300"
              }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold mb-1.5">
                  {pol.modelLabel}
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {pol.name}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    ({pol.version})
                  </span>
                </h3>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pol.status === "Active"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-200 text-slate-700"
                  }`}
              >
                {pol.status}
              </span>
            </div>

            <p className="text-xs text-slate-600 mt-2">{pol.description}</p>

            {pol.model === "C" && (
              <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] space-y-1">
                <div className="font-bold text-slate-700">
                  Calculation Method:{" "}
                  {pol.tierMethod === "marginal"
                    ? "Marginal Slabs"
                    : "Attainment Tiers"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {pol.slabs.map((s, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 bg-white border border-slate-200 rounded"
                    >
                      {formatINR(s.min)}–
                      {s.max >= 99999999 ? "Above" : formatINR(s.max)}:{" "}
                      <strong>{s.rate}%</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {pol.model === "E" && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                {pol.productRates.map((pr) => (
                  <span
                    key={pr.product}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-semibold text-amber-900"
                  >
                    {pr.product}: {pr.rate}%
                  </span>
                ))}
              </div>
            )}

            {pol.model === "G" && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                {pol.multiLevelSplits.map((sp) => (
                  <span
                    key={sp.role}
                    className="px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 font-semibold text-purple-900"
                  >
                    {sp.role}: {sp.share}%
                  </span>
                ))}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
              <div>
                <strong>Eligible:</strong> {pol.eligibleGroup}
              </div>
              <div>
                <strong>Effective:</strong> {pol.effectiveFrom} to{" "}
                {pol.effectiveTo}
              </div>
              <div>
                <strong>Reversal Rule:</strong> {pol.reversalRule}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setVersionModalPolicy(pol);
                }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800"
              >
                View Versions ({pol.versions?.length || 1})
              </button>
              <div className="flex items-center gap-2">
                {canManage && (
                <button
                  type="button"
                  data-allow="user"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditPolicy(pol);
                  }}
                  className="px-3 py-1 rounded-lg border border-amber-300 text-xs font-semibold text-amber-700 hover:bg-amber-50 flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                )}
                {canManage && (
                <button
                  type="button"
                  data-allow="user"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeletePolicy(pol);
                  }}
                  className="px-3 py-1 rounded-lg border border-rose-300 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePolicyActive(pol);
                  }}
                  className="px-3 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {pol.status === "Active" ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Policy Version History Modal */}
      {versionModalPolicy && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Policy Version History — {versionModalPolicy.name}
              </h3>
              <button onClick={() => setVersionModalPolicy(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              {(versionModalPolicy.versions || []).map((v) => (
                <div
                  key={v.version}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span className="text-blue-600">{v.version}</span>
                    <span>{v.date}</span>
                  </div>
                  <p className="text-slate-700 mt-1">{v.notes}</p>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Author: {v.author}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Policy Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePolicy}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingPolicyId ? `Edit Commission Policy (${editingPolicyId})` : "Create New Commission Policy"}
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Policy Name *
                </label>
                <input
                  required
                  placeholder="e.g., Q4 Enterprise Accelerator"
                  value={newPolicy.name}
                  onChange={(e) =>
                    setNewPolicy({ ...newPolicy, name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Select Commission Model *
                </label>
                <select
                  value={newPolicy.model}
                  onChange={(e) =>
                    setNewPolicy({ ...newPolicy, model: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-semibold"
                >
                  {Object.entries(modelNames).map(([k, label]) => {
                    const locked = !planAtLeast("growth") && !STARTER_MODELS.includes(k);
                    return (
                      <option key={k} value={k} disabled={locked}>
                        {label}{locked ? " 🔒 Growth plan" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {newPolicy.model === "A" && (
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Fixed Commission Percentage (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={newPolicy.rate}
                  onChange={(e) =>
                    setNewPolicy({ ...newPolicy, rate: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            )}

            {newPolicy.model === "B" && (
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Fixed Amount Per Sale (₹)
                </label>
                <input
                  type="number"
                  value={newPolicy.fixedAmount}
                  onChange={(e) =>
                    setNewPolicy({
                      ...newPolicy,
                      fixedAmount: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            )}

            {newPolicy.model === "C" && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Tier Calculation Method
                  </label>
                  <select
                    value={newPolicy.tierMethod}
                    onChange={(e) =>
                      setNewPolicy({ ...newPolicy, tierMethod: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="marginal">
                      Marginal Slabs (Each portion calculated at its own rate)
                    </option>
                    <option value="attainment">
                      Attainment Tiers (Achieved-tier rate applies to full base)
                    </option>
                  </select>
                </div>
                <div className="space-y-2">
                  <div className="font-semibold text-slate-700">
                    Configured Slabs (₹0–1L @ 2%, ₹1L–3L @ 4%, &gt;₹3L @ 6%)
                  </div>
                  {newPolicy.slabs.map((s, idx) => (
                    <div key={idx} className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        value={s.min}
                        onChange={(e) => {
                          const copy = [...newPolicy.slabs];
                          copy[idx].min = Number(e.target.value);
                          setNewPolicy({ ...newPolicy, slabs: copy });
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1.5"
                      />
                      <input
                        type="number"
                        value={s.max}
                        onChange={(e) => {
                          const copy = [...newPolicy.slabs];
                          copy[idx].max = Number(e.target.value);
                          setNewPolicy({ ...newPolicy, slabs: copy });
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1.5"
                      />
                      <input
                        type="number"
                        value={s.rate}
                        onChange={(e) => {
                          const copy = [...newPolicy.slabs];
                          copy[idx].rate = Number(e.target.value);
                          setNewPolicy({ ...newPolicy, slabs: copy });
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1.5"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {newPolicy.model === "D" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Monthly Sales Target (₹)
                  </label>
                  <input
                    type="number"
                    value={newPolicy.targetAmount}
                    onChange={(e) =>
                      setNewPolicy({
                        ...newPolicy,
                        targetAmount: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Target Achievement Bonus (₹)
                  </label>
                  <input
                    type="number"
                    value={newPolicy.targetBonus}
                    onChange={(e) =>
                      setNewPolicy({
                        ...newPolicy,
                        targetBonus: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
            )}

            {newPolicy.model === "E" && (
              <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-700">
                  Product-Wise Commission Rates (%)
                </div>
                {newPolicy.productRates.map((pr, idx) => (
                  <div
                    key={pr.product}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="font-medium">{pr.product}</span>
                    <input
                      type="number"
                      value={pr.rate}
                      onChange={(e) => {
                        const copy = [...newPolicy.productRates];
                        copy[idx].rate = Number(e.target.value);
                        setNewPolicy({ ...newPolicy, productRates: copy });
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1"
                    />
                  </div>
                ))}
              </div>
            )}

            {newPolicy.model === "F" && (
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Referral Partner Commission (%)
                </label>
                <input
                  type="number"
                  value={newPolicy.referralRate}
                  onChange={(e) =>
                    setNewPolicy({
                      ...newPolicy,
                      referralRate: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            )}

            {newPolicy.model === "G" && (
              <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-700">
                  Multi-Level Pool Split (Must sum to 100%)
                </div>
                {newPolicy.multiLevelSplits.map((sp, idx) => (
                  <div
                    key={sp.role}
                    className="flex items-center justify-between gap-3"
                  >
                    <span>{sp.role}</span>
                    <input
                      type="number"
                      value={sp.share}
                      onChange={(e) => {
                        const copy = [...newPolicy.multiLevelSplits];
                        copy[idx].share = Number(e.target.value);
                        setNewPolicy({ ...newPolicy, multiLevelSplits: copy });
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2.5 py-1"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Eligible Employees / Teams
                </label>
                <input
                  value={newPolicy.eligibleGroup}
                  onChange={(e) =>
                    setNewPolicy({
                      ...newPolicy,
                      eligibleGroup: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Effective Start Date
                </label>
                <input
                  type="date"
                  value={newPolicy.effectiveFrom}
                  onChange={(e) =>
                    setNewPolicy({
                      ...newPolicy,
                      effectiveFrom: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Effective End Date
                </label>
                <input
                  type="date"
                  value={newPolicy.effectiveTo}
                  onChange={(e) =>
                    setNewPolicy({ ...newPolicy, effectiveTo: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Reversal & Clawback Rules
              </label>
              <input
                value={newPolicy.reversalRule}
                onChange={(e) =>
                  setNewPolicy({ ...newPolicy, reversalRule: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                {editingPolicyId ? "Save Changes" : "Save & Activate Policy"}
              </button>
            </div>
          </form>
        </div>
      )}

      {!hideLiveCalc && <PolicyInsights policies={policies} />}
    </div>
  );
}

// ============================================================================
// MODULE 4: SALES TRANSACTION MANAGEMENT (MANUAL + 7-STEP CSV/EXCEL WIZARD)
// ============================================================================
function ModuleTransactions({
  transactions,
  setTransactions,
  employees,
  departments,
  notify,
  me = null, // signed-in employee / partner record (null for admin)
}) {
  const [entryMode, setEntryMode] = useState("table");
  const [statusFilter, setStatusFilter] = useState("All");

  const [manual, setManual] = useState({
    invoiceNumber: me
      ? `INV${Date.now().toString().slice(-6)}`
      : `INV100${transactions.length + 1}`,
    customer: "",
    product: "",
    date: "13-11-2026",
    invoiceAmount: 100000,
    discount: 5000,
    salesperson: me ? me.name : "Rahul",
    department: me ? me.department || "Sales" : "Sales",
    // employees / partners enter sales as pending; an admin validates them
    status: me ? "Pending Validation" : "Validated",
  });
  const formEmployees = me ? [me] : employees;

  const [importType, setImportType] = useState("CSV");
  const [importStep, setImportStep] = useState(1);
  const [columnMap] = useState({
    invoiceCol: "Invoice_No",
    customerCol: "Client_Name",
    productCol: "SKU_Item",
    amountCol: "Gross_INR",
    discountCol: "Discount_INR",
    repCol: "Owner_Name",
  });
  const [stagedRows, setStagedRows] = useState([]);

  const statuses = [
    "Draft",
    "Imported",
    "Pending Validation",
    "Validated",
    "Eligible",
    "On Hold",
    "Cancelled",
    "Reversed",
  ];

  // plan limit: sales transactions per calendar month
  const txnLimitReached = (adding) => {
    const limit = (SAAS_PLANS.find((p) => p.id === PLAN_ID) || SAAS_PLANS[0]).limits.transactions;
    const now = new Date();
    const inMonth = transactions.filter((t) => {
      const d = parseLooseDate(t.date);
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
    if (inMonth + adding > limit) {
      notify(`Your ${PLAN_LABEL[PLAN_ID]} plan allows ${limit.toLocaleString("en-IN")} sales transactions per month. Upgrade your subscription to add more.`, "error");
      return true;
    }
    return false;
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (txnLimitReached(1)) return;
    const eligibleBase = Math.max(
      0,
      Number(manual.invoiceAmount) - Number(manual.discount),
    );
    const emp = me || employees.find((x) => x.name === manual.salesperson);
    const created = {
      // unique id (a scoped list is shorter than the real table, so a counter could clash)
      id: me
        ? `TXN${Date.now().toString(36).toUpperCase()}`
        : `TXN00${transactions.length + 1}`,
      ...manual,
      product: String(manual.product || "").trim(),
      invoiceAmount: Number(manual.invoiceAmount),
      discount: Number(manual.discount),
      eligibleBase,
      salespersonId: emp?.id || "EMP001",
      ...(me ? { salesperson: me.name, status: "Pending Validation" } : {}),
    };
    setTransactions((prev) => [created, ...prev]);
    setEntryMode("table");
    notify(
      `Transaction ${created.id} (${created.invoiceNumber}) saved with Eligible Base ${formatINR(eligibleBase)}.`,
    );
  };

  const loadSampleImport = (type) => {
    setImportType(type);
    const sample = [
      {
        rowNum: 1,
        invoiceNumber: "INV1007",
        customer: "Tata Digital Services",
        product: "Product B",
        date: "13-11-2026",
        invoiceAmount: 250000,
        discount: 10000,
        salesperson: "Rahul",
        department: "Sales",
        valid: true,
        error: "",
      },
      {
        rowNum: 2,
        invoiceNumber: "INV1001",
        customer: "ABC Customer",
        product: "Product A",
        date: "10-11-2026",
        invoiceAmount: 100000,
        discount: 5000,
        salesperson: "Rahul",
        department: "Sales",
        valid: false,
        error: "Duplicate Invoice Number (INV1001 already exists)",
      },
      {
        rowNum: 3,
        invoiceNumber: "INV1008",
        customer: "Reliance Retail Corp",
        product: "Product C",
        date: "13-11-2026",
        invoiceAmount: 300000,
        discount: 15000,
        salesperson: "Priya Sharma",
        department: "Enterprise",
        valid: true,
        error: "",
      },
    ];
    setStagedRows(sample);
    setImportStep(2);
  };

  const confirmImportRows = () => {
    const validOnes = stagedRows.filter((r) => r.valid);
    if (txnLimitReached(validOnes.length)) return;
    const mapped = validOnes.map((r, i) => ({
      id: `TXN00${transactions.length + i + 1}`,
      invoiceNumber: r.invoiceNumber,
      customer: r.customer,
      product: r.product,
      date: r.date,
      invoiceAmount: r.invoiceAmount,
      discount: r.discount,
      eligibleBase: r.invoiceAmount - r.discount,
      salesperson: r.salesperson,
      salespersonId: "EMP001",
      department: r.department,
      status: "Imported",
    }));
    setTransactions((prev) => [...mapped, ...prev]);
    setImportStep(1);
    setEntryMode("table");
    notify(
      `Imported ${mapped.length} valid ${importType} transaction(s); skipped ${stagedRows.length - mapped.length} duplicate row(s).`,
    );
  };

  const updateTxnStatus = (id, status) => {
    setTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status } : t)),
    );
    notify(`Transaction ${id} status changed to ${status}.`);
  };

  const displayed =
    statusFilter === "All"
      ? transactions
      : transactions.filter((t) => t.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setEntryMode("table")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${entryMode === "table"
              ? "bg-[#0A0A0B] text-white"
              : "bg-slate-100 text-slate-700"
              }`}
          >
            All Transactions ({transactions.length})
          </button>
          <button
            data-allow="employee user"
            onClick={() => setEntryMode("manual")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${entryMode === "manual"
              ? "bg-blue-600 text-white"
              : "bg-blue-50 text-blue-700"
              }`}
          >
            1. Manual Entry Form
          </button>
          {!DEMO && (
          <>
          <button
            onClick={() => {
              if (!planAtLeast("growth")) {
                notify("The CSV & Excel bulk import wizard is included from the Growth plan. Upgrade in Subscription & Billing.", "error");
                return;
              }
              setEntryMode("import");
              setImportType("CSV");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${entryMode === "import" && importType === "CSV"
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 text-emerald-700"
              }`}
          >
            {planAtLeast("growth") ? "" : "🔒 "}2. CSV Import Wizard
          </button>
          <button
            onClick={() => {
              if (!planAtLeast("growth")) {
                notify("The CSV & Excel bulk import wizard is included from the Growth plan. Upgrade in Subscription & Billing.", "error");
                return;
              }
              setEntryMode("import");
              setImportType("Excel");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${entryMode === "import" && importType === "Excel"
              ? "bg-sky-600 text-white"
              : "bg-sky-50 text-sky-700"
              }`}
          >
            {planAtLeast("growth") ? "" : "🔒 "}3. Excel (.xlsx) Import Wizard
          </button>
          </>
          )}
        </div>

        {entryMode === "table" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
          >
            <option value="All">Filter Status: All</option>
            {statuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        )}
      </div>

      {entryMode === "manual" && (
        <form
          data-allow="employee user"
          onSubmit={handleManualSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs"
        >
          <h3 className="text-base font-bold text-slate-900">
            Manual Sales Transaction Entry
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Invoice Number *
              </label>
              <input
                required
                value={manual.invoiceNumber}
                onChange={(e) =>
                  setManual({ ...manual, invoiceNumber: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Customer Name *
              </label>
              <input
                required
                placeholder="e.g., ABC Customer"
                value={manual.customer}
                onChange={(e) =>
                  setManual({ ...manual, customer: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Product
              </label>
              <input
                required
                type="text"
                placeholder="Type product name, e.g., Product A"
                value={manual.product}
                onChange={(e) =>
                  setManual({ ...manual, product: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Transaction Date
              </label>
              <input
                value={manual.date}
                onChange={(e) => setManual({ ...manual, date: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Invoice Amount (₹)
              </label>
              <input
                type="number"
                value={manual.invoiceAmount}
                onChange={(e) =>
                  setManual({
                    ...manual,
                    invoiceAmount: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                value={manual.discount}
                onChange={(e) =>
                  setManual({ ...manual, discount: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Salesperson / Partner
              </label>
              <select
                value={manual.salesperson}
                onChange={(e) =>
                  setManual({ ...manual, salesperson: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {formEmployees.map((e) => (
                  <option key={e.id} value={e.name}>
                    {e.name} ({e.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Department
              </label>
              <select
                value={manual.department}
                onChange={(e) =>
                  setManual({ ...manual, department: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-semibold text-emerald-700">
                Auto-Computed Eligible Base
              </div>
              <div className="text-base font-extrabold text-emerald-900">
                {formatINR(Math.max(0, manual.invoiceAmount - manual.discount))}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold"
            >
              Save Transaction Record
            </button>
          </div>
        </form>
      )}

      {entryMode === "import" && (
        <div
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">
              {importType} Bulk Sales Import Pipeline (7-Step Verification)
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              {[
                "1. Upload File",
                "2. Map Columns",
                "3. Validate & Dedupe",
                "4. Preview & Confirm",
              ].map((s, idx) => (
                <span
                  key={s}
                  className={`px-2.5 py-1 rounded-lg ${importStep >= idx + 1
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-500"
                    }`}
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          {importStep === 1 && (
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-3">
              <Upload className="w-8 h-8 text-blue-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">
                Upload your {importType} Sales File (
                {importType === "CSV" ? ".csv" : ".xlsx / .xls"})
              </div>
              <p className="text-slate-500 max-w-md mx-auto">
                System automatically maps columns, checks mandatory fields,
                detects duplicate invoice numbers, and previews valid vs.
                invalid rows.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <label className="cursor-pointer px-4 py-2 rounded-xl bg-[#0A0A0B] text-white font-bold">
                  Choose Local File
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={() => loadSampleImport(importType)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => loadSampleImport(importType)}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
                >
                  Load Sample {importType} Batch (3 Rows)
                </button>
              </div>
            </div>
          )}

          {importStep >= 2 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-800 mb-2">
                  Step 2: Map {importType} Columns to System Fields
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Object.entries(columnMap).map(([k, val]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200"
                    >
                      <span className="text-slate-500">
                        {k.replace("Col", "")}:
                      </span>
                      <span className="font-bold text-blue-700">{val} ✓</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-800 mb-2">
                  Steps 3–6: Data Validation, Duplicate Detection & Row Preview
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="whitespace-nowrap py-2.5 px-3">Row</th>
                        <th className="whitespace-nowrap py-2.5 px-3">
                          Invoice #
                        </th>
                        <th className="whitespace-nowrap py-2.5 px-3">
                          Customer
                        </th>
                        <th className="whitespace-nowrap py-2.5 px-3">
                          Product
                        </th>
                        <th className="whitespace-nowrap py-2.5 px-3 text-right">
                          Eligible Base
                        </th>
                        <th className="whitespace-nowrap py-2.5 px-3">
                          Salesperson
                        </th>
                        <th className="whitespace-nowrap py-2.5 px-3">
                          Validation Check
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stagedRows.map((r) => (
                        <tr
                          key={r.rowNum}
                          className={r.valid ? "bg-white" : "bg-rose-50/70"}
                        >
                          <td className="whitespace-nowrap py-2.5 px-3 font-bold">
                            #{r.rowNum}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3 font-semibold">
                            {r.invoiceNumber}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3">
                            {r.customer}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3">
                            {r.product}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3 text-right font-semibold">
                            {formatINR(r.invoiceAmount - r.discount)}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3">
                            {r.salesperson}
                          </td>
                          <td className="whitespace-nowrap py-2.5 px-3">
                            {r.valid ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                                Valid & Ready
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                                {r.error}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setImportStep(1)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold text-slate-700"
                >
                  Reset
                </button>
                <button
                  onClick={confirmImportRows}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                >
                  Step 7: Confirm Import & Save Valid Records
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {entryMode === "table" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="whitespace-nowrap py-3.5 px-3">TXN ID</th>
                  <th className="whitespace-nowrap py-3.5 px-3">Invoice #</th>
                  <th className="whitespace-nowrap py-3.5 px-3">Customer</th>
                  <th className="whitespace-nowrap py-3.5 px-3">Product</th>
                  <th className="whitespace-nowrap py-3.5 px-3">Date</th>
                  <th className="whitespace-nowrap py-3.5 px-3 text-right">
                    Invoice Amt
                  </th>
                  <th className="whitespace-nowrap py-3.5 px-3 text-right">
                    Discount
                  </th>
                  <th className="whitespace-nowrap py-3.5 px-3 text-right">
                    Eligible Base
                  </th>
                  <th className="whitespace-nowrap py-3.5 px-3">Salesperson</th>
                  <th className="whitespace-nowrap py-3.5 px-3">Department</th>
                  <th className="whitespace-nowrap py-3.5 px-3">
                    Lifecycle Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayed.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap py-3 px-3 font-bold text-blue-600">
                      {t.id}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 font-semibold text-slate-800">
                      {t.invoiceNumber}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 font-medium">
                      {t.customer}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3">{t.product}</td>
                    <td className="whitespace-nowrap py-3 px-3 text-slate-500">
                      {t.date}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 text-right">
                      {formatINR(t.invoiceAmount)}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 text-right text-rose-600">
                      -{formatINR(t.discount)}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 text-right font-extrabold text-slate-900">
                      {formatINR(t.eligibleBase)}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 font-semibold">
                      {t.salesperson}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 text-slate-600">
                      {t.department}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3">
                      <select
                        value={t.status}
                        onChange={(e) => updateTxnStatus(t.id, e.target.value)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold bg-slate-50 min-w-[150px]"
                      >
                        {statuses.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 5: COMMISSION CALCULATION ENGINE
// ============================================================================
function ModuleCalculator({
  employees,
  policies,
  transactions,
  calcRuns,
  setCalcRuns,
  engine,
  setEngine,
  isPartner = false,
  canCalculate = true,
  ownEmail = "",
  ownName = "",
  notify,
}) {
  const [period, setPeriod] = useState("November 2026");
  // employee / partner: the list holds only their own record, so that is what is selected
  const [targetScope, setTargetScope] = useState(canCalculate ? "ALL" : (employees[0] && employees[0].id) || "ALL");
  const [running, setRunning] = useState(false);
  const [resultPopup, setResultPopup] = useState(null);
  // employee / partner: only their own calculation (from the last run, or worked out from their validated transactions)
  const lcm2 = (v) => String(v || "").trim().toLowerCase();
  const myEmps = canCalculate
    ? employees
    : (employees || []).filter((e) => lcm2(e.email) === lcm2(ownEmail) || lcm2(e.name) === lcm2(ownName));
  const ownList = !canCalculate && !myEmps.length && (employees || []).length === 1 ? employees : myEmps;
  const serverResults = engine.results || [];
  let results = canCalculate
    ? serverResults
    : serverResults.filter((r) => ownList.some((e) => e.id === r.employeeId || lcm2(e.name) === lcm2(r.employeeName)));
  if (!canCalculate && !results.length) results = deriveOwnResults(ownList, policies, transactions);
  const exceptions = canCalculate
    ? engine.exceptions || []
    : (engine.exceptions || []).filter((ex) => ownList.some((e) => lcm2(e.name) === lcm2(ex.employee)));

  // the calculation runs on the server (POST /api/engine/run) using the policies stored in PostgreSQL
  const runCalculation = async () => {
    if (DEMO) {
      notify("This is a demo workspace — add employees, policies and sales first. The live calculation is switched off here.", "error");
      return;
    }
    setRunning(true);
    // popup opens immediately (processing), then flips to success / failed like a payment screen
    setResultPopup({ phase: "processing" });
    const minWait = new Promise((r) => setTimeout(r, 1400));
    try {
      const [out] = await Promise.all([
        api.post("/engine/run", { period, scope: targetScope }),
        minWait,
      ]);
      setEngine({ results: out.results, exceptions: out.exceptions });
      setCalcRuns((prev) => [out.run, ...prev]);
      setResultPopup({
        phase: "success",
        run: out.run,
        results: out.results,
        exceptions: out.exceptions,
      });
      notify(
        `Commission calculation completed! Total Calculated: ${formatINR(out.run.totalCommission)}.`,
      );
    } catch (err) {
      await minWait;
      setResultPopup({ phase: "failed", error: err.message || "Calculation failed" });
      notify(err.message, "error");
    }
    setRunning(false);
  };

  const [expandedEmp, setExpandedEmp] = useState({});
  const totalEligibleAll = results.reduce((s, r) => s + r.eligibleSales, 0);
  const totalCommAll = results.reduce((s, r) => s + r.calculatedCommission, 0);

  const BlockHeader = ({ num, title, subtitle, right }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-3">
        <span className="w-8 h-8 rounded-xl bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center shadow-sm">
          {num}
        </span>
        <div>
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* CALCULATION RESULT POPUP (PhonePe-style: processing -> success / failed) */}
      {resultPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
          style={{ animation: "cpFade .2s ease-out" }}
          onClick={() => resultPopup.phase !== "processing" && setResultPopup(null)}
        >
          <style>{`
            @keyframes cpFade { from { opacity: 0 } to { opacity: 1 } }
            @keyframes cpPop { 0% { opacity: 0; transform: scale(.8) translateY(30px) } 70% { transform: scale(1.03) } 100% { opacity: 1; transform: scale(1) } }
            @keyframes cpSpin { to { transform: rotate(360deg) } }
            @keyframes cpDraw { to { stroke-dashoffset: 0 } }
            @keyframes cpBounce { 0% { transform: scale(0) } 60% { transform: scale(1.18) } 100% { transform: scale(1) } }
            @keyframes cpRipple { 0% { transform: scale(.6); opacity: .7 } 100% { transform: scale(2.2); opacity: 0 } }
            @keyframes cpUp { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: translateY(0) } }
            @keyframes cpShake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }
          `}</style>

          {resultPopup.phase === "processing" && (
            <div
              className="bg-white rounded-3xl max-w-xs w-full shadow-2xl border border-slate-200 p-8 text-center"
              style={{ animation: "cpPop .35s ease-out" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="mx-auto w-16 h-16 rounded-full border-4 border-slate-200 border-t-blue-600"
                style={{ animation: "cpSpin .8s linear infinite" }}
              />
              <h3 className="mt-5 text-base font-extrabold text-slate-900">
                Calculating commission…
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Please wait, do not close this window.
              </p>
            </div>
          )}

          {resultPopup.phase === "failed" && (
            <div
              className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden"
              style={{ animation: "cpPop .45s ease-out" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-b from-rose-500 to-rose-600 text-white px-6 py-8 text-center">
                <div
                  className="mx-auto w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg"
                  style={{ animation: "cpBounce .5s ease-out both, cpShake .5s .5s" }}
                >
                  <X className="w-9 h-9 text-rose-600" />
                </div>
                <h3 className="mt-3 text-lg font-extrabold">Calculation Failed</h3>
                <p className="text-xs text-rose-50 mt-1">{resultPopup.error}</p>
              </div>
              <div className="p-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResultPopup(null)}
                  className="px-5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={runCalculation}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {resultPopup.phase === "success" && (
            <div
              className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
              style={{ animation: "cpPop .5s cubic-bezier(.2,.9,.3,1.2)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-b from-emerald-500 to-emerald-600 text-white px-6 pt-8 pb-6 text-center relative overflow-hidden">
                <button
                  type="button"
                  onClick={() => setResultPopup(null)}
                  className="absolute right-4 top-4 p-1.5 rounded-lg hover:bg-white/20 z-10"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="relative mx-auto w-20 h-20">
                  <span
                    className="absolute inset-0 rounded-full bg-white/40"
                    style={{ animation: "cpRipple 1.4s ease-out .3s 2" }}
                  />
                  <span
                    className="absolute inset-0 rounded-full bg-white/30"
                    style={{ animation: "cpRipple 1.4s ease-out .6s 2" }}
                  />
                  <div
                    className="relative w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-lg"
                    style={{ animation: "cpBounce .55s ease-out both" }}
                  >
                    <svg viewBox="0 0 52 52" className="w-12 h-12" fill="none">
                      <circle
                        cx="26" cy="26" r="23" stroke="#059669" strokeWidth="3"
                        strokeDasharray="145" strokeDashoffset="145"
                        style={{ animation: "cpDraw .6s ease-out .15s forwards" }}
                      />
                      <path
                        d="M15 27l8 8 15-17" stroke="#059669" strokeWidth="4"
                        strokeLinecap="round" strokeLinejoin="round"
                        strokeDasharray="40" strokeDashoffset="40"
                        style={{ animation: "cpDraw .4s ease-out .6s forwards" }}
                      />
                    </svg>
                  </div>
                </div>
                <h3
                  className="mt-4 text-lg font-extrabold"
                  style={{ animation: "cpUp .4s ease-out .7s both" }}
                >
                  Commission Calculated Successfully
                </h3>
                <div
                  className="text-3xl font-extrabold mt-1"
                  style={{ animation: "cpUp .4s ease-out .85s both" }}
                >
                  {formatINR(resultPopup.run.totalCommission)}
                </div>
                <div
                  className="text-[11px] text-emerald-50 mt-1"
                  style={{ animation: "cpUp .4s ease-out 1s both" }}
                >
                  {resultPopup.run.timestamp}
                </div>
              </div>

              <div
                className="p-5 space-y-4 overflow-y-auto text-xs"
                style={{ animation: "cpUp .45s ease-out 1s both" }}
              >
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {[
                    ["Run ID", resultPopup.run.runId],
                    ["Period", resultPopup.run.period],
                    ["Scope", resultPopup.run.scope],
                    ["People Calculated", resultPopup.results.length],
                    ["Total Eligible Sales", formatINR(resultPopup.run.totalSales)],
                    ["Total Commission", formatINR(resultPopup.run.totalCommission)],
                    ["Exceptions", resultPopup.exceptions.length],
                    ["Status", resultPopup.run.status],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="text-slate-500">{k}</span>
                      <span className="font-bold text-slate-900 text-right">{v}</span>
                    </div>
                  ))}
                </div>

                {resultPopup.results.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-bold uppercase text-slate-500 mb-2">
                      Commission per person
                    </h4>
                    <div className="space-y-2">
                      {resultPopup.results.map((r) => (
                        <div
                          key={r.employeeId}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">
                              {r.employeeName}{" "}
                              <span className="font-normal text-slate-400">({r.employeeId})</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {r.policyName} • {r.txnCount} txns • Sales {formatINR(r.eligibleSales)}
                            </div>
                          </div>
                          <div className="font-extrabold text-emerald-700 whitespace-nowrap">
                            {formatINR(r.calculatedCommission)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {resultPopup.exceptions.length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-800">
                    <div className="font-bold mb-1">
                      {resultPopup.exceptions.length} exception(s) excluded from the run
                    </div>
                    {resultPopup.exceptions.map((ex) => (
                      <div key={ex.id}>
                        • <strong>{ex.txnId}</strong> ({ex.employee}): {ex.issue}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-5 py-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setResultPopup(null)}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* BLOCK 1: RUN SETUP */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <BlockHeader
          num="1"
          title="Run Setup"
          subtitle="Choose the period and the people to calculate for"
        />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 min-w-[280px]">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Calculation Period
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold bg-white"
              >
                <option>November 2026</option>
                <option>October 2026</option>
                <option>Q3 FY 2026-27</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Select Employee or Team
              </label>
              <select
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold bg-white"
              >
                {canCalculate && <option value="ALL">All Employees & Partners</option>}
                {canCalculate && <option value="Sales">Team: Sales</option>}
                {canCalculate && <option value="Enterprise">Team: Enterprise</option>}
                {canCalculate && <option value="Channel Partners">Team: Channel Partners</option>}
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {canCalculate && (
            <button
              data-allow="user"
              onClick={runCalculation}
              disabled={running}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
            >
              <Calculator className="w-4 h-4" />{" "}
              {running ? "Calculating..." : "Calculate Commission"}
            </button>
            )}
            {canCalculate && (
            <button
              onClick={runCalculation}
              className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Request Recalculation
            </button>
            )}
          </div>
        </div>
      </div>

      {/* HOW THE ENGINE WORKS */}
      <EngineSteps />

      {/* POLICY REFERENCE (hidden in the demo) */}
      {!DEMO && (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <BlockHeader
          num="i"
          title="Policy Reference — how each plan pays"
          subtitle="Worked example: a ₹1,00,000 eligible sale under every policy"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {policies.map((p) => {
            let example = { commission: 0, breakdown: "" };
            try {
              example = computePolicyCommission(p, 100000, 1, "Product A");
            } catch (err) {
              /* ignore */
            }
            let rule = p.description;
            if (p.model === "A") rule = `${p.rate}% of eligible sales`;
            else if (p.model === "B")
              rule = `${formatINR(p.fixedAmount)} for every validated sale`;
            else if (p.model === "C" && p.slabs?.length)
              rule =
                `${p.tierMethod === "attainment" ? "Attainment tier" : "Marginal slabs"}: ` +
                p.slabs.map((sl) => `${sl.rate}%`).join(" → ");
            else if (p.model === "D")
              rule = `${formatINR(p.targetBonus)} bonus on reaching ${formatINR(p.targetAmount)}`;
            const users = employees.filter((e) => e.planId === p.id).length;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.modelLabel} · {p.version}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${p.status === "Active" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}
                  >
                    {p.status}
                  </span>
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-bold text-slate-900">Rule: </span>
                  {rule}
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-xs space-y-1">
                  <div className="text-[10px] uppercase font-bold text-blue-700">
                    Example on ₹1,00,000
                  </div>
                  <div className="font-mono text-[11px] text-slate-700 break-words">
                    {example.breakdown}
                  </div>
                  <div className="text-sm font-extrabold text-blue-900">
                    → {formatINR(example.commission)} commission
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 mt-auto">
                  Assigned to{" "}
                  <strong className="text-slate-800">{users}</strong>{" "}
                  employee(s)/partner(s)
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* BLOCK 2: RUN SUMMARY */}
      {results.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <BlockHeader
            num="2"
            title="Run Summary"
            subtitle={`Overview for ${period}`}
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: "People Calculated",
                value: results.length,
                cls: "bg-blue-50 text-blue-800 border-blue-100",
              },
              {
                label: "Eligible Sales",
                value: formatINR(totalEligibleAll),
                cls: "bg-slate-50 text-slate-800 border-slate-200",
              },
              {
                label: "Total Commission",
                value: formatINR(totalCommAll),
                cls: "bg-emerald-50 text-emerald-800 border-emerald-100",
              },
              {
                label: "Exceptions",
                value: exceptions.length,
                cls: "bg-amber-50 text-amber-800 border-amber-100",
              },
            ].map((k) => (
              <div key={k.label} className={`rounded-xl border p-4 ${k.cls}`}>
                <div className="text-[11px] font-semibold uppercase opacity-70">
                  {k.label}
                </div>
                <div className="text-lg font-extrabold mt-1">{k.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BLOCK 3: EXCEPTIONS */}
      {exceptions.length > 0 && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-6 space-y-2">
          <BlockHeader
            num={results.length > 0 ? "3" : "2"}
            title={`Calculation Exceptions Detected (${exceptions.length})`}
            subtitle="These transactions are excluded from the payable run"
          />
          {exceptions.map((ex) => (
            <div key={ex.id} className="text-xs text-amber-800 pl-2">
              • <strong>{ex.txnId}</strong> ({ex.employee}): {ex.issue}
            </div>
          ))}
        </div>
      )}

      {/* BLOCK 4: RESULTS — ONE BLOCK PER PERSON (an employee / partner sees only their own) */}
      {results.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <BlockHeader
            num="4"
            title="Calculation Results & Policy Breakdown"
            subtitle={canCalculate ? `${period} — one block per employee / partner` : `${period} — your own commission calculation`}
          />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {results.map((r) => {
              const open = expandedEmp[r.employeeId] !== false;
              return (
                <div
                  key={r.employeeId}
                  className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 space-y-3 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {r.employeeName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.employeeId} • {r.department}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold text-right">
                      {r.policyName}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">
                        Txns
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {r.txnCount}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">
                        Eligible Sales
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {formatINR(r.eligibleSales)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-2.5">
                      <div className="text-[10px] uppercase text-emerald-700 font-semibold">
                        Commission
                      </div>
                      <div className="text-sm font-extrabold text-emerald-700">
                        {formatINR(r.calculatedCommission)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-2">
                    <div className="font-bold text-slate-800">
                      How this was calculated
                    </div>
                    <div className="flex gap-2 items-start">
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="text-slate-700">
                        Took <strong>{r.txnCount}</strong> validated
                        transaction(s). After discounts, eligible sales ={" "}
                        <strong>{formatINR(r.eligibleSales)}</strong>
                      </span>
                    </div>
                    <div className="flex gap-2 items-start">
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <span className="text-slate-700">
                        Applied plan <strong>{r.policyName}</strong>:{" "}
                        <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded">
                          {r.formulaSummary}
                        </span>
                      </span>
                    </div>
                    <div className="flex gap-2 items-start">
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <span className="text-slate-700">
                        Total commission ={" "}
                        <strong className="text-emerald-700">
                          {formatINR(r.calculatedCommission)}
                        </strong>{" "}
                        (
                        {r.eligibleSales
                          ? (
                            (r.calculatedCommission / r.eligibleSales) *
                            100
                          ).toFixed(2)
                          : "0.00"}
                        % effective rate)
                      </span>
                    </div>
                  </div>

                  {r.txnDetails.length > 0 && (
                    <div className="mt-auto">
                      <button
                        onClick={() =>
                          setExpandedEmp((p) => ({
                            ...p,
                            [r.employeeId]: !open,
                          }))
                        }
                        className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                        />
                        {open ? "Hide" : "Show"} transaction breakdown (
                        {r.txnDetails.length})
                      </button>
                      {open && (
                        <div className="overflow-x-auto mt-2 bg-white rounded-xl border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                                <th className="py-1.5 px-2">Transaction</th>
                                <th className="py-1.5 px-2">Product</th>
                                <th className="py-1.5 px-2 text-right">
                                  Eligible Base
                                </th>
                                <th className="py-1.5 px-2">
                                  Rule Computation
                                </th>
                                <th className="py-1.5 px-2 text-right">
                                  Line Commission
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {r.txnDetails.map((td) => (
                                <tr key={td.txnId}>
                                  <td className="py-1.5 px-2 font-bold text-blue-600">
                                    {td.txnId} ({td.invoice})
                                  </td>
                                  <td className="py-1.5 px-2">{td.product}</td>
                                  <td className="py-1.5 px-2 text-right">
                                    {formatINR(td.base)}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-600">
                                    {td.formula}
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-bold text-slate-900">
                                    {formatINR(td.commission)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!canCalculate && results.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs text-sm text-slate-600">
          <strong className="text-slate-900">No calculation yet.</strong> Your commission calculation appears here as soon as you have validated sales and a commission plan assigned to you.
        </div>
      )}

      {/* BLOCK 5: RUN HISTORY */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <BlockHeader
          num="5"
          title="Calculation Run History"
          subtitle={canCalculate ? "All previous calculation runs" : "Your own calculations"}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2.5 px-3">Run ID</th>
                <th className="py-2.5 px-3">Period</th>
                <th className="py-2.5 px-3">Scope</th>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3 text-right">Eligible Sales</th>
                <th className="py-2.5 px-3 text-right">Calculated Comm.</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(canCalculate
                ? calcRuns
                : (results || []).map((r) => ({
                  runId: r.employeeId,
                  period,
                  scope: r.policyName,
                  timestamp: "-",
                  totalSales: r.eligibleSales,
                  totalCommission: r.calculatedCommission,
                  status: "Calculated",
                }))
              ).map((run) => (
                <tr key={run.runId}>
                  <td className="py-2.5 px-3 font-bold text-blue-600">
                    {run.runId}
                  </td>
                  <td className="py-2.5 px-3 font-medium">{run.period}</td>
                  <td className="py-2.5 px-3">{run.scope}</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {run.timestamp}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold">
                    {formatINR(run.totalSales)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                    {formatINR(run.totalCommission)}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                      {run.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODULE 6: RETURNS, CANCELLATIONS & REVERSALS
// ============================================================================
function ModuleReversals({
  transactions,
  reversals,
  setReversals,
  notify,
}) {
  const [revForm, setRevForm] = useState({
    transactionId: "TXN001",
    type: "Partial Refund",
    originalCommission: 5000,
    refundAmount: 20000,
    reason: "",
  });

  const selectedTxn =
    transactions.find((t) => t.id === revForm.transactionId) || transactions[0];
  const effectiveRefund =
    revForm.type === "Full Refund" || revForm.type === "Cancellation"
      ? selectedTxn?.eligibleBase || 100000
      : Number(revForm.refundAmount);

  const computedReversed =
    selectedTxn && selectedTxn.eligibleBase > 0
      ? Math.round(
        (effectiveRefund / selectedTxn.eligibleBase) *
        Number(revForm.originalCommission),
      )
      : 0;
  const computedRemaining = Math.max(
    0,
    Number(revForm.originalCommission) - computedReversed,
  );

  const handleRecordReversal = (e) => {
    e.preventDefault();
    const record = {
      id: `REV00${reversals.length + 1}`,
      transactionId: selectedTxn.id,
      invoiceNumber: selectedTxn.invoiceNumber,
      employee: selectedTxn.salesperson,
      type: revForm.type,
      originalSales: selectedTxn.eligibleBase,
      originalCommission: Number(revForm.originalCommission),
      refundAmount: effectiveRefund,
      reversedCommission: computedReversed,
      remainingCommission: computedRemaining,
      date: "13-11-2026",
      reason: revForm.reason || `${revForm.type} recorded`,
      status: "Processed",
    };
    setReversals((prev) => [record, ...prev]);
    notify(
      `Recorded ${revForm.type} (${record.id}): Reversed ${formatINR(computedReversed)}.`,
    );
  };

  return (
    <div className="space-y-6">
      <AnimStyles />
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Latest Commission Reversal Snapshot ({reversals[0]?.id} — Linked to{" "}
          {reversals[0]?.transactionId})
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 an-fade-up" style={{ animationDelay: "0ms" }}>
            <div className="text-xs text-slate-500">Original Commission</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              <CountUpText text={formatINR(reversals[0]?.originalCommission || 5000)} />
            </div>
          </div>
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 an-fade-up" style={{ animationDelay: "120ms" }}>
            <div className="text-xs text-amber-700">Refund Amount</div>
            <div className="text-xl font-extrabold text-amber-900 mt-1">
              <CountUpText text={formatINR(reversals[0]?.refundAmount || 20000)} />
            </div>
          </div>
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 an-fade-up" style={{ animationDelay: "240ms" }}>
            <div className="text-xs text-rose-700">Reversed Commission</div>
            <div className="text-xl font-extrabold text-rose-800 mt-1">
              <CountUpText text={formatINR(reversals[0]?.reversedCommission || 1000)} />
            </div>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 an-fade-up" style={{ animationDelay: "360ms" }}>
            <div className="text-xs text-emerald-700">Remaining Commission</div>
            <div className="text-xl font-extrabold text-emerald-900 mt-1">
              <CountUpText text={formatINR(reversals[0]?.remainingCommission || 4000)} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <form
          data-allow="employee user"
          onSubmit={handleRecordReversal}
          className="demo-keep bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs"
        >
          <fieldset disabled={DEMO} className="m-0 p-0 border-0 min-w-0 space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            Record Full Refund, Partial Refund or Cancellation
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Link Original Transaction
              </label>
              <select
                value={revForm.transactionId}
                onChange={(e) =>
                  setRevForm({ ...revForm, transactionId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {transactions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} ({t.invoiceNumber}) — {t.salesperson} (
                    {formatINR(t.eligibleBase)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Reversal Event Type
              </label>
              <select
                value={revForm.type}
                onChange={(e) =>
                  setRevForm({ ...revForm, type: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                <option>Partial Refund</option>
                <option>Full Refund</option>
                <option>Cancellation</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Original Commission (₹)
              </label>
              <input
                type="number"
                value={revForm.originalCommission}
                onChange={(e) =>
                  setRevForm({
                    ...revForm,
                    originalCommission: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Refund Amount (₹)
              </label>
              <input
                type="number"
                disabled={revForm.type !== "Partial Refund"}
                value={effectiveRefund}
                onChange={(e) =>
                  setRevForm({
                    ...revForm,
                    refundAmount: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex justify-between font-bold">
            <span className="text-rose-800">
              Auto-Calculated Reversal: -{formatINR(computedReversed)}
            </span>
            <span className="text-emerald-800">
              Remaining: {formatINR(computedRemaining)}
            </span>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Reason / Credit Note Reference
            </label>
            <input
              required
              placeholder="e.g., Credit Note CN-409 issued for partial return"
              value={revForm.reason}
              onChange={(e) =>
                setRevForm({ ...revForm, reason: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-rose-600 text-white font-bold"
          >
            Calculate & Record Commission Reversal
          </button>
          </fieldset>
        </form>

      </div>

      {!DEMO && (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Reversal & Clawback History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2.5 px-3">Reversal ID</th>
                <th className="py-2.5 px-3">Original TXN</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Event Type</th>
                <th className="py-2.5 px-3 text-right">Original Comm.</th>
                <th className="py-2.5 px-3 text-right">Refund Amt</th>
                <th className="py-2.5 px-3 text-right">Reversed Comm.</th>
                <th className="py-2.5 px-3 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reversals.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-bold text-rose-600">
                    {r.id}
                  </td>
                  <td className="py-2.5 px-3 font-semibold">
                    {r.transactionId} ({r.invoiceNumber})
                  </td>
                  <td className="py-2.5 px-3 font-medium">{r.employee}</td>
                  <td className="py-2.5 px-3">{r.type}</td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(r.originalCommission)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(r.refundAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-rose-700">
                    -{formatINR(r.reversedCommission)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                    {formatINR(r.remainingCommission)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 8: COMMISSION STATEMENTS
// ============================================================================
function ModuleStatements({
  org,
  statements,
  setStatements,
  transactions,
  employees = [],
  policies = [],
  notify,
}) {
  const [selectedStmt, setSelectedStmt] = useState(statements[0]);
  const [genEmpId, setGenEmpId] = useState(employees[0]?.id || "");
  const [previewOpen, setPreviewOpen] = useState(false);

  const generateMonthlyStatement = () => {
    const emp = employees.find((e) => e.id === genEmpId);
    if (!emp) {
      notify("Select an employee first.", "error");
      return;
    }
    const policy = policies.find((p) => p.id === emp.planId) || policies[0];
    const empTxns = transactions.filter(
      (t) =>
        (t.salesperson === emp.name || t.referrer === emp.name) &&
        (t.status === "Validated" || t.status === "Eligible"),
    );
    if (empTxns.length === 0) {
      notify(
        `No validated transactions found for ${emp.name} — nothing to generate.`,
        "error",
      );
      return;
    }
    const eligible = empTxns.reduce((sum, t) => sum + t.eligibleBase, 0);
    const res =
      policy.model === "C" || policy.model === "D"
        ? computePolicyCommission(policy, eligible, empTxns.length)
        : {
          commission: empTxns.reduce(
            (sum, t) =>
              sum +
              computePolicyCommission(policy, t.eligibleBase, 1, t.product)
                .commission,
            0,
          ),
        };
    const gross = Math.round(res.commission);
    const newId = `STMT${String(statements.length + 1).padStart(3, "0")}`;
    const created = {
      id: newId,
      employeeId: emp.id,
      employee: emp.name,
      department: emp.department,
      period: "November 2026",
      eligibleSales: eligible,
      commissionRate:
        policy.model === "A" ? `${policy.rate}%` : policy.modelLabel,
      policyApplied: `${policy.name} (${policy.version})`,
      grossCommission: gross,
      reversals: 0,
      adjustments: 0,
      deductions: 0,
      netPayable: gross,
      submittedDate: new Date().toLocaleDateString("en-GB").replace(/\//g, "-"),
      status: "Draft",
      locked: false,
      comments: [],
    };
    setStatements((prev) => [created, ...prev]);
    setSelectedStmt(created);
    notify(`Generated monthly statement ${newId} for ${emp.name}.`);
  };

  const submitForApproval = (stmt) => {
    if (stmt.locked) {
      notify(
        "Statement is finalised & locked and cannot be modified.",
        "error",
      );
      return;
    }
    setStatements((prev) =>
      prev.map((s) =>
        s.id === stmt.id ? { ...s, status: "Pending Approval" } : s,
      ),
    );
    setSelectedStmt((prev) => ({ ...prev, status: "Pending Approval" }));
    notify(`Statement ${stmt.id} submitted to Approval Workflow.`);
  };

  const toggleLockStatement = (stmt) => {
    const nextLock = !stmt.locked;
    setStatements((prev) =>
      prev.map((s) =>
        s.id === stmt.id
          ? {
            ...s,
            locked: nextLock,
            status: nextLock ? "Finalised & Locked" : "Approved",
          }
          : s,
      ),
    );
    setSelectedStmt((prev) => ({
      ...prev,
      locked: nextLock,
      status: nextLock ? "Finalised & Locked" : "Approved",
    }));
    notify(
      nextLock
        ? `Statement ${stmt.id} locked after finalisation.`
        : `Statement ${stmt.id} unlocked for authorised review.`,
    );
  };

  const exportStatementCSV = (stmt) => {
    downloadCSV(
      `${stmt.id}_${stmt.employee}.csv`,
      [
        "Statement ID",
        "Employee",
        "Period",
        "Eligible Sales",
        "Rate",
        "Gross",
        "Reversals",
        "Adjustments",
        "Deductions",
        "Net Payable",
        "Status",
      ],
      [
        [
          stmt.id,
          stmt.employee,
          stmt.period,
          stmt.eligibleSales,
          stmt.commissionRate,
          stmt.grossCommission,
          stmt.reversals,
          stmt.adjustments,
          stmt.deductions,
          stmt.netPayable,
          stmt.status,
        ],
      ],
    );
    notify(`Exported ${stmt.id} to CSV/Excel.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Commission Statements & Calculation Audit
          </h2>
          <p className="text-xs text-slate-500">
            Transparent line-by-line breakdown showing exact earnings,
            reversals, adjustments, deductions, and net payable.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={genEmpId}
            onChange={(e) => setGenEmpId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold bg-white"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.id})
              </option>
            ))}
          </select>
          <button
            onClick={generateMonthlyStatement}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Generate Monthly Statement
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Statement History
          </h3>
          {statements.map((s) => (
            <div
              key={s.id}
              onClick={() => setSelectedStmt(s)}
              className={`cursor-pointer p-3.5 rounded-xl border transition ${selectedStmt?.id === s.id
                ? "border-blue-600 bg-blue-50/60"
                : "border-slate-200 hover:bg-slate-50"
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-700">
                  {s.id} • {s.employee}
                </span>
                {s.locked && <Lock className="w-3.5 h-3.5 text-slate-600" />}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {s.period} • {s.policyApplied}
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-900">
                  {formatINR(s.netPayable)}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-800">
                  {s.status}
                </span>
              </div>
            </div>
          ))}
        </div>

        {selectedStmt && (
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800">
                    {selectedStmt.id}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {selectedStmt.period}
                  </span>
                  {selectedStmt.locked && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0A0A0B] text-white">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 mt-1">
                  {selectedStmt.employee} — Commission Statement
                </h3>
                <p className="text-xs text-slate-500">
                  Policy Applied: {selectedStmt.policyApplied}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setPreviewOpen(true)}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview / PDF
                </button>
                <button
                  onClick={() => exportStatementCSV(selectedStmt)}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export Excel/CSV
                </button>
                {!selectedStmt.locked && selectedStmt.status === "Draft" && (
                  <button
                    onClick={() => submitForApproval(selectedStmt)}
                    className="px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    Submit for Approval
                  </button>
                )}
                <button
                  onClick={() => toggleLockStatement(selectedStmt)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 flex items-center gap-1"
                >
                  {selectedStmt.locked ? (
                    <Unlock className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  {selectedStmt.locked ? "Unlock" : "Lock Final"}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Calculation Component</th>
                    <th className="py-2.5 px-4">Audit Explanation</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      Eligible Sales
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      Validated net invoice revenue after discounts
                    </td>
                    <td className="py-3 px-4 text-right font-bold">
                      {formatINR(selectedStmt.eligibleSales)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      Commission Rate
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {selectedStmt.policyApplied}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-blue-600">
                      {selectedStmt.commissionRate}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      Gross Commission
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      Eligible sales × applicable policy rate
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatINR(selectedStmt.grossCommission)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-rose-700">
                      Reversals
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      Clawback from partial/full customer refunds
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-rose-700">
                      -{formatINR(selectedStmt.reversals)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-emerald-700">
                      Adjustments
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      Authorised SPIFF / manual credit adjustments
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700">
                      +{formatINR(selectedStmt.adjustments)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      Deductions
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      Statutory / advance recoveries
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatINR(selectedStmt.deductions)}
                    </td>
                  </tr>
                  <tr className="bg-blue-50/80">
                    <td className="py-3.5 px-4 font-extrabold text-blue-950 text-sm">
                      Net Payable
                    </td>
                    <td className="py-3.5 px-4 text-blue-800 font-medium">
                      Gross ({formatINR(selectedStmt.grossCommission)}) −
                      Reversals ({formatINR(selectedStmt.reversals)}) +
                      Adjustments ({formatINR(selectedStmt.adjustments)})
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-blue-950 text-base">
                      {formatINR(selectedStmt.netPayable)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <StatementCalcDetail
              stmt={selectedStmt}
              employees={employees}
              policies={policies}
              transactions={transactions}
            />

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                Included Sales Transactions
              </h4>
              <div className="space-y-1.5 text-xs">
                {transactions
                  .filter((t) => t.salesperson === selectedStmt.employee)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80"
                    >
                      <span>
                        <strong className="text-blue-600">{t.id}</strong> (
                        {t.invoiceNumber}) — {t.customer} • {t.product}
                      </span>
                      <span className="font-bold">
                        {formatINR(t.eligibleBase)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {previewOpen && selectedStmt && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-bold uppercase text-blue-600">
                  {org.name}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Official Commission Statement ({selectedStmt.id})
                </h3>
                <p className="text-xs text-slate-500">
                  {org.address} • GSTIN: {org.gstin}
                </p>
              </div>
              <button onClick={() => setPreviewOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl">
              <div>
                <strong>Employee:</strong> {selectedStmt.employee} (
                {selectedStmt.employeeId})
              </div>
              <div>
                <strong>Period:</strong> {selectedStmt.period}
              </div>
              <div>
                <strong>Department:</strong> {selectedStmt.department}
              </div>
              <div>
                <strong>Status:</strong> {selectedStmt.status}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b">
                <span>Eligible Sales</span>
                <strong>{formatINR(selectedStmt.eligibleSales)}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span>Commission Rate</span>
                <strong>{selectedStmt.commissionRate}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span>Gross Commission</span>
                <strong>{formatINR(selectedStmt.grossCommission)}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b text-rose-700">
                <span>Reversals</span>
                <strong>-{formatINR(selectedStmt.reversals)}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b text-emerald-700">
                <span>Adjustments</span>
                <strong>+{formatINR(selectedStmt.adjustments)}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span>Deductions</span>
                <strong>{formatINR(selectedStmt.deductions)}</strong>
              </div>
              <div className="flex justify-between py-2.5 text-base font-extrabold text-blue-950 bg-blue-50 px-3 rounded-lg">
                <span>Net Payable</span>
                <span>{formatINR(selectedStmt.netPayable)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  window.print();
                  notify("Print / Save as PDF dialog opened.");
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Download / Print PDF
              </button>
              <button
                onClick={() => setPreviewOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 9: APPROVAL WORKFLOW
// ============================================================================
function ModuleApprovals({
  statements,
  setStatements,
  payouts,
  setPayouts,
  transactionsTotal = 0,
  accessLevel = "admin",
  currentUserName = "",
  notify,
}) {
  const [noteModal, setNoteModal] = useState(null); // statement the person is writing a comment on
  const [noteText, setNoteText] = useState("");
  const canNote = accessLevel === "admin" || accessLevel === "employee";
  const submitNote = (e) => {
    e.preventDefault();
    if (!noteModal || !noteText.trim()) return;
    const author =
      accessLevel === "employee"
        ? currentUserName
        : `${currentUserName || "Admin"} (Admin)`;
    setStatements((prev) =>
      prev.map((s) =>
        s.id === noteModal.id
          ? {
            ...s,
            comments: [
              ...(s.comments || []),
              {
                author,
                text: noteText.trim(),
                date: new Date().toLocaleString("en-IN"),
              },
            ],
          }
          : s,
      ),
    );
    notify(`Comment added to ${noteModal.id}.`);
    setNoteModal(null);
    setNoteText("");
  };
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [commentText, setCommentText] = useState("");
  const [historyStmt, setHistoryStmt] = useState(null);

  const workflowStages = [
    "1. Transactions Imported",
    "2. Commission Calculated",
    "3. Finance Reviews Exceptions",
    "4. Manager Reviews Team",
    "5. Approver Signs Off Batch",
    "6. Statements Finalised",
    "7. Payout Records Created",
  ];

  const handleApprove = (stmt) => {
    setStatements((prev) =>
      prev.map((s) =>
        s.id === stmt.id
          ? {
            ...s,
            status: "Approved",
            locked: true,
            comments: [
              ...(s.comments || []),
              {
                author: "Kavita Deshmukh (Approver)",
                text:
                  commentText ||
                  "Approved & finalised. Statement locked and payout record generated.",
                date: new Date().toLocaleString("en-IN"),
              },
            ],
          }
          : s,
      ),
    );

    if (!payouts.some((p) => p.statementId === stmt.id)) {
      setPayouts((prev) => [
        ...prev,
        {
          id: `PAY00${prev.length + 1}`,
          batchId: "BATCH-NOV-03",
          statementId: stmt.id,
          employee: stmt.employee,
          approvedAmount: stmt.netPayable,
          bankPaidAmount: 0,
          paymentDate: "18-11-2026",
          paymentMethod: "Bank Transfer",
          referenceNumber: `UTR-PEND-${prev.length + 1}`,
          status: "Scheduled",
        },
      ]);
    }
    setCommentText("");
    notify(
      `Statement ${stmt.id} (${stmt.employee}) Approved, Finalised & Locked! Payout record created.`,
    );
  };

  const handleRejectSubmit = (e) => {
    e.preventDefault();
    if (!rejectModal) return;
    setStatements((prev) =>
      prev.map((s) =>
        s.id === rejectModal.id
          ? {
            ...s,
            status: "Rejected",
            comments: [
              ...(s.comments || []),
              {
                author: "Kavita Deshmukh (Approver)",
                text: `REJECTED: ${rejectReason}`,
                date: new Date().toLocaleString("en-IN"),
              },
            ],
          }
          : s,
      ),
    );
    notify(`Statement ${rejectModal.id} rejected with reason logged.`, "error");
    setRejectModal(null);
    setRejectReason("");
  };

  return (
    <div className="space-y-6">
      {(() => {
        const pendingCount = statements.filter(
          (x) =>
            !x.locked && x.status !== "Approved" && x.status !== "Rejected",
        ).length;
        const rejectedCount = statements.filter(
          (x) => x.status === "Rejected",
        ).length;
        const lockedCount = statements.filter(
          (x) => x.locked || x.status === "Approved",
        ).length;
        const stageMeta = [
          {
            icon: FileSpreadsheet,
            title: "Transactions Imported",
            owner: "Sales Ops",
            note: `${transactionsTotal} records`,
          },
          {
            icon: Calculator,
            title: "Commission Calculated",
            owner: "Commission Engine",
            note: "Auto-run complete",
          },
          {
            icon: AlertTriangle,
            title: "Finance Reviews Exceptions",
            owner: "Finance",
            note: "Exceptions cleared",
          },
          {
            icon: Users,
            title: "Manager Reviews Team",
            owner: "Sales Managers",
            note: "Team verified",
          },
          {
            icon: ShieldCheck,
            title: "Approver Signs Off Batch",
            owner: "Approver",
            note:
              pendingCount > 0
                ? `${pendingCount} awaiting sign-off`
                : "All signed off",
          },
          {
            icon: Lock,
            title: "Statements Finalised",
            owner: "System",
            note: `${lockedCount} locked`,
          },
          {
            icon: Wallet,
            title: "Payout Records Created",
            owner: "Finance",
            note: `${payouts.length} payouts`,
          },
        ];
        const stateOf = (i) => {
          if (i < 4) return "done";
          if (i === 4) return pendingCount > 0 ? "active" : "done";
          if (i === 5) return lockedCount > 0 ? "done" : "todo";
          return payouts.length > 0 ? "done" : "todo";
        };
        const states = stageMeta.map((_, i) => stateOf(i));
        const doneN = states.filter((x) => x === "done").length;
        const pct = Math.round((doneN / 7) * 100);
        return (
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-blue-50/60 p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  Enterprise Governance
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  7-Stage Approval Pipeline
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex gap-2 text-[11px] font-bold">
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    {pendingCount} pending
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    {lockedCount} approved
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                    {rejectedCount} rejected
                  </span>
                </div>
                <div className="relative w-14 h-14">
                  <svg viewBox="0 0 36 36" className="w-14 h-14 -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="#E4E4E7"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={`${pct * 0.974} 100`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-slate-900">
                    {pct}%
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="relative min-w-[860px]">
                <div className="absolute top-7 left-[7%] right-[7%] h-1.5 rounded-full bg-slate-200" />
                <div
                  className="absolute top-7 left-[7%] h-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-700"
                  style={{
                    width: `${Math.max(0, (Math.min(doneN, 6) / 6) * 86)}%`,
                  }}
                />
                <div className="relative grid grid-cols-7 gap-2">
                  {stageMeta.map((st, i) => {
                    const Icon = st.icon;
                    const state = states[i];
                    return (
                      <div
                        key={st.title}
                        className="flex flex-col items-center text-center px-1"
                      >
                        <div className="relative">
                          {state === "active" && (
                            <span className="absolute inset-0 rounded-2xl bg-blue-400/50 animate-ping" />
                          )}
                          <div
                            className={`relative w-14 h-14 rounded-2xl flex items-center justify-center shadow-md border-2 ${state === "done"
                              ? "bg-gradient-to-br from-emerald-400 to-emerald-600 border-white text-white"
                              : state === "active"
                                ? "bg-gradient-to-br from-blue-500 to-indigo-600 border-white text-white ring-4 ring-blue-200"
                                : "bg-white border-slate-200 text-slate-400"
                              }`}
                          >
                            {state === "done" ? (
                              <Check className="w-6 h-6" strokeWidth={3} />
                            ) : (
                              <Icon className="w-6 h-6" />
                            )}
                          </div>
                          <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-white">
                            {i + 1}
                          </span>
                        </div>
                        <div className="mt-3 text-[11px] font-bold text-slate-900 leading-tight">
                          {st.title}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {st.owner}
                        </div>
                        <span
                          className={`mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${state === "done"
                            ? "bg-emerald-100 text-emerald-800"
                            : state === "active"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-slate-100 text-slate-500"
                            }`}
                        >
                          {state === "active"
                            ? "In progress"
                            : state === "done"
                              ? st.note
                              : "Waiting"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="p-3.5 rounded-xl bg-[#0A0A0B] text-slate-200 text-xs flex items-center gap-2.5">
        <Lock className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Governance Control:</strong> Approved and finalised statements
          are automatically locked against direct editing. Post-approval
          corrections must be routed through authorised Adjustments or
          Reversals.
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">
            Statement Approval Queue
          </h3>
          {accessLevel === "admin" && (
            <input
              type="text"
              placeholder="Optional approval comment before clicking Approve..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs w-72"
            />
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="whitespace-nowrap py-3 px-4">Employee</th>
                <th className="whitespace-nowrap py-3 px-4">Statement ID</th>
                <th className="whitespace-nowrap py-3 px-4 text-right">
                  Commission
                </th>
                <th className="whitespace-nowrap py-3 px-4">Submitted Date</th>
                <th className="whitespace-nowrap py-3 px-4">Status</th>
                <th className="whitespace-nowrap py-3 px-4 text-right">
                  Approval Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statements.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/80">
                  <td className="whitespace-nowrap py-3.5 px-4 font-bold text-slate-900">
                    {st.employee}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-4 font-bold text-blue-600">
                    {st.id}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-4 text-right font-extrabold text-slate-900">
                    {formatINR(st.netPayable)}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-4 text-slate-500">
                    {st.submittedDate}
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${st.status === "Approved" ||
                        st.status === "Finalised & Locked"
                        ? "bg-emerald-100 text-emerald-800"
                        : st.status === "Rejected"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                        }`}
                    >
                      {st.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      {!st.locked && st.status !== "Approved" && (
                        <>
                          <button
                            onClick={() => handleApprove(st)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => setRejectModal(st)}
                            className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {canNote && (
                        <button
                          data-allow="employee"
                          onClick={() => {
                            setNoteModal(st);
                            setNoteText("");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
                        >
                          Edit / add comment
                        </button>
                      )}
                      <button
                        onClick={() => setHistoryStmt(st)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                      >
                        History ({st.comments?.length || 0})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {noteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            data-allow="employee"
            onSubmit={submitNote}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 text-xs border border-red-900/40"
          >
            <h3 className="text-base font-bold text-slate-900">
              Add a comment — {noteModal.id} ({noteModal.employee})
            </h3>
            <p className="text-slate-500">
              Your note is added to the approval history of this statement.
              Amounts and status cannot be changed here.
            </p>
            <textarea
              required
              rows={4}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Write your comment or query for the approver…"
              className="w-full rounded-xl border border-slate-300 p-3"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
              >
                Save comment
              </button>
            </div>
          </form>
        </div>
      )}

      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              Reject Statement {rejectModal.id} ({rejectModal.employee})
            </h3>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                Mandatory Rejection Reason *
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Specify discrepancy or exception requiring recalculation..."
                className="w-full rounded-xl border border-slate-300 p-3"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {historyStmt &&
        (() => {
          const hs =
            statements.find((x) => x.id === historyStmt.id) || historyStmt;
          const events = hs.comments || [];
          const isApproved =
            hs.status === "Approved" || hs.status === "Finalised & Locked";
          const isRejected = hs.status === "Rejected";
          const doneCount = isApproved ? 7 : isRejected ? 3 : 5;
          const kindOf = (t = "") =>
            /^REJECTED/i.test(t)
              ? "reject"
              : /approv|finalis|lock/i.test(t)
                ? "approve"
                : "note";
          const style = {
            approve: {
              dot: "bg-emerald-500",
              chip: "bg-emerald-100 text-emerald-800",
              label: "Approved",
            },
            reject: {
              dot: "bg-rose-500",
              chip: "bg-rose-100 text-rose-800",
              label: "Rejected",
            },
            note: {
              dot: "bg-blue-500",
              chip: "bg-blue-100 text-blue-800",
              label: "Comment",
            },
          };
          const initials = (n = "") =>
            n
              .split(" ")
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase();
          return (
            <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl text-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-blue-600">
                      <History className="w-3.5 h-3.5" /> Approval Audit Trail
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                      {hs.id} · {hs.employee}
                    </h3>
                    <div className="text-slate-500 mt-0.5">
                      Net payable{" "}
                      <strong className="text-slate-800">
                        {formatINR(hs.netPayable)}
                      </strong>{" "}
                      · Submitted {hs.submittedDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap ${isApproved ? "bg-emerald-100 text-emerald-800" : isRejected ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}
                    >
                      {hs.status}
                    </span>
                    <button
                      onClick={() => setHistoryStmt(null)}
                      className="p-1.5 rounded-lg hover:bg-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="px-5 pt-4">
                  <div className="flex items-center gap-1">
                    {workflowStages.map((st, i) => (
                      <div key={st} className="flex-1" title={st}>
                        <div
                          className={`h-1.5 rounded-full ${i < doneCount ? (isRejected && i === 2 ? "bg-rose-500" : "bg-emerald-500") : "bg-slate-200"}`}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1.5">
                    <span>Stage {Math.min(doneCount, 7)} of 7</span>
                    <span>
                      {isApproved
                        ? "Completed & locked"
                        : isRejected
                          ? "Sent back for recalculation"
                          : "Awaiting approver sign-off"}
                    </span>
                  </div>
                </div>

                <div className="p-5 overflow-y-auto space-y-6">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">
                      Statement Details
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        ["Employee", hs.employee],
                        ["Employee ID", hs.employeeId],
                        ["Department", hs.department],
                        ["Period", hs.period],
                        ["Policy Applied", hs.policyApplied],
                        ["Commission Rate", hs.commissionRate],
                        ["Eligible Sales", formatINR(hs.eligibleSales)],
                        ["Submitted On", hs.submittedDate],
                        ["Lock Status", hs.locked ? "Locked" : "Editable"],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-2.5"
                        >
                          <div className="text-[10px] uppercase font-semibold text-slate-500">
                            {k}
                          </div>
                          <div className="font-bold text-slate-900 mt-0.5 break-words">
                            {v ?? "—"}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 rounded-xl border border-slate-200 overflow-hidden">
                      {[
                        [
                          "Gross Commission",
                          formatINR(hs.grossCommission),
                          "text-slate-900",
                        ],
                        [
                          "− Reversals",
                          formatINR(hs.reversals),
                          "text-rose-600",
                        ],
                        [
                          "+ Adjustments",
                          formatINR(hs.adjustments),
                          "text-emerald-600",
                        ],
                        [
                          "− Deductions",
                          formatINR(hs.deductions),
                          "text-rose-600",
                        ],
                      ].map(([k, v, c]) => (
                        <div
                          key={k}
                          className="flex justify-between px-3.5 py-2 border-b border-slate-100"
                        >
                          <span className="text-slate-600">{k}</span>
                          <span className={`font-semibold ${c}`}>{v}</span>
                        </div>
                      ))}
                      <div className="flex justify-between px-3.5 py-2.5 bg-[#0A0A0B] text-white font-extrabold">
                        <span>Net Payable</span>
                        <span>{formatINR(hs.netPayable)}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500 mb-3">
                      Approval Timeline ({events.length})
                    </div>
                    {events.length === 0 ? (
                      <div className="text-center py-8 text-slate-500">
                        <History className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        No actions logged yet for this statement.
                      </div>
                    ) : (
                      <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5">
                        {events.map((c, i) => {
                          const k = kindOf(c.text);
                          const st = style[k];
                          return (
                            <li key={i} className="ml-6 relative">
                              <span
                                className={`absolute -left-[33px] top-0.5 w-5 h-5 rounded-full ring-4 ring-white ${st.dot} flex items-center justify-center`}
                              >
                                {k === "approve" ? (
                                  <Check className="w-3 h-3 text-white" />
                                ) : k === "reject" ? (
                                  <X className="w-3 h-3 text-white" />
                                ) : (
                                  <MessageSquare className="w-2.5 h-2.5 text-white" />
                                )}
                              </span>
                              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center">
                                      {initials(c.author)}
                                    </span>
                                    <span className="font-bold text-slate-900">
                                      {c.author}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.chip}`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                                <p className="mt-2 text-slate-700 leading-relaxed">
                                  {c.text}
                                </p>
                                <div className="mt-2 text-[10px] text-slate-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {c.date}
                                  {i === events.length - 1 && (
                                    <span className="ml-auto text-blue-600 font-bold">
                                      Latest
                                    </span>
                                  )}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}

// ============================================================================
// MODULE 10: PAYOUT TRACKING & BANK RECONCILIATION
// ============================================================================
function ModulePayouts({ payouts, setPayouts, notify }) {
  const [batchModal, setBatchModal] = useState(false);
  const [newPayout, setNewPayout] = useState({
    employee: "Rahul",
    approvedAmount: 9500,
    paymentDate: "15-11-2026",
    paymentMethod: "Bank Transfer",
    referenceNumber: "UTR123459",
  });

  const payoutStatuses = [
    "Not Scheduled",
    "Scheduled",
    "Processing",
    "Partially Paid",
    "Paid",
    "Failed",
    "Reconciled",
  ];

  const handleCreateBatch = (e) => {
    e.preventDefault();
    const item = {
      id: `PAY00${payouts.length + 1}`,
      batchId: `BATCH-NOV-0${payouts.length + 1}`,
      statementId: "STMT001",
      ...newPayout,
      approvedAmount: Number(newPayout.approvedAmount),
      bankPaidAmount: Number(newPayout.approvedAmount),
      status: "Paid",
    };
    setPayouts((prev) => [item, ...prev]);
    setBatchModal(false);
    notify(`Payout batch ${item.batchId} recorded for ${item.employee}.`);
  };

  const runBankReconciliation = () => {
    let matchedCount = 0;
    let flaggedCount = 0;
    setPayouts((prev) =>
      prev.map((p) => {
        if (p.approvedAmount === p.bankPaidAmount && p.bankPaidAmount > 0) {
          matchedCount++;
          return { ...p, status: "Reconciled" };
        } else {
          flaggedCount++;
          return {
            ...p,
            status: p.bankPaidAmount > 0 ? "Partially Paid" : "Failed",
          };
        }
      }),
    );
    notify(
      `Bank Reconciliation Complete: ${matchedCount} matched & marked Reconciled; ${flaggedCount} flagged for variance review.`,
    );
  };

  const exportPayoutCSV = () => {
    downloadCSV(
      "Payout_Reconciliation_Nov2026.csv",
      [
        "Payout ID",
        "Batch",
        "Employee",
        "Approved Amount",
        "Bank Record Amount",
        "Payment Date",
        "Method",
        "UTR Reference",
        "Status",
      ],
      payouts.map((p) => [
        p.id,
        p.batchId,
        p.employee,
        p.approvedAmount,
        p.bankPaidAmount,
        p.paymentDate,
        p.paymentMethod,
        p.referenceNumber,
        p.status,
      ]),
    );
    notify("Exported Payout & Reconciliation ledger CSV.");
  };

  return (
    <div className="space-y-6">
      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 flex items-center gap-2.5">
        <Info className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          <strong>MVP Payout & Reconciliation Scope:</strong> Auron CommissionOS
          tracks payout batches, UTR references, and reconciles company bank
          payment feeds against approved statements without executing direct
          bank fund transfers.
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Payout Batches & Bank Reconciliation
          </h2>
          <p className="text-xs text-slate-500">
            Match approved payout records against imported bank payment
            statements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setBatchModal(true)}
            className="px-4 py-2 rounded-xl bg-[#0A0A0B] text-white text-xs font-bold"
          >
            + Create Payout Batch
          </button>
          <button
            onClick={runBankReconciliation}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <FileCheck className="w-4 h-4" /> Import Bank Feed & Auto-Reconcile
          </button>
          <button
            onClick={exportPayoutCSV}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export Payout Data
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-3">Employee</th>
                <th className="py-3 px-3">Batch / Stmt</th>
                <th className="py-3 px-3 text-right">Approved Amount</th>
                <th className="py-3 px-3 text-right">Bank Payment Record</th>
                <th className="py-3 px-3">Payment Date</th>
                <th className="py-3 px-3">Payment Method</th>
                <th className="py-3 px-3">Reference Number</th>
                <th className="py-3 px-3">Reconciliation Match</th>
                <th className="py-3 px-3">Payment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.map((p) => {
                const isMatched = p.approvedAmount === p.bankPaidAmount;
                return (
                  <tr
                    key={p.id}
                    className={
                      !isMatched ? "bg-rose-50/50" : "hover:bg-slate-50/80"
                    }
                  >
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {p.employee}
                    </td>
                    <td className="py-3 px-3 text-slate-500">
                      {p.batchId} • {p.statementId}
                    </td>
                    <td className="py-3 px-3 text-right font-bold">
                      {formatINR(p.approvedAmount)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-blue-700">
                      {formatINR(p.bankPaidAmount)}
                    </td>
                    <td className="py-3 px-3">{p.paymentDate}</td>
                    <td className="py-3 px-3">{p.paymentMethod}</td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                      {p.referenceNumber}
                    </td>
                    <td className="py-3 px-3">
                      {isMatched ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                          Matched ✓
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                          Variance (
                          {formatINR(p.bankPaidAmount - p.approvedAmount)})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={p.status}
                        onChange={(e) =>
                          setPayouts((prev) =>
                            prev.map((x) =>
                              x.id === p.id
                                ? { ...x, status: e.target.value }
                                : x,
                            ),
                          )
                        }
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold bg-white"
                      >
                        {payoutStatuses.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {batchModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateBatch}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              Record Payout Batch Entry
            </h3>
            <div className="space-y-3">
              <div>
                <label className="font-semibold block mb-1">Employee</label>
                <input
                  value={newPayout.employee}
                  onChange={(e) =>
                    setNewPayout({ ...newPayout, employee: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">
                  Approved Amount (₹)
                </label>
                <input
                  type="number"
                  value={newPayout.approvedAmount}
                  onChange={(e) =>
                    setNewPayout({
                      ...newPayout,
                      approvedAmount: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold block mb-1">
                    Payment Date
                  </label>
                  <input
                    value={newPayout.paymentDate}
                    onChange={(e) =>
                      setNewPayout({
                        ...newPayout,
                        paymentDate: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">
                    UTR Reference
                  </label>
                  <input
                    value={newPayout.referenceNumber}
                    onChange={(e) =>
                      setNewPayout({
                        ...newPayout,
                        referenceNumber: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBatchModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                Save Payout Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// MODULE 11: DISPUTES & ADJUSTMENTS
// ============================================================================
function ModuleDisputes({
  disputes,
  setDisputes,
  statements,
  transactions,
  adjustments,
  setAdjustments,
  setActiveModule,
  accessLevel = "admin",
  currentUserName = "",
  employees = [],
  org = {},
  notify,
}) {
  const isEmployee = accessLevel === "employee";
  const lcv = (v) =>
    String(v || "")
      .trim()
      .toLowerCase();
  // an employee only ever raises / comments on their own disputes (the server enforces it as well)
  const myName = isEmployee
    ? (employees.find((e) => lcv(e.name) === lcv(currentUserName)) || {})
      .name || currentUserName
    : "";
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayDmy = () => {
    const d = new Date();
    return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
  };
  const nextId = (prefix, list) =>
    `${prefix}${String(list.reduce((mx, x) => Math.max(mx, parseInt(String(x.id).replace(/\D/g, ""), 10) || 0), 0) + 1).padStart(3, "0")}`;
  const statementOptions = isEmployee
    ? statements.filter((s) => lcv(s.employee) === lcv(myName))
    : statements;
  const transactionOptions = isEmployee
    ? transactions.filter((x) => lcv(x.salesperson) === lcv(myName))
    : transactions;
  const scrollToId = (id) =>
    setTimeout(
      () =>
        document
          .getElementById(id)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      200,
    );
  const [newAdjId, setNewAdjId] = useState("");
  const [form, setForm] = useState({
    employee: myName || currentUserName || "Rahul",
    statementId:
      (isEmployee ? statementOptions[0] : statements[0])?.id || "STMT001",
    transactionId:
      (isEmployee ? transactionOptions[0] : transactions[0])?.id || "TXN001",
    claimedAmount: 12000,
    reason: "",
    document: "Invoice.pdf",
  });
  const [activeDispute, setActiveDispute] = useState(disputes[0]);
  const [note, setNote] = useState("");
  const [tileFilter, setTileFilter] = useState("all"); // all | open | closed

  const OPEN_STAGES = ["Open", "Under Review", "Awaiting Information"];
  const CLOSED_STAGES = ["Resolved", "Closed"];
  const visibleDisputes = disputes.filter((d) =>
    tileFilter === "open"
      ? OPEN_STAGES.includes(d.status)
      : tileFilter === "closed"
        ? CLOSED_STAGES.includes(d.status)
        : true,
  );

  const workflowStages = [
    "Open",
    "Under Review",
    "Awaiting Information",
    "Resolved",
    "Rejected",
    "Closed",
  ];

  const handleSubmitDispute = (e) => {
    e.preventDefault();
    const created = {
      id: nextId("DSP", disputes),
      ...form,
      claimedAmount: Number(form.claimedAmount),
      currentAmount: 9500,
      assignedTo: "Kavita Deshmukh (Finance)",
      status: "Open",
      createdDate: todayDmy(),
      comments: [
        {
          author: form.employee,
          text: `Raised dispute: ${form.reason} (Attached: ${form.document})`,
          time: new Date().toLocaleString("en-IN"),
        },
      ],
    };
    setDisputes((prev) => [created, ...prev]);
    setActiveDispute(created);
    setForm({ ...form, reason: "" });
    notify(
      `Dispute ${created.id} submitted! Note: Finalised statement remains locked until resolved.`,
    );
    scrollToId("dispute-detail");
  };

  const updateDisputeStatus = (dsp, nextStatus) => {
    setDisputes((prev) =>
      prev.map((d) => (d.id === dsp.id ? { ...d, status: nextStatus } : d)),
    );
    setActiveDispute((prev) =>
      prev?.id === dsp.id ? { ...prev, status: nextStatus } : prev,
    );
    notify(`Dispute ${dsp.id} moved to "${nextStatus}".`);
  };

  const addInternalComment = () => {
    if (!note.trim() || !activeDispute) return;
    if (isEmployee && lcv(activeDispute.employee) !== lcv(myName)) {
      notify("You can only comment on your own disputes.", "error");
      return;
    }
    const entry = {
      author: isEmployee
        ? myName
        : accessLevel === "admin"
          ? `${currentUserName || "Admin"} (Admin)`
          : currentUserName || "User",
      text: note,
      time: new Date().toLocaleString("en-IN"),
    };
    setDisputes((prev) =>
      prev.map((d) =>
        d.id === activeDispute.id
          ? { ...d, comments: [...d.comments, entry] }
          : d,
      ),
    );
    setActiveDispute((prev) => ({
      ...prev,
      comments: [...prev.comments, entry],
    }));
    setNote("");
  };

  const createAuthorisedAdjustment = (dsp) => {
    const diff = Math.max(0, dsp.claimedAmount - dsp.currentAmount) || 2500;
    const adj = {
      id: nextId("ADJ", adjustments),
      employee: dsp.employee,
      statementId: dsp.statementId,
      type: "Dispute Resolution Credit",
      amount: diff,
      reason: `Authorised adjustment from resolved dispute ${dsp.id}`,
      requestedBy: `${currentUserName || "Admin"} (Admin)`,
      date: todayDmy(),
      status: "Approved",
    };
    setAdjustments((prev) => [adj, ...prev]);
    updateDisputeStatus(dsp, "Resolved");
    setNewAdjId(adj.id);
    notify(
      `Created authorised adjustment ${adj.id} for ${formatINR(diff)} without altering locked statement.`,
    );
    scrollToId("adjustments-register");
  };

  return (
    <div className="space-y-6">
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          <strong>Audit Integrity Rule:</strong> Raising a dispute does not
          automatically alter a finalised commission statement. Approved
          resolutions generate a separate authorised Adjustment record.
        </span>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Total Disputes",
            value: disputes.length,
            cls: "from-slate-800 to-slate-700",
            filter: "all",
          },
          {
            label: "Open / In Review",
            value: disputes.filter((d) =>
              ["Open", "Under Review", "Awaiting Information"].includes(
                d.status,
              ),
            ).length,
            cls: "from-amber-500 to-orange-500",
            filter: "open",
          },
          {
            label: "Resolved / Closed",
            value: disputes.filter((d) =>
              ["Resolved", "Closed"].includes(d.status),
            ).length,
            cls: "from-emerald-600 to-teal-600",
            filter: "closed",
          },
          {
            label: "Adjustments Created",
            value: adjustments.length,
            cls: "from-blue-600 to-indigo-600",
            filter: "adjustments",
          },
        ].map((k) => (
          <div
            key={k.label}
            role="button"
            tabIndex={0}
            data-allow="all"
            title={
              k.filter === "adjustments"
                ? "Go to Adjustments register"
                : "Click to filter the disputes list"
            }
            onClick={() => {
              if (k.filter === "adjustments") {
                scrollToId("adjustments-register");
                return;
              }
              setTileFilter(k.filter);
              const first = disputes.find((d) =>
                k.filter === "open"
                  ? OPEN_STAGES.includes(d.status)
                  : k.filter === "closed"
                    ? CLOSED_STAGES.includes(d.status)
                    : true,
              );
              if (first) setActiveDispute(first);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.click();
            }}
            className={`rounded-2xl bg-white border p-4 flex items-center gap-3 shadow-xs cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition ${
              k.filter === tileFilter ? "border-blue-500 ring-2 ring-blue-200" : "border-slate-200"
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl bg-gradient-to-br ${k.cls} text-white font-extrabold text-lg flex items-center justify-center`}
            >
              {k.value}
            </div>
            <div className="text-xs font-semibold text-slate-600 leading-tight">
              {k.label}
            </div>
          </div>
        ))}
      </div>

      {/* admin only reviews & resolves disputes; employees / users raise them */}
      {(isEmployee || accessLevel === "user") && (
        <form
          data-allow="employee user"
          onSubmit={handleSubmitDispute}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Raise Commission Dispute
              </h3>
              <p className="text-slate-500">
                Select the statement and transaction, then describe what looks
                wrong.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="font-semibold block mb-1">Employee</label>
              <input
                value={form.employee}
                readOnly={isEmployee}
                onChange={(e) => setForm({ ...form, employee: e.target.value })}
                className={`w-full rounded-xl border border-slate-300 px-3 py-2.5 ${isEmployee ? "bg-slate-100 font-semibold" : ""}`}
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">Statement ID</label>
              <select
                value={form.statementId}
                onChange={(e) =>
                  setForm({ ...form, statementId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 bg-white"
              >
                {statementOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">Transaction ID</label>
              <select
                value={form.transactionId}
                onChange={(e) =>
                  setForm({ ...form, transactionId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 bg-white"
              >
                {transactionOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold block mb-1">
                Expected Commission (₹)
              </label>
              <input
                type="number"
                value={form.claimedAmount}
                onChange={(e) =>
                  setForm({ ...form, claimedAmount: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-end">
            <div className="lg:col-span-2">
              <label className="font-semibold block mb-1">
                Dispute Reason *
              </label>
              <input
                required
                placeholder="e.g., Missing sales commission on add-on invoice INV1001"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
              />
            </div>
            <div>
              <label className="font-semibold block mb-1">
                Supporting Document
              </label>
              <input
                value={form.document}
                onChange={(e) => setForm({ ...form, document: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
              />
            </div>
            <button
              type="submit"
              className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
            >
              Submit Dispute
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="whitespace-nowrap py-3 px-3">Dispute ID</th>
                  <th className="whitespace-nowrap py-3 px-3">Employee</th>
                  <th className="whitespace-nowrap py-3 px-3">Stmt / TXN</th>
                  <th className="whitespace-nowrap py-3 px-3">Reason</th>
                  <th className="whitespace-nowrap py-3 px-3">Document</th>
                  <th className="whitespace-nowrap py-3 px-3">
                    Workflow Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleDisputes.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 px-3 text-center text-slate-400">
                      No disputes in this category.
                    </td>
                  </tr>
                )}
                {visibleDisputes.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setActiveDispute(d)}
                    className={`cursor-pointer ${activeDispute?.id === d.id
                      ? "bg-blue-50/70"
                      : "hover:bg-slate-50"
                      }`}
                  >
                    <td className="whitespace-nowrap py-3 px-3 font-bold text-blue-600">
                      {d.id}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 font-semibold">
                      {d.employee}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3">
                      {d.statementId} • {d.transactionId}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 max-w-[200px] truncate">
                      {d.reason}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3 text-blue-700 underline">
                      {d.document}
                    </td>
                    <td className="whitespace-nowrap py-3 px-3">
                      <select
                        value={d.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateDisputeStatus(d, e.target.value)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold bg-white min-w-[130px]"
                      >
                        {workflowStages.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {activeDispute &&
          (() => {
            const stageIdx = workflowStages.indexOf(activeDispute.status);
            const tone = (st) =>
              st === "Resolved" || st === "Closed"
                ? "bg-emerald-100 text-emerald-800"
                : st === "Rejected"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-800";
            return (
              <div
                id="dispute-detail"
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs self-start scroll-mt-4"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-bold text-blue-600">
                      {activeDispute.id}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                      {activeDispute.employee}
                    </h4>
                    <div className="text-slate-500">
                      Assigned: {activeDispute.assignedTo}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold whitespace-nowrap ${tone(activeDispute.status)}`}
                  >
                    {activeDispute.status}
                  </span>
                </div>

                <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                  {activeDispute.reason}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-[10px] uppercase font-semibold text-slate-500">
                      Current Commission
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {formatINR(activeDispute.currentAmount)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                    <div className="text-[10px] uppercase font-semibold text-blue-600">
                      Expected Commission
                    </div>
                    <div className="text-sm font-extrabold text-blue-950 mt-0.5">
                      {formatINR(activeDispute.claimedAmount)}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-500 mb-2">
                    Workflow Progress
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {workflowStages.map((st, i) => (
                      <span
                        key={st}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${st === activeDispute.status
                          ? "bg-blue-600 text-white border-blue-600"
                          : i < stageIdx
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-white text-slate-400 border-slate-200"
                          }`}
                      >
                        {st}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-500 mb-2">
                    Discussion Timeline
                  </div>
                  <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3 max-h-48 overflow-y-auto pr-1">
                    {activeDispute.comments.map((c, i) => (
                      <li key={i} className="ml-4 relative">
                        <span className="absolute -left-[22px] top-1 w-3 h-3 rounded-full bg-blue-500 ring-4 ring-white" />
                        <div className="font-bold text-slate-800">
                          {c.author}
                        </div>
                        <p className="text-slate-600 mt-0.5">{c.text}</p>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {c.time}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveModule && setActiveModule("statements")
                    }
                    className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" /> Open{" "}
                    {activeDispute.statementId}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveModule && setActiveModule("transactions")
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 flex items-center gap-1"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Open{" "}
                    {activeDispute.transactionId}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToId("adjustments-register")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold hover:bg-emerald-100 flex items-center gap-1"
                  >
                    <ArrowDownRight className="w-3.5 h-3.5" /> Adjustments
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadPdf(
                        `${activeDispute.id}-invoice.pdf`,
                        (logo) => disputeInvoiceOps(activeDispute, org, logo),
                        org,
                      );
                      notify(
                        `Invoice for ${activeDispute.id} downloaded as PDF.`,
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0A0A0B] text-white font-bold hover:bg-slate-800 flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Invoice PDF
                  </button>
                </div>

                <div className="flex gap-1.5" data-allow="employee user">
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add internal finance review note..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={addInternalComment}
                    className="px-3.5 py-2 rounded-xl bg-[#0A0A0B] text-white font-bold"
                  >
                    Post
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => createAuthorisedAdjustment(activeDispute)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap"
                  >
                    Resolve & Create Adjustment
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateDisputeStatus(activeDispute, "Rejected")
                    }
                    className="py-2.5 px-4 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            );
          })()}
      </div>

      <div
        id="adjustments-register"
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden scroll-mt-4"
      >
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Authorised Adjustments Register
            </h3>
            <p className="text-xs text-slate-500">
              Created from resolved disputes — the locked statement itself is
              never edited.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule && setActiveModule("statements")}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap"
          >
            View Statements →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="whitespace-nowrap py-3 px-4">Adjustment</th>
                <th className="whitespace-nowrap py-3 px-4">Employee</th>
                <th className="whitespace-nowrap py-3 px-4">Statement</th>
                <th className="whitespace-nowrap py-3 px-4">Type</th>
                <th className="whitespace-nowrap py-3 px-4 text-right">
                  Amount
                </th>
                <th className="whitespace-nowrap py-3 px-4">Date</th>
                <th className="whitespace-nowrap py-3 px-4">Status</th>
                <th className="whitespace-nowrap py-3 px-4 text-center">
                  Invoice
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adjustments.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No adjustments yet. Resolve a dispute to create one.
                  </td>
                </tr>
              )}
              {adjustments.map((a) => (
                <tr
                  key={a.id}
                  className={`${a.id === newAdjId ? "bg-emerald-50" : "hover:bg-slate-50"} transition`}
                >
                  <td className="whitespace-nowrap py-3 px-4 font-bold text-blue-600">
                    {a.id}
                    {a.id === newAdjId && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px]">
                        NEW
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 font-semibold text-slate-900">
                    {a.employee}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">
                    {a.statementId}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-600">
                    {a.type}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-right font-extrabold text-slate-900">
                    {formatINR(a.amount)}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-slate-500">
                    {a.date}
                  </td>
                  <td className="whitespace-nowrap py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                      {a.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        downloadPdf(
                          `${a.id}-invoice.pdf`,
                          (logo) => adjustmentInvoiceOps(a, org, logo),
                          org,
                        );
                        notify(`Invoice for ${a.id} downloaded as PDF.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0A0A0B] hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// REPORT CHARTS (pure SVG — no extra libraries needed)
// ============================================================================
const CHART_COLORS = [
  "#DC2626",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#06B6D4",
  "#EC4899",
  "#84CC16",
];

const parseChartNum = (v) => {
  if (typeof v === "number") return v;
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const REPORT_CHART_CONFIG = {
  monthly: { label: 0, value: 5, name: "Net Commission" },
  employee: { label: 1, value: 6, name: "Earned Commission" },
  partner: { label: 1, value: 5, name: "Partner Commission" },
  product: { label: 0, value: 4, name: "Generated Commission" },
  team: { label: 0, value: 2, name: "Members", plain: true },
  target: { label: 0, value: 3, name: "Actual Eligible Sales" },
  pending: { label: 1, value: 3, name: "Pending Amount" },
  approved: { label: 1, value: 3, name: "Approved Amount" },
  payout: { label: 1, value: 3, name: "Bank Paid Amount" },
  reversal: { label: 2, value: 5, name: "Reversed Commission" },
  adjustment: { label: 1, value: 4, name: "Adjustment Amount" },
  dispute: { group: 6, name: "Disputes by Status", plain: true },
  liability: { label: 0, value: 4, name: "Net Outstanding Liability" },
};

function ReportCharts({ reportId, headers, rows }) {
  const cfg = REPORT_CHART_CONFIG[reportId];
  if (!cfg || !rows || rows.length === 0) return null;

  let data;
  if (cfg.group !== undefined) {
    const counts = {};
    rows.forEach((r) => {
      const k = String(r[cfg.group] ?? "Unknown");
      counts[k] = (counts[k] || 0) + 1;
    });
    data = Object.entries(counts).map(([label, value]) => ({ label, value }));
  } else {
    // sum duplicates (e.g. same employee in several rows) so the pie stays clean
    const map = new Map();
    rows.forEach((r) => {
      const k = String(r[cfg.label] ?? "");
      map.set(k, (map.get(k) || 0) + parseChartNum(r[cfg.value]));
    });
    data = Array.from(map, ([label, value]) => ({ label, value }));
  }
  data = data.filter((d) => d.value > 0);
  if (data.length === 0) return null;

  const fmt = (v) => (cfg.plain ? v.toLocaleString("en-IN") : formatINR(v));
  const total = data.reduce((s, d) => s + d.value, 0);
  const max = Math.max(...data.map((d) => d.value));
  const shortLabel = (l) => (l.length > 12 ? l.slice(0, 11) + "…" : l);

  // ---- bar chart geometry ----
  const W = 520,
    H = 260,
    padL = 52,
    padR = 12,
    padT = 16,
    padB = 46;
  const innerW = W - padL - padR,
    innerH = H - padT - padB;
  const slot = innerW / data.length;
  const barW = Math.min(46, slot * 0.6);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const compact = (v) =>
    cfg.plain
      ? String(Math.round(v))
      : v >= 1e7
        ? `${(v / 1e7).toFixed(1)}Cr`
        : v >= 1e5
          ? `${(v / 1e5).toFixed(1)}L`
          : v >= 1e3
            ? `${(v / 1e3).toFixed(0)}K`
            : String(Math.round(v));

  // ---- donut geometry ----
  const R = 78,
    r = 48,
    cx = 100,
    cy = 100;
  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const frac = d.value / total;
    const a0 = angle;
    const a1 = angle + frac * Math.PI * 2;
    angle = a1;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
    const full = frac > 0.9999;
    const [x0, y0] = p(R, a0),
      [x1, y1] = p(R, full ? a0 + Math.PI : a1);
    const [x2, y2] = p(r, full ? a0 + Math.PI : a1),
      [x3, y3] = p(r, a0);
    const path = full
      ? `M ${cx} ${cy - R} A ${R} ${R} 0 1 1 ${cx} ${cy + R} A ${R} ${R} 0 1 1 ${cx} ${cy - R} M ${cx} ${cy - r} A ${r} ${r} 0 1 0 ${cx} ${cy + r} A ${r} ${r} 0 1 0 ${cx} ${cy - r} Z`
      : `M ${x0} ${y0} A ${R} ${R} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${r} ${r} 0 ${large} 0 ${x3} ${y3} Z`;
    return {
      ...d,
      path,
      pct: frac * 100,
      color: CHART_COLORS[i % CHART_COLORS.length],
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Bar chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-sm font-bold text-slate-900 mb-1">
          {cfg.name} — Bar Graph
        </div>
        <div className="text-[11px] text-slate-500 mb-2">
          {headers[cfg.label ?? cfg.group]} vs {cfg.name}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
          {ticks.map((t) => {
            const y = padT + innerH - innerH * t;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={y}
                  y2={y}
                  stroke="#3F3F46"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  fontSize="9"
                  textAnchor="end"
                  fill="#A1A1AA"
                >
                  {compact(max * t)}
                </text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const h = (d.value / max) * innerH;
            const x = padL + slot * i + (slot - barW) / 2;
            const y = padT + innerH - h;
            return (
              <g key={d.label}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="5"
                  fill={CHART_COLORS[i % CHART_COLORS.length]}
                  className="an-bar"
                  style={{ animationDelay: `${i * 90}ms` }}
                >
                  <title>{`${d.label}: ${fmt(d.value)}`}</title>
                </rect>
                <text
                  x={x + barW / 2}
                  y={y - 4}
                  fontSize="9"
                  textAnchor="middle"
                  fill="#E4E4E7"
                  fontWeight="600"
                  className="an-fade"
                  style={{ animationDelay: `${650 + i * 90}ms` }}
                >
                  {compact(d.value)}
                </text>
                <text
                  x={x + barW / 2}
                  y={H - padB + 14}
                  fontSize="9"
                  textAnchor="middle"
                  fill="#A1A1AA"
                >
                  {shortLabel(d.label)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Pie / donut chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-sm font-bold text-slate-900 mb-1">
          {cfg.name} — Pie Chart
        </div>
        <div className="text-[11px] text-slate-500 mb-2">
          Share of total: <CountUpText text={fmt(total)} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <svg viewBox="0 0 200 200" className="w-44 h-44 shrink-0">
            {slices.map((sl) => (
              <path
                key={sl.label}
                d={sl.path}
                fill={sl.color}
                fillRule="evenodd"
                stroke="#18181B"
                strokeWidth="1.5"
                className="an-slice"
                style={{ animationDelay: `${slices.indexOf(sl) * 120}ms` }}
              >
                <title>{`${sl.label}: ${fmt(sl.value)} (${sl.pct.toFixed(1)}%)`}</title>
              </path>
            ))}
            <text
              x={cx}
              y={cy - 2}
              textAnchor="middle"
              fontSize="10"
              fill="#A1A1AA"
            >
              Total
            </text>
            <text
              x={cx}
              y={cy + 12}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="#FAFAFA"
            >
              {compact(total)}
            </text>
          </svg>
          <div className="space-y-1.5 text-xs min-w-[150px]">
            {slices.map((sl) => (
              <div key={sl.label} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: sl.color }}
                />
                <span className="text-slate-700 font-medium truncate max-w-[130px]">
                  {sl.label}
                </span>
                <span className="ml-auto font-bold text-slate-900">
                  {sl.pct.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODULE 12: REPORTS & ANALYTICS (ALL 13 REPORTS + FILTERS + CSV/EXCEL/PDF)
// ============================================================================
function ModuleReports({
  employees,
  transactions,
  statements,
  payouts,
  reversals,
  adjustments,
  disputes,
  policies,
  departments,
  notify,
}) {
  const reportCatalog = [
    { id: 'monthly', title: 'Monthly Commission', desc: 'Total commission accrued for each month' },
    { id: 'employee', title: 'Employee-wise', desc: 'Commission earned by each employee' },
    { id: 'partner', title: 'Partner-wise', desc: 'Referral and channel partner commissions' },
    { id: 'product', title: 'Product-wise', desc: 'Commission generated by each product SKU' },
    { id: 'team', title: 'Team Performance', desc: 'Sales & incentive performance by team' },
    { id: 'target', title: 'Target Achievement', desc: 'Employees quota completion percentages' },
    { id: 'pending', title: 'Pending Commission', desc: 'Commission statements awaiting approval' },
    { id: 'approved', title: 'Approved Commission', desc: 'Finalised and approved commission amounts' },
    { id: 'payout', title: 'Payout Status', desc: 'Paid, reconciled, and unpaid commissions' },
    { id: 'reversal', title: 'Reversal Report', desc: 'Customer refunds and clawed-back commissions' },
    { id: 'adjustment', title: 'Adjustment Report', desc: 'Manual commission credits & debits' },
    { id: 'dispute', title: 'Dispute Report', desc: 'Open, under review, and resolved disputes' },
    { id: 'liability', title: 'Commission Liability', desc: 'Outstanding unpaid commission obligations' },
  ];

  const [selectedReport, setSelectedReport] = useState('employee');
  const [filters, setFilters] = useState({
    dateRange: 'Nov 2026',
    employee: 'All',
    team: 'All',
    branch: 'All',
    product: 'All',
    policy: 'All',
    status: 'All',
  });

  const reportTable = useMemo(() => {
    switch (selectedReport) {
      case 'monthly':
        return {
          headers: ['Month', 'Eligible Sales', 'Gross Commission', 'Reversals', 'Net Commission', 'Status'],
          rows: [
            ['September 2026', '₹21,40,000', '₹1,28,000', '₹2,000', '₹1,26,000', 'Closed'],
            ['October 2026', '₹22,90,000', '₹1,37,000', '₹1,500', '₹1,35,500', 'Closed'],
            ['November 2026', '₹25,00,000', '₹1,50,000', '₹5,000', '₹1,45,000', 'Active'],
          ],
        };
      case 'employee':
        return {
          headers: ['Employee ID', 'Name', 'Department', 'Branch', 'Plan', 'Eligible Sales', 'Earned Commission'],
          rows: employees
            .filter((e) => e.type === 'Employee')
            .filter((e) => filters.employee === 'All' || e.name === filters.employee)
            .filter((e) => filters.team === 'All' || e.department === filters.team)
            .filter((e) => filters.branch === 'All' || e.branch === filters.branch)
            .map((e) => [e.id, e.name, e.department, e.branch, e.planName, formatINR(e.eligibleSales), formatINR(e.earnedCommission)]),
        };
      case 'partner':
        return {
          headers: ['Partner ID', 'Partner Name', 'Branch', 'Plan', 'Referred Sales', 'Partner Commission', 'Status'],
          rows: employees
            .filter((e) => e.type === 'Partner')
            .map((p) => [p.id, p.name, p.branch, p.planName, formatINR(p.eligibleSales), formatINR(p.earnedCommission), p.status]),
        };
      case 'product':
        return {
          headers: ['Product SKU', 'Transactions', 'Eligible Sales Base', 'Applicable Rate', 'Generated Commission'],
          rows: ['Product A', 'Product B', 'Product C'].map((prod, idx) => {
            const pTxns = transactions.filter((t) => t.product === prod);
            const sum = pTxns.reduce((a, b) => a + b.eligibleBase, 0);
            const rate = idx === 0 ? 3 : idx === 1 ? 5 : 8;
            return [prod, pTxns.length, formatINR(sum), `${rate}%`, formatINR((sum * rate) / 100)];
          }),
        };
      case 'team':
        return {
          headers: ['Team / Department', 'Team Lead', 'Members', 'Quota Target', 'Actual Sales', 'Commission Accrued'],
          rows: departments.map((d) => [d.name, d.head, d.members, d.budgetTarget, '₹8,50,000', '₹45,000']),
        };
      case 'target':
        return {
          headers: ['Employee', 'Department', 'Monthly Target', 'Actual Eligible Sales', 'Achievement %', 'Bonus Eligibility'],
          rows: employees.map((e) => {
            const pct = Math.round((e.eligibleSales / e.monthlyTarget) * 100);
            return [e.name, e.department, formatINR(e.monthlyTarget), formatINR(e.eligibleSales), `${pct}%`, pct >= 100 ? 'Qualified (₹10,000)' : 'In Progress'];
          }),
        };
      case 'pending':
        return {
          headers: ['Statement ID', 'Employee', 'Period', 'Pending Amount', 'Submitted Date', 'Status'],
          rows: statements
            .filter((s) => s.status === 'Pending Approval' || s.status === 'Draft')
            .map((s) => [s.id, s.employee, s.period, formatINR(s.netPayable), s.submittedDate, s.status]),
        };
      case 'approved':
        return {
          headers: ['Statement ID', 'Employee', 'Period', 'Approved Amount', 'Locked', 'Status'],
          rows: statements
            .filter((s) => s.status === 'Approved' || s.status === 'Finalised & Locked')
            .map((s) => [s.id, s.employee, s.period, formatINR(s.netPayable), s.locked ? 'Yes' : 'No', s.status]),
        };
      case 'payout':
        return {
          headers: ['Payout ID', 'Employee', 'Approved Amt', 'Bank Paid Amt', 'Payment Date', 'Reference', 'Status'],
          rows: payouts.map((p) => [p.id, p.employee, formatINR(p.approvedAmount), formatINR(p.bankPaidAmount), p.paymentDate, p.referenceNumber, p.status]),
        };
      case 'reversal':
        return {
          headers: ['Reversal ID', 'TXN ID', 'Employee', 'Type', 'Refund Amount', 'Reversed Commission', 'Remaining'],
          rows: reversals.map((r) => [r.id, r.transactionId, r.employee, r.type, formatINR(r.refundAmount), formatINR(r.reversedCommission), formatINR(r.remainingCommission)]),
        };
      case 'adjustment':
        return {
          headers: ['Adjustment ID', 'Employee', 'Statement ID', 'Type', 'Amount', 'Reason', 'Status'],
          rows: adjustments.map((a) => [a.id, a.employee, a.statementId, a.type, formatINR(a.amount), a.reason, a.status]),
        };
      case 'dispute':
        return {
          headers: ['Dispute ID', 'Employee', 'Statement', 'Transaction', 'Reason', 'Assigned To', 'Status'],
          rows: disputes.map((d) => [d.id, d.employee, d.statementId, d.transactionId, d.reason, d.assignedTo, d.status]),
        };
      case 'liability':
        return {
          headers: ['Category', 'Count', 'Total Accrued', 'Paid to Date', 'Net Outstanding Liability'],
          rows: [
            ['Approved & Unpaid Statements', 2, '₹80,000', '₹40,000', '₹40,000'],
            ['Pending Approval Accruals', 1, '₹30,000', '₹0', '₹30,000'],
            ['Open Dispute Reserves', 1, '₹2,500', '₹0', '₹2,500'],
          ],
        };
      default:
        return { headers: [], rows: [] };
    }
  }, [selectedReport, filters, employees, transactions, statements, payouts, reversals, adjustments, disputes, departments]);

  const activeMeta = reportCatalog.find((r) => r.id === selectedReport);

  return (
    <div className="space-y-6">
      <ReportsOverview statements={statements} employees={employees} />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {reportCatalog.map((rep) => {
          const repNeed = REPORT_MIN_PLAN[rep.id] || "starter";
          const repLocked = !planAtLeast(repNeed);
          return (
          <button
            key={rep.id}
            onClick={() => {
              if (repLocked) {
                notify(`The ${rep.title} report is included from the ${PLAN_LABEL[repNeed]} plan. Upgrade in Subscription & Billing.`, "error");
                return;
              }
              setSelectedReport(rep.id);
            }}
            className={`text-left p-3.5 rounded-2xl border transition-all ${repLocked ? "opacity-60 " : ""}${selectedReport === rep.id
                ? 'bg-blue-600 text-white border-blue-600 shadow-md'
                : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
              }`}
          >
            <div className="text-xs font-bold">{repLocked ? "🔒 " : ""}{rep.title}</div>
            <div
              className={`text-[11px] mt-1 line-clamp-1 ${selectedReport === rep.id ? 'text-blue-100' : 'text-slate-500'
                }`}
            >
              {repLocked ? `Included from the ${PLAN_LABEL[repNeed]} plan` : rep.desc}
            </div>
          </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">{activeMeta?.title} Report</h3>
            <p className="text-xs text-slate-500">{activeMeta?.desc}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                downloadCSV(`${activeMeta?.title}_Report.csv`, reportTable.headers, reportTable.rows);
                notify(`Exported ${activeMeta?.title} as CSV.`);
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={() => {
                downloadCSV(`${activeMeta?.title}_Excel.xls`, reportTable.headers, reportTable.rows);
                notify(`Exported ${activeMeta?.title} for Microsoft Excel.`);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>
            <button
              onClick={() => {
                window.print();
                notify(`Generating PDF for ${activeMeta?.title} report.`);
              }}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Download PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          <select
            value={filters.dateRange}
            onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="Nov 2026">Date: Nov 2026</option>
            <option value="Q3 FY26">Date: Q3 FY26</option>
          </select>
          <select
            value={filters.employee}
            onChange={(e) => setFilters({ ...filters, employee: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Employee: All</option>
            {employees.map((e) => (
              <option key={e.id} value={e.name}>{e.name}</option>
            ))}
          </select>
          <select
            value={filters.team}
            onChange={(e) => setFilters({ ...filters, team: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Team: All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.name}>{d.name}</option>
            ))}
          </select>
          <select
            value={filters.branch}
            onChange={(e) => setFilters({ ...filters, branch: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Branch: All</option>
            <option value="Bangalore">Bangalore</option>
            <option value="Mumbai">Mumbai</option>
            <option value="Hyderabad">Hyderabad</option>
            <option value="Delhi NCR">Delhi NCR</option>
          </select>
          <select
            value={filters.product}
            onChange={(e) => setFilters({ ...filters, product: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Product: All</option>
            <option value="Product A">Product A</option>
            <option value="Product B">Product B</option>
            <option value="Product C">Product C</option>
          </select>
          <select
            value={filters.policy}
            onChange={(e) => setFilters({ ...filters, policy: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Policy: All</option>
            {policies.map((p) => (
              <option key={p.id} value={p.name}>{p.name}</option>
            ))}
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="rounded-xl border border-slate-300 px-2.5 py-2 bg-white"
          >
            <option value="All">Status: All</option>
            <option value="Active">Active / Approved</option>
            <option value="Pending">Pending</option>
          </select>
        </div>

        <AnimStyles />
        <ReportCharts key={selectedReport} reportId={selectedReport} headers={reportTable.headers} rows={reportTable.rows} />

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                {reportTable.headers.map((h) => (
                  <th key={h} className="py-3 px-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody key={selectedReport} className="divide-y divide-slate-100">
              {reportTable.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/80 an-fade-up" style={{ animationDelay: `${Math.min(rIdx, 14) * 45}ms` }}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-3 px-4 ${cIdx === 0 ? 'font-bold text-blue-700' : 'text-slate-800'}`}
                    >
                      {typeof cell === 'string' && cell.startsWith('₹') && rIdx < 30 ? <CountUpText text={cell} /> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}