import { lazy, Suspense, useMemo, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Search, Trash2, ScanEye, Image } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { TablePager } from "@/components/TablePager";
import { useTablePage } from "@/hooks/use-table-page";
import { savedListKey, savedListOptions, saveList } from "@/lib/saved-data";
import { clientOptions } from "@/lib/client-data";
import { PUPIL_KEY, type PupilRecord } from "@/lib/pupilometro";
const PupilMeasurement = lazy(() =>
  import("@/components/PupilMeasurement").then((m) => ({ default: m.PupilMeasurement })),
);
const PupilEyeSurface = lazy(() =>
  import("@/components/PupilEyeSurface").then((m) => ({ default: m.PupilEyeSurface })),
);
const route = getRouteApi("/_authenticated/modulo/$slug");
const date = (value: string) => value.split("-").reverse().join("/");
const mm = (value: number | string | undefined) =>
  value === undefined || value === ""
    ? "—"
    : Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export function Pupilometro() {
  const qc = useQueryClient();
  const { data: rows } = useSuspenseQuery(savedListOptions<PupilRecord>(PUPIL_KEY, []));
  const { data: clients } = useSuspenseQuery(clientOptions);
  const { q = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PupilRecord | null>(null);
  const filtered = useMemo(
    () =>
      rows.filter((r) =>
        `${r.cliente} ${r.data} ${date(r.data)}`
          .toLocaleLowerCase("pt-BR")
          .includes(q.toLocaleLowerCase("pt-BR")),
      ),
    [rows, q],
  );
  const pagination = useTablePage(filtered, q);
  const mutation = useMutation({
    mutationFn: async (action: { record: PupilRecord } | { remove: string | number }) => {
      const before = qc.getQueryData<PupilRecord[]>(savedListKey(PUPIL_KEY)) ?? rows;
      const after =
        "record" in action
          ? [action.record, ...before]
          : before.filter((r) => r._id !== action.remove);
      await saveList(PUPIL_KEY, after);
      return after;
    },
    onSuccess: (after, action) => {
      qc.setQueryData(savedListKey(PUPIL_KEY), after);
      if ("record" in action) setOpen(false);
      toast.success("record" in action ? "Registro salvo." : "Registro excluído.");
    },
    onError: () =>
      toast.error(
        "Não foi possível salvar a alteração. Seus dados permanecem na tela; tente novamente.",
      ),
  });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Pupilômetro Virtual</h1>
          <p className="text-sm text-muted-foreground">Medições de distância pupilar</p>
        </div>
        <Button onClick={() => setOpen(true)} disabled={mutation.isPending}>
          <Plus className="h-4 w-4" />
          <span>Novo registro</span>
        </Button>
      </div>
      <Card className="max-w-xs p-4">
        <div className="text-sm text-muted-foreground">Registros</div>
        <div className="text-2xl font-bold">{rows.length}</div>
      </Card>
      <Card className="p-4">
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            aria-label="Buscar por cliente ou data"
            placeholder="Buscar por cliente ou data"
            value={q}
            onChange={(e) =>
              void navigate({ search: e.target.value ? { q: e.target.value } : {}, replace: true })
            }
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-3 pr-3">Cliente</th>
                <th className="pr-3">Data</th>
                <th className="pr-3">DP (mm)</th>
                <th className="pr-3">DNP OD / OE (mm)</th>
                <th className="pr-3">Altura (mm)</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {pagination.visible.map((r) => (
                <tr key={r._id} className="border-b last:border-0">
                  <td className="py-3 pr-3 font-medium">{r.cliente}</td>
                  <td className="whitespace-nowrap pr-3">{date(r.data)}</td>
                  <td className="pr-3">{mm(r.dp)}</td>
                  <td className="pr-3">
                    {mm(r.dnpOd)} / {mm(r.dnpOe)}
                  </td>
                  <td className="pr-3">{mm(r.altura)}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Visualizar foto com marcações de ${r.cliente}`}
                        disabled={!r.image}
                        onClick={() => setView(r)}
                      >
                        <Image className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir registro de ${r.cliente}`}
                        disabled={mutation.isPending}
                        onClick={() => {
                          if (window.confirm(`Excluir o registro de ${r.cliente}?`))
                            mutation.mutate({ remove: r._id });
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    <ScanEye className="mx-auto mb-2 h-7 w-7 opacity-40" />
                    Nenhum registro encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager {...pagination} />
      </Card>
      <p className="text-xs text-muted-foreground">
        Estimativas para apoio ao atendimento. Confirme as medidas com um método profissional antes
        de produzir lentes.
      </p>
      {open && (
        <Suspense fallback={<p role="status">Carregando medição…</p>}>
          <PupilMeasurement
            clients={clients}
            saving={mutation.isPending}
            onClose={() => setOpen(false)}
            onSave={async (record) => {
              await mutation.mutateAsync({ record }).catch(() => {});
            }}
          />
        </Suspense>
      )}
      <Dialog
        open={!!view}
        onOpenChange={(value) => {
          if (!value) setView(null);
        }}
      >
        <DialogContent className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto">
          <DialogTitle>Foto com marcações — {view?.cliente}</DialogTitle>
          <DialogDescription>
            {view
              ? `${date(view.data)} · DP ${mm(view.dp)} mm · DNP OD ${mm(view.dnpOd)} / OE ${mm(view.dnpOe)} mm · Altura ${mm(view.altura)} mm`
              : ""}
          </DialogDescription>
          {view?.image && view.geometry && view.width && view.height ? (
            <Suspense fallback={<p>Carregando foto…</p>}>
              <PupilEyeSurface
                image={view.image}
                geometry={view.geometry}
                width={view.width}
                height={view.height}
                calibration={view.calibration ?? "iris"}
              />
            </Suspense>
          ) : view?.image ? (
            <img src={view.image} alt={`Foto de ${view.cliente}`} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
