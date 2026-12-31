import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowDownToLine, ArrowDownUp, ArrowLeft, ArrowRight,
  Bell, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Cloud,
  Command, CopyPlus, CreditCard, Download, ExternalLink, Eye, EyeOff,
  FileBarChart2, Filter, Globe2, GripVertical, LayoutDashboard,
  ListFilter, LockKeyhole, LogOut, Menu, MonitorCog, MoreHorizontal, Network, Server,
  Palette, Plus, RotateCcw, Save, Search, Settings2, ShieldCheck,
  SlidersHorizontal, Sparkles, Trash2, Users, X,
} from "lucide-react";

const FinanceCharts = lazy(() => import("./FinanceCharts"));

type Page = "Overview" | "All websites" | "Users" | "Finance" | "Infrastructure" | "Notifications" | "Settings" | "Customization";
type Site = { id: string; name: string; url: string; category: string; state: "Pending setup" | "Connected"; userCount: number | null; userCountUpdatedAt: string | null; initials: string; accent: string };
type UserInfo = { id: string; name: string; email: string; website: string; joined: string; status: string };
type Account = { name: string; email: string; role: "founder" | "admin"; permissions?: string[] };
type ApiUser = { id: string; name: string; email: string; website: string; createdAt: string; status: string };
type ApiSite = { id: string; name: string; url: string; category: string; state: "Pending setup" | "Connected"; userCount: number | null; userCountUpdatedAt: string | null };
type Currency = WorkspaceConfig["preferences"]["currency"];
type MonthlyReport = { siteId: string; website: string; month: string; revenue: string | null; monthlyInvestment: string | null; monthlyTransactions: number | null; currency: Currency | null; monthlyRegistrations: number | null; updatedAt: string };
type MonthlyReportInput = { revenue?: number | null; investment?: number | null; transactions?: number | null; currency?: Currency; registrations?: number | null };
type WidgetId = "websites" | "users" | "revenue" | "investments" | "transactions" | "activeSites" | "offlineSites" | "serverMonitoring" | "apiMonitoring" | "websiteTraffic" | "recentActivities" | "notifications" | "financialAnalytics" | "systemPerformance";
type WidgetSetting = { id: WidgetId; visible: boolean; size: "small" | "medium" | "large" };
type WorkspaceConfig = {
  name: string; preset: string; layout: "grid" | "list"; theme: "light" | "dark";
  accent: string; background: string; fontSize: number; borderRadius: number;
  typography: "DM Sans" | "Manrope" | "system"; iconStyle: "line" | "bold";
  shadow: boolean; animations: boolean; glass: boolean;
  sidebarPosition: "left" | "right"; sidebarCollapsed: boolean;
  widgets: WidgetSetting[];
  filters: { siteIds: string[] };
  preferences: { language: "en" | "fr" | "hi" | "mni"; timeZone: string; dateFormat: "MMM d, yyyy" | "dd/MM/yyyy" | "yyyy-MM-dd"; currency: "USD" | "INR" | "EUR" | "GBP"; refreshInterval: "off" | "30" | "60" | "300"; tableDensity: "comfortable" | "compact"; chartPeriod: "7d" | "30d" | "90d" | "12m"; defaultLanding: Page; notifySecurity: boolean; notifyDowntime: boolean; notifyRevenue: boolean; reducedMotion: boolean; highContrast: boolean };
  navigationGroups: string[];
  navigation: { id: string; label: string; target: Page; icon: string; group: string; visible: boolean }[];
};
type SavedWorkspace = { id: string; name: string; preset: string };
const widgetCatalog: { id: WidgetId; title: string; description: string }[] = [
  { id: "websites", title: "Total Websites", description: "Connected website count" },
  { id: "users", title: "Total Users", description: "Registered users across sources" },
  { id: "revenue", title: "Total Revenue", description: "Reported financial total" },
  { id: "investments", title: "Total Investments", description: "Investment reporting" },
  { id: "transactions", title: "Total Transactions", description: "Reported transaction count" },
  { id: "activeSites", title: "Active Websites", description: "Verified availability checks" },
  { id: "offlineSites", title: "Offline Websites", description: "Verified downtime reports" },
  { id: "websiteTraffic", title: "Website Traffic", description: "Traffic from connected analytics" },
  { id: "recentActivities", title: "Recent Activities", description: "System events from integrations" },
  { id: "notifications", title: "Notifications", description: "Platform-wide alerts" },
  { id: "financialAnalytics", title: "Financial Analytics", description: "Revenue trends and comparison" },
];
const retiredInfrastructureWidgets = new Set(["serverMonitoring", "apiMonitoring", "systemPerformance"]);
function withoutInfrastructure(config: WorkspaceConfig): WorkspaceConfig {
  return {
    ...config,
    widgets: config.widgets.filter((widget) => !retiredInfrastructureWidgets.has(widget.id)),
    navigation: config.navigation.filter((item) => item.target !== "Infrastructure"),
    preferences: {
      ...config.preferences,
      defaultLanding: config.preferences.defaultLanding === "Infrastructure" ? "Overview" : config.preferences.defaultLanding,
    },
  };
}
const defaultNavigation: WorkspaceConfig["navigation"] = [
  { id: "overview", label: "Overview", target: "Overview", icon: "overview", group: "Workspace", visible: true },
  { id: "websites", label: "All websites", target: "All websites", icon: "websites", group: "Workspace", visible: true },
  { id: "users", label: "Users", target: "Users", icon: "users", group: "Workspace", visible: true },
  { id: "finance", label: "Finance", target: "Finance", icon: "finance", group: "Workspace", visible: true },
  { id: "notifications", label: "Notifications", target: "Notifications", icon: "notifications", group: "Workspace", visible: true },
];
function defaultConfig(preset = "Executive Overview", name = "Main Overview", scopedSiteId?: string): WorkspaceConfig {
  const ids = widgetCatalog.map(({ id }) => id);
  const visibleByPreset: Record<string, WidgetId[]> = {
    "Executive Overview": ["websites", "users", "revenue", "investments", "transactions", "activeSites", "offlineSites", "financialAnalytics", "recentActivities"],
    "Financial Dashboard": ["revenue", "investments", "transactions", "financialAnalytics", "websites"],
    "Technical Monitoring": ["activeSites", "offlineSites", "notifications"],
    "Website Operations": ["websites", "activeSites", "offlineSites", "websiteTraffic", "users", "notifications"],
    "Minimal Dashboard": ["websites", "users", "revenue"],
    "Custom Layout": ["websites", "users", "revenue", "recentActivities"],
  };
  const visible = visibleByPreset[preset] ?? visibleByPreset["Executive Overview"];
  return {
    name, preset, layout: "grid", theme: "light", accent: "#252622", background: "#f7f7f5",
    fontSize: 14, borderRadius: 9, typography: "DM Sans", iconStyle: "line", shadow: true, animations: true, glass: false,
    sidebarPosition: "left", sidebarCollapsed: false,
    widgets: ids.map((id) => ({ id, visible: visible.includes(id), size: ["websites", "users", "revenue", "investments", "transactions"].includes(id) ? "small" : "medium" })),
    filters: { siteIds: scopedSiteId ? [scopedSiteId] : [] },
    preferences: { language: "en", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", dateFormat: "MMM d, yyyy", currency: "INR", refreshInterval: "off", tableDensity: "comfortable", chartPeriod: "30d", defaultLanding: "Overview", notifySecurity: true, notifyDowntime: true, notifyRevenue: false, reducedMotion: false, highContrast: false },
    navigationGroups: ["Workspace"],
    navigation: defaultNavigation.map((item) => ({ ...item })),
  };
}
function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
function formatCurrencyAmount(amount: string | null, currency: Currency | null) {
  if (amount === null || currency === null) return "—";
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount));
}
function formatRevenueTotal(reports: MonthlyReport[]) {
  return formatFinancialTotal(reports, "revenue");
}
function formatInvestmentTotal(reports: MonthlyReport[]) {
  return formatFinancialTotal(reports, "monthlyInvestment");
}
function formatFinancialTotal(reports: MonthlyReport[], field: "revenue" | "monthlyInvestment") {
  const totals = new Map<Currency, number>();
  for (const report of reports) {
    const amount = report[field];
    if (amount === null || report.currency === null) continue;
    totals.set(report.currency, (totals.get(report.currency) ?? 0) + Math.round(Number(amount) * 100));
  }
  return Array.from(totals, ([currency, amount]) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount / 100),
  ).join(" · ") || "—";
}
function formatTransactionTotal(reports: MonthlyReport[]) {
  const counts = reports.flatMap((report) => report.monthlyTransactions === null ? [] : [report.monthlyTransactions]);
  return counts.length ? counts.reduce((total, count) => total + count, 0).toLocaleString() : "—";
}
function buildMonthlyTrend(reports: MonthlyReport[], selectedMonth: string, siteId: string, currency: Currency) {
  const parsed = /^(\d{4})-(\d{2})$/.exec(selectedMonth);
  const year = parsed ? Number(parsed[1]) : new Date().getFullYear();
  const monthNumber = parsed ? Number(parsed[2]) : new Date().getMonth() + 1;
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, monthNumber - 12 + index, 1);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const monthReports = reports.filter((report) => report.month === month && (siteId === "all" || report.siteId === siteId));
    const revenues = monthReports.filter((report) => report.currency === currency && report.revenue !== null);
    const registrations = monthReports.flatMap((report) => report.monthlyRegistrations === null ? [] : [report.monthlyRegistrations]);
    return {
      month,
      label: new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" }).format(date),
      revenue: revenues.length ? revenues.reduce((total, report) => total + Math.round(Number(report.revenue) * 100), 0) / 100 : null,
      registrations: registrations.length ? registrations.reduce((total, count) => total + count, 0) : null,
    };
  });
}
const startingSites: Site[] = [];
const emptyUsers: UserInfo[] = [];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function App() {
  const [page, setPage] = useState<Page>("Overview");
  const [siteDetail, setSiteDetail] = useState<Site | null>(null);
  const [sites, setSites] = useState<Site[]>(startingSites);
  const [users, setUsers] = useState<UserInfo[]>(emptyUsers);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReport[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [isAuthenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filterSite, setFilterSite] = useState("All websites");
  const [addOpen, setAddOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [editingUser, setEditingUser] = useState<UserInfo | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [activeWorkspaceKey, setActiveWorkspaceKey] = useState("global");
  const [workspaceConfig, setWorkspaceConfig] = useState<WorkspaceConfig>(() => defaultConfig());
  const [configReady, setConfigReady] = useState(false);
  const [configDirty, setConfigDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error">("saved");
  const [customWorkspaces, setCustomWorkspaces] = useState<SavedWorkspace[]>([]);
  const landingApplied = useRef(false);
  const [configHistory, setConfigHistory] = useState<{ id: number; config: WorkspaceConfig; created_at: string }[]>([]);
  const workspaceKey = account?.role === "founder" ? activeWorkspaceKey : (activeWorkspaceKey === "global" ? "main" : activeWorkspaceKey);
  const canCustomize = account?.role === "founder" || Boolean(account?.permissions?.includes("customization:read") && account?.permissions?.includes("customization:write"));
  const canEditUsers = account?.role === "founder" || Boolean(account?.permissions?.includes("users:write"));
  const canEditSites = account?.role === "founder" || Boolean(account?.permissions?.includes("sites:write"));
  const canReadFinance = account?.role === "founder" || Boolean(account?.permissions?.includes("finance:read") || account?.permissions?.includes("finance:write"));
  const canEditFinance = account?.role === "founder" || Boolean(account?.permissions?.includes("finance:write"));
  const canReadMonthlyUsers = account?.role === "founder" || Boolean(account?.permissions?.includes("users:read") || account?.permissions?.includes("users:write"));
  const canEditMonthlyUsers = account?.role === "founder" || Boolean(account?.permissions?.includes("users:write"));
  const canReadMonthlyReports = canReadFinance || canReadMonthlyUsers;
  const workspaceConfigRef = useRef(workspaceConfig);
  workspaceConfigRef.current = workspaceConfig;

  useEffect(() => {
    request<{ user: Account }>("/auth/session")
      .then(({ user }) => { setAccount(user); setActiveWorkspaceKey(user.role === "founder" ? "global" : "main"); setAuthenticated(true); })
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    setLoadingData(true);
    Promise.all([
      request<{ sites: ApiSite[] }>("/sites"),
      request<{ users: ApiUser[] }>("/users"),
      canReadMonthlyReports ? request<{ reports: MonthlyReport[] }>("/monthly-reports") : Promise.resolve({ reports: [] }),
    ])
      .then(([siteResponse, userResponse, reportResponse]) => {
        setSites(siteResponse.sites.map((site, index) => ({
          ...site,
          initials: site.name.slice(0, 2).toUpperCase(),
          accent: ["mint", "violet", "amber", "blue"][index % 4],
        })));
        setUsers(userResponse.users.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          website: user.website,
          joined: user.createdAt,
          status: user.status,
        })));
        setMonthlyReports(reportResponse.reports);
      })
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setLoadingData(false));
  }, [isAuthenticated, canReadMonthlyReports]);

  useEffect(() => {
    if (page === "Customization") setPage("Overview");
  }, [page]);

  useEffect(() => {
    if (!isAuthenticated || workspaceConfig.preferences.refreshInterval === "off") return;
    const intervalSeconds = Number(workspaceConfig.preferences.refreshInterval);
    const timer = window.setInterval(() => {
      Promise.all([
        request<{ sites: ApiSite[] }>("/sites"),
        request<{ users: ApiUser[] }>("/users"),
        canReadMonthlyReports ? request<{ reports: MonthlyReport[] }>("/monthly-reports") : Promise.resolve({ reports: [] }),
      ]).then(([siteResponse, userResponse, reportResponse]) => {
        setSites(siteResponse.sites.map((site, index) => ({
          ...site,
          initials: site.name.slice(0, 2).toUpperCase(),
          accent: ["mint", "violet", "amber", "blue"][index % 4],
        })));
        setUsers(userResponse.users.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          website: user.website,
          joined: user.createdAt,
          status: user.status,
        })));
        setMonthlyReports(reportResponse.reports);
      }).catch((cause: Error) => setError(cause.message));
    }, intervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, workspaceConfig.preferences.refreshInterval, canReadMonthlyReports]);

  useEffect(() => {
    if (!isAuthenticated || !account) return;
    setConfigReady(false);
    setConfigDirty(false);
    let active = true;
    Promise.all([
      request<{ config: WorkspaceConfig | null }>(`/customization/${encodeURIComponent(workspaceKey)}`),
      request<{ workspaces: SavedWorkspace[] }>("/workspaces"),
    ])
      .then(([saved, workspaceResponse]) => {
        const defaultName = customWorkspaces.find((workspace) => workspace.id === workspaceKey)?.name ?? (workspaceKey.startsWith("site:") ? sites.find((site) => `site:${site.id}` === workspaceKey)?.name ?? "Website workspace" : "Main Overview");
        if (!active) return;
        const loadedConfig = withoutInfrastructure(saved.config ?? defaultConfig("Executive Overview", defaultName, workspaceKey.startsWith("site:") ? workspaceKey.slice(5) : undefined));
        setWorkspaceConfig(loadedConfig);
        if (!landingApplied.current && !workspaceKey.startsWith("site:")) {
          setPage(loadedConfig.preferences.defaultLanding === "Customization" ? "Overview" : loadedConfig.preferences.defaultLanding);
          landingApplied.current = true;
        }
        setCustomWorkspaces(workspaceResponse.workspaces);
        setConfigReady(true);
      })
      .catch((cause: Error) => {
        if (active) {
          setError(cause.message);
          setConfigReady(true);
        }
      });
    return () => { active = false; };
  }, [isAuthenticated, account, workspaceKey]);

  useEffect(() => {
    if (!configDirty || !configReady || !isAuthenticated) return;
    const configToSave = workspaceConfig;
    const timeout = window.setTimeout(() => {
      setSaveStatus("saving");
      request(`/customization/${encodeURIComponent(workspaceKey)}`, { method: "PUT", body: JSON.stringify(configToSave) })
        .then(() => {
          setSaveStatus("saved");
          setConfigDirty(workspaceConfigRef.current !== configToSave);
        })
        .catch((cause: Error) => { setSaveStatus("error"); setError(cause.message); });
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [configDirty, configReady, isAuthenticated, workspaceConfig, workspaceKey]);

  async function signIn(password: string, email?: string) {
    setError("");
    try {
      const { user } = await request<{ user: Account }>("/auth/login", { method: "POST", body: JSON.stringify(email ? { email, password } : { password }) });
      setAccount(user);
      setAuthenticated(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in.");
    }
  }

  async function signOut() {
    if (configDirty && !(await saveWorkspaceConfig())) return;
    try {
      await request("/auth/logout", { method: "POST" });
    } finally {
      setAuthenticated(false);
      setAccount(null);
      setMonthlyReports([]);
      setConfigReady(false);
      setCustomWorkspaces([]);
      setConfigDirty(false);
      landingApplied.current = false;
      setPage("Overview");
    }
  }

  async function saveSite(input: { name: string; url: string; category: string }, siteId?: string): Promise<boolean> {
    setError("");
    try {
      const { site } = await request<{ site: ApiSite }>(siteId ? `/sites/${siteId}` : "/sites", {
        method: siteId ? "PATCH" : "POST",
        body: JSON.stringify(input),
      });
      if (siteId) {
        setSites((current) => current.map((item) => item.id === siteId ? { ...item, ...site } : item));
        setSiteDetail((current) => current?.id === siteId ? { ...current, ...site } : current);
      } else {
        setSites((current) => [...current, {
          ...site,
          initials: site.name.slice(0, 2).toUpperCase(),
          accent: ["mint", "violet", "amber", "blue"][current.length % 4],
        }]);
      }
      setAddOpen(false);
      setEditingSite(null);
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to save website.";
      setError(message);
      return false;
    }
  }

  async function saveUser(userId: string, input: Pick<UserInfo, "name" | "email" | "status">): Promise<boolean> {
    setError("");
    try {
      const { user } = await request<{ user: ApiUser }>(`/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
      setUsers((current) => current.map((item) => item.id === userId
        ? { id: user.id, name: user.name, email: user.email, website: user.website, joined: user.createdAt, status: user.status }
        : item));
      setEditingUser(null);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update user.");
      return false;
    }
  }

  async function saveUserCount(siteId: string, userCount: number | null): Promise<boolean> {
    setError("");
    try {
      const { site } = await request<{ site: ApiSite }>(`/sites/${siteId}/user-count`, {
        method: "PATCH",
        body: JSON.stringify({ userCount }),
      });
      const update = (current: Site | null) => current?.id === siteId ? { ...current, ...site } : current;
      setSites((current) => current.map((item) => item.id === siteId ? { ...item, ...site } : item));
      setSiteDetail(update);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update the reported user count.");
      return false;
    }
  }

  async function saveMonthlyReport(siteId: string, month: string, input: MonthlyReportInput): Promise<boolean> {
    setError("");
    try {
      const { report } = await request<{ report: MonthlyReport }>(`/sites/${siteId}/monthly-reports/${month}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
      setMonthlyReports((current) => [
        report,
        ...current.filter((item) => item.siteId !== report.siteId || item.month !== report.month),
      ]);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update the monthly report.");
      return false;
    }
  }

  async function removeSite(site: Site) {
    if (!window.confirm(`Remove ${site.name} from this control panel?`)) return;
    try {
      await request(`/sites/${site.id}`, { method: "DELETE" });
      setSites((current) => current.filter((item) => item.id !== site.id));
      setSiteDetail((current) => current?.id === site.id ? null : current);
      if (workspaceConfigRef.current.filters.siteIds.includes(site.id)) {
        updateWorkspaceConfig({ filters: { siteIds: workspaceConfigRef.current.filters.siteIds.filter((siteId) => siteId !== site.id) } });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to remove website.");
    }
  }

  function updateWorkspaceConfig(update: Partial<WorkspaceConfig>) {
    setWorkspaceConfig((current) => ({ ...current, ...update }));
    setConfigDirty(true);
  }

  async function saveWorkspaceConfig(next = workspaceConfig): Promise<boolean> {
    setSaveStatus("saving");
    try {
      await request(`/customization/${encodeURIComponent(workspaceKey)}`, { method: "PUT", body: JSON.stringify(next) });
      if (workspaceConfigRef.current !== next) return saveWorkspaceConfig(workspaceConfigRef.current);
      setConfigDirty(false);
      setSaveStatus("saved");
      return true;
    } catch (cause) {
      setSaveStatus("error");
      setError(cause instanceof Error ? cause.message : "Could not save workspace preferences.");
      return false;
    }
  }

  async function switchWorkspace(key: string) {
    if (configDirty && !(await saveWorkspaceConfig())) return;
    setActiveWorkspaceKey(key);
    setPage("Overview");
    setSiteDetail(null);
  }

  async function loadConfigHistory() {
    try {
      const { history } = await request<{ history: typeof configHistory }>(`/customization/${encodeURIComponent(workspaceKey)}/history`);
      setConfigHistory(history);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load configuration history.");
    }
  }

  async function createWorkspace(name: string, preset: string) {
    if (configDirty && !(await saveWorkspaceConfig())) return;
    try {
      const { workspace } = await request<{ workspace: SavedWorkspace }>("/workspaces", { method: "POST", body: JSON.stringify({ name, preset }) });
      const config = defaultConfig(preset, name);
      await request(`/customization/${encodeURIComponent(workspace.id)}`, { method: "PUT", body: JSON.stringify(config) });
      setCustomWorkspaces((current) => [...current, workspace]);
      setActiveWorkspaceKey(workspace.id);
      setPage("Overview");
      setWorkspaceConfig(config);
      setConfigReady(true);
      setConfigDirty(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create workspace.");
    }
  }

  async function renameWorkspace(name: string) {
    const workspace = customWorkspaces.find((entry) => entry.id === workspaceKey);
    if (!workspace) return;
    try {
      const { workspace: updated } = await request<{ workspace: SavedWorkspace }>(`/workspaces/${encodeURIComponent(workspace.id)}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setCustomWorkspaces((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      updateWorkspaceConfig({ name });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not rename workspace.");
    }
  }

  async function duplicateWorkspace(name: string) {
    try {
      const { workspace } = await request<{ workspace: SavedWorkspace }>("/workspaces", { method: "POST", body: JSON.stringify({ name, preset: "Custom Layout" }) });
      const duplicate = { ...workspaceConfig, name, preset: "Custom Layout", widgets: workspaceConfig.widgets.map((widget) => ({ ...widget })), navigation: workspaceConfig.navigation.map((item) => ({ ...item })) };
      await request(`/customization/${encodeURIComponent(workspace.id)}`, { method: "PUT", body: JSON.stringify(duplicate) });
      setCustomWorkspaces((current) => [...current, workspace]);
      setActiveWorkspaceKey(workspace.id);
      setWorkspaceConfig(duplicate);
      setConfigDirty(false);
      setPage("Overview");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not duplicate workspace.");
    }
  }

  async function deleteWorkspace(workspace: SavedWorkspace) {
    try {
      setConfigDirty(false);
      await request(`/workspaces/${encodeURIComponent(workspace.id)}`, { method: "DELETE" });
      setCustomWorkspaces((current) => current.filter((entry) => entry.id !== workspace.id));
      setActiveWorkspaceKey("global");
      setPage("Overview");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete workspace.");
    }
  }

  function resetWorkspaceConfig() {
    const name = customWorkspaces.find((workspace) => workspace.id === workspaceKey)?.name ?? "Main Overview";
    const config = defaultConfig("Executive Overview", name, workspaceKey.startsWith("site:") ? workspaceKey.slice(5) : undefined);
    setWorkspaceConfig(config);
    setConfigDirty(true);
  }

  if (checkingSession) return <div className="loading-screen"><span className="brand-mark">K</span><div className="loading-copy">Securing your workspace…</div></div>;
  if (!isAuthenticated) return <Login onSubmit={signIn} error={error} />;

  return (
    <div className={`app-shell ${workspaceConfig.theme === "dark" ? "theme-dark" : ""} ${workspaceConfig.glass ? "theme-glass" : ""} ${!workspaceConfig.animations ? "no-animations" : ""} ${workspaceConfig.sidebarCollapsed ? "sidebar-collapsed" : ""} ${workspaceConfig.sidebarPosition === "right" ? "sidebar-right" : ""} ${workspaceConfig.preferences.reducedMotion ? "reduce-motion" : ""} ${workspaceConfig.preferences.highContrast ? "high-contrast" : ""} ${workspaceConfig.preferences.tableDensity === "compact" ? "table-compact" : ""} ${workspaceConfig.iconStyle === "bold" ? "icon-bold" : ""}`} style={{ "--accent": workspaceConfig.accent, "--canvas": workspaceConfig.background, "--card-radius": `${workspaceConfig.borderRadius}px`, "--font-size-base": `${workspaceConfig.fontSize}px`, "--font-family": workspaceConfig.typography === "system" ? "system-ui, sans-serif" : `"${workspaceConfig.typography}", sans-serif`, "--card-shadow": workspaceConfig.shadow ? "0 2px 8px rgba(20,21,17,.045)" : "none", "--motion-duration": workspaceConfig.animations ? "150ms" : "0ms" } as CSSProperties}>
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close menu" />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-block">
          <div className="brand-mark">K</div>
          <div><div className="brand-name">KANGLEI</div><div className="brand-sub">PRIVATE LIMITED</div></div>
          <button className="icon-btn sidebar-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={17} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-icon"><Command size={17} /></div>
          <label className="workspace-text"><span>Workspace</span><select className="workspace-select" value={workspaceKey.startsWith("site:") ? (account?.role === "founder" ? "global" : "main") : workspaceKey} onChange={(event) => { void switchWorkspace(event.target.value); }}><option value={account?.role === "founder" ? "global" : "main"}>Main Overview</option>{customWorkspaces.map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}</select></label>
          <ChevronDown size={15} className="muted" />
        </div>
        {workspaceConfig.navigationGroups.map((group) => <div key={group}>
          <div className="nav-label">{group.toUpperCase()}</div>
        <nav className="main-nav">{workspaceConfig.navigation.filter((item) => item.visible && item.group === group && item.target !== "Customization" && item.target !== "Infrastructure").map((item) => {
            const Icon = iconForNavigation(item.icon);
            return <button key={item.id} onClick={() => { setPage(item.target); setSiteDetail(null); setMobileNav(false); }} className={`nav-item ${page === item.target && !siteDetail ? "active" : ""}`}>
              <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
            </button>;
          })}</nav>
        </div>)}
        <div className="nav-label sites-label"><span>CONNECTED SITES</span><button aria-label="Add website" onClick={() => setAddOpen(true)} className="tiny-add"><Plus size={15} /></button></div>
        <nav className="site-nav">
          {sites.length === 0 ? <div className="site-nav-empty">Your connected sites will show here.</div> : sites.map((site) => (
            <button key={site.id} className={`nav-item site-nav-item ${siteDetail?.id === site.id ? "active" : ""}`} onClick={() => { setActiveWorkspaceKey(`site:${site.id}`); setSiteDetail(site); setMobileNav(false); }}>
              <span className={`site-mini ${site.accent}`}>{site.initials}</span><span className="site-nav-name">{site.name}</span><span className={`site-presence ${site.state === "Connected" ? "online" : ""}`} />
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setPage("Settings")}><Settings2 size={17} /><span>Settings</span></button>
          <button className="nav-item" onClick={() => setError("Support contact: hello@kanglei.com")}><CircleHelp size={17} /><span>Help & support</span></button>
          <div className="sidebar-divider" />
          <div className="profile-row">
            <div className="profile-avatar">{account?.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() ?? "—"}</div>
            <div className="profile-info"><strong>{account?.name ?? "Administrator"}</strong><span>{account?.role === "founder" ? "Founder · Super Admin" : "Administrator"}</span></div>
            <button className="icon-btn profile-more" title="Sign out" onClick={signOut}><LogOut size={15} /></button>
          </div>
          <div className="tagline">INTELLIGENCE. REIMAGINED.</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="breadcrumbs"><span>Kanglei</span><ChevronRight size={14} /><strong>{siteDetail?.name ?? page}</strong></div></div>
          <div className="topbar-right">
            <div className="system-status"><span className="status-indicator" /> Secure session active</div>
            <button className="icon-btn top-notif" onClick={() => { setPage("Notifications"); setSiteDetail(null); }} aria-label="Notifications"><Bell size={18} /></button>
            <button className="top-avatar" title="Account profile" onClick={() => { setPage("Settings"); setSiteDetail(null); }}>{account?.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() ?? "—"}</button>
          </div>
        </header>
        <div className="page-content">
          {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {!configReady ? <div className="workspace-loading"><span className="brand-mark">K</span><span>Loading your saved workspace…</span></div> :
          siteDetail ? <WebsiteDetail site={siteDetail} monthlyReports={monthlyReports} onBack={() => setSiteDetail(null)} canEditUserCount={canEditSites} onSaveUserCount={saveUserCount} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} canEditFinance={canEditFinance} canEditMonthlyUsers={canEditMonthlyUsers} onSaveMonthlyReport={saveMonthlyReport} defaultCurrency={workspaceConfig.preferences.currency} /> :
            page === "Overview" ? <Overview sites={sites} users={users} monthlyReports={monthlyReports} name={account?.name ?? "there"} onNavigate={setPage} loading={loadingData} config={workspaceConfig} onConfigChange={updateWorkspaceConfig} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} /> :
            page === "All websites" ? <Websites sites={sites} monthlyReports={monthlyReports} onAdd={() => setAddOpen(true)} onEdit={setEditingSite} onRemove={removeSite} onOpen={setSiteDetail} loading={loadingData} /> :
            page === "Users" ? <UsersPage users={users} sites={sites} search={search} setSearch={setSearch} filterSite={filterSite} setFilterSite={setFilterSite} loading={loadingData} config={workspaceConfig} canEdit={canEditUsers} onEdit={setEditingUser} /> :
            page === "Finance" ? <Finance sites={sites} monthlyReports={monthlyReports} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} canEditFinance={canEditFinance} canEditMonthlyUsers={canEditMonthlyUsers} onSaveReport={saveMonthlyReport} defaultCurrency={workspaceConfig.preferences.currency} /> :
            page === "Notifications" ? <Notifications /> :
            page === "Customization" && canCustomize ? <CustomizationStudio config={workspaceConfig} onChange={updateWorkspaceConfig} onSave={saveWorkspaceConfig} saveStatus={saveStatus} workspaceKey={workspaceKey} sites={sites} workspaces={customWorkspaces} onCreateWorkspace={createWorkspace} onDeleteWorkspace={deleteWorkspace} onRenameWorkspace={renameWorkspace} onDuplicateWorkspace={duplicateWorkspace} onSelectWorkspace={switchWorkspace} onReset={resetWorkspaceConfig} history={configHistory} onLoadHistory={loadConfigHistory} onRestore={(config) => { setWorkspaceConfig(withoutInfrastructure(config)); setConfigDirty(true); }} account={account} /> :
            <SettingsPage account={account} onSignOut={signOut} />}
        </div>
        <footer className="page-footer"><span>© 2026 Kanglei Private Limited</span><span><span className="footer-live-dot" /> Secure administrator workspace</span></footer>
      </main>
      {(addOpen || editingSite) && <AddWebsiteModal key={editingSite?.id ?? "new-site"} initial={editingSite ?? undefined} onClose={() => { setAddOpen(false); setEditingSite(null); }} onSave={saveSite} />}
      {editingUser && <EditUserModal initial={editingUser} onClose={() => setEditingUser(null)} onSave={saveUser} />}
    </div>
  );
}

function Login({ onSubmit, error }: { onSubmit: (password: string, email?: string) => void; error: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailLogin, setEmailLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    await onSubmit(password, emailLogin ? email : undefined);
    setSubmitting(false);
  }
  return <div className="login-page">
    <div className="login-brand"><span className="brand-mark">K</span><span><strong>KANGLEI</strong><small>PRIVATE LIMITED</small></span></div>
    <div className="login-main">
      <div className="login-kicker"><span className="kicker-line" /> FOUNDER ACCESS</div>
      <h1>Your digital<br /><span>command center.</span></h1>
      <p className="login-intro">One secure place to oversee the entire Kanglei ecosystem.</p>
      <form className="login-form" onSubmit={submit}>
        {emailLogin && <><label htmlFor="email">Administrator email</label><div className="input-wrap"><Users size={17} /><input id="email" type="email" autoComplete="username" placeholder="admin@kanglei.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></>}
        <div className="password-label"><label htmlFor="password">Password</label><a href="mailto:hello@kanglei.com?subject=Password%20reset">Forgot password?</a></div>
        <div className="input-wrap"><LockKeyhole size={17} /><input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="login-submit" disabled={submitting}>{submitting ? "Verifying access…" : <>Sign in securely <ArrowRight size={17} /></>}</button>
        <button type="button" className="login-mode-toggle" onClick={() => setEmailLogin(!emailLogin)}>{emailLogin ? "Founder sign-in with password only" : "Administrator? Sign in with email"}</button>
      </form>
      <div className="secure-note"><ShieldCheck size={16} /><span>Protected with encrypted, founder-only access</span></div>
    </div>
    <div className="login-foot"><span>INTELLIGENCE. REIMAGINED.</span><span>© 2026 Kanglei Private Limited</span></div>
    <div className="login-visual"><div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" /><div className="visual-glow" /><div className="visual-center"><div className="visual-k">K</div><div className="visual-label">KANGLEI<br />CENTRAL CONTROL</div></div><div className="orbit-tag tag-sites"><Globe2 size={15} /> Digital ecosystem</div><div className="orbit-tag tag-security"><ShieldCheck size={15} /> Private by design</div><div className="orbit-tag tag-live"><span className="footer-live-dot" /> One secure command center</div></div>
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: ReactNode; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="heading-action">{action}</div>}</div>;
}

function Overview({ sites, users, monthlyReports, name, onNavigate, loading, config, onConfigChange, canReadFinance, canReadMonthlyUsers }: { sites: Site[]; users: UserInfo[]; monthlyReports: MonthlyReport[]; name: string; onNavigate: (page: Page) => void; loading: boolean; config: WorkspaceConfig; onConfigChange: (update: Partial<WorkspaceConfig>) => void; canReadFinance: boolean; canReadMonthlyUsers: boolean }) {
  const [draggedWidget, setDraggedWidget] = useState<WidgetId | null>(null);
  const orderedWidgets = config.widgets.filter((widget) => widget.visible && !retiredInfrastructureWidgets.has(widget.id));
  function reorder(target: WidgetId) {
    if (!draggedWidget || draggedWidget === target) return;
    const updated = [...config.widgets];
    const from = updated.findIndex((widget) => widget.id === draggedWidget);
    const to = updated.findIndex((widget) => widget.id === target);
    const [item] = updated.splice(from, 1);
    updated.splice(to, 0, item);
    onConfigChange({ widgets: updated });
    setDraggedWidget(null);
  }
  const filteredSites = config.filters.siteIds.length ? sites.filter((site) => config.filters.siteIds.includes(site.id)) : sites;
  const filteredUsers = config.filters.siteIds.length ? users.filter((user) => filteredSites.some((site) => site.name === user.website)) : users;
  const filteredReports = monthlyReports.filter((report) => filteredSites.some((site) => site.id === report.siteId));
  return <>
    <PageHeading eyebrow={new Intl.DateTimeFormat(config.preferences.language === "fr" ? "fr-FR" : config.preferences.language === "hi" ? "hi-IN" : "en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: config.preferences.timeZone }).format(new Date()).toUpperCase()} title={<>Welcome, {name.split(" ")[0]} <span className="wave">✦</span></>} description={`${config.name} · Your personalized command center.`} action={<button className="button button-outline" onClick={() => onNavigate("All websites")}><ArrowDownUp size={15} /> Manage websites</button>} />
    {orderedWidgets.length === 0 ? <section className="panel"><EmptyState icon={LayoutDashboard} title="This dashboard is empty" text="No widgets are enabled for this saved workspace." /></section> :
      <div className={`dashboard-widgets ${config.layout === "list" ? "widget-list" : ""}`}>
        {orderedWidgets.map((widget) => <div key={widget.id} className={`dashboard-widget span-${widget.size}`} draggable onDragStart={() => setDraggedWidget(widget.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => reorder(widget.id)} onDragEnd={() => setDraggedWidget(null)}>
          <div className="widget-grip" title="Drag to reorder"><GripVertical size={15} /></div>
          <OverviewWidget setting={widget} sites={filteredSites} users={filteredUsers} monthlyReports={filteredReports} onNavigate={onNavigate} loading={loading} period={config.preferences.chartPeriod} currency={config.preferences.currency} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} />
        </div>)}
      </div>}
  </>;
}

function OverviewWidget({ setting, sites, users, monthlyReports, onNavigate, loading, period, currency, canReadFinance, canReadMonthlyUsers }: { setting: WidgetSetting; sites: Site[]; users: UserInfo[]; monthlyReports: MonthlyReport[]; onNavigate: (page: Page) => void; loading: boolean; period: string; currency: Currency; canReadFinance: boolean; canReadMonthlyUsers: boolean }) {
  const catalog = widgetCatalog.find((widget) => widget.id === setting.id)!;
  const iconMap: Record<WidgetId, typeof Globe2> = {
    websites: Globe2, users: Users, revenue: CreditCard, investments: ArrowDownUp, transactions: ArrowDownToLine,
    activeSites: Check, offlineSites: Cloud, serverMonitoring: Server, apiMonitoring: Network, websiteTraffic: Activity,
    recentActivities: Activity, notifications: Bell, financialAnalytics: FileBarChart2, systemPerformance: MonitorCog,
  };
  const Icon = iconMap[setting.id];
  const values: Partial<Record<WidgetId, string | number>> = {
    websites: sites.length,
    users: users.length || "—",
    revenue: formatRevenueTotal(monthlyReports.filter((report) => report.month === currentMonthKey())),
    investments: formatInvestmentTotal(monthlyReports.filter((report) => report.month === currentMonthKey())),
    transactions: formatTransactionTotal(monthlyReports.filter((report) => report.month === currentMonthKey())),
  };
  const targets: Partial<Record<WidgetId, Page>> = {
    websites: "All websites", users: "Users", revenue: "Finance", investments: "Finance", transactions: "Finance",
    activeSites: "All websites", offlineSites: "All websites", serverMonitoring: "All websites",
    apiMonitoring: "All websites", websiteTraffic: "All websites", recentActivities: "Notifications",
    notifications: "Notifications", financialAnalytics: "Finance", systemPerformance: "All websites",
  };
  const dataBacked = setting.id === "websites" || (setting.id === "users" && users.length > 0) ||
    (["revenue", "investments", "transactions"].includes(setting.id) && monthlyReports.some((report) =>
      report.month === currentMonthKey() &&
      (setting.id === "revenue" ? report.revenue !== null :
        setting.id === "investments" ? report.monthlyInvestment !== null : report.monthlyTransactions !== null),
    ));
  const value = values[setting.id] ?? "—";
  const emptyDescription = setting.id === "websites" ? "Website records in this workspace." :
    setting.id === "users" ? "User counts arrive through approved integrations." :
    setting.id === "revenue" ? "No manual monthly revenue reports have been entered." :
    setting.id === "investments" ? "No manual monthly investment reports have been entered." :
    setting.id === "transactions" ? "No monthly transaction counts have been entered." :
    setting.id === "financialAnalytics" ? "Add a monthly report in Finance to graph revenue and registrations." :
    setting.id === "notifications" || setting.id === "recentActivities" ? "No source events are available yet." :
    "Connect an authorized source to show live data.";
  if (["websites", "users", "revenue", "investments", "transactions", "activeSites", "offlineSites"].includes(setting.id)) {
    return <article className={`panel widget-card metric-widget ${loading ? "widget-loading" : ""}`}>
      <div className="metric-top"><span>{catalog.title}</span><span className="metric-icon green"><Icon size={16} /></span></div>
      <div className="metric-value">{loading && setting.id === "websites" ? <span className="skeleton skeleton-number" /> : value}</div>
      <div className="metric-sub">{["revenue", "investments", "transactions"].includes(setting.id) ? dataBacked ? `Manual reports · ${currentMonthKey()}` : "No monthly report entered" : dataBacked ? setting.id === "websites" ? `${sites.filter((site) => site.state === "Connected").length} integrations connected` : "Across authorized website sources" : "Live source required"}</div>
      <button className="widget-open" onClick={() => onNavigate(targets[setting.id] ?? "Overview")}>View details <ArrowRight size={13} /></button>
    </article>;
  }
  const dashboardTrend = setting.id === "financialAnalytics"
    ? buildMonthlyTrend(monthlyReports, currentMonthKey(), "all", currency)
    : [];
  const hasVisibleTrend = dashboardTrend.some((point) =>
    (canReadFinance && point.revenue !== null) || (canReadMonthlyUsers && point.registrations !== null),
  );
  if (setting.id === "financialAnalytics" && hasVisibleTrend) {
    return <article className="panel widget-card chart-widget"><Suspense fallback={<div className="trend-chart trend-chart-compact">Loading graph…</div>}><FinanceCharts data={dashboardTrend} month={currentMonthKey()} currency={currency} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} onCurrencyChange={() => {}} compact /></Suspense><button className="widget-open" onClick={() => onNavigate("Finance")}>View monthly reports <ArrowRight size={13} /></button></article>;
  }
  if (setting.id === "financialAnalytics" || setting.id === "websiteTraffic") {
    return <article className="panel widget-card chart-widget"><div className="panel-heading"><div><h2>{catalog.title}</h2><p>{period} · reported data only</p></div><Icon size={16} className="widget-head-icon" /></div><EmptyState icon={FileBarChart2} title="No monthly reports" text={emptyDescription} compact /><button className="widget-open" onClick={() => onNavigate(targets[setting.id] ?? "Finance")}>{setting.id === "financialAnalytics" ? "View Finance" : "View website analytics"} <ArrowRight size={13} /></button></article>;
  }
  const EmptyIcon = setting.id === "notifications" ? Bell : Activity;
  return <article className="panel widget-card activity-widget"><div className="panel-heading"><div><h2>{catalog.title}</h2><p>From connected platforms</p></div><Icon size={16} className="widget-head-icon" /></div><EmptyState icon={EmptyIcon} title="Nothing to report" text={emptyDescription} compact /><button className="widget-open" onClick={() => onNavigate(targets[setting.id] ?? "Overview")}>View activity <ArrowRight size={13} /></button></article>;
}

function EmptyState({ icon: Icon, title, text, action, compact = false }: { icon: typeof Globe2; title: string; text: string; action?: ReactNode; compact?: boolean }) {
  return <div className={`empty-state ${compact ? "compact" : ""}`}><div className="empty-icon"><Icon size={19} /></div><strong>{title}</strong><span>{text}</span>{action && <div className="empty-action">{action}</div>}</div>;
}

function Websites({ sites, monthlyReports, onAdd, onEdit, onRemove, onOpen, loading }: { sites: Site[]; monthlyReports: MonthlyReport[]; onAdd: () => void; onEdit: (site: Site) => void; onRemove: (site: Site) => void; onOpen: (site: Site) => void; loading: boolean }) {
  return <>
    <PageHeading eyebrow="DIGITAL ECOSYSTEM" title="All websites" description="Manage website records and manually reported metrics. Adding a URL does not connect its platform." action={<button className="button button-dark" onClick={onAdd}><Plus size={16} /> Add website</button>} />
    <div className="section-toolbar"><div className="section-count"><strong>{sites.length}</strong> {sites.length === 1 ? "website" : "websites"} configured</div></div>
    {loading ? <div className="website-grid">{[1, 2].map((x) => <div className="website-card skeleton-card" key={x} />)}</div> : sites.length === 0 ? <div className="panel empty-sites-panel"><EmptyState icon={Globe2} title="No website records yet" text="Add a website record to track its details. Adding a URL alone does not grant platform access." action={<button className="button button-dark" onClick={onAdd}><Plus size={16} /> Add website</button>} /></div> :
      <div className="website-grid">{sites.map((site) => {
        const report = monthlyReports.find((item) => item.siteId === site.id && item.month === currentMonthKey());
        return <article className="website-card" key={site.id}>
        <div className="website-card-top"><span className={`site-logo large ${site.accent}`}>{site.initials}</span><button className="icon-btn" aria-label={`Options for ${site.name}`}><MoreHorizontal size={18} /></button></div>
        <div className="website-title-row"><h2>{site.name}</h2></div>
        <a className="website-url" href={site.url.startsWith("http") ? site.url : `https://${site.url}`} target="_blank" rel="noreferrer">{site.url}<ExternalLink size={13} /></a>
        <div className="website-category"><span>{site.category}</span><span className="scope-label"><LockKeyhole size={12} /> Scoped access only</span></div>
        <div className="website-stats"><div><span>Users · manual</span><strong>{site.userCount == null ? "—" : site.userCount.toLocaleString()}</strong></div><div><span>Revenue · manual this month</span><strong>{formatCurrencyAmount(report?.revenue ?? null, report?.currency ?? null)}</strong></div><div><span>Health</span><strong className="unknown-text">Not checked</strong></div></div>
        <div className="website-actions"><button className="website-open" onClick={() => onOpen(site)}>Open dashboard <ArrowRight size={15} /></button><button className="site-action" onClick={() => onEdit(site)}>Edit</button><button className="site-action remove" onClick={() => onRemove(site)}>Remove</button></div>
      </article>;
      })}</div>}
  </>;
}

function WebsiteDetail({ site, monthlyReports, onBack, canEditUserCount, onSaveUserCount, canReadFinance, canReadMonthlyUsers, canEditFinance, canEditMonthlyUsers, onSaveMonthlyReport, defaultCurrency }: {
  site: Site;
  monthlyReports: MonthlyReport[];
  onBack: () => void;
  canEditUserCount: boolean;
  onSaveUserCount: (siteId: string, userCount: number | null) => Promise<boolean>;
  canReadFinance: boolean;
  canReadMonthlyUsers: boolean;
  canEditFinance: boolean;
  canEditMonthlyUsers: boolean;
  onSaveMonthlyReport: (siteId: string, month: string, input: MonthlyReportInput) => Promise<boolean>;
  defaultCurrency: Currency;
}) {
  const [editingUserCount, setEditingUserCount] = useState(false);
  const [editingMonthlyReport, setEditingMonthlyReport] = useState(false);
  const month = currentMonthKey();
  const report = monthlyReports.find((item) => item.siteId === site.id && item.month === month) ?? null;
  return <>
    <button className="back-link" onClick={onBack}><ArrowLeft size={15} /> All websites</button>
    <PageHeading eyebrow="WEBSITE CONTROL" title={site.name} description={site.url} action={(canEditFinance || canEditMonthlyUsers) && <button className="button button-outline" onClick={() => setEditingMonthlyReport(true)}>Edit monthly report</button>} />
    <div className="detail-tabs">{["Overview", "Users", "Finance", "Content", "Security", "Logs"].map((item, index) => <button className={index === 0 ? "selected" : ""} key={item} onClick={() => index !== 0 && alert(`The ${item.toLowerCase()} view becomes available when an approved integration provides this data.`)}>{item}</button>)}</div>
    <div className="detail-metrics">
      <div className="metric-card"><span>Users</span><strong>{site.userCount == null ? "—" : site.userCount.toLocaleString()}</strong><small>{site.userCount == null ? "No manual count reported" : `Manually reported${site.userCountUpdatedAt ? ` · ${new Date(site.userCountUpdatedAt).toLocaleDateString()}` : ""}`}</small>{canEditUserCount && <button className="text-button metric-edit" onClick={() => setEditingUserCount(true)}>{site.userCount == null ? "Add count" : "Edit count"}</button>}</div>
      <div className="metric-card"><span>New registrations · {month}</span><strong>{canReadMonthlyUsers ? report?.monthlyRegistrations?.toLocaleString() ?? "—" : "Restricted"}</strong><small>{canReadMonthlyUsers ? report?.monthlyRegistrations == null ? "No monthly report" : "Manual report" : "Requires user-report access"}</small></div>
      <div className="metric-card"><span>Monthly revenue · {month}</span><strong>{canReadFinance ? formatCurrencyAmount(report?.revenue ?? null, report?.currency ?? null) : "Restricted"}</strong><small>{canReadFinance ? report?.revenue == null ? "No monthly report" : "Manual report" : "Requires finance access"}</small></div>
      <div className="metric-card"><span>Monthly investment · {month}</span><strong>{canReadFinance ? formatCurrencyAmount(report?.monthlyInvestment ?? null, report?.currency ?? null) : "Restricted"}</strong><small>{canReadFinance ? report?.monthlyInvestment == null ? "No monthly report" : "Manual report" : "Requires finance access"}</small></div>
      <div className="metric-card"><span>Transactions · {month}</span><strong>{canReadFinance ? report?.monthlyTransactions?.toLocaleString() ?? "—" : "Restricted"}</strong><small>{canReadFinance ? report?.monthlyTransactions == null ? "No monthly report" : "Manual report" : "Requires finance access"}</small></div>
      <div className="metric-card"><span>Traffic</span><strong>—</strong><small>Integration required</small></div>
      <div className="metric-card"><span>SSL status</span><strong>—</strong><small>Integration required</small></div>
    </div>
    <section className="panel detail-empty"><EmptyState icon={Cloud} title="No integration data available" text="This website is listed in the control panel, but no platform API has been connected. Site ownership, server access, and analytics are never assumed." /></section>
    <section className="panel access-panel"><div><h2>Access boundaries</h2><p>Manual reports stay in this control panel; external platform data remains separate.</p></div><div className="boundary-list"><span><Check size={14} /> Website record</span><span><X size={14} /> External user data</span><span><X size={14} /> External finance sync</span><span><X size={14} /> Server controls</span></div></section>
    {editingUserCount && <EditUserCountModal initial={site.userCount} siteName={site.name} onClose={() => setEditingUserCount(false)} onSave={(userCount) => onSaveUserCount(site.id, userCount)} />}
    {editingMonthlyReport && <EditMonthlyReportModal sites={[site]} initial={report} initialMonth={month} defaultCurrency={defaultCurrency} canEditFinance={canEditFinance} canEditMonthlyUsers={canEditMonthlyUsers} onClose={() => setEditingMonthlyReport(false)} onSave={onSaveMonthlyReport} />}
  </>;
}

function formatConfiguredDate(value: string, preferences: WorkspaceConfig["preferences"]) {
  const locale = preferences.language === "fr" ? "fr-FR" : preferences.language === "hi" ? "hi-IN" : "en-US";
  const date = new Date(value);
  if (preferences.dateFormat === "MMM d, yyyy") {
    return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: preferences.timeZone }).format(date);
  }
  const parts = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: preferences.timeZone }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return preferences.dateFormat === "yyyy-MM-dd"
    ? `${values.year}-${values.month}-${values.day}`
    : `${values.day}/${values.month}/${values.year}`;
}

function UsersPage({ users, sites, search, setSearch, filterSite, setFilterSite, loading, config, canEdit, onEdit }: { users: UserInfo[]; sites: Site[]; search: string; setSearch: (value: string) => void; filterSite: string; setFilterSite: (value: string) => void; loading: boolean; config: WorkspaceConfig; canEdit: boolean; onEdit: (user: UserInfo) => void }) {
  const filtered = useMemo(() => users.filter((user) => (filterSite === "All websites" || user.website === filterSite) && `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase())), [users, filterSite, search]);
  const activeCount = users.filter((user) => user.status.toLowerCase() === "active").length;
  const inactiveCount = users.filter((user) => user.status.toLowerCase() === "inactive").length;
  const monthStart = new Date();
  monthStart.setDate(1);
  return <>
    <PageHeading eyebrow="PEOPLE & ACCESS" title="Users" description="A unified directory with strict separation between platforms." />
    <div className="user-metrics"><div className="metric-card"><span>All users</span><strong>{users.length || "—"}</strong></div><div className="metric-card"><span>Active</span><strong>{users.length ? activeCount : "—"}</strong></div><div className="metric-card"><span>Inactive</span><strong>{users.length ? inactiveCount : "—"}</strong></div><div className="metric-card"><span>New this month</span><strong>{users.length ? users.filter((user) => new Date(user.joined) >= monthStart).length : "—"}</strong></div></div>
    <section className="panel table-panel"><div className="panel-heading"><div><h2>Global directory</h2><p>Edits update the central record only; external platform writes need an authorized connector.</p></div><button className="select-button"><Download size={14} /> Export <ChevronDown size={14} /></button></div>
      <div className="table-filters"><label className="search-field"><Search size={16} /><input placeholder="Search name or email…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><select className="select-button native-select" value={filterSite} onChange={(event) => setFilterSite(event.target.value)}><option>All websites</option>{sites.map((site) => <option key={site.id}>{site.name}</option>)}</select><button className="select-button"><Filter size={14} /> Filters</button></div>
      <div className="table-scroll"><table><thead><tr><th>USER</th><th>WEBSITE</th><th>REGISTERED</th><th>STATUS</th><th /></tr></thead><tbody>{filtered.map((user) => <tr key={user.id}><td><div className="user-cell"><span className="user-avatar">{user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div></td><td>{user.website}</td><td>{formatConfiguredDate(user.joined, config.preferences)}</td><td><span className="status-pill pending"><i />{user.status}</span></td><td>{canEdit && <button className="icon-btn" onClick={() => onEdit(user)} aria-label={`Edit ${user.name}`}><MoreHorizontal size={16} /></button>}</td></tr>)}</tbody></table>
      {loading ? <div className="table-empty">Loading authorized user data…</div> : filtered.length === 0 ? <div className="table-empty"><Users size={23} /><strong>No user data available</strong><span>{users.length ? "No users match your search." : "Connect a user-data scope to an approved platform integration."}</span></div> : null}</div>
    </section>
  </>;
}

function Finance({ sites, monthlyReports, canReadFinance, canReadMonthlyUsers, canEditFinance, canEditMonthlyUsers, onSaveReport, defaultCurrency }: {
  sites: Site[];
  monthlyReports: MonthlyReport[];
  canReadFinance: boolean;
  canReadMonthlyUsers: boolean;
  canEditFinance: boolean;
  canEditMonthlyUsers: boolean;
  onSaveReport: (siteId: string, month: string, input: MonthlyReportInput) => Promise<boolean>;
  defaultCurrency: Currency;
}) {
  const [month, setMonth] = useState(currentMonthKey());
  const [siteFilter, setSiteFilter] = useState("all");
  const [trendCurrency, setTrendCurrency] = useState<Currency>(defaultCurrency);
  const [editingReport, setEditingReport] = useState<MonthlyReport | null>(null);
  const [addingReport, setAddingReport] = useState(false);
  const filtered = monthlyReports.filter((report) => report.month === month && (siteFilter === "all" || report.siteId === siteFilter));
  const trend = buildMonthlyTrend(monthlyReports, month, siteFilter, trendCurrency);
  const currentRevenue = formatRevenueTotal(filtered);
  const currentInvestments = formatInvestmentTotal(filtered);
  const currentTransactions = formatTransactionTotal(filtered);
  const registrationValues = filtered.flatMap((report) => report.monthlyRegistrations === null ? [] : [report.monthlyRegistrations]);
  const registrations = registrationValues.length ? registrationValues.reduce((total, count) => total + count, 0).toLocaleString() : "—";
  const canEdit = canEditFinance || canEditMonthlyUsers;
  return <>
    <PageHeading eyebrow="FINANCIAL OPERATIONS" title="Finance" description="Edit per-website monthly financial and registration reports." action={<div className="finance-actions"><input className="select-button" type="month" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Report month" />{canEdit && sites.length > 0 && <button className="button button-dark" onClick={() => setAddingReport(true)}><Plus size={15} /> Add monthly report</button>}</div>} />
    <div className="finance-metrics">
      {canReadFinance && <div className="metric-card"><span>Combined revenue · {month}</span><strong>{currentRevenue}</strong><small>Manual reports · grouped by currency</small></div>}
      {canReadFinance && <div className="metric-card"><span>Total investments · {month}</span><strong>{currentInvestments}</strong><small>Manual reports · grouped by currency</small></div>}
      {canReadFinance && <div className="metric-card"><span>Total transactions · {month}</span><strong>{currentTransactions}</strong><small>Manually reported transaction counts</small></div>}
      {canReadMonthlyUsers && <div className="metric-card"><span>New registrations · {month}</span><strong>{registrations}</strong><small>Manually reported monthly totals</small></div>}
    </div>
    <Suspense fallback={<div className="panel trend-panel trend-empty">Loading monthly trend…</div>}>
      <FinanceCharts data={trend} month={month} currency={trendCurrency} canReadFinance={canReadFinance} canReadMonthlyUsers={canReadMonthlyUsers} onCurrencyChange={setTrendCurrency} />
    </Suspense>
    <section className="panel table-panel transactions-panel"><div className="panel-heading"><div><h2>Monthly website reports</h2><p>Changes are audited; currencies are not converted.</p></div><select className="select-button native-select" value={siteFilter} onChange={(event) => setSiteFilter(event.target.value)} aria-label="Filter reports by website"><option value="all">All websites</option>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div>
      {filtered.length ? <div className="table-scroll"><table><thead><tr><th>WEBSITE</th><th>MONTH</th>{canReadFinance && <><th>MONTHLY REVENUE</th><th>INVESTMENTS</th><th>TRANSACTIONS</th></>}{canReadMonthlyUsers && <th>NEW REGISTRATIONS</th>}<th>UPDATED</th>{canEdit && <th />}</tr></thead><tbody>{filtered.map((report) => <tr key={`${report.siteId}-${report.month}`}><td>{report.website}<small className="manual-source">Manual report</small></td><td>{report.month}</td>{canReadFinance && <><td>{formatCurrencyAmount(report.revenue, report.currency)}</td><td>{formatCurrencyAmount(report.monthlyInvestment, report.currency)}</td><td>{report.monthlyTransactions?.toLocaleString() ?? "—"}</td></>}{canReadMonthlyUsers && <td>{report.monthlyRegistrations?.toLocaleString() ?? "—"}</td>}<td>{new Date(report.updatedAt).toLocaleDateString()}</td>{canEdit && <td><button className="text-button" onClick={() => setEditingReport(report)} aria-label={`Edit ${report.website} report for ${report.month}`}>Edit</button></td>}</tr>)}</tbody></table></div> : <div className="table-empty"><FileBarChart2 size={23} /><strong>No monthly reports for {month}</strong><span>{canEdit ? "Add a report with actual monthly figures; dashboards will update from the saved data." : "No report data is available for this website and month."}</span></div>}
    </section>
    {!canReadFinance && !canReadMonthlyUsers && <div className="security-notice"><LockKeyhole size={16} /><span>You do not have permission to view financial or monthly registration reports.</span></div>}
    {(addingReport || editingReport) && <EditMonthlyReportModal sites={sites} initial={editingReport} initialMonth={month} defaultCurrency={defaultCurrency} canEditFinance={canEditFinance} canEditMonthlyUsers={canEditMonthlyUsers} onClose={() => { setAddingReport(false); setEditingReport(null); }} onSave={onSaveReport} />}
  </>;
}

function EditMonthlyReportModal({ sites, initial, initialMonth, defaultCurrency, canEditFinance, canEditMonthlyUsers, onClose, onSave }: {
  sites: Site[];
  initial: MonthlyReport | null;
  initialMonth?: string;
  defaultCurrency: Currency;
  canEditFinance: boolean;
  canEditMonthlyUsers: boolean;
  onClose: () => void;
  onSave: (siteId: string, month: string, input: MonthlyReportInput) => Promise<boolean>;
}) {
  const [siteId, setSiteId] = useState(initial?.siteId ?? sites[0]?.id ?? "");
  const [month, setMonth] = useState(initial?.month ?? initialMonth ?? currentMonthKey());
  const [revenue, setRevenue] = useState(initial?.revenue ?? "");
  const [investment, setInvestment] = useState(initial?.monthlyInvestment ?? "");
  const [transactions, setTransactions] = useState(initial?.monthlyTransactions == null ? "" : String(initial.monthlyTransactions));
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency);
  const [registrations, setRegistrations] = useState(initial?.monthlyRegistrations == null ? "" : String(initial.monthlyRegistrations));
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const report: MonthlyReportInput = {};
    if (canEditFinance) {
      if (revenue.trim() && (!/^\d{1,12}(\.\d{1,2})?$/.test(revenue.trim()) || Number(revenue) > 999_999_999_999.99)) {
        setValidationError("Enter a non-negative revenue amount with up to two decimal places.");
        return;
      }
      if (investment.trim() && (!/^\d{1,12}(\.\d{1,2})?$/.test(investment.trim()) || Number(investment) > 999_999_999_999.99)) {
        setValidationError("Enter a non-negative investment amount with up to two decimal places.");
        return;
      }
      const transactionCount = transactions.trim() ? Number(transactions) : null;
      if (transactionCount !== null && (!Number.isSafeInteger(transactionCount) || transactionCount < 0 || transactionCount > 2_147_483_647)) {
        setValidationError("Enter a whole number of transactions, zero or greater.");
        return;
      }
      report.revenue = revenue.trim() ? Number(revenue) : null;
      report.investment = investment.trim() ? Number(investment) : null;
      report.transactions = transactionCount;
      report.currency = currency;
    }
    if (canEditMonthlyUsers) {
      const value = registrations.trim() ? Number(registrations) : null;
      if (value !== null && (!Number.isSafeInteger(value) || value < 0 || value > 2_147_483_647)) {
        setValidationError("Enter a whole number of registrations, zero or greater.");
        return;
      }
      report.registrations = value;
    }
    setValidationError("");
    setSaving(true);
    try {
      if (await onSave(siteId, month, report)) onClose();
    } finally {
      setSaving(false);
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="monthly-report-modal-title">
    <div className="modal-heading"><div><div className="eyebrow">MONTHLY WEBSITE REPORT</div><h2 id="monthly-report-modal-title">{initial ? "Edit monthly report" : "Add monthly report"}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    <p className="modal-copy">Values are entered manually and kept separate by website and month. Revenue and investment use the selected currency; transaction entries are counts. Changes are audited.</p>
    <form onSubmit={submit}>
      <label htmlFor="report-site">Website</label><select id="report-site" className="form-input" value={siteId} onChange={(event) => setSiteId(event.target.value)} disabled={Boolean(initial)} required>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>
      <label htmlFor="report-month">Month</label><input id="report-month" className="form-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} disabled={Boolean(initial)} required />
      {canEditFinance && <><label htmlFor="report-revenue">Monthly revenue</label><div className="revenue-input-row"><input id="report-revenue" className="form-input" type="number" min="0" max="999999999999.99" step="0.01" value={revenue} onChange={(event) => setRevenue(event.target.value)} placeholder="Leave blank to clear" /><select className="form-input" aria-label="Report currency" value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}>{["INR", "USD", "EUR", "GBP"].map((item) => <option key={item}>{item}</option>)}</select></div></>}
      {canEditFinance && <><label htmlFor="report-investment">Monthly investment</label><input id="report-investment" className="form-input" type="number" min="0" max="999999999999.99" step="0.01" value={investment} onChange={(event) => setInvestment(event.target.value)} placeholder="Leave blank to clear" /><label htmlFor="report-transactions">Monthly transaction count</label><input id="report-transactions" className="form-input" type="number" min="0" max="2147483647" step="1" value={transactions} onChange={(event) => setTransactions(event.target.value)} placeholder="Leave blank to clear" /></>}
      {canEditMonthlyUsers && <><label htmlFor="report-registrations">New user registrations</label><input id="report-registrations" className="form-input" type="number" min="0" max="2147483647" step="1" value={registrations} onChange={(event) => setRegistrations(event.target.value)} placeholder="Leave blank to clear" /></>}
      {validationError && <span className="field-error" role="alert">{validationError}</span>}
      <div className="modal-security"><LockKeyhole size={15} /><span>Revenue and investment totals are grouped by their stored currency. Transaction counts are summed. No exchange rate or platform sync is assumed.</span></div>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-dark" disabled={saving || !siteId || !month}>{saving ? "Saving…" : "Save report"}</button></div>
    </form>
  </div></div>;
}

function Notifications() {
  return <>
    <PageHeading eyebrow="SYSTEM-WIDE UPDATES" title="Notifications" description="One feed for important events across your connected platforms." action={<button className="select-button"><Filter size={14} /> All notifications <ChevronDown size={14} /></button>} />
    <div className="notification-tabs"><button className="selected">All <span>0</span></button><button>Unread</button><button>System</button></div>
    <section className="panel notifications-panel"><EmptyState icon={Bell} title="You’re all caught up" text="When connected platforms report new registrations, downtime or security events, they’ll appear here with their source." /></section>
    <div className="notification-preferences"><span><Bell size={17} /><strong>Notification preferences</strong></span><button className="text-button" onClick={() => alert("Notification preferences are available in Settings.")}>Manage preferences <ArrowRight size={14} /></button></div>
  </>;
}

function iconForNavigation(icon: string) {
  const icons: Record<string, typeof LayoutDashboard> = {
    overview: LayoutDashboard, websites: Globe2, users: Users, finance: CreditCard,
    infrastructure: Server, notifications: Bell, settings: Settings2, custom: Sparkles,
  };
  return icons[icon] ?? LayoutDashboard;
}

function CustomizationStudio({ config, onChange, onSave, saveStatus, workspaceKey, sites, workspaces, onCreateWorkspace, onDeleteWorkspace, onRenameWorkspace, onDuplicateWorkspace, onSelectWorkspace, onReset, history, onLoadHistory, onRestore, account }: {
  config: WorkspaceConfig;
  onChange: (update: Partial<WorkspaceConfig>) => void;
  onSave: (config?: WorkspaceConfig) => Promise<boolean>;
  saveStatus: "saved" | "saving" | "error";
  workspaceKey: string;
  sites: Site[];
  workspaces: SavedWorkspace[];
  onCreateWorkspace: (name: string, preset: string) => Promise<void>;
  onDeleteWorkspace: (workspace: SavedWorkspace) => Promise<void>;
  onRenameWorkspace: (name: string) => Promise<void>;
  onDuplicateWorkspace: (name: string) => Promise<void>;
  onSelectWorkspace: (key: string) => void | Promise<void>;
  onReset: () => void;
  history: { id: number; config: WorkspaceConfig; created_at: string }[];
  onLoadHistory: () => void;
  onRestore: (config: WorkspaceConfig) => void;
  account: Account | null;
}) {
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [newWorkspacePreset, setNewWorkspacePreset] = useState("Executive Overview");
  const [newNavLabel, setNewNavLabel] = useState("");
  const [newNavTarget, setNewNavTarget] = useState<Page>("Overview");
  const [newNavGroup, setNewNavGroup] = useState("Workspace");
  const [newGroupName, setNewGroupName] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<WidgetId | null>(null);
  const isCustomWorkspace = workspaceKey.startsWith("custom:");
  const siteId = workspaceKey.startsWith("site:") ? workspaceKey.slice(5) : "";
  const siteName = sites.find((site) => site.id === siteId)?.name;
  useEffect(() => { setShowHistory(false); }, [workspaceKey]);
  const selectedNavigationIcon = (id: string) => iconForNavigation(config.navigation.find((item) => item.id === id)?.icon ?? "overview");
  const updatePreference = <K extends keyof WorkspaceConfig["preferences"]>(key: K, value: WorkspaceConfig["preferences"][K]) => {
    onChange({ preferences: { ...config.preferences, [key]: value } });
  };
  function applyPreset(preset: string) {
    const presetConfig = defaultConfig(preset, config.name);
    onChange({ preset, widgets: config.widgets.map((item) => ({ ...item, visible: presetConfig.widgets.find((presetWidget) => presetWidget.id === item.id)?.visible ?? false })) });
  }
  function updateWidget(id: WidgetId, update: Partial<WidgetSetting>) {
    onChange({ widgets: config.widgets.map((widget) => widget.id === id ? { ...widget, ...update } : widget) });
  }
  function reorderWidget(target: WidgetId) {
    if (!draggedWidget || draggedWidget === target) return;
    const widgets = [...config.widgets];
    const from = widgets.findIndex((widget) => widget.id === draggedWidget);
    const to = widgets.findIndex((widget) => widget.id === target);
    const [item] = widgets.splice(from, 1);
    widgets.splice(to, 0, item);
    onChange({ widgets });
    setDraggedWidget(null);
  }
  function addNavigationItem() {
    const label = newNavLabel.trim();
    if (!label) return;
    onChange({ navigation: [...config.navigation, { id: `custom-${Date.now()}`, label, target: newNavTarget, icon: "custom", group: newNavGroup, visible: true }] });
    setNewNavLabel("");
  }
  function addNavigationGroup() {
    const group = newGroupName.trim();
    if (!group || config.navigationGroups.some((item) => item.toLowerCase() === group.toLowerCase())) return;
    onChange({ navigationGroups: [...config.navigationGroups, group] });
    setNewNavGroup(group);
    setNewGroupName("");
  }
  function updateAppearanceToggle(key: "shadow" | "animations" | "glass", value: boolean) {
    if (key === "shadow") onChange({ shadow: value });
    else if (key === "animations") onChange({ animations: value });
    else onChange({ glass: value });
  }
  async function saveAll() {
    if (isCustomWorkspace) await onRenameWorkspace(config.name);
    await onSave();
  }
  const previewStyle = { "--accent": config.accent, "--card-radius": `${config.borderRadius}px`, "--card-shadow": config.shadow ? "0 2px 8px rgba(20,21,17,.045)" : "none" } as CSSProperties;

  return <>
    <PageHeading eyebrow="ADMIN CUSTOMIZATION STUDIO" title="Make it yours." description="Shape your dashboards, workspaces and preferences. Changes are saved to your account and sync across devices." action={<div className={`save-indicator ${saveStatus}`}><span />{saveStatus === "saving" ? "Saving…" : saveStatus === "error" ? "Save failed" : "All changes saved"}</div>} />
    <div className="studio-toolbar panel">
      <div className="studio-scope"><span className="studio-scope-icon"><MonitorCog size={17} /></span><div><strong>{siteName ?? config.name}</strong><span>{siteId ? "Website-only workspace · isolated settings" : account?.role === "founder" && workspaceKey === "global" ? "Founder global workspace" : "Personal administrator workspace"}</span></div></div>
      <div className="studio-actions">
        <select className="select-button native-select" value={workspaceKey.startsWith("site:") ? `site:${siteId}` : workspaceKey} onChange={(event) => { void onSelectWorkspace(event.target.value); }} aria-label="Select workspace to customize">
          <option value={account?.role === "founder" ? "global" : "main"}>Main Overview</option>
          {workspaces.map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name}</option>)}
          <optgroup label="Website workspaces">{sites.map((site) => <option value={`site:${site.id}`} key={site.id}>{site.name}</option>)}</optgroup>
        </select>
        <button className="button button-outline" onClick={onReset}><RotateCcw size={14} /> Reset</button>
        <button className="button button-dark" onClick={saveAll} disabled={saveStatus === "saving"}><Save size={14} /> Save changes</button>
      </div>
    </div>

    <div className="studio-columns">
      <div className="studio-main-column">
        <section className="panel studio-section">
          <div className="studio-section-heading"><span className="studio-section-icon"><LayoutDashboard size={17} /></span><div><h2>Workspaces & layout presets</h2><p>Give each role or operational focus its own dashboard.</p></div></div>
          <label className="studio-label">Workspace name</label>
          <div className="studio-inline-form"><input className="form-input" value={config.name} maxLength={64} onChange={(event) => onChange({ name: event.target.value })} onBlur={() => isCustomWorkspace && void onRenameWorkspace(config.name)} /><button className="button button-outline" onClick={() => void onDuplicateWorkspace(`${config.name} copy`)}><CopyPlus size={14} /> Duplicate</button>{isCustomWorkspace && <button className="button button-outline danger-outline" onClick={() => { const workspace = workspaces.find((entry) => entry.id === workspaceKey); if (workspace && window.confirm(`Delete "${workspace.name}" and its saved layout?`)) void onDeleteWorkspace(workspace); }}><Trash2 size={14} /></button>}</div>
          <div className="preset-grid">{["Executive Overview", "Financial Dashboard", "Technical Monitoring", "Website Operations", "Minimal Dashboard", "Custom Layout"].map((preset) => <button key={preset} className={`preset-card ${config.preset === preset ? "selected" : ""}`} onClick={() => applyPreset(preset)}><span className="preset-glyph"><LayoutDashboard size={16} /></span><strong>{preset}</strong><span>{preset === "Custom Layout" ? "Your own arrangement" : "Ready-to-use widgets"}</span>{config.preset === preset && <Check size={14} className="preset-check" />}</button>)}</div>
          <div className="studio-subheading"><strong>Dashboard structure</strong><span>Drag widgets to reorder them; choose a size or hide any widget.</span></div>
          <div className="layout-options"><button className={config.layout === "grid" ? "selected" : ""} onClick={() => onChange({ layout: "grid" })}><LayoutDashboard size={15} /> Grid</button><button className={config.layout === "list" ? "selected" : ""} onClick={() => onChange({ layout: "list" })}><ListFilter size={15} /> List</button><button className="collapse-toggle" onClick={() => onChange({ sidebarCollapsed: !config.sidebarCollapsed })}>{config.sidebarCollapsed ? "Expand" : "Collapse"} sidebar</button><select className="select-button native-select" value={config.sidebarPosition} onChange={(event) => onChange({ sidebarPosition: event.target.value as "left" | "right" })}><option value="left">Sidebar left</option><option value="right">Sidebar right</option></select></div>
          <div className="widget-manage-list">{config.widgets.map((widget) => {
            const item = widgetCatalog.find((entry) => entry.id === widget.id)!;
            const Icon = iconForWidget(widget.id);
            return <div key={widget.id} className="widget-manage-row" draggable onDragStart={() => setDraggedWidget(widget.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => reorderWidget(widget.id)} onDragEnd={() => setDraggedWidget(null)}>
              <GripVertical size={15} className="drag-handle" /><span className="widget-manage-icon"><Icon size={15} /></span><div className="widget-manage-copy"><strong>{item.title}</strong><span>{item.description}</span></div><select className="select-button native-select size-select" aria-label={`${item.title} size`} value={widget.size} onChange={(event) => updateWidget(widget.id, { size: event.target.value as WidgetSetting["size"] })}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select><button className={`visibility-toggle ${widget.visible ? "on" : ""}`} aria-label={`${widget.visible ? "Hide" : "Show"} ${item.title}`} aria-pressed={widget.visible} onClick={() => updateWidget(widget.id, { visible: !widget.visible })}>{widget.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
            </div>;
          })}</div>
        </section>

        <section className="panel studio-section">
          <div className="studio-section-heading"><span className="studio-section-icon"><Palette size={17} /></span><div><h2>Theme & appearance</h2><p>Preview your visual settings before they sync to this workspace.</p></div></div>
          <div className="theme-choices"><button className={config.theme === "light" ? "selected" : ""} onClick={() => onChange({ theme: "light" })}><span className="theme-swatch light-swatch" />White theme <small>Light</small></button><button className={config.theme === "dark" ? "selected" : ""} onClick={() => onChange({ theme: "dark" })}><span className="theme-swatch dark-swatch" />Black theme <small>Dark</small></button></div>
          <div className="appearance-grid">
            <label><span>Accent colour</span><div className="color-control"><input type="color" value={config.accent} onChange={(event) => onChange({ accent: event.target.value })} /><code>{config.accent}</code></div></label>
            <label><span>Canvas colour</span><div className="color-control"><input type="color" value={config.background} onChange={(event) => onChange({ background: event.target.value })} /><code>{config.background}</code></div></label>
            <label><span>Typography</span><select className="form-input" value={config.typography} onChange={(event) => onChange({ typography: event.target.value as WorkspaceConfig["typography"] })}><option>DM Sans</option><option>Manrope</option><option value="system">System</option></select></label>
            <label><span>Icon weight</span><select className="form-input" value={config.iconStyle} onChange={(event) => onChange({ iconStyle: event.target.value as WorkspaceConfig["iconStyle"] })}><option value="line">Line</option><option value="bold">Bold</option></select></label>
          </div>
          <label className="range-setting"><span>Font size <strong>{config.fontSize}px</strong></span><input type="range" min="12" max="18" value={config.fontSize} onChange={(event) => onChange({ fontSize: Number(event.target.value) })} /></label>
          <label className="range-setting"><span>Card corners <strong>{config.borderRadius}px</strong></span><input type="range" min="0" max="24" value={config.borderRadius} onChange={(event) => onChange({ borderRadius: Number(event.target.value) })} /></label>
          <div className="studio-toggles">{([
            { key: "shadow", label: "Soft card shadows" }, { key: "animations", label: "Interface animations" }, { key: "glass", label: "Glass surfaces" },
          ] as const).map(({ key, label }) => <label key={key} className="studio-toggle"><span>{label}</span><input type="checkbox" checked={config[key]} onChange={(event) => updateAppearanceToggle(key, event.target.checked)} /></label>)}</div>
          <div className={`live-preview ${config.theme === "dark" ? "preview-dark" : ""}`} style={previewStyle}>
            <div className="preview-toolbar"><span className="preview-dot" /><span className="preview-dot" /><span className="preview-dot" /><small>LIVE PREVIEW</small></div>
            <div className="preview-cards"><div className="preview-card"><span>Websites</span><strong>{sites.length}</strong><i style={{ background: config.accent }} /></div><div className="preview-card"><span>Revenue</span><strong>—</strong><i style={{ background: config.accent }} /></div><div className="preview-card preview-wide"><span>{config.name}</span><strong>Intelligence. Reimagined.</strong><i style={{ background: config.accent }} /></div></div>
          </div>
        </section>

        <section className="panel studio-section">
          <div className="studio-section-heading"><span className="studio-section-icon"><SlidersHorizontal size={17} /></span><div><h2>Navigation & shortcuts</h2><p>Personalize labels, icons, order and visibility in your sidebar.</p></div></div>
          <div className="nav-custom-list">{config.navigation.map((item, index) => {
            const Icon = selectedNavigationIcon(item.id);
            return <div key={item.id} className="nav-custom-row"><Icon size={15} /><input className="nav-label-input" value={item.label} aria-label={`Rename ${item.label}`} onChange={(event) => onChange({ navigation: config.navigation.map((entry) => entry.id === item.id ? { ...entry, label: event.target.value } : entry) })} /><select className="select-button native-select group-select" value={item.group} aria-label="Navigation group" onChange={(event) => onChange({ navigation: config.navigation.map((entry) => entry.id === item.id ? { ...entry, group: event.target.value } : entry) })}>{config.navigationGroups.map((group) => <option key={group}>{group}</option>)}</select><select className="select-button native-select" value={item.icon} onChange={(event) => onChange({ navigation: config.navigation.map((entry) => entry.id === item.id ? { ...entry, icon: event.target.value } : entry) })}><option value="overview">Overview</option><option value="websites">Websites</option><option value="users">Users</option><option value="finance">Finance</option><option value="notifications">Notifications</option><option value="settings">Settings</option><option value="custom">Custom</option></select><select className="select-button native-select nav-target-select" value={item.target} aria-label="Navigation destination" onChange={(event) => onChange({ navigation: config.navigation.map((entry) => entry.id === item.id ? { ...entry, target: event.target.value as Page } : entry) })}>{["Overview", "All websites", "Users", "Finance", "Notifications", "Settings", "Customization"].map((page) => <option key={page}>{page}</option>)}</select><button className="visibility-toggle" aria-label={`${item.visible ? "Hide" : "Show"} ${item.label}`} onClick={() => onChange({ navigation: config.navigation.map((entry) => entry.id === item.id ? { ...entry, visible: !entry.visible } : entry) })}>{item.visible ? <Eye size={14} /> : <EyeOff size={14} />}</button><button className="nav-reorder" aria-label="Move up" disabled={index === 0} onClick={() => { const items = [...config.navigation]; [items[index - 1], items[index]] = [items[index], items[index - 1]]; onChange({ navigation: items }); }}>↑</button><button className="nav-reorder" aria-label="Move down" disabled={index === config.navigation.length - 1} onClick={() => { const items = [...config.navigation]; [items[index + 1], items[index]] = [items[index], items[index + 1]]; onChange({ navigation: items }); }}>↓</button><button className="nav-reorder nav-remove" aria-label={`Remove ${item.label}`} onClick={() => onChange({ navigation: config.navigation.filter((entry) => entry.id !== item.id) })}><X size={13} /></button></div>;
          })}</div>
          <div className="nav-add-row"><input className="form-input" placeholder="New shortcut label" value={newNavLabel} maxLength={40} onChange={(event) => setNewNavLabel(event.target.value)} /><select className="form-input" value={newNavTarget} onChange={(event) => setNewNavTarget(event.target.value as Page)}>{["Overview", "All websites", "Users", "Finance", "Notifications", "Customization"].map((page) => <option key={page}>{page}</option>)}</select><select className="form-input" value={newNavGroup} onChange={(event) => setNewNavGroup(event.target.value)}>{config.navigationGroups.map((group) => <option key={group}>{group}</option>)}</select><button className="button button-outline" onClick={addNavigationItem} disabled={!newNavLabel.trim()}><Plus size={14} /> Add shortcut</button></div>
          <div className="nav-add-row group-add-row"><input className="form-input" placeholder="New navigation group" value={newGroupName} maxLength={32} onChange={(event) => setNewGroupName(event.target.value)} /><button className="button button-outline" onClick={addNavigationGroup} disabled={!newGroupName.trim()}><Plus size={14} /> Add group</button></div>
        </section>

        <section className="panel studio-section">
          <div className="studio-section-heading"><span className="studio-section-icon"><Globe2 size={17} /></span><div><h2>Preferences & accessibility</h2><p>Regional formats and comfort settings for your account.</p></div></div>
          <label className="studio-label">Website data filter <span className="filter-hint">Only the selected sites contribute to this workspace's website and user counts.</span></label>
          <select className="form-input site-filter-select" multiple value={config.filters.siteIds} onChange={(event) => onChange({ filters: { siteIds: Array.from(event.target.selectedOptions, (option) => option.value) } })} aria-label="Filter dashboard data by website">{sites.map((site) => <option value={site.id} key={site.id}>{site.name}</option>)}</select>
          {config.filters.siteIds.length > 0 && <button className="text-button clear-filter" onClick={() => onChange({ filters: { siteIds: [] } })}>Clear website filter <X size={12} /></button>}
          <div className="preferences-grid">
            <label><span>Language</span><select className="form-input" value={config.preferences.language} onChange={(event) => updatePreference("language", event.target.value as WorkspaceConfig["preferences"]["language"])}><option value="en">English</option><option value="fr">Français</option><option value="hi">हिन्दी</option><option value="mni">Meitei / Manipuri</option></select></label>
            <label><span>Time zone</span><select className="form-input" value={config.preferences.timeZone} onChange={(event) => updatePreference("timeZone", event.target.value)}>{Array.from(new Set([config.preferences.timeZone, "UTC", "Asia/Kolkata", "America/New_York", "Europe/London", "Asia/Tokyo"])).map((zone) => <option key={zone}>{zone}</option>)}</select></label>
            <label><span>Date format</span><select className="form-input" value={config.preferences.dateFormat} onChange={(event) => updatePreference("dateFormat", event.target.value as WorkspaceConfig["preferences"]["dateFormat"])}><option value="MMM d, yyyy">Dec 30, 2026</option><option value="dd/MM/yyyy">30/12/2026</option><option value="yyyy-MM-dd">2026-12-30</option></select></label>
            <label><span>Currency</span><select className="form-input" value={config.preferences.currency} onChange={(event) => updatePreference("currency", event.target.value as WorkspaceConfig["preferences"]["currency"])}>{["INR", "USD", "EUR", "GBP"].map((currency) => <option key={currency}>{currency}</option>)}</select></label>
            <label><span>Automatic refresh</span><select className="form-input" value={config.preferences.refreshInterval} onChange={(event) => updatePreference("refreshInterval", event.target.value as WorkspaceConfig["preferences"]["refreshInterval"])}><option value="off">Off</option><option value="30">Every 30 seconds</option><option value="60">Every minute</option><option value="300">Every 5 minutes</option></select></label>
            <label><span>Table density</span><select className="form-input" value={config.preferences.tableDensity} onChange={(event) => updatePreference("tableDensity", event.target.value as WorkspaceConfig["preferences"]["tableDensity"])}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
            <label><span>Default chart period</span><select className="form-input" value={config.preferences.chartPeriod} onChange={(event) => updatePreference("chartPeriod", event.target.value as WorkspaceConfig["preferences"]["chartPeriod"])}><option value="7d">7 days</option><option value="30d">30 days</option><option value="90d">90 days</option><option value="12m">12 months</option></select></label>
            <label><span>Default landing page</span><select className="form-input" value={config.preferences.defaultLanding} onChange={(event) => updatePreference("defaultLanding", event.target.value as Page)}>{["Overview", "All websites", "Users", "Finance", "Notifications", "Settings", "Customization"].map((page) => <option key={page}>{page}</option>)}</select></label>
          </div>
          <div className="studio-toggles"><label className="studio-toggle"><span>Reduced motion</span><input type="checkbox" checked={config.preferences.reducedMotion} onChange={(event) => updatePreference("reducedMotion", event.target.checked)} /></label><label className="studio-toggle"><span>High contrast</span><input type="checkbox" checked={config.preferences.highContrast} onChange={(event) => updatePreference("highContrast", event.target.checked)} /></label><label className="studio-toggle"><span>Security alerts</span><input type="checkbox" checked={config.preferences.notifySecurity} onChange={(event) => updatePreference("notifySecurity", event.target.checked)} /></label><label className="studio-toggle"><span>Website downtime alerts</span><input type="checkbox" checked={config.preferences.notifyDowntime} onChange={(event) => updatePreference("notifyDowntime", event.target.checked)} /></label><label className="studio-toggle"><span>Revenue updates</span><input type="checkbox" checked={config.preferences.notifyRevenue} onChange={(event) => updatePreference("notifyRevenue", event.target.checked)} /></label></div>
        </section>
      </div>

      <aside className="studio-aside">
        <section className="panel studio-aside-card"><div className="studio-section-heading"><span className="studio-section-icon"><Sparkles size={16} /></span><div><h2>Custom workspaces</h2><p>Keep operational views separate.</p></div></div><div className="workspace-create-form"><input className="form-input" placeholder="Workspace name" value={newWorkspaceName} onChange={(event) => setNewWorkspaceName(event.target.value)} maxLength={48} /><select className="form-input" value={newWorkspacePreset} onChange={(event) => setNewWorkspacePreset(event.target.value)}>{["Executive Overview", "Financial Dashboard", "Technical Monitoring", "Website Operations", "Minimal Dashboard", "Custom Layout"].map((preset) => <option key={preset}>{preset}</option>)}</select><button className="button button-dark" disabled={!newWorkspaceName.trim()} onClick={() => { void onCreateWorkspace(newWorkspaceName.trim(), newWorkspacePreset); setNewWorkspaceName(""); }}><Plus size={14} /> Create</button></div><div className="workspace-shortcut-list"><button className={workspaceKey === "global" || workspaceKey === "main" ? "selected" : ""} onClick={() => { void onSelectWorkspace(account?.role === "founder" ? "global" : "main"); }}><LayoutDashboard size={14} /> Main Overview <ArrowRight size={13} /></button>{workspaces.map((workspace) => <button key={workspace.id} className={workspaceKey === workspace.id ? "selected" : ""} onClick={() => { void onSelectWorkspace(workspace.id); }}><LayoutDashboard size={14} /> {workspace.name}<ArrowRight size={13} /></button>)}</div></section>
        <section className="panel studio-aside-card"><div className="studio-section-heading"><span className="studio-section-icon"><LockKeyhole size={16} /></span><div><h2>Website workspaces</h2><p>Settings remain isolated by site.</p></div></div><div className="workspace-shortcut-list">{sites.length ? sites.map((site) => <button key={site.id} className={workspaceKey === `site:${site.id}` ? "selected" : ""} onClick={() => onSelectWorkspace(`site:${site.id}`)}><span className={`site-mini ${site.accent}`}>{site.initials}</span>{site.name}<ArrowRight size={13} /></button>) : <div className="empty-shortcut">Add websites to configure their individual workspaces.</div>}</div></section>
        <section className="panel studio-aside-card history-card"><div className="studio-section-heading"><span className="studio-section-icon"><Clock3 size={16} /></span><div><h2>Version history</h2><p>Restore one of your previous saves.</p></div></div><button className="button button-outline history-load" onClick={() => { setShowHistory(!showHistory); if (!showHistory) onLoadHistory(); }}><Clock3 size={14} /> {showHistory ? "Hide history" : "View history"}</button>{showHistory && <div className="history-list">{history.length ? history.map((entry) => <div key={entry.id}><span><strong>{entry.config.name}</strong><small>{new Date(entry.created_at).toLocaleString()}</small></span><button className="text-button" onClick={() => onRestore(entry.config)}>Restore</button></div>) : <span className="empty-shortcut">No previous saves for this workspace.</span>}</div>}</section>
        <div className="security-notice studio-security"><ShieldCheck size={16} /><span><strong>Scoped by design.</strong> Admin preferences and each website workspace are stored separately. Only the Founder can edit global settings.</span></div>
      </aside>
    </div>
  </>;
}

function iconForWidget(id: WidgetId) {
  const icons: Record<WidgetId, typeof Globe2> = {
    websites: Globe2, users: Users, revenue: CreditCard, investments: ArrowDownUp, transactions: ArrowDownToLine,
    activeSites: Check, offlineSites: Cloud, serverMonitoring: Server, apiMonitoring: Network, websiteTraffic: Activity,
    recentActivities: Activity, notifications: Bell, financialAnalytics: FileBarChart2, systemPerformance: MonitorCog,
  };
  return icons[id];
}

function SettingsPage({ account, onSignOut }: { account: Account | null; onSignOut: () => void }) {
  const sections = ["Profile", "Security", "Administrators", "Audit log"];
  const [activeSection, setActiveSection] = useState("Profile");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const canChangePassword = account?.role === "founder" || Boolean(account?.permissions?.includes("security:write"));

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSaved(false);
    if (newPassword.length < 16) {
      setPasswordError("Use a new password with at least 16 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("The new passwords do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await request("/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : "Could not reset the password.");
    } finally {
      setPasswordSaving(false);
    }
  }

  return <>
    <PageHeading eyebrow="WORKSPACE & SECURITY" title="Settings" description="Manage your account and security preferences." />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">{sections.map((item) => <button key={item} className={activeSection === item ? "selected" : ""} onClick={() => setActiveSection(item)}>{item}</button>)}</nav>
      <section className="panel settings-panel">
        {activeSection === "Profile" ? <>
          <div className="panel-heading"><div><h2>Administrator profile</h2><p>Account for Kanglei Central Control Panel</p></div><span className="role-tag"><ShieldCheck size={13} /> {account?.role === "founder" ? "Founder" : "Administrator"}</span></div>
          <div className="settings-profile"><div className="profile-avatar big">{account?.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() ?? "—"}</div><div><strong>{account?.name ?? "Administrator"}</strong><span>{account?.role === "founder" ? "Founder · Super Admin" : "Administrator"}</span></div></div>
          <div className="settings-field"><span>Company</span><strong>Kanglei Private Limited</strong></div>
          <div className="settings-field"><span>Email</span><strong>{account?.email ?? "Not available"}</strong></div>
          <div className="settings-field"><span>Two-factor authentication</span><span className="status-pill pending"><i />Not configured</span></div>
          <div className="settings-footer"><button className="button button-outline danger-outline" onClick={onSignOut}><LogOut size={15} /> Sign out</button></div>
        </> : activeSection === "Security" ? <>
          <div className="panel-heading"><div><h2>Password reset</h2><p>Change your account password securely.</p></div><span className="role-tag"><ShieldCheck size={13} /> Current session</span></div>
          {canChangePassword ? <form className="settings-password-form" onSubmit={changePassword}>
            <label htmlFor="current-password">Current password</label><input id="current-password" className="form-input" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            <label htmlFor="new-password">New password</label><input id="new-password" className="form-input" type="password" autoComplete="new-password" minLength={16} maxLength={256} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
            <label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" className="form-input" type="password" autoComplete="new-password" minLength={16} maxLength={256} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
            <p className="settings-form-hint">Use at least 16 characters. Other active sessions for this account will be signed out.</p>
            {passwordError && <div className="login-error" role="alert">{passwordError}</div>}
            {passwordSaved && <div className="settings-success" role="status">Password updated successfully.</div>}
            <div className="settings-footer"><button className="button button-dark" disabled={passwordSaving}>{passwordSaving ? "Updating…" : "Update password"}</button></div>
          </form> : <div className="table-empty"><LockKeyhole size={23} /><strong>Password change not permitted</strong><span>Ask the Founder to grant security write permission.</span></div>}
        </> : <div className="table-empty"><Settings2 size={23} /><strong>{activeSection} settings</strong><span>This section requires a secure backend integration.</span></div>}
      </section>
    </div>
    <div className="security-notice"><ShieldCheck size={17} /><span><strong>Access is enforced on the server.</strong> Website-specific scopes and administrator permissions are never trusted from the browser.</span></div>
  </>;
}

function EditUserModal({ initial, onClose, onSave }: { initial: UserInfo; onClose: () => void; onSave: (userId: string, input: Pick<UserInfo, "name" | "email" | "status">) => Promise<boolean> }) {
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [status, setStatus] = useState(initial.status);
  const [saving, setSaving] = useState(false);
  const statuses = [...new Set([initial.status, "Active", "Inactive", "Suspended"])];
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      if (await onSave(initial.id, { name, email, status })) onClose();
    } finally {
      setSaving(false);
    }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
    <div className="modal-heading"><div><div className="eyebrow">CENTRAL USER DIRECTORY</div><h2 id="user-modal-title">Edit user</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    <p className="modal-copy">This changes the central directory record only. It will not update the account on the connected platform.</p>
    <form onSubmit={submit}>
      <label htmlFor="edit-user-name">Name</label><input id="edit-user-name" className="form-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
      <label htmlFor="edit-user-email">Email</label><input id="edit-user-email" className="form-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required />
      <label htmlFor="edit-user-status">Account status</label><select id="edit-user-status" className="form-input" value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-dark" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
    </form>
  </div></div>;
}

function EditUserCountModal({ initial, siteName, onClose, onSave }: { initial: number | null; siteName: string; onClose: () => void; onSave: (userCount: number | null) => Promise<boolean> }) {
  const [count, setCount] = useState(initial == null ? "" : String(initial));
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = count.trim() === "" ? null : Number(count);
    if (value !== null && (!Number.isSafeInteger(value) || value < 0 || value > 2_147_483_647)) {
      setValidationError("Enter a whole number between 0 and 2,147,483,647.");
      return;
    }
    setValidationError("");
    setSaving(true);
    try {
      if (await onSave(value)) onClose();
    } finally {
      setSaving(false);
    }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="user-count-modal-title">
    <div className="modal-heading"><div><div className="eyebrow">WEBSITE METRICS</div><h2 id="user-count-modal-title">Edit user count</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    <p className="modal-copy">Set the manually reported user total for {siteName}. This does not change individual platform accounts or sync with the website.</p>
    <form onSubmit={submit}>
      <label htmlFor="website-user-count">Total users</label><input id="website-user-count" className="form-input" type="number" min="0" max="2147483647" step="1" inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} />
      {validationError && <span className="field-error" role="alert">{validationError}</span>}
      <div className="modal-security"><LockKeyhole size={15} /><span>This changes only the central reported total. Monthly registrations and revenue are edited separately in the monthly report.</span></div>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-dark" disabled={saving}>{saving ? "Saving…" : "Save count"}</button></div>
    </form>
  </div></div>;
}

function AddWebsiteModal({ initial, onClose, onSave }: { initial?: Site; onClose: () => void; onSave: (input: { name: string; url: string; category: string }, siteId?: string) => Promise<boolean> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Website");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const saved = await onSave({ name, url: url.trim().replace(/^https?:\/\//, "").replace(/\/$/, ""), category }, initial?.id);
      if (saved) onClose();
    } finally {
      setSaving(false);
    }
  }
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div className="modal-heading"><div><div className="eyebrow">DIGITAL ECOSYSTEM</div><h2 id="modal-title">{initial ? "Edit website" : "Add a website"}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    <p className="modal-copy">{initial ? "Update this website record. Its connection status and access scopes are unchanged." : "Create a website record. This does not grant access to its users, database, revenue or infrastructure."}</p>
    <form onSubmit={submit}>    <label htmlFor="site-name">Website name</label><input id="site-name" className="form-input" placeholder="e.g. Kanglei Store" value={name} onChange={(event) => setName(event.target.value)} required /><label htmlFor="site-url">Website URL</label><input id="site-url" className="form-input" placeholder="example.com" value={url} onChange={(event) => setUrl(event.target.value)} required /><label htmlFor="site-category">Platform category</label><select id="site-category" className="form-input" value={category} onChange={(event) => setCategory(event.target.value)}><option>Website</option><option>E-commerce</option><option>Web application</option><option>Digital product</option><option>Online service</option></select><div className="modal-security"><LockKeyhole size={15} /><span>Integrations and permissions are configured separately. No credentials are collected here.</span></div><div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-dark" disabled={saving}>{saving ? "Saving…" : initial ? "Save changes" : <><Plus size={15} /> Add website</>}</button></div></form>
  </div></div>;
}

export default App;
