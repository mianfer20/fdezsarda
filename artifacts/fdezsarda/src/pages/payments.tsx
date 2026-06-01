import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetMoneyToPaySummary, 
  useListMoneyToPay, 
  useCreateMoneyToPay, 
  useUpdateMoneyToPay, 
  useDeleteMoneyToPay,
  getGetMoneyToPaySummaryQueryKey,
  getListMoneyToPayQueryKey
} from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Plus, Trash2, Edit } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";

export default function Payments() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<any>(null);
  
  const [formData, setFormData] = useState({ description: "", amount: "", date: "" });

  const { data: summary } = useGetMoneyToPaySummary({ query: { queryKey: getGetMoneyToPaySummaryQueryKey() } });
  const { data: payments, isLoading } = useListMoneyToPay({ query: { queryKey: getListMoneyToPayQueryKey() } });

  const createPayment = useCreateMoneyToPay();
  const updatePayment = useUpdateMoneyToPay();
  const deletePayment = useDeleteMoneyToPay();

  const handleSave = () => {
    const payload = {
      description: formData.description,
      amount: Number(formData.amount),
      date: formData.date
    };

    if (selectedPayment) {
      updatePayment.mutate({ id: selectedPayment.id, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListMoneyToPayQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMoneyToPaySummaryQueryKey() });
          toast({ title: "Pago actualizado" });
          setIsAddOpen(false);
        }
      });
    } else {
      createPayment.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListMoneyToPayQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMoneyToPaySummaryQueryKey() });
          toast({ title: "Pago programado" });
          setIsAddOpen(false);
        }
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm("¿Eliminar este pago programado?")) {
      deletePayment.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListMoneyToPayQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetMoneyToPaySummaryQueryKey() });
          toast({ title: "Pago eliminado" });
        }
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Próximos Pagos</h1>
          <p className="text-muted-foreground mt-2">Gestiona los pagos que tienes pendientes.</p>
        </div>
        <Button onClick={() => { 
          setSelectedPayment(null); 
          setFormData({ description: "", amount: "", date: new Date().toISOString().split("T")[0] }); 
          setIsAddOpen(true); 
        }}>
          <Plus className="mr-2 h-4 w-4" /> Nuevo Pago
        </Button>
      </div>

      {summary && (
        <div className="grid gap-6 sm:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total a Pagar</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-500">{formatCurrency(summary.total)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pagos Programados</CardTitle>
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
              <TableHead>Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={4} className="text-center">Cargando...</TableCell></TableRow>
            ) : payments?.length === 0 ? (
              <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No hay pagos programados.</TableCell></TableRow>
            ) : (
              payments?.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(payment.date)}</TableCell>
                  <TableCell className="font-medium">{payment.description}</TableCell>
                  <TableCell className="text-right font-medium text-orange-500">{formatCurrency(payment.amount)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => { 
                          setSelectedPayment(payment); 
                          setFormData({ 
                            description: payment.description, 
                            amount: String(payment.amount), 
                            date: payment.date 
                          }); 
                          setIsAddOpen(true); 
                        }}>
                          <Edit className="mr-2 h-4 w-4" /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(payment.id)}>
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
            <DialogTitle>{selectedPayment ? "Editar Pago" : "Nuevo Pago"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Descripción</Label>
              <Input value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Monto</Label>
                <Input type="number" step="0.01" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} />
              </div>
              <div className="grid gap-2">
                <Label>Fecha límite</Label>
                <Input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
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