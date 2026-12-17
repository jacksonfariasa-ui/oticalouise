import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { Camera, Upload, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PupilEyeSurface, PupilOverlay } from "@/components/PupilEyeSurface";
import {
  alignment,
  defaultGeometry,
  geometryFromLandmarks,
  measure,
  type Calibration,
  type EyeGeometry,
  type PupilRecord,
} from "@/lib/pupilometro";

type Capture = { image: string; width: number; height: number; geometry: EyeGeometry };
type Props = {
  clients: { id: string; nome: string }[];
  onClose: () => void;
  onSave: (record: PupilRecord) => Promise<void>;
  saving: boolean;
};

export function PupilMeasurement({ clients, onClose, onSave, saving }: Props) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Calibration>("iris");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraPending, setCameraPending] = useState(false);
  const [tracking, setTracking] = useState<"loading" | "ready" | "manual">("loading");
  const [status, setStatus] = useState("Ative a câmera ou envie uma foto frontal.");
  const [capture, setCapture] = useState<Capture | null>(null);
  const [live, setLive] = useState<{ geometry: EyeGeometry; width: number; height: number } | null>(
    null,
  );
  const [countdown, setCountdown] = useState<number | null>(null);
  const [timer, setTimer] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [heightValue, setHeightValue] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const detector = useRef<FaceLandmarker | null>(null);
  const detectorPromise = useRef<Promise<FaceLandmarker> | null>(null);
  const alive = useRef(true);
  const liveRef = useRef(live);
  liveRef.current = live;
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const photoGeneration = useRef(0);
  const cameraGeneration = useRef(0);

  function stopCamera() {
    cameraGeneration.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setLive(null);
    setCameraOn(false);
    setCameraPending(false);
  }
  async function engine() {
    if (!detectorPromise.current)
      detectorPromise.current = import("@/lib/pupilometro-vision")
        .then((m) => m.createPupilDetector())
        .then((d) => {
          if (!alive.current) {
            d.close();
            throw new Error("Medição encerrada.");
          }
          detector.current = d;
          return d;
        })
        .catch((error) => {
          detectorPromise.current = null;
          throw error;
        });
    return detectorPromise.current;
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cameraGeneration.current++;
      photoGeneration.current++;
      stream.current?.getTracks().forEach((track) => track.stop());
      detector.current?.close();
      detector.current = null;
      if (countdownTimer.current) clearInterval(countdownTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!cameraOn || step !== 2 || tracking !== "ready") return;
    let cancelled = false,
      frame = 0,
      last = 0,
      lastVideoTime = -1;
    const tick = (time: number) => {
      if (cancelled) return;
      const v = video.current,
        d = detector.current;
      if (v && d && v.readyState >= 2 && time - last > 140 && v.currentTime !== lastVideoTime) {
        last = time;
        lastVideoTime = v.currentTime;
        try {
          const result = d.detect(v);
          const g = geometryFromLandmarks(
            result.faceLandmarks[0] ?? [],
            v.videoWidth,
            v.videoHeight,
          );
          setLive(g ? { geometry: g, width: v.videoWidth, height: v.videoHeight } : null);
          setStatus(
            g
              ? alignment(g, v.videoWidth, v.videoHeight)
                ? "Rosto alinhado. Pronto para capturar."
                : "Centralize o rosto e mantenha a cabeça nivelada."
              : "Nenhum rosto detectado. Olhe para a câmera com boa iluminação.",
          );
        } catch {
          setLive(null);
          setTracking("manual");
          setStatus("Câmera ativa, mas o rastreamento está indisponível. Capture a foto e ajuste todos os pontos manualmente.");
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [cameraOn, step, tracking]);

  async function startCamera(nextFacing = facing) {
    stopCamera();
    setTracking("loading");
    setStatus("Solicitando câmera…");
    const generation = cameraGeneration.current;
    setCameraPending(true);
    let pending: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("Este navegador não disponibiliza a câmera. Abra o site em HTTPS no Chrome ou Safari, ou envie uma foto frontal.");
        return;
      }
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: nextFacing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };
      try {
        pending = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== "OverconstrainedError") throw error;
        pending = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!alive.current || generation !== cameraGeneration.current) {
        pending.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = pending;
      if (!video.current) throw new Error("A tela de captura foi fechada.");
      video.current.srcObject = pending;
      await video.current.play();
      if (!alive.current || generation !== cameraGeneration.current) {
        pending.getTracks().forEach((t) => t.stop());
        return;
      }
      setCameraOn(true);
      setCameraPending(false);
      setStatus("Carregando rastreamento facial…");
      try {
        await engine();
        if (alive.current && generation === cameraGeneration.current) setTracking("ready");
      } catch {
        if (!alive.current || generation !== cameraGeneration.current) return;
        setTracking("manual");
        setStatus("Câmera ativa, mas o rastreamento está indisponível. Capture a foto e ajuste todos os pontos manualmente.");
      }
    } catch (error) {
      pending?.getTracks().forEach((t) => t.stop());
      if (!alive.current || generation !== cameraGeneration.current) return;
      stopCamera();
      setStatus(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Permissão de câmera negada. Autorize a câmera nas permissões deste site. Se estiver na prévia, abra o site em uma nova aba e tente novamente."
          : error instanceof DOMException && error.name === "SecurityError"
            ? "Câmera bloqueada pelo contexto de segurança. Abra o site em HTTPS em uma nova aba, fora da prévia, ou use Tirar foto / Enviar imagem."
          : error instanceof DOMException && error.name === "NotFoundError"
            ? "Nenhuma câmera encontrada. Conecte uma câmera ou envie uma foto frontal."
            : error instanceof DOMException && error.name === "NotReadableError"
              ? "A câmera está ocupada ou bloqueada pelo dispositivo. Feche outros aplicativos que usam a câmera e tente novamente."
              : "Não foi possível iniciar a câmera. Tente novamente ou envie uma foto frontal.",
      );
    } finally {
      if (alive.current && generation === cameraGeneration.current) setCameraPending(false);
    }
  }

  function freeze() {
    const v = video.current,
      current = liveRef.current;
    if (!v || !cameraOn || v.readyState < 2 || !v.videoWidth || !v.videoHeight) {
      setCountdown(null);
      setStatus("A câmera ainda não está pronta. Aguarde a imagem antes de capturar.");
      return;
    }
    const scale = 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
    const g = Object.fromEntries(
      Object.entries(current?.geometry ?? defaultGeometry(v.videoWidth, v.videoHeight)).map(([key, value]) => [
        key,
        value === null
          ? null
          : typeof value === "number"
            ? value * scale
            : { x: value.x * scale, y: value.y * scale },
      ]),
    ) as EyeGeometry;
    setCapture({
      image: canvas.toDataURL("image/jpeg", 0.85),
      width: canvas.width,
      height: canvas.height,
      geometry: g,
    });
    stopCamera();
    setCountdown(null);
    setConfirmed(false);
    if (!current || tracking !== "ready") setStatus("Os pontos iniciais são apenas guias. Posicione todos manualmente antes de confirmar as medidas.");
    setStep(3);
  }
  function takePhoto() {
    if (!timer) {
      freeze();
      return;
    }
    let remaining = 3;
    setCountdown(remaining);
    countdownTimer.current = setInterval(() => {
      remaining--;
      if (remaining === 0) {
        if (countdownTimer.current) clearInterval(countdownTimer.current);
        countdownTimer.current = null;
        freeze();
      } else setCountdown(remaining);
    }, 1000);
  }

  async function upload(selected: File | undefined) {
    if (!selected) return;
    if (
      !selected.type.startsWith("image/") ||
      selected.size > 10 * 1024 * 1024
    ) {
      setStatus("Envie uma imagem de até 10 MB.");
      return;
    }
    stopCamera();
    setPhotoBusy(true);
    setStatus("Lendo foto no dispositivo…");
    const generation = ++photoGeneration.current;
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(selected);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let g: EyeGeometry | null = null;
      try {
        const d = await engine();
        g = geometryFromLandmarks(
          d.detect(canvas).faceLandmarks[0] ?? [],
          canvas.width,
          canvas.height,
        );
      } catch {
        /* Manual review is available even when the model cannot load. */
      }
      if (!alive.current || generation !== photoGeneration.current) return;
      setCapture({
        image: canvas.toDataURL("image/jpeg", 0.85),
        width: canvas.width,
        height: canvas.height,
        geometry: g ?? defaultGeometry(canvas.width, canvas.height),
      });
      setStatus(
        g
          ? "Pontos detectados. Confira as marcações antes de salvar."
          : "Não foi possível detectar as íris. Os pontos iniciais são apenas guias: posicione todos manualmente.",
      );
      setConfirmed(false);
      setStep(3);
    } catch {
      if (alive.current) setStatus("Não foi possível abrir a foto. Escolha outro arquivo.");
    } finally {
      bitmap?.close();
      if (alive.current && generation === photoGeneration.current) setPhotoBusy(false);
    }
  }
  const geometry = capture?.geometry ?? live?.geometry;
  const values = geometry ? measure(geometry, mode) : null;
  const aligned = live ? alignment(live.geometry, live.width, live.height) : false;
  const manualHeight = heightValue === "" ? (values?.altura ?? null) : Number(heightValue);
  const validHeight =
    manualHeight === null ||
    (Number.isFinite(manualHeight) && manualHeight >= 0 && manualHeight <= 100);
  const canSave =
    !!values &&
    values.dp >= 20 &&
    values.dp <= 100 &&
    Math.abs(values.roll) <= 5 &&
    validHeight &&
    confirmed;
  const update = (g: EyeGeometry) => {
    if (capture) setCapture({ ...capture, geometry: g });
    setConfirmed(false);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        className="max-h-[96dvh] w-[calc(100%-1rem)] max-w-5xl overflow-y-auto p-4 sm:p-6"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle>Medição — Pupilômetro Virtual</DialogTitle>
        <DialogDescription>
          Etapa {step} de 3 ·{" "}
          {step === 1
            ? "Identificação do cliente"
            : step === 2
              ? "Captura da imagem"
              : "Revisão e salvamento"}
        </DialogDescription>
        <div className="flex gap-2" aria-label="Etapas da medição">
          {["Cliente", "Captura", "Revisão"].map((text, i) => (
            <div
              key={text}
              className={`flex-1 rounded-md px-2 py-2 text-center text-xs ${step === i + 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
            >
              {i + 1}. {text}
            </div>
          ))}
        </div>
        <p className="rounded-lg bg-warning/10 p-3 text-xs text-foreground">
          Medidas estimadas, não substituem um pupilômetro validado. A íris de 11,7 mm é uma
          referência média, não uma medida individual. Confira profissionalmente antes de fabricar
          lentes.
        </p>
        {step === 1 ? (
          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Cliente
              <Input
                aria-label="Nome do cliente"
                list="pupil-clients"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Digite ou selecione o cliente"
              />
            </label>
            <datalist id="pupil-clients">
              {clients.map((c) => (
                <option key={c.id} value={c.nome} />
              ))}
            </datalist>
            <p className="text-sm text-muted-foreground">
              Peça autorização ao cliente para capturar e guardar a foto no cadastro da ótica.
            </p>
            <Button disabled={!name.trim()} onClick={() => setStep(2)}>
              Continuar para captura
            </Button>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
              <label className="text-sm">
                Modo de calibração{" "}
                <select
                  aria-label="Modo de calibração"
                  className="rounded-md border bg-background p-2"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value === "card" ? "card" : "iris");
                    setConfirmed(false);
                  }}
                >
                  <option value="iris">Íris 11,7 mm</option>
                  <option value="card">Cartão de referência 85,6 mm</option>
                </select>
              </label>
              <span className="min-w-0 break-words text-sm font-medium">{name}</span>
            </div>
            {mode === "card" && (
              <p className="text-xs text-muted-foreground">
                Use um cartão sem dados pessoais, na mesma distância dos olhos e paralelo à câmera.
                Na revisão, marque as duas extremidades da largura de 85,6 mm.
              </p>
            )}
            {step === 2 ? (
              <div className="flex flex-col gap-4">
                <div
                  data-testid="camera-preview"
                  className="relative mx-auto aspect-[4/3] w-full max-w-[640px] overflow-hidden rounded-2xl bg-black/90"
                >
                  <video
                    ref={video}
                    autoPlay
                    muted
                    playsInline
                    aria-label="Câmera para medição"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {cameraOn && live && (
                    <PupilOverlay
                      width={live.width}
                      height={live.height}
                      geometry={live.geometry}
                      calibration={mode}
                      cover
                    />
                  )}
                  {cameraOn && (
                    <div className="pointer-events-none absolute inset-[10%_25%] rounded-[50%] border-2 border-dashed border-warning" />
                  )}
                  {!cameraOn && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-white">
                      <Camera className="h-12 w-12" aria-hidden="true" />
                      <p className="text-sm">{cameraPending ? "Solicitando acesso à câmera…" : "Câmera ainda não ativada"}</p>
                      <Button disabled={cameraPending || photoBusy} onClick={() => void startCamera()}>
                        Ativar Câmera
                      </Button>
                    </div>
                  )}
                  <Button
                    className="absolute right-3 top-3 z-20"
                    disabled={cameraPending || !cameraOn || countdown !== null || photoBusy}
                    variant="secondary"
                    onClick={() => {
                      const next = facing === "user" ? "environment" : "user";
                      setFacing(next);
                      void startCamera(next);
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Alternar câmera
                  </Button>
                  {countdown !== null && (
                    <div className="absolute inset-0 z-30 grid place-items-center bg-background/60 text-6xl font-bold" role="status">
                      {countdown}
                    </div>
                  )}
                </div>
                <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
                  <p role="status" className={`text-sm ${aligned ? "text-success" : "text-muted-foreground"}`}>
                    {status}
                  </p>
                  <Button
                    className="min-h-12 w-full"
                    disabled={!cameraOn || countdown !== null || photoBusy}
                    onClick={takePhoto}
                  >
                    Capturar Medida
                  </Button>
                  <Button variant="outline" disabled={photoBusy || countdown !== null} onClick={() => file.current?.click()}>
                    <Upload className="h-4 w-4" />
                    Tirar foto / Enviar imagem
                  </Button>
                  <input
                    ref={file}
                    type="file"
                    accept="image/*"
                    capture="user"
                    aria-label="Foto frontal"
                    className="sr-only"
                    onChange={(e) => {
                      void upload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} disabled={countdown !== null} />
                    Contagem regressiva de 3 segundos
                  </label>
                  <Button variant="ghost" disabled={countdown !== null || photoBusy} onClick={() => { stopCamera(); setStep(1); }}>
                    Voltar à identificação
                  </Button>
                </div>
              </div>
            ) : (
              capture && (
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="min-w-0 space-y-3">
                    <PupilEyeSurface {...capture} calibration={mode} editable onChange={update} />
                    <p role="status" className="text-xs text-muted-foreground">
                      {status}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Arraste os pontos para ajustar. Use pinça ou rolagem para ampliar; arraste a
                      foto para mover. OD e OE são os lados do cliente, não da tela.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold">
                        Ajuste fino (pixels da foto)
                      </legend>
                      {(
                        [
                          "od",
                          "oe",
                          "nose",
                          ...(mode === "iris"
                            ? ["odInner", "odOuter", "oeInner", "oeOuter"]
                            : ["cardStart", "cardEnd"]),
                        ] as (keyof EyeGeometry)[]
                      ).map((key) => {
                        const p = capture.geometry[key];
                        if (!p || typeof p === "number") return null;
                        const label = (
                          {
                            od: "Pupila OD",
                            oe: "Pupila OE",
                            nose: "Centro nasal",
                            odInner: "Íris OD início",
                            odOuter: "Íris OD fim",
                            oeInner: "Íris OE início",
                            oeOuter: "Íris OE fim",
                            cardStart: "Cartão início",
                            cardEnd: "Cartão fim",
                          } as Record<string, string>
                        )[key];
                        return (
                          <div
                            key={key}
                            className="grid grid-cols-[1fr_64px_64px] items-center gap-1 text-xs"
                          >
                            <span>{label}</span>
                            {(["x", "y"] as const).map((axis) => (
                              <Input
                                key={axis}
                                aria-label={`${label} ${axis.toUpperCase()}`}
                                type="number"
                                step="1"
                                min="0"
                                max={axis === "x" ? capture.width : capture.height}
                                value={Math.round(p[axis])}
                                onChange={(e) => {
                                  const limit = axis === "x" ? capture.width : capture.height;
                                  update({
                                    ...capture.geometry,
                                    [key]: {
                                      ...p,
                                      [axis]: Math.max(0, Math.min(limit, Number(e.target.value))),
                                    },
                                  });
                                }}
                              />
                            ))}
                          </div>
                        );
                      })}
                    </fieldset>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={capture.geometry.baseY !== null}
                        onChange={(e) => {
                          setHeightValue("");
                          update({
                            ...capture.geometry,
                            baseY: e.target.checked
                              ? Math.min(
                                  capture.height,
                                  (capture.geometry.od.y + capture.geometry.oe.y) / 2 +
                                    capture.height * 0.1,
                                )
                              : null,
                          });
                        }}
                      />
                      Marcar base da armação
                    </label>
                    <label className="block text-sm">
                      Altura (mm), opcional
                      <Input
                        aria-label="Altura (mm)"
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={heightValue}
                        placeholder={values?.altura?.toString() ?? "Não informada"}
                        onChange={(e) => {
                          setHeightValue(e.target.value);
                          setConfirmed(false);
                        }}
                      />
                    </label>
                    <label className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                      />
                      Conferi as pupilas, a referência de calibração e o alinhamento da foto.
                    </label>
                    {!values ||
                    (values && (values.dp < 20 || values.dp > 100 || Math.abs(values.roll) > 5)) ? (
                      <p className="text-xs text-destructive">
                        Revise os pontos e a escala. Use uma foto com cabeça nivelada (até 5°).
                      </p>
                    ) : null}
                    <Button
                      className="w-full"
                      disabled={!canSave || saving}
                      onClick={() => {
                        if (!values || !canSave) return;
                        void onSave({
                          _id: crypto.randomUUID(),
                          cliente: name.trim(),
                          data: new Date().toISOString().slice(0, 10),
                          dp: values.dp,
                          dnpOd: values.dnpOd,
                          dnpOe: values.dnpOe,
                          altura: manualHeight ?? "",
                          ...capture,
                          calibration: mode,
                        });
                      }}
                    >
                      {saving ? "Salvando…" : "Salvar Registro"}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={saving}
                      onClick={() => {
                        setCapture(null);
                        setLive(null);
                        setStep(2);
                        setHeightValue("");
                        setStatus("Ative a câmera ou envie uma foto frontal.");
                      }}
                    >
                      Refazer captura
                    </Button>
                  </div>
                </div>
              )
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["DP estimada", values?.dp],
                ["DNP OD", values?.dnpOd],
                ["DNP OE", values?.dnpOe],
                ["Inclinação", values?.roll],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg border bg-card p-3">
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className="text-lg font-bold">
                    {value ?? "—"}{" "}
                    {value !== undefined ? (label === "Inclinação" ? "°" : "mm") : ""}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
