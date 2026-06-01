import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetBankTransactionsSummary, 
  useListBankTransactions, 
  useCreateBankTransaction, 
  useUpdateBankTransaction, 
  useDeleteBankTransaction,
  getGetBankTransactionsSummaryQueryKey,
  getListBankTransactionsQueryKey
} from "@workspace/api-client-react";
import { formatCurrency, formatDate, formatMonth } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Plus, Trash2, Edit, Filter } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";

export default function Transactions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const currentMonth = new Date().toISOString().substring(0, 7); // YYYY-MM
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<any>(null);
  
  const [formData, setFormData] = useState({ 
    date: "", 
    description: "", 
    amount: "", 
    type: "gasto" as "ingreso" | "gasto",
    category: "",
    subcategory: ""
  });

  const { data: summary } = useGetBankTransactionsSummary({ month: selectedMonth }, { 
    query: { queryKey: getGetBankTransactionsSummaryQueryKey({ month: selectedMonth }) } 
  });
  
  const { data: transactions, isLoading } = useListBankTransactions({ 
    month: selectedMonth,
    type: typeFilter === "all" ? undefined : typeFilter as "ingreso" | "gasto"
  }, { 
    query: { queryKey: getListBankTransactionsQueryKey({ month: selectedMonth, type: typeFilter === "all" ? undefined : typeFilter as any }) } 
  });

  const createTx = useCreateBankTransaction();
  const updateTx = useUpdateBankTransaction();
  const deleteTx = useDeleteBankTransaction();

  const handleSave = () => {
    const payload = {
      month: formData.date.substring(0, 7),
      date: formData.date,
      description: formData.description,
      amount: Number(formData.amount),
      type: formData.type,
      category: formData.category,
      subcategory: formData.subcategory,
      manuallyClassified: true
    };

    if (selectedTx) {
      updateTx.mutate({ id: selectedTx.id, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBankTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetBankTransactionsSummaryQueryKey() });
          toast({ title: "Movimiento actualizado" });
          setIsAddOpen(false);
        }
      });
    } else {
      createTx.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBankTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetBankTransactionsSummaryQueryKey() });
          toast({ title: "Movimiento creado" });
          setIsAddOpen(false);
        }
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm("¿Eliminar este movimiento?")) {
      deleteTx.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBankTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetBankTransactionsSummaryQueryKey() });
          toast({ title: "Movimiento eliminado" });
        }
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Movimientos</h1>
          <p className="text-muted-foreground mt-2">Registro de ingresos y gastos bancarios.</p>
        </div>
        <div className="flex items-center gap-2">
          <Input 
            type="month" 
            value={selectedMonth} 
            onChange={e => setSelectedMonth(e.target.value)} 
            className="w-auto"
          />
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[130px]">
              <Filter className="mr-2 h-4 w-4" />
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="ingreso">Ingresos</SelectItem>
              <SelectItem value="gasto">Gastos</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => { 
            setSelectedTx(null); 
            setFormData({ 
              date: new Date().toISOString().split("T")[0], 
              description: "", 
              amount: "", 
              type: "gasto", 
              category: "", 
              subcategory: "" 
            }); 
            setIsAddOpen(true); 
          }}>
            <Plus className="mr-2 h-4 w-4" /> Nuevo
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-6 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Ingresos ({formatMonth(summary.month)})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-500">{formatCurrency(summary.totalIngreso)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Gastos ({formatMonth(summary.month)})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{formatCurrency(summary.totalGasto)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Balance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${summary.balance >= 0 ? 'text-emerald-500' : 'text-destructive'}`}>
                {formatCurrency(summary.balance)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-[80px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="text-center">Cargando...</TableCell></TableRow>
            ) : transactions?.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No hay movimientos en este periodo.</TableCell></TableRow>
            ) : (
              transactions?.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(tx.date)}</TableCell>
                  <TableCell className="font-medium">{tx.description}</TableCell>
                  <TableCell>
                    {tx.category ? (
                      <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                        {tx.category} {tx.subcategory ? `> ${tx.subcategory}` : ''}
                      </span>
                    ) : '-'}
                  </TableCell>
                  <TableCell className={`text-right font-medium ${tx.type === 'ingreso' ? 'text-emerald-500' : ''}`}>
                    {tx.type === 'ingreso' ? '+' : '-'}{formatCurrency(tx.amount)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => { 
                          setSelectedTx(tx); 
                          setFormData({ 
                            date: tx.date, 
                            description: tx.description, 
                            amount: String(tx.amount), 
                            type: tx.type || "gasto", 
                            category: tx.category || "", 
                            subcategory: tx.subcategory || "" 
                          }); 
                          setIsAddOpen(true); 
                        }}>
                          <Edit className="mr-2 h-4 w-4" /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(tx.id)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Eliminar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedTx ? "Editar Movimiento" : "Nuevo Movimiento"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Fecha</Label>
                <Input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
              </div>
              <div className="grid gap-2">
                <Label>Tipo</Label>
                <Select value={formData.type} onValueChange={(v: "ingreso" | "gasto") => setFormData({...formData, type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gasto">Gasto</SelectItem>
                    <SelectItem value="ingreso">Ingreso</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Descripción</Label>
              <Input value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
            </div>
            <div className="grid gap-2">
              <Label>Monto</Label>
              <Input type="number" step="0.01" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Categoría</Label>
                <Input value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} />
              </div>
              <div className="grid gap-2">
                <Label>Subcategoría</Label>
                <Input value={formData.subcategory} onChange={e => setFormData({...formData, subcategory: e.target.value})} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}