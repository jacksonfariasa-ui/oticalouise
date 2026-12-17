import { useRef, useState } from "react";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import type { Calibration, EyeGeometry, Point } from "@/lib/pupilometro";

type Props = {
  image?: string;
  width: number;
  height: number;
  geometry: EyeGeometry;
  calibration: Calibration;
  editable?: boolean;
  onChange?: (value: EyeGeometry) => void;
  guide?: boolean;
  aligned?: boolean;
  cover?: boolean;
};
const labels: Record<string, string> = {
  od: "Pupila OD",
  oe: "Pupila OE",
  nose: "Centro nasal",
  odInner: "Íris OD início",
  odOuter: "Íris OD fim",
  oeInner: "Íris OE início",
  oeOuter: "Íris OE fim",
  cardStart: "Cartão início",
  cardEnd: "Cartão fim",
};

export function PupilOverlay({
  width,
  height,
  geometry: g,
  calibration,
  editable,
  onChange,
  guide,
  aligned,
  cover,
}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<keyof EyeGeometry | null>(null);
  const keys = [
    "od",
    "oe",
    "nose",
    ...(calibration === "iris"
      ? ["odInner", "odOuter", "oeInner", "oeOuter"]
      : ["cardStart", "cardEnd"]),
  ] as (keyof EyeGeometry)[];
  const r = width * 0.008;
  function move(event: React.PointerEvent<SVGSVGElement>) {
    if (!drag || !onChange || !ref.current) return;
    const matrix = ref.current.getScreenCTM()?.inverse();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    const p = {
      x: Math.max(0, Math.min(width, point.x)),
      y: Math.max(0, Math.min(height, point.y)),
    };
    onChange(drag === "baseY" ? { ...g, baseY: p.y } : { ...g, [drag]: p });
  }
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={cover ? "xMidYMid slice" : "xMidYMid meet"}
      className="absolute inset-0 h-full w-full text-primary"
      aria-label="Marcações das pupilas e referências"
      onPointerMove={move}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      {guide && (
        <ellipse
          cx={width / 2}
          cy={height * 0.48}
          rx={width * 0.25}
          ry={height * 0.4}
          fill="none"
          className={aligned ? "stroke-success" : "stroke-warning"}
          strokeWidth={3}
          strokeDasharray="12 8"
        />
      )}
      <g fill="none" stroke="currentColor" strokeWidth={Math.max(2, width / 450)}>
        <line x1={g.od.x} y1={g.od.y} x2={g.oe.x} y2={g.oe.y} />
        <line
          x1={g.nose.x}
          y1={height * 0.2}
          x2={g.nose.x}
          y2={height * 0.7}
          strokeDasharray="6 4"
        />
        {[
          ["od", "odInner", "odOuter"],
          ["oe", "oeInner", "oeOuter"],
        ].map(([center, a, b]) => {
          const p = g[center as keyof EyeGeometry] as Point,
            p1 = g[a as keyof EyeGeometry] as Point,
            p2 = g[b as keyof EyeGeometry] as Point;
          return (
            <g key={center}>
              <circle cx={p.x} cy={p.y} r={Math.hypot(p1.x - p2.x, p1.y - p2.y) / 2} />
              <path
                d={`M ${p.x - r * 2} ${p.y} H ${p.x + r * 2} M ${p.x} ${p.y - r * 2} V ${p.y + r * 2}`}
              />
            </g>
          );
        })}
        {calibration === "card" && (
          <line x1={g.cardStart.x} y1={g.cardStart.y} x2={g.cardEnd.x} y2={g.cardEnd.y} />
        )}
        {g.baseY !== null && (
          <line x1={0} y1={g.baseY} x2={width} y2={g.baseY} className="stroke-success" />
        )}
      </g>
      {editable &&
        keys.map((key) => {
          const p = g[key] as Point;
          return (
            <circle
              key={key}
              cx={p.x}
              cy={p.y}
              r={r * 1.7}
              className="fill-primary stroke-primary-foreground cursor-move"
              strokeWidth={2}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag(key);
              }}
            >
              <title>{labels[key]}</title>
            </circle>
          );
        })}
      {editable && g.baseY !== null && (
        <circle
          cx={width / 2}
          cy={g.baseY}
          r={r * 2}
          className="fill-success cursor-move"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag("baseY");
          }}
        >
          <title>Base da armação</title>
        </circle>
      )}
    </svg>
  );
}

export function PupilEyeSurface(props: Props) {
  return (
    <TransformWrapper
      minScale={1}
      maxScale={6}
      wheel={{ step: 0.06 }}
      panning={{ excluded: ["circle"] }}
      doubleClick={{ disabled: true }}
    >
      {({ zoomIn, zoomOut, resetTransform }) => (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => zoomIn()}>
              Ampliar
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => zoomOut()}>
              Reduzir
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => resetTransform()}>
              Restaurar zoom
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border bg-muted">
            <TransformComponent wrapperStyle={{ width: "100%" }} contentStyle={{ width: "100%" }}>
              <div
                className="relative w-full touch-none"
                style={{ aspectRatio: `${props.width}/${props.height}` }}
              >
                <img
                  src={props.image}
                  alt="Foto frontal para medição pupilar"
                  className="h-full w-full"
                  draggable={false}
                />
                <PupilOverlay {...props} />
              </div>
            </TransformComponent>
          </div>
        </div>
      )}
    </TransformWrapper>
  );
}
