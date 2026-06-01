import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetPatrimony,
  useUpdateAccountBalance,
  useListAllAccountTransactions,
  useUpdateAccountTransaction,
  useGetAccountTransactionsSummary,
  useListTransactionCategories,
  useClassifyTransactionsAI,
  getGetPatrimonyQueryKey,
  getListAllAccountTransactionsQueryKey,
  getGetAccountTransactionsSummaryQueryKey,
} from "@workspace/api-client-react";
import { formatCurrency, formatDate, formatMonth } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  Upload, RefreshCw, CheckCircle, AlertCircle, Building2, Wallet,
  TrendingUp, Home, Sparkles,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Account = {
  id: number; name: string; type: string; bank: string | null;
  iban: string | null; holder: string | null; manual: boolean;
  currentBalance: number; createdAt: string;
};
type CategoryGroup = { groupName: string; categories: string[] };

const MONTHS_BACK = 6;
function lastMonths(): string[] {
  const months: string[] = [];
  const d = new Date();
  for (let i = 0; i < MONTHS_BACK; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
  }
  return months.reverse();
}

function typeIcon(type: string, cls = "h-4 w-4") {
  if (type === "bolsa") return <TrendingUp className={cls} />;
  if (type === "efectivo") return <Wallet className={cls} />;
  if (type === "inmueble") return <Home className={cls} />;
  return <Building2 className={cls} />;
}

// ─── INLINE BALANCE EDITOR ────────────────────────────────────────────────────
function BalanceCell({
  account,
  onSave,
}: {
  account: Account;
  onSave: (id: number, val: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <span className={`text-lg font-bold ${account.currentBalance < 0 ? "text-destructive" : ""}`}>
          {formatCurrency(account.currentBalance)}
        </span>
        {account.manual && (
          <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground"
            onClick={() => { setVal(String(account.currentBalance)); setEditing(true); }}>
            <RefreshCw className="h-3 w-3" />
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <Input
        className="h-7 w-32 text-sm"
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") { const n = parseFloat(val.replace(",", ".")); if (!isNaN(n)) { onSave(account.id, n); setEditing(false); } }
          if (e.key === "Escape") setEditing(false);
        }}
        autoFocus
      />
      <Button size="sm" className="h-7 px-2"
        onClick={() => { const n = parseFloat(val.replace(",", ".")); if (!isNaN(n)) { onSave(account.id, n); setEditing(false); } }}>✓</Button>
      <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setEditing(false)}>✕</Button>
    </div>
  );
}

// ─── UPLOAD BUTTON ────────────────────────────────────────────────────────────
function UploadButton({ account, onDone }: { account: Account; onDone: () => void }) {
  const { toast } = useToast();
  const ref = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFile = async (file: File) => {
    setLoading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/accounts/${account.id}/upload`, { method: "POST", body: fd });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json() as { inserted: number; skipped: number; month: string };
      toast({ title: "Extracto importado", description: `${data.inserted} nuevas, ${data.skipped} duplicadas. Mes: ${data.month}` });
      onDone();
    } catch (e) {
      toast({ title: "Error al importar", description: e instanceof Error ? e.message : "Error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <input type="file" accept=".xls,.xlsx" className="hidden" ref={ref}
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
      <Button variant="outline" size="sm" disabled={loading} onClick={() => ref.current?.click()}>
        {loading ? <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
        {loading ? "Importando…" : "Subir XLS"}
      </Button>
    </>
  );
}

// ─── PESTAÑA 1: PATRIMONIO ────────────────────────────────────────────────────
function PatrimonioTab({ accounts, patrimony, onBalanceSaved, onUploadDone }: {
  accounts: Account[];
  patrimony: { total: number; byType: Record<string, number> };
  onBalanceSaved: (id: number, val: number) => void;
  onUploadDone: () => void;
}) {
  const corriente = accounts.filter(a => a.type === "corriente");
  const otros = accounts.filter(a => a.type === "bolsa" || a.type === "efectivo");
  const inmuebles = accounts.filter(a => a.type === "inmueble");

  function AccountRow({ a }: { a: Account }) {
    return (
      <div className="flex items-center justify-between py-2 px-1 border-b last:border-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-muted-foreground shrink-0">{typeIcon(a.type)}</span>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate">{a.name}</p>
            {a.iban && <p className="text-xs text-muted-foreground font-mono truncate">{a.iban}</p>}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0 ml-3">
          <BalanceCell account={a} onSave={onBalanceSaved} />
          {!a.manual && <UploadButton account={a} onDone={onUploadDone} />}
        </div>
      </div>
    );
  }

  const typeLabel: Record<string, string> = { corriente: "Cuentas bancarias", bolsa: "Inversiones", efectivo: "Efectivo", inmueble: "Inmuebles" };

  return (
    <div className="space-y-6">
      {/* Total patrimonial */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="pt-6 pb-5">
          <p className="text-sm text-muted-foreground mb-1">Patrimonio total</p>
          <p className="text-4xl font-bold">{formatCurrency(patrimony.total)}</p>
          <div className="flex flex-wrap gap-4 mt-3">
            {Object.entries(patrimony.byType).map(([type, val]) => (
              <div key={type} className="flex items-center gap-1.5">
                <span className="text-muted-foreground">{typeIcon(type, "h-3.5 w-3.5")}</span>
                <span className="text-xs text-muted-foreground">{typeLabel[type] ?? type}:</span>
                <span className="text-xs font-semibold">{formatCurrency(val)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Cuentas bancarias */}
      {corriente.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Building2 className="h-4 w-4" />Cuentas bancarias</CardTitle></CardHeader>
          <CardContent className="p-0 px-4 pb-2">
            {corriente.map(a => <AccountRow key={a.id} a={a} />)}
          </CardContent>
        </Card>
      )}

      {/* Otros activos */}
      {otros.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="h-4 w-4" />Otros activos</CardTitle></CardHeader>
          <CardContent className="p-0 px-4 pb-2">
            {otros.map(a => <AccountRow key={a.id} a={a} />)}
          </CardContent>
        </Card>
      )}

      {/* Inmuebles */}
      {inmuebles.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Home className="h-4 w-4" />Inmuebles</CardTitle></CardHeader>
          <CardContent className="p-0 px-4 pb-2">
            {inmuebles.map(a => <AccountRow key={a.id} a={a} />)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── PESTAÑA 2: MOVIMIENTOS ────────────────────────────────────────────────────
function MovimientosTab({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = new Date();
  const defaultFrom = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
  const defaultTo = today.toISOString().slice(0, 10);

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [filterAccount, setFilterAccount] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");

  const { data: categories } = useListTransactionCategories();
  // Build query params — only include defined filters
  const queryParams = {
    ...(dateFrom ? { from: dateFrom } : {}),
    ...(dateTo ? { to: dateTo } : {}),
    ...(filterAccount !== "all" ? { account_id: Number(filterAccount) } : {}),
    ...(filterType !== "all" ? { type: filterType as "ingreso" | "gasto" } : {}),
    ...(filterCategory !== "all" ? { category: filterCategory } : {}),
  };

  const { data: txs, isLoading } = useListAllAccountTransactions(queryParams, {
    query: { queryKey: getListAllAccountTransactionsQueryKey(queryParams) },
  });

  const updateTx = useUpdateAccountTransaction();
  const classifyAI = useClassifyTransactionsAI();

  // Build account name lookup map
  const accountMap = new Map(accounts.map(a => [a.id, a.name]));

  // Compute summary totals from visible transactions
  const visibleTxs = txs ?? [];
  const totalIngreso = visibleTxs.filter(t => t.amount >= 0).reduce((s, t) => s + t.amount, 0);
  const totalGasto = visibleTxs.filter(t => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
  const pendingCount = visibleTxs.filter(t => t.needsReview).length;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: getListAllAccountTransactionsQueryKey(queryParams) });

  const handleUpdate = (id: number, patch: { category?: string; needsReview?: boolean }) => {
    updateTx.mutate({ id, data: patch }, { onSuccess: invalidate });
  };

  const handleClassifyAI = () => {
    // Derive month from dateFrom for the AI classify endpoint (which still uses month)
    const aiMonth = dateFrom ? dateFrom.slice(0, 7) : new Date().toISOString().slice(0, 7);
    const aiParams = {
      month: aiMonth,
      ...(filterAccount !== "all" ? { account_id: Number(filterAccount) } : {}),
    };
    classifyAI.mutate({ data: aiParams }, {
      onSuccess: (result) => {
        invalidate();
        toast({
          title: "Clasificación IA completada",
          description: `${result.savedDirect} automáticas · ${result.markedReview} para revisar · ${result.skipped} omitidas`,
        });
      },
      onError: () => toast({ title: "Error en clasificación IA", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid gap-3 grid-cols-3">
        <Card className="py-3">
          <CardContent className="px-4 py-0">
            <p className="text-xs text-muted-foreground">Ingresos</p>
            <p className="text-xl font-bold text-green-600">{formatCurrency(totalIngreso)}</p>
          </CardContent>
        </Card>
        <Card className="py-3">
          <CardContent className="px-4 py-0">
            <p className="text-xs text-muted-foreground">Gastos</p>
            <p className="text-xl font-bold text-destructive">{formatCurrency(totalGasto)}</p>
          </CardContent>
        </Card>
        <Card className="py-3">
          <CardContent className="px-4 py-0">
            <p className="text-xs text-muted-foreground">Balance</p>
            <p className={`text-xl font-bold ${totalIngreso - totalGasto >= 0 ? "text-green-600" : "text-destructive"}`}>
              {formatCurrency(totalIngreso - totalGasto)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap gap-2 items-center">
        {/* Date range */}
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-muted-foreground whitespace-nowrap">Desde</label>
          <Input
            type="date"
            value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            className="h-8 w-36 text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-muted-foreground whitespace-nowrap">Hasta</label>
          <Input
            type="date"
            value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            className="h-8 w-36 text-sm"
          />
        </div>

        {/* Account — only corriente bank accounts */}
        <Select value={filterAccount} onValueChange={setFilterAccount}>
          <SelectTrigger className="w-52 h-8 text-sm">
            <SelectValue placeholder="Todas las cuentas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las cuentas</SelectItem>
            {accounts.filter(a => a.type === "corriente").map(a =>
              <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>
            )}
          </SelectContent>
        </Select>

        {/* Type */}
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-32 h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los tipos</SelectItem>
            <SelectItem value="ingreso">Ingresos</SelectItem>
            <SelectItem value="gasto">Gastos</SelectItem>
          </SelectContent>
        </Select>

        {/* Category */}
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-48 h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent className="max-h-64">
            <SelectItem value="all">Todas las categorías</SelectItem>
            {(categories as CategoryGroup[] | undefined)?.map(g => (
              <div key={g.groupName}>
                <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/50">{g.groupName}</div>
                {g.categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </div>
            ))}
          </SelectContent>
        </Select>

        {/* Spacer + AI button */}
        <div className="flex-1" />
        {pendingCount > 0 && (
          <Badge variant="outline" className="border-amber-400 text-amber-600 text-xs">
            <AlertCircle className="mr-1 h-3 w-3" />{pendingCount} pendientes
          </Badge>
        )}
        <Button variant="outline" size="sm" className="h-8" disabled={classifyAI.isPending} onClick={handleClassifyAI}>
          {classifyAI.isPending
            ? <RefreshCw className="mr-2 h-3.5 w-3.5 animate-spin" />
            : <Sparkles className="mr-2 h-3.5 w-3.5" />}
          {classifyAI.isPending ? "Clasificando…" : "Clasificar con IA"}
        </Button>
      </div>

      {/* Transactions table */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Fecha</TableHead>
              <TableHead className="w-36">Cuenta</TableHead>
              <TableHead>Concepto</TableHead>
              <TableHead className="w-44">Categoría</TableHead>
              <TableHead className="w-28 text-right">Importe</TableHead>
              <TableHead className="w-20 text-center">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Cargando…</TableCell></TableRow>
            ) : visibleTxs.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Sin transacciones con los filtros aplicados.</TableCell></TableRow>
            ) : visibleTxs.map(tx => (
              <TableRow key={tx.id} className={tx.needsReview ? "bg-amber-50/60 hover:bg-amber-50" : ""}>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                  {formatDate(tx.operationDate)}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate max-w-[140px]" title={accountMap.get(tx.accountId) ?? ""}>
                  {accountMap.get(tx.accountId) ?? "—"}
                </TableCell>
                <TableCell className="text-sm truncate max-w-xs" title={tx.concept}>
                  {tx.concept}
                </TableCell>
                <TableCell>
                  <Select
                    value={tx.category ?? "__none__"}
                    onValueChange={val => handleUpdate(tx.id, { category: val === "__none__" ? "" : val, needsReview: false })}
                  >
                    <SelectTrigger className="h-7 text-xs w-full">
                      <SelectValue placeholder="Sin categoría" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      <SelectItem value="__none__">Sin categoría</SelectItem>
                      {(categories as CategoryGroup[] | undefined)?.map(g => (
                        <div key={g.groupName}>
                          <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/50">{g.groupName}</div>
                          {g.categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className={`text-right font-semibold text-sm ${tx.amount >= 0 ? "text-green-600" : "text-destructive"}`}>
                  {formatCurrency(tx.amount)}
                </TableCell>
                <TableCell className="text-center">
                  {tx.needsReview ? (
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-amber-500 hover:text-green-600"
                      title="Confirmar — marcar como revisada"
                      onClick={() => handleUpdate(tx.id, { needsReview: false })}>
                      <AlertCircle className="h-4 w-4" />
                    </Button>
                  ) : (
                    <CheckCircle className="h-4 w-4 text-green-500 mx-auto" />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

// ─── PESTAÑA 3: ESTADÍSTICAS ───────────────────────────────────────────────────
type MonthSummary = { month: string; ingresos: number; gastos: number };

function EstadisticasTab({ accounts }: { accounts: Account[] }) {
  const prevMonth = (() => { const d = new Date(); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; })();
  const [month, setMonth] = useState(prevMonth);
  const [accountId, setAccountId] = useState<string>("all");
  const [chartData, setChartData] = useState<MonthSummary[]>([]);
  const months = lastMonths();

  const summaryParams = {
    month,
    ...(accountId !== "all" ? { account_id: Number(accountId) } : {}),
  };
  const { data: summary } = useGetAccountTransactionsSummary(summaryParams, {
    query: { queryKey: getGetAccountTransactionsSummaryQueryKey(summaryParams) },
  });

  // Fetch last 6 months for bar chart
  useEffect(() => {
    const acctParam = accountId !== "all" ? `&account_id=${accountId}` : "";
    Promise.all(
      months.map(m =>
        fetch(`/api/account-transactions/summary?month=${m}${acctParam}`)
          .then(r => r.json() as Promise<{ month: string; totalIngreso: number; totalGasto: number }>)
          .then(d => ({ month: formatMonth(m), ingresos: d.totalIngreso, gastos: d.totalGasto }))
          .catch(() => ({ month: formatMonth(m), ingresos: 0, gastos: 0 }))
      )
    ).then(setChartData);
  }, [accountId, months.join(",")]);

  const byCategory = summary?.byCategory ?? [];
  const gastos = byCategory.filter(c => c.type === "gasto").sort((a, b) => b.total - a.total);
  const ingresos = byCategory.filter(c => c.type === "ingreso").sort((a, b) => b.total - a.total);
  const totalGasto = summary?.totalGasto ?? 0;
  const totalIngreso = summary?.totalIngreso ?? 0;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{months.map(m => <SelectItem key={m} value={m}>{formatMonth(m)}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las cuentas</SelectItem>
            {accounts.map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">Ingresos</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-green-600">{formatCurrency(totalIngreso)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">Gastos</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-destructive">{formatCurrency(totalGasto)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">Balance mes</CardTitle></CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${(summary?.balance ?? 0) >= 0 ? "text-green-600" : "text-destructive"}`}>
              {formatCurrency(summary?.balance ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Bar chart */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Ingresos vs Gastos — últimos 6 meses</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)} />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Legend />
              <Bar dataKey="ingresos" name="Ingresos" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="gastos" name="Gastos" fill="#dc2626" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Category breakdown */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Gastos por categoría</CardTitle></CardHeader>
          <CardContent>
            {gastos.length === 0 ? <p className="text-sm text-muted-foreground">Sin datos</p> : (
              <div className="space-y-2">
                {gastos.map(c => {
                  const pct = totalGasto > 0 ? ((c.total / totalGasto) * 100).toFixed(1) : "0";
                  return (
                    <div key={c.category ?? "nc"} className="flex items-center gap-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between mb-0.5">
                          <span className="text-muted-foreground truncate">{c.category ?? "Sin categoría"}</span>
                          <span className="font-medium text-destructive ml-2 shrink-0">{formatCurrency(c.total)}</span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full">
                          <div className="h-1.5 bg-red-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Ingresos por categoría</CardTitle></CardHeader>
          <CardContent>
            {ingresos.length === 0 ? <p className="text-sm text-muted-foreground">Sin datos</p> : (
              <div className="space-y-2">
                {ingresos.map(c => {
                  const pct = totalIngreso > 0 ? ((c.total / totalIngreso) * 100).toFixed(1) : "0";
                  return (
                    <div key={c.category ?? "nc"} className="flex items-center gap-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between mb-0.5">
                          <span className="text-muted-foreground truncate">{c.category ?? "Sin categoría"}</span>
                          <span className="font-medium text-green-600 ml-2 shrink-0">{formatCurrency(c.total)}</span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full">
                          <div className="h-1.5 bg-green-400 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground w-10 text-right shrink-0">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function Accounts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: patrimony, isLoading, refetch } = useGetPatrimony({
    query: { queryKey: getGetPatrimonyQueryKey() },
  });
  const updateBalance = useUpdateAccountBalance();

  const accounts = (patrimony?.accounts ?? []) as Account[];

  const handleBalanceSave = (id: number, val: number) => {
    updateBalance.mutate({ id, data: { balance: val } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPatrimonyQueryKey() });
        toast({ title: "Saldo actualizado" });
      },
    });
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">Cargando…</div>;
  }

  const pat = patrimony ?? { total: 0, byType: {}, accounts: [] };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Cuentas Personales</h1>
        <p className="text-muted-foreground mt-1">Patrimonio, movimientos bancarios y estadísticas.</p>
      </div>

      <Tabs defaultValue="patrimonio">
        <TabsList>
          <TabsTrigger value="patrimonio">Patrimonio</TabsTrigger>
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="estadisticas">Estadísticas</TabsTrigger>
        </TabsList>

        <TabsContent value="patrimonio" className="mt-5">
          <PatrimonioTab
            accounts={accounts}
            patrimony={{ total: pat.total, byType: pat.byType as Record<string, number> }}
            onBalanceSaved={handleBalanceSave}
            onUploadDone={() => { queryClient.invalidateQueries({ queryKey: getGetPatrimonyQueryKey() }); refetch(); }}
          />
        </TabsContent>

        <TabsContent value="movimientos" className="mt-5">
          <MovimientosTab accounts={accounts} />
        </TabsContent>

        <TabsContent value="estadisticas" className="mt-5">
          <EstadisticasTab accounts={accounts} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
