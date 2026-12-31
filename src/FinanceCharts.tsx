import {
  Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

type Currency = "USD" | "INR" | "EUR" | "GBP";
type TrendPoint = { month: string; label: string; revenue: number | null; registrations: number | null };

export default function FinanceCharts({ data, month, currency, canReadFinance, canReadMonthlyUsers, onCurrencyChange, compact = false }: {
  data: TrendPoint[];
  month: string;
  currency: Currency;
  canReadFinance: boolean;
  canReadMonthlyUsers: boolean;
  onCurrencyChange: (value: Currency) => void;
  compact?: boolean;
}) {
  const hasRevenue = data.some((point) => point.revenue !== null);
  const hasRegistrations = data.some((point) => point.registrations !== null);
  const showRevenue = canReadFinance && hasRevenue;
  const showRegistrations = canReadMonthlyUsers && hasRegistrations;
  const formatCurrency = (value: number | string) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value));
  const formatCompact = (value: number | string) => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(Number(value));
  const hasData = showRevenue || showRegistrations;
  const subtitle = compact
    ? `12-month trend · ${showRevenue ? `revenue in ${currency}` : "registration reports"}`
    : `12 months ending ${month} · actual manual reports`;
  return <section className={`trend-panel ${compact ? "trend-compact" : "panel"}`}>
    <div className="panel-heading"><div><h2>{compact ? "Revenue & registrations" : "Monthly revenue & new registrations"}</h2><p>{subtitle}</p></div>{canReadFinance && !compact && <select className="select-button native-select" value={currency} onChange={(event) => onCurrencyChange(event.target.value as Currency)} aria-label="Revenue graph currency">{["INR", "USD", "EUR", "GBP"].map((item) => <option key={item}>{item}</option>)}</select>}</div>
    {hasData ? <div className={`trend-chart ${compact ? "trend-chart-compact" : ""}`}><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}><CartesianGrid stroke="#ecece8" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: "#92938d", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={18} />
      {showRevenue && <YAxis yAxisId="revenue" tick={{ fill: "#92938d", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />}
      {showRegistrations && <YAxis yAxisId="registrations" orientation={showRevenue ? "right" : "left"} allowDecimals={false} tick={{ fill: "#92938d", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />}
      <Tooltip formatter={(value, name) => String(name).startsWith("Revenue") ? formatCurrency(String(value)) : Number(value).toLocaleString()} labelStyle={{ color: "#22231f" }} contentStyle={{ border: "1px solid #e8e8e3", borderRadius: 7, fontSize: 11 }} />
      {showRevenue && <Area yAxisId="revenue" type="monotone" dataKey="revenue" name={`Revenue (${currency})`} stroke="#4d8062" fill="#e5f0e7" strokeWidth={2} connectNulls={false} activeDot={{ r: 4 }} />}
      {showRegistrations && <Line yAxisId="registrations" type="monotone" dataKey="registrations" name="New registrations" stroke="#333b79" strokeWidth={2} connectNulls={false} dot={{ r: 2 }} activeDot={{ r: 4 }} />}
      <Legend verticalAlign="bottom" height={26} iconType="circle" wrapperStyle={{ fontSize: 9 }} />
    </ComposedChart></ResponsiveContainer></div> : <div className={`trend-empty ${compact ? "trend-chart-compact" : ""}`}>{canReadFinance ? "No report values are available for this currency and period." : "No registration reports are available for this period."}</div>}
  </section>;
}
