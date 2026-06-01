import { useState, useRef } from "react";
import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetModule,
  useListFolders,
  useCreateFolder,
  useUpdateFolder,
  useDeleteFolder,
  useListDocuments,
  useDeleteDocument,
  getGetModuleQueryKey,
  getListFoldersQueryKey,
  getListDocumentsQueryKey
} from "@workspace/api-client-react";
import { formatBytes, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Plus, Trash2, Edit, Folder as FolderIcon, FileText, Upload, Download, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Link } from "wouter";

export default function ModuleDetail() {
  const { slug } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [isFolderOpen, setIsFolderOpen] = useState(false);
  const [folderForm, setFolderForm] = useState({ id: 0, name: "", parentId: null as number | null });
  const [isUploading, setIsUploading] = useState(false);

  const { data: moduleData, isLoading: modLoading } = useGetModule(slug || "", { 
    query: { enabled: !!slug, queryKey: getGetModuleQueryKey(slug || "") } 
  });

  const { data: folders, isLoading: foldersLoading } = useListFolders({ moduleSlug: slug }, {
    query: { enabled: !!slug, queryKey: getListFoldersQueryKey({ moduleSlug: slug }) }
  });

  const { data: documents, isLoading: docsLoading } = useListDocuments({ 
    moduleSlug: slug, 
    folderId: selectedFolderId 
  }, {
    query: { enabled: !!slug, queryKey: getListDocumentsQueryKey({ moduleSlug: slug, folderId: selectedFolderId }) }
  });

  const createFolder = useCreateFolder();
  const updateFolder = useUpdateFolder();
  const deleteFolder = useDeleteFolder();
  const deleteDoc = useDeleteDocument();

  const handleSaveFolder = () => {
    if (folderForm.id) {
      updateFolder.mutate({ id: folderForm.id, data: { name: folderForm.name } }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListFoldersQueryKey({ moduleSlug: slug }) });
          toast({ title: "Carpeta actualizada" });
          setIsFolderOpen(false);
        }
      });
    } else {
      createFolder.mutate({ data: { name: folderForm.name, moduleSlug: slug, parentId: folderForm.parentId } }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListFoldersQueryKey({ moduleSlug: slug }) });
          toast({ title: "Carpeta creada" });
          setIsFolderOpen(false);
        }
      });
    }
  };

  const handleDeleteFolder = (id: number) => {
    if (confirm("¿Eliminar esta carpeta y todo su contenido?")) {
      deleteFolder.mutate({ id }, {
        onSuccess: () => {
          if (selectedFolderId === id) setSelectedFolderId(null);
          queryClient.invalidateQueries({ queryKey: getListFoldersQueryKey({ moduleSlug: slug }) });
          queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey({ moduleSlug: slug, folderId: selectedFolderId }) });
          toast({ title: "Carpeta eliminada" });
        }
      });
    }
  };

  const handleDeleteDoc = (id: number) => {
    if (confirm("¿Eliminar este documento?")) {
      deleteDoc.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey({ moduleSlug: slug, folderId: selectedFolderId }) });
          toast({ title: "Documento eliminado" });
        }
      });
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !slug) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", file.name);
    formData.append("moduleSlug", slug);
    if (selectedFolderId) {
      formData.append("folderId", selectedFolderId.toString());
    }

    try {
      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData
      });
      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey({ moduleSlug: slug, folderId: selectedFolderId }) });
        toast({ title: "Documento subido con éxito" });
      } else {
        toast({ title: "Error al subir documento", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Error de red", variant: "destructive" });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (modLoading) return <div className="p-8">Cargando módulo...</div>;
  if (!moduleData) return <div className="p-8">Módulo no encontrado</div>;

  const currentFolderName = selectedFolderId ? folders?.find(f => f.id === selectedFolderId)?.name : "Raíz";

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/modulos">
            <Button variant="outline" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-xl">
              {moduleData.icon || <FolderIcon className="h-5 w-5 text-primary" />}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{moduleData.name}</h1>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 gap-6 overflow-hidden">
        {/* Sidebar Folders */}
        <div className="w-64 flex flex-col bg-card border rounded-lg overflow-hidden shrink-0">
          <div className="p-4 border-b flex items-center justify-between bg-muted/30">
            <h3 className="font-medium">Carpetas</h3>
            <Button variant="ghost" size="icon" onClick={() => { setFolderForm({ id: 0, name: "", parentId: null }); setIsFolderOpen(true); }}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            <button 
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${selectedFolderId === null ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              onClick={() => setSelectedFolderId(null)}
            >
              <FolderIcon className="h-4 w-4" />
              Raíz del Módulo
            </button>
            {folders?.map(folder => (
              <div key={folder.id} className="group relative flex items-center mt-1">
                <button 
                  className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left ${selectedFolderId === folder.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                  onClick={() => setSelectedFolderId(folder.id)}
                >
                  <FolderIcon className="h-4 w-4" />
                  {folder.name}
                </button>
                <div className="absolute right-2 opacity-0 group-hover:opacity-100 flex gap-1">
                  <button onClick={(e) => { e.stopPropagation(); setFolderForm({ id: folder.id, name: folder.name, parentId: folder.parentId || null }); setIsFolderOpen(true); }} className={`p-1 rounded ${selectedFolderId === folder.id ? 'text-primary-foreground/80 hover:text-white' : 'text-muted-foreground hover:text-foreground'}`}>
                    <Edit className="h-3 w-3" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder.id); }} className={`p-1 rounded ${selectedFolderId === folder.id ? 'text-primary-foreground/80 hover:text-white' : 'text-muted-foreground hover:text-destructive'}`}>
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Main Content Documents */}
        <div className="flex-1 flex flex-col border rounded-lg bg-card overflow-hidden">
          <div className="p-4 border-b flex items-center justify-between bg-muted/30">
            <h3 className="font-medium flex items-center gap-2">
              <FolderIcon className="h-4 w-4 text-muted-foreground" /> 
              {currentFolderName}
            </h3>
            <div>
              <input type="file" className="hidden" ref={fileInputRef} onChange={handleUpload} />
              <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
                {isUploading ? "Subiendo..." : <><Upload className="mr-2 h-4 w-4" /> Subir Archivo</>}
              </Button>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Tamaño</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {docsLoading ? (
                  <TableRow><TableCell colSpan={4} className="text-center">Cargando documentos...</TableCell></TableRow>
                ) : documents?.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-12 text-muted-foreground">Carpeta vacía.</TableCell></TableRow>
                ) : (
                  documents?.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="font-medium flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        {doc.originalFilename || doc.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">{formatBytes(doc.filesize || 0)}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">{formatDate(doc.uploadedAt)}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <a href={`/api/documents/${doc.id}/download`} target="_blank" rel="noreferrer" className="flex items-center cursor-pointer">
                                <Download className="mr-2 h-4 w-4" /> Descargar
                              </a>
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteDoc(doc.id)}>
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
          </div>
        </div>
      </div>

      <Dialog open={isFolderOpen} onOpenChange={setIsFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{folderForm.id ? "Editar Carpeta" : "Nueva Carpeta"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nombre de la carpeta</Label>
              <Input value={folderForm.name} onChange={e => setFolderForm({...folderForm, name: e.target.value})} autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFolderOpen(false)}>Cancelar</Button>
            <Button onClick={handleSaveFolder} disabled={!folderForm.name.trim()}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}