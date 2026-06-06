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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Debtor = {
  id: number;
  name: string;
  notes?: string | null;
  saldoVivo: number;
  createdAt: string;
};

// ─── DETAIL VIEW ────────────────────────────────────────────────────────────
function DebtorDetail({
  debtor,
  onBack,
}: {
  debtor: Debtor;
  onBack: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isMovementOpen, setIsMovementOpen] = useState(false);
  const [form, setForm] = useState({
    type: "prestamo",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    description: "",
  });

  const { data: movements, isLoading } = useListDebtMovements(debtor.id, {
    query: { queryKey: getListDebtMovementsQueryKey(debtor.id) },
  });

  const createMovement = useCreateDebtMovement();

  const sorted = movements
    ? [...movements].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      )
    : [];

  // Compute saldo vivo from live movements (prestamo = +, devolucion = -)
  // This stays in sync after adding movements without needing a re-render from the parent prop.
  const saldoVivo = movements
    ? movements.reduce(
        (sum, m) => sum + (m.type === "prestamo" ? m.amount : -m.amount),
        0
      )
    : debtor.saldoVivo;

  const handleAdd = () => {
    if (!form.amount || Number(form.amount) <= 0 || !form.date) return;
    createMovement.mutate(
      {
        id: debtor.id,
        data: {
          type: form.type as "prestamo" | "devolucion",
          amount: Number(form.amount),
          date: form.date,
          description: form.description || undefined,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getListDebtorsQueryKey(),
          });
          queryClient.invalidateQueries({
            queryKey: getListDebtMovementsQueryKey(debtor.id),
          });
          toast({
            title:
              form.type === "prestamo"
                ? "Préstamo registrado"
                : "Devolución registrada",
          });
          setIsMovementOpen(false);
          setForm({
            type: "prestamo",
            amount: "",
            date: new Date().toISOString().slice(0, 10),
            description: "",
          });
        },
        onError: () => toast({ title: "Error al guardar", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{debtor.name}</h1>
            {debtor.notes && (
              <p className="text-muted-foreground mt-1 text-sm">{debtor.notes}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Saldo vivo</p>
            <p
              className={`text-2xl font-bold ${
                saldoVivo > 0 ? "text-destructive" : "text-green-600"
              }`}
            >
              {formatCurrency(saldoVivo)}
            </p>
          </div>
          <Button onClick={() => setIsMovementOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Añadir movimiento
          </Button>
        </div>
      </div>

      {/* Movements table */}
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
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  Cargando…
                </TableCell>
              </TableRow>
            ) : sorted.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center py-8 text-muted-foreground"
                >
                  Sin movimientos. Añade el primer préstamo.
                </TableCell>
              </TableRow>
            ) : (
              sorted.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(m.date)}
                  </TableCell>
                  <TableCell>
                    {m.type === "prestamo" ? (
                      <Badge variant="destructive">Préstamo</Badge>
                    ) : (
                      <Badge className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200">
                        Devolución
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {m.description ?? "—"}
                  </TableCell>
                  <TableCell
                    className={`text-right font-medium ${
                      m.type === "prestamo"
                        ? "text-destructive"
                        : "text-green-600"
                    }`}
                  >
                    {m.type === "prestamo" ? "+" : "−"}
                    {formatCurrency(m.amount)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Add movement dialog */}
      <Dialog open={isMovementOpen} onOpenChange={setIsMovementOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Añadir movimiento — {debtor.name}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Tipo</Label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="prestamo">Préstamo (le presté dinero)</SelectItem>
                  <SelectItem value="devolucion">Devolución (me devolvió dinero)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Importe (€)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0,00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label>Fecha</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Descripción (opcional)</Label>
              <Input
                placeholder="p. ej. préstamo para el alquiler"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsMovementOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleAdd}
              disabled={
                !form.amount ||
                Number(form.amount) <= 0 ||
                !form.date ||
                createMovement.isPending
              }
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── LIST VIEW ───────────────────────────────────────────────────────────────
export default function Debts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Debtor | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({ name: "", notes: "" });

  const { data: debtors, isLoading } = useListDebtors({
    query: { queryKey: getListDebtorsQueryKey() },
  });
  const createDebtor = useCreateDebtor();
  const deleteDebtor = useDeleteDebtor();

  const totalPendiente =
    debtors?.reduce((sum, d) => sum + d.saldoVivo, 0) ?? 0;

  // If a debtor is selected, show the detail view
  if (selected) {
    return (
      <DebtorDetail
        debtor={selected}
        onBack={() => setSelected(null)}
      />
    );
  }

  const handleCreate = () => {
    if (!newForm.name.trim()) return;
    createDebtor.mutate(
      { data: { name: newForm.name, notes: newForm.notes || undefined } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDebtorsQueryKey() });
          toast({ title: "Persona añadida" });
          setIsNewOpen(false);
          setNewForm({ name: "", notes: "" });
        },
        onError: () =>
          toast({ title: "Error al guardar", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (debtor: Debtor, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`¿Eliminar a ${debtor.name} y todos sus movimientos?`)) return;
    deleteDebtor.mutate(
      { id: debtor.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDebtorsQueryKey() });
          toast({ title: "Persona eliminada" });
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Deudas</h1>
          <p className="text-muted-foreground mt-1">
            Controla el dinero que te deben.
          </p>
        </div>
        <Button
          onClick={() => {
            setNewForm({ name: "", notes: "" });
            setIsNewOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Nueva persona
        </Button>
      </div>

      {/* Summary card */}
      <Card className="w-fit min-w-56">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Total pendiente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p
            className={`text-3xl font-bold ${
              totalPendiente > 0 ? "text-destructive" : "text-foreground"
            }`}
          >
            {formatCurrency(totalPendiente)}
          </p>
        </CardContent>
      </Card>

      {/* Debtors table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Persona</TableHead>
              <TableHead>Notas</TableHead>
              <TableHead className="text-right">Saldo vivo</TableHead>
              <TableHead className="w-[160px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8">
                  Cargando…
                </TableCell>
              </TableRow>
            ) : debtors?.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center py-10 text-muted-foreground"
                >
                  No hay personas registradas. Añade la primera con el botón de arriba.
                </TableCell>
              </TableRow>
            ) : (
              debtors?.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {d.notes ?? "—"}
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold ${
                      d.saldoVivo > 0 ? "text-destructive" : "text-green-600"
                    }`}
                  >
                    {formatCurrency(d.saldoVivo)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelected(d as Debtor)}
                      >
                        Ver movimientos
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={(e) => handleDelete(d as Debtor, e)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* New debtor dialog */}
      <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nueva persona deudora</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nombre</Label>
              <Input
                placeholder="Nombre completo"
                value={newForm.name}
                onChange={(e) =>
                  setNewForm({ ...newForm, name: e.target.value })
                }
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label>Notas (opcional)</Label>
              <Textarea
                placeholder="Cualquier información adicional…"
                value={newForm.notes}
                onChange={(e) =>
                  setNewForm({ ...newForm, notes: e.target.value })
                }
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!newForm.name.trim() || createDebtor.isPending}
            >
              Crear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
