import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetDebtsSummary, 
  useListDebts, 
  useCreateDebt, 
  useUpdateDebt, 
  useDeleteDebt, 
  useRecordDebtPayment,
  getGetDebtsSummaryQueryKey,
  getListDebtsQueryKey
} from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Plus, Wallet, Trash2, Edit } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";

export default function Debts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [selectedDebt, setSelectedDebt] = useState<any>(null);
  
  // Form states
  const [formData, setFormData] = useState({ debtorName: "", description: "", originalAmount: "", currentAmount: "" });
  const [paymentAmount, setPaymentAmount] = useState("");

  const { data: summary } = useGetDebtsSummary({ query: { queryKey: getGetDebtsSummaryQueryKey() } });
  const { data: debts, isLoading } = useListDebts({ query: { queryKey: getListDebtsQueryKey() } });

  const createDebt = useCreateDebt();
  const updateDebt = useUpdateDebt();
  const deleteDebt = useDeleteDebt();
  const recordPayment = useRecordDebtPayment();

  const handleSave = () => {
    const payload = {
      debtorName: formData.debtorName,
      description: formData.description,
      originalAmount: Number(formData.originalAmount),
      currentAmount: Number(formData.currentAmount)
    };

    if (selectedDebt && selectedDebt.id) {
      updateDebt.mutate({ id: selectedDebt.id, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDebtsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDebtsSummaryQueryKey() });
          toast({ title: "Deuda actualizada" });
          setIsAddOpen(false);
        }
      });
    } else {
      createDebt.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDebtsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDebtsSummaryQueryKey() });
          toast({ title: "Deuda creada" });
          setIsAddOpen(false);
        }
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm("¿Eliminar deuda?")) {
      deleteDebt.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDebtsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDebtsSummaryQueryKey() });
          toast({ title: "Deuda eliminada" });
        }
      });
    }
  };

  const handlePayment = () => {
    if (!selectedDebt) return;
    recordPayment.mutate({ id: selectedDebt.id, data: { amount: Number(paymentAmount) } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDebtsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDebtsSummaryQueryKey() });
        toast({ title: "Pago registrado" });
        setIsPaymentOpen(false);
        setPaymentAmount("");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Deudas</h1>
          <p className="text-muted-foreground mt-2">Controla el dinero que te deben.</p>
        </div>
        <Button onClick={() => { setSelectedDebt(null); setFormData({ debtorName: "", description: "", originalAmount: "", currentAmount: "" }); setIsAddOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" /> Nueva Deuda
        </Button>
      </div>

      {summary && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Monto Original Total</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(summary.totalOriginal)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Monto Pendiente Total</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{formatCurrency(summary.totalCurrent)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Deudas Activas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.count}</div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Deudor</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead className="text-right">Original</TableHead>
              <TableHead className="text-right">Pendiente</TableHead>
              <TableHead className="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="text-center">Cargando...</TableCell></TableRow>
            ) : debts?.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No hay deudas registradas.</TableCell></TableRow>
            ) : (
              debts?.map((debt) => (
                <TableRow key={debt.id}>
                  <TableCell className="font-medium">{debt.debtorName}</TableCell>
                  <TableCell className="text-muted-foreground">{debt.description}</TableCell>
                  <TableCell className="text-right">{formatCurrency(debt.originalAmount)}</TableCell>
                  <TableCell className="text-right text-destructive font-medium">{formatCurrency(debt.currentAmount)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => { setSelectedDebt(debt); setIsPaymentOpen(true); }}>
                          <Wallet className="mr-2 h-4 w-4" /> Registrar Pago
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { 
                          setSelectedDebt(debt); 
                          setFormData({ 
                            debtorName: debt.debtorName, 
                            description: debt.description || "", 
                            originalAmount: String(debt.originalAmount), 
                            currentAmount: String(debt.currentAmount) 
                          }); 
                          setIsAddOpen(true); 
                        }}>
                          <Edit className="mr-2 h-4 w-4" /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(debt.id)}>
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

      {/* Add/Edit Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedDebt ? "Editar Deuda" : "Nueva Deuda"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nombre del Deudor</Label>
              <Input value={formData.debtorName} onChange={e => setFormData({...formData, debtorName: e.target.value})} />
            </div>
            <div className="grid gap-2">
              <Label>Descripción</Label>
              <Input value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Monto Original</Label>
                <Input type="number" step="0.01" value={formData.originalAmount} onChange={e => setFormData({...formData, originalAmount: e.target.value})} />
              </div>
              <div className="grid gap-2">
                <Label>Monto Pendiente</Label>
                <Input type="number" step="0.01" value={formData.currentAmount} onChange={e => setFormData({...formData, currentAmount: e.target.value})} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={isPaymentOpen} onOpenChange={setIsPaymentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Pago</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground mb-4">
              ¿Cuánto pagó {selectedDebt?.debtorName}? (Deuda actual: {selectedDebt && formatCurrency(selectedDebt.currentAmount)})
            </p>
            <div className="grid gap-2">
              <Label>Monto del Pago</Label>
              <Input type="number" step="0.01" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPaymentOpen(false)}>Cancelar</Button>
            <Button onClick={handlePayment} disabled={!paymentAmount || Number(paymentAmount) <= 0}>Confirmar Pago</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}