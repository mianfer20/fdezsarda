import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListDebtors,
  useCreateDebtor,
  useDeleteDebtor,
  useListDebtMovements,
  useCreateDebtMovement,
  getListDebtorsQueryKey,
  getListDebtMovementsQueryKey,
} from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Plus, Trash2, TrendingUp, TrendingDown } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type DebtorWithBalance = {
  id: number;
  name: string;
  notes?: string | null;
  saldoVivo: number;
  createdAt: string;
};

export default function Debts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedDebtor, setSelectedDebtor] = useState<DebtorWithBalance | null>(null);
  const [isNewDebtorOpen, setIsNewDebtorOpen] = useState(false);
  const [isNewMovementOpen, setIsNewMovementOpen] = useState(false);

  const [debtorForm, setDebtorForm] = useState({ name: "", notes: "" });
  const [movementForm, setMovementForm] = useState({ type: "prestamo", amount: "", description: "", date: new Date().toISOString().slice(0, 10) });

  const { data: debtors, isLoading } = useListDebtors({ query: { queryKey: getListDebtorsQueryKey() } });
  const { data: movements } = useListDebtMovements(
    selectedDebtor?.id ?? 0,
    { query: { queryKey: getListDebtMovementsQueryKey(selectedDebtor?.id ?? 0), enabled: !!selectedDebtor } }
  );

  const createDebtor = useCreateDebtor();
  const deleteDebtor = useDeleteDebtor();
  const createMovement = useCreateDebtMovement();

  const totalSaldo = debtors?.reduce((sum, d) => sum + d.saldoVivo, 0) ?? 0;
  const activeDebtors = debtors?.filter(d => d.saldoVivo > 0).length ?? 0;

  const handleCreateDebtor = () => {
    if (!debtorForm.name.trim()) return;
    createDebtor.mutate({ data: { name: debtorForm.name, notes: debtorForm.notes || undefined } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDebtorsQueryKey() });
        toast({ title: "Persona añadida" });
        setIsNewDebtorOpen(false);
        setDebtorForm({ name: "", notes: "" });
      }
    });
  };

  const handleDeleteDebtor = (debtor: DebtorWithBalance) => {
    if (!confirm(`¿Eliminar a ${debtor.name} y todos sus movimientos?`)) return;
    deleteDebtor.mutate({ id: debtor.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDebtorsQueryKey() });
        toast({ title: "Persona eliminada" });
        if (selectedDebtor?.id === debtor.id) setSelectedDebtor(null);
      }
    });
  };

  const handleCreateMovement = () => {
    if (!selectedDebtor || !movementForm.amount || !movementForm.date) return;
    createMovement.mutate({
      id: selectedDebtor.id,
      data: {
        type: movementForm.type as "prestamo" | "devolucion",
        amount: Number(movementForm.amount),
        description: movementForm.description || undefined,
        date: movementForm.date,
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDebtorsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListDebtMovementsQueryKey(selectedDebtor.id) });
        toast({ title: movementForm.type === "prestamo" ? "Préstamo registrado" : "Devolución registrada" });
        setIsNewMovementOpen(false);
        setMovementForm({ type: "prestamo", amount: "", description: "", date: new Date().toISOString().slice(0, 10) });
        // Refresh selected debtor balance
        const updated = queryClient.getQueryData<DebtorWithBalance[]>(getListDebtorsQueryKey());
        if (updated) {
          const fresh = updated.find(d => d.id === selectedDebtor.id);
          if (fresh) setSelectedDebtor(fresh);
        }
      }
    });
  };

  if (selectedDebtor) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setSelectedDebtor(null)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold tracking-tight">{selectedDebtor.name}</h1>
            {selectedDebtor.notes && (
              <p className="text-muted-foreground mt-1">{selectedDebtor.notes}</p>
            )}
          </div>
          <div className="text-right">
            <div className="text-sm text-muted-foreground">Saldo vivo</div>
            <div className={`text-2xl font-bold ${selectedDebtor.saldoVivo > 0 ? "text-destructive" : "text-green-600"}`}>
              {formatCurrency(selectedDebtor.saldoVivo)}
            </div>
          </div>
          <Button onClick={() => setIsNewMovementOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Añadir movimiento
          </Button>
        </div>

        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="text-right">Importe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!movements || movements.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Sin movimientos.</TableCell></TableRow>
              ) : (
                movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{formatDate(m.date)}</TableCell>
                    <TableCell>
                      <Badge variant={m.type === "prestamo" ? "destructive" : "default"} className={m.type === "devolucion" ? "bg-green-100 text-green-800 hover:bg-green-100" : ""}>
                        {m.type === "prestamo" ? (
                          <><TrendingUp className="mr-1 h-3 w-3 inline" /> Préstamo</>
                        ) : (
                          <><TrendingDown className="mr-1 h-3 w-3 inline" /> Devolución</>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{m.description ?? "—"}</TableCell>
                    <TableCell className={`text-right font-medium ${m.type === "prestamo" ? "text-destructive" : "text-green-600"}`}>
                      {m.type === "prestamo" ? "+" : "-"}{formatCurrency(m.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>

        {/* Add Movement Dialog */}
        <Dialog open={isNewMovementOpen} onOpenChange={setIsNewMovementOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Añadir movimiento — {selectedDebtor.name}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Tipo</Label>
                <Select value={movementForm.type} onValueChange={v => setMovementForm({ ...movementForm, type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="prestamo">Préstamo (le presté dinero)</SelectItem>
                    <SelectItem value="devolucion">Devolución (me devolvió dinero)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Importe (€)</Label>
                <Input type="number" step="0.01" min="0" value={movementForm.amount} onChange={e => setMovementForm({ ...movementForm, amount: e.target.value })} autoFocus />
              </div>
              <div className="grid gap-2">
                <Label>Fecha</Label>
                <Input type="date" value={movementForm.date} onChange={e => setMovementForm({ ...movementForm, date: e.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label>Descripción (opcional)</Label>
                <Input value={movementForm.description} onChange={e => setMovementForm({ ...movementForm, description: e.target.value })} placeholder="p.ej. préstamo para alquiler" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsNewMovementOpen(false)}>Cancelar</Button>
              <Button onClick={handleCreateMovement} disabled={!movementForm.amount || Number(movementForm.amount) <= 0}>
                Confirmar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Deudas</h1>
          <p className="text-muted-foreground mt-2">Controla el dinero que te deben.</p>
        </div>
        <Button onClick={() => { setDebtorForm({ name: "", notes: "" }); setIsNewDebtorOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" /> Nueva persona
        </Button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Saldo Total Pendiente</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{formatCurrency(totalSaldo)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Deudores Activos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeDebtors}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Persona</TableHead>
              <TableHead>Notas</TableHead>
              <TableHead className="text-right">Saldo Vivo</TableHead>
              <TableHead className="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={4} className="text-center">Cargando...</TableCell></TableRow>
            ) : debtors?.length === 0 ? (
              <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No hay personas registradas.</TableCell></TableRow>
            ) : (
              debtors?.map((debtor) => (
                <TableRow
                  key={debtor.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setSelectedDebtor(debtor as DebtorWithBalance)}
                >
                  <TableCell className="font-medium">{debtor.name}</TableCell>
                  <TableCell className="text-muted-foreground">{debtor.notes ?? "—"}</TableCell>
                  <TableCell className={`text-right font-medium ${debtor.saldoVivo > 0 ? "text-destructive" : "text-green-600"}`}>
                    {formatCurrency(debtor.saldoVivo)}
                  </TableCell>
                  <TableCell onClick={e => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleDeleteDebtor(debtor as DebtorWithBalance)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* New Debtor Dialog */}
      <Dialog open={isNewDebtorOpen} onOpenChange={setIsNewDebtorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nueva persona deudora</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nombre</Label>
              <Input value={debtorForm.name} onChange={e => setDebtorForm({ ...debtorForm, name: e.target.value })} autoFocus placeholder="Nombre completo" />
            </div>
            <div className="grid gap-2">
              <Label>Notas (opcional)</Label>
              <Textarea value={debtorForm.notes} onChange={e => setDebtorForm({ ...debtorForm, notes: e.target.value })} placeholder="Cualquier información adicional..." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewDebtorOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreateDebtor} disabled={!debtorForm.name.trim()}>Crear</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
