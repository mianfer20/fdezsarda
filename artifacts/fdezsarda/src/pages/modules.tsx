import { useListModules, getListModulesQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FolderOpen } from "lucide-react";

const DOCUMENTARY_SLUGS = new Set(["personal", "viajes", "exinp", "activos"]);

export default function Modules() {
  const { data: modules, isLoading } = useListModules({
    query: { queryKey: getListModulesQueryKey() }
  });

  const visibleModules = modules?.filter(m => DOCUMENTARY_SLUGS.has(m.slug)) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Módulos</h1>
        <p className="text-muted-foreground mt-2">Gestiona tus documentos por categoría.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          Array(4).fill(0).map((_, i) => (
            <Card key={i} className="h-[120px]">
              <CardHeader>
                <Skeleton className="h-6 w-[150px]" />
              </CardHeader>
            </Card>
          ))
        ) : (
          visibleModules.map((mod) => (
            <Link key={mod.id} href={`/modulos/${mod.slug}`}>
              <Card className="hover-elevate cursor-pointer transition-all border-l-4 border-l-primary hover:border-l-accent">
                <CardHeader className="flex flex-row items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-2xl">
                    {mod.icon || <FolderOpen className="h-6 w-6 text-primary" />}
                  </div>
                  <div>
                    <CardTitle className="text-xl">{mod.name}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">/{mod.slug}</p>
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
