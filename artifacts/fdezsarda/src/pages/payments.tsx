import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMoneyToPaySummary,
  useListMoneyToPay,
  useCreateMoneyToPay,
  useDeleteMoneyToPay,
  getGetMoneyToPaySummaryQueryKey,
  getListMoneyToPayQueryKey
} from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Payments() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [formData, setFormData] = useState({ amount: "", date: todayStr, description: "" });

  const { data: summary } = useGetMoneyToPaySummary({ query: { queryKey: getGetMoneyToPaySummaryQueryKey() } });
  const { data: recargas, isLoading } = useListMoneyToPay({ query: { queryKey: getListMoneyToPayQueryKey() } });

  const createRecarga = useCreateMoneyToPay();
  const deleteRecarga = useDeleteMoneyToPay();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListMoneyToPayQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetMoneyToPaySummaryQueryKey() });
  };

  const handleAdd = () => {
    const amount = Number(formData.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      toast({ title: "Importe inválido", variant: "destructive" });
      return;
    }
    createRecarga.mutate(
      { data: { description: formData.description || "Recarga", amount, date: formData.date } },
      {
        onSuccess: () => {
          invalidate();
          toast({ title: "Recarga registrada" });
          setIsAddOpen(false);
          setFormData({ amount: "", date: todayStr, description: "" });
        },
        onError: () => toast({ title: "Error al guardar", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    if (!confirm("¿Eliminar esta recarga?")) return;
    deleteRecarga.mutate({ id }, {
      onSuccess: () => {
        invalidate();
        toast({ title: "Recarga eliminada" });
      },
    });
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">MoneyToPay</h1>
          <p className="text-muted-foreground mt-1">Registro de recargas de tarjeta.</p>
        </div>
        <Button onClick={() => {
          setFormData({ amount: "", date: todayStr, description: "" });
          setIsAddOpen(true);
        }}>
          <Plus className="mr-2 h-4 w-4" /> Nueva recarga
        </Button>
      </div>

      {/* Annual summary card */}
      <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
        <CardContent className="pt-6 pb-5">
          <p className="text-sm font-medium text-muted-foreground mb-1">
            Saldo acumulado {currentYear}
          </p>
          <p className="text-4xl font-bold text-primary">
            {formatCurrency(summary?.total ?? 0)}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Se resetea automáticamente el 1 de enero de cada año
          </p>
        </CardContent>
      </Card>

      {/* Recargas table */}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead className="w-28 text-right">Importe</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-10 text-muted-foreground">
                  <RefreshCw className="h-4 w-4 animate-spin inline mr-2" />Cargando…
                </TableCell>
              </TableRow>
            ) : !recargas || recargas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-10 text-muted-foreground">
                  No hay recargas registradas. Pulsa "+ Nueva recarga" para empezar.
                </TableCell>
              </TableRow>
            ) : recargas.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                  {formatDate(r.date)}
                </TableCell>
                <TableCell className="text-sm">{r.description}</TableCell>
                <TableCell className="text-right font-semibold text-sm">
                  {formatCurrency(r.amount)}
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(r.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {/* Add dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nueva recarga</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label>Importe (€) <span className="text-destructive">*</span></Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={formData.amount}
                onChange={e => setFormData({ ...formData, amount: e.target.value })}
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label>Fecha</Label>
              <Input
                type="date"
                value={formData.date}
                onChange={e => setFormData({ ...formData, date: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Descripción <span className="text-muted-foreground text-xs">(opcional)</span></Label>
              <Input
                placeholder="Ej. Recarga enero"
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
            <Button onClick={handleAdd} disabled={createRecarga.isPending}>
              {createRecarga.isPending ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
