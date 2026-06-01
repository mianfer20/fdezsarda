import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAccounts,
  useUpdateAccountBalance,
  useListAccountTransactions,
  useUploadAccountExtract,
  useUpdateAccountTransaction,
  useGetAccountTransactionsSummary,
  useListTransactionCategories,
  getListAccountsQueryKey,
  getListAccountTransactionsQueryKey,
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
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { Upload, RefreshCw, CheckCircle, AlertCircle, Building2, Wallet, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Account = {
  id: number; name: string; type: string; bank: string | null;
  iban: string | null; holder: string | null; manual: boolean;
  currentBalance: number; createdAt: string;
};

// ─── small helpers ───────────────────────────────────────────────────────────
function typeIcon(type: string) {
  if (type === "bolsa") return <TrendingUp className="h-4 w-4" />;
  if (type === "efectivo") return <Wallet className="h-4 w-4" />;
  return <Building2 className="h-4 w-4" />;
}
function typeBadge(type: string) {
  const labels: Record<string, string> = { corriente: "Corriente", bolsa: "Bolsa", efectivo: "Efectivo" };
  return labels[type] ?? type;
}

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

// ─── BALANCE PANEL ──────────────────────────────────────────────────────────
function BalancePanel({ accounts, onRefetch }: { accounts: Account[]; onRefetch: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateBalance = useUpdateAccountBalance();
  const [editId, setEditId] = useState<number | null>(null);
  const [editVal, setEditVal] = useState("");

  const total = accounts.reduce((s, a) => s + a.currentBalance, 0);

  const handleSave = (id: number) => {
    const val = parseFloat(editVal.replace(",", "."));
    if (isNaN(val)) return;
    updateBalance.mutate({ id, data: { balance: val } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        toast({ title: "Saldo actualizado" });
        setEditId(null);
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {accounts.map((a) => (
          <Card key={a.id} className="min-w-0">
            <CardHeader className="pb-1 pt-4 px-4">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                {typeIcon(a.type)}
                <span className="text-xs truncate">{typeBadge(a.type)}</span>
              </div>
              <CardTitle className="text-sm font-semibold leading-tight mt-1 truncate" title={a.name}>
                {a.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              {editId === a.id ? (
                <div className="flex gap-1 mt-1">
                  <Input
                    className="h-7 text-sm"
                    value={editVal}
                    onChange={e => setEditVal(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleSave(a.id); if (e.key === "Escape") setEditId(null); }}
                    autoFocus
                  />
                  <Button size="sm" className="h-7 px-2" onClick={() => handleSave(a.id)}>✓</Button>
                </div>
              ) : (
                <div className="flex items-end justify-between gap-2 mt-1">
                  <span className={`text-lg font-bold ${a.currentBalance < 0 ? "text-destructive" : ""}`}>
                    {formatCurrency(a.currentBalance)}
                  </span>
                  {a.manual && (
                    <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" title="Actualizar saldo"
                      onClick={() => { setEditId(a.id); setEditVal(String(a.currentBalance)); }}>
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {/* Total card */}
        <Card className="min-w-0 border-primary/40 bg-primary/5">
          <CardHeader className="pb-1 pt-4 px-4">
            <div className="text-xs text-muted-foreground">Patrimonio total</div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <span className="text-xl font-bold">{formatCurrency(total)}</span>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── UPLOAD PANEL ────────────────────────────────────────────────────────────
function UploadPanel({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const uploadExtract = useUploadAccountExtract();
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [uploading, setUploading] = useState<number | null>(null);

  const bankAccounts = accounts.filter(a => !a.manual);

  const handleUpload = async (accountId: number, file: File) => {
    setUploading(accountId);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(`/api/accounts/${accountId}/upload`, { method: "POST", body: formData });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json() as { inserted: number; skipped: number; month: string };
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({
        title: `Extracto importado`,
        description: `${data.inserted} nuevas transacciones, ${data.skipped} duplicadas. Mes: ${data.month}`,
      });
    } catch (e: unknown) {
      toast({ title: "Error al importar", description: e instanceof Error ? e.message : "Error desconocido", variant: "destructive" });
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {bankAccounts.map((a) => (
        <Card key={a.id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              {a.name}
            </CardTitle>
            {a.iban && <p className="text-xs text-muted-foreground font-mono">{a.iban}</p>}
          </CardHeader>
          <CardContent>
            <input
              type="file"
              accept=".xls,.xlsx"
              className="hidden"
              ref={el => { fileInputRefs.current[a.id] = el; }}
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleUpload(a.id, file);
                e.target.value = "";
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={uploading === a.id}
              onClick={() => fileInputRefs.current[a.id]?.click()}
            >
              {uploading === a.id ? (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {uploading === a.id ? "Importando…" : "Subir extracto XLS"}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── TRANSACTIONS TABLE ──────────────────────────────────────────────────────
function TransactionsTable({ accounts }: { accounts: Account[] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [accountId, setAccountId] = useState<number>(accounts[0]?.id ?? 0);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [onlyReview, setOnlyReview] = useState(false);

  const { data: txs, isLoading } = useListAccountTransactions(
    accountId,
    { month, ...(onlyReview ? { needs_review: true } : {}) },
    { query: { queryKey: getListAccountTransactionsQueryKey(accountId, { month }), enabled: accountId > 0 } }
  );
  const { data: categories } = useListTransactionCategories();
  const updateTx = useUpdateAccountTransaction();

  const months = lastMonths();

  const allCategories = categories?.flatMap(g => g.categories) ?? [];

  const handleUpdate = (id: number, patch: { category?: string; needsReview?: boolean }) => {
    updateTx.mutate({ id, data: patch }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAccountTransactionsQueryKey(accountId, { month }) });
        if (patch.needsReview === false) toast({ title: "Marcada como revisada" });
        if (patch.category) toast({ title: "Categoría guardada" });
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <Select value={String(accountId)} onValueChange={v => setAccountId(Number(v))}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Cuenta" /></SelectTrigger>
          <SelectContent>
            {accounts.map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {months.map(m => <SelectItem key={m} value={m}>{formatMonth(m)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          variant={onlyReview ? "default" : "outline"}
          size="sm"
          onClick={() => setOnlyReview(!onlyReview)}
        >
          <AlertCircle className="mr-2 h-4 w-4" />
          Solo pendientes
        </Button>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Fecha</TableHead>
              <TableHead>Concepto</TableHead>
              <TableHead className="w-28 text-right">Importe</TableHead>
              <TableHead className="w-52">Categoría</TableHead>
              <TableHead className="w-20 text-center">Revisar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8">Cargando…</TableCell></TableRow>
            ) : !txs || txs.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Sin transacciones para este mes.</TableCell></TableRow>
            ) : txs.map(tx => (
              <TableRow key={tx.id} className={tx.needsReview ? "bg-yellow-50/60 hover:bg-yellow-50" : ""}>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                  {formatDate(tx.operationDate)}
                </TableCell>
                <TableCell className="text-sm max-w-xs truncate" title={tx.concept}>
                  {tx.concept}
                </TableCell>
                <TableCell className={`text-right font-medium text-sm ${tx.amount >= 0 ? "text-green-600" : "text-destructive"}`}>
                  {formatCurrency(tx.amount)}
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
                      {categories?.map(g => (
                        <div key={g.groupName}>
                          <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/50">{g.groupName}</div>
                          {g.categories.map(c => (
                            <SelectItem key={c} value={c}>{c}</SelectItem>
                          ))}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-center">
                  {tx.needsReview ? (
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-amber-500 hover:text-green-600"
                      title="Marcar como revisada"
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

// ─── STATS TAB ────────────────────────────────────────────────────────────────
function StatsTab({ accounts }: { accounts: Account[] }) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [accountId, setAccountId] = useState<string>("all");
  const months = lastMonths();

  const params = accountId !== "all"
    ? { month, account_id: Number(accountId) }
    : { month };

  const { data: summary } = useGetAccountTransactionsSummary(
    { month, ...(accountId !== "all" ? { account_id: Number(accountId) } : {}) },
    { query: { queryKey: getGetAccountTransactionsSummaryQueryKey(params) } }
  );

  // Build chart data for last 6 months
  const chartMonths = lastMonths();
  const [chartData, setChartData] = useState<{ month: string; ingresos: number; gastos: number }[]>([]);

  // Fetch summaries for chart (we'll use the current summary for now and build from there)
  // For simplicity, show summary table and bar chart from current data
  const byCategory = summary?.byCategory ?? [];
  const gastos = byCategory.filter(c => c.type === "gasto").sort((a, b) => b.total - a.total);
  const ingresos = byCategory.filter(c => c.type === "ingreso").sort((a, b) => b.total - a.total);

  const barData = [
    { name: formatMonth(month), Ingresos: summary?.totalIngreso ?? 0, Gastos: summary?.totalGasto ?? 0 }
  ];

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            {months.map(m => <SelectItem key={m} value={m}>{formatMonth(m)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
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
          <CardContent><p className="text-2xl font-bold text-green-600">{formatCurrency(summary?.totalIngreso ?? 0)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">Gastos</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-destructive">{formatCurrency(summary?.totalGasto ?? 0)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">Balance</CardTitle></CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${(summary?.balance ?? 0) >= 0 ? "text-green-600" : "text-destructive"}`}>
              {formatCurrency(summary?.balance ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Bar chart */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Ingresos vs Gastos</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={barData} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => formatCurrency(v)} />
              <Legend />
              <Bar dataKey="Ingresos" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Gastos" fill="#dc2626" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Category breakdown */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Gastos por categoría</CardTitle></CardHeader>
          <CardContent>
            {gastos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {gastos.map(c => (
                  <div key={c.category ?? "sin-cat"} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground truncate">{c.category ?? "Sin categoría"}</span>
                    <span className="font-medium text-destructive ml-2 shrink-0">{formatCurrency(c.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Ingresos por categoría</CardTitle></CardHeader>
          <CardContent>
            {ingresos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {ingresos.map(c => (
                  <div key={c.category ?? "sin-cat"} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground truncate">{c.category ?? "Sin categoría"}</span>
                    <span className="font-medium text-green-600 ml-2 shrink-0">{formatCurrency(c.total)}</span>
                  </div>
                ))}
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
  const { data: accounts, isLoading, refetch } = useListAccounts({
    query: { queryKey: getListAccountsQueryKey() },
  });

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">Cargando cuentas…</div>;
  }

  const accs = (accounts ?? []) as Account[];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Cuentas Personales</h1>
        <p className="text-muted-foreground mt-1">Gestión de cuentas bancarias, bolsa y efectivo.</p>
      </div>

      {/* Balance panel */}
      <section>
        <h2 className="text-base font-semibold mb-3 text-muted-foreground uppercase tracking-wide text-xs">Balance patrimonial</h2>
        <BalancePanel accounts={accs} onRefetch={refetch} />
      </section>

      {/* Upload section */}
      <section>
        <h2 className="text-base font-semibold mb-3 text-muted-foreground uppercase tracking-wide text-xs">Subida de extractos</h2>
        <UploadPanel accounts={accs} />
      </section>

      {/* Tabs for transactions and stats */}
      <Tabs defaultValue="transacciones">
        <TabsList>
          <TabsTrigger value="transacciones">Transacciones</TabsTrigger>
          <TabsTrigger value="estadisticas">Estadísticas</TabsTrigger>
        </TabsList>
        <TabsContent value="transacciones" className="mt-4">
          <TransactionsTable accounts={accs} />
        </TabsContent>
        <TabsContent value="estadisticas" className="mt-4">
          <StatsTab accounts={accs} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
