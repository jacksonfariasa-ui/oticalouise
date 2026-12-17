export type Point = { x: number; y: number };
export type Calibration = "iris" | "card";
export type EyeGeometry = {
  od: Point;
  oe: Point;
  nose: Point;
  odInner: Point;
  odOuter: Point;
  oeInner: Point;
  oeOuter: Point;
  cardStart: Point;
  cardEnd: Point;
  baseY: number | null;
};
export type PupilRecord = {
  _id: string | number;
  cliente: string;
  data: string;
  dp: number;
  dnpOd?: number;
  dnpOe?: number;
  altura: number | string;
  image?: string;
  width?: number;
  height?: number;
  geometry?: EyeGeometry;
  calibration?: Calibration;
};
export const PUPIL_KEY = "modulo:Pupilômetro Virtual";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const rounded = (n: number) => Math.round(n * 10) / 10;

export function measure(g: EyeGeometry, mode: Calibration) {
  const eyeDistance = distance(g.od, g.oe);
  const irisDiameter = (distance(g.odInner, g.odOuter) + distance(g.oeInner, g.oeOuter)) / 2;
  const reference = mode === "card" ? distance(g.cardStart, g.cardEnd) : irisDiameter;
  if (!Number.isFinite(reference) || reference < 2 || eyeDistance < 2) return null;
  const pxPerMm = reference / (mode === "card" ? 85.6 : 11.7);
  const ux = (g.oe.x - g.od.x) / eyeDistance;
  const uy = (g.oe.y - g.od.y) / eyeDistance;
  const odPixels = (g.nose.x - g.od.x) * ux + (g.nose.y - g.od.y) * uy;
  if (odPixels <= 0 || odPixels >= eyeDistance) return null;
  const angle = (Math.atan2(g.oe.y - g.od.y, g.oe.x - g.od.x) * 180) / Math.PI;
  const roll = angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle;
  const avgY = (g.od.y + g.oe.y) / 2;
  return {
    dp: rounded(eyeDistance / pxPerMm),
    dnpOd: rounded(odPixels / pxPerMm),
    dnpOe: rounded((eyeDistance - odPixels) / pxPerMm),
    altura: g.baseY === null ? null : rounded(Math.max(0, g.baseY - avgY) / pxPerMm),
    roll: rounded(roll),
    pxPerMm,
  };
}

export function defaultGeometry(width: number, height: number): EyeGeometry {
  return {
    od: { x: width * 0.38, y: height * 0.42 },
    oe: { x: width * 0.62, y: height * 0.42 },
    nose: { x: width * 0.5, y: height * 0.45 },
    odInner: { x: width * 0.3575, y: height * 0.42 },
    odOuter: { x: width * 0.4025, y: height * 0.42 },
    oeInner: { x: width * 0.5975, y: height * 0.42 },
    oeOuter: { x: width * 0.6425, y: height * 0.42 },
    cardStart: { x: width * 0.2, y: height * 0.8 },
    cardEnd: { x: width * 0.8, y: height * 0.8 },
    baseY: null,
  };
}

export function geometryFromLandmarks(
  landmarks: Point[],
  width: number,
  height: number,
): EyeGeometry | null {
  const indexes = [468, 473, 168, 469, 471, 474, 476];
  if (indexes.some((i) => !landmarks[i])) return null;
  const point = (i: number): Point => ({
    x: (landmarks[i]?.x ?? 0) * width,
    y: (landmarks[i]?.y ?? 0) * height,
  });
  return {
    ...defaultGeometry(width, height),
    od: point(468),
    oe: point(473),
    nose: point(168),
    odInner: point(469),
    odOuter: point(471),
    oeInner: point(474),
    oeOuter: point(476),
  };
}

export function alignment(g: EyeGeometry, width: number, height: number) {
  const result = measure(g, "iris");
  const x = (g.od.x + g.oe.x) / 2 / width;
  const y = (g.od.y + g.oe.y) / 2 / height;
  const span = distance(g.od, g.oe) / width;
  const a = distance(g.odInner, g.odOuter),
    b = distance(g.oeInner, g.oeOuter);
  return (
    !!result &&
    Math.abs(result.roll) <= 5 &&
    x > 0.4 &&
    x < 0.6 &&
    y > 0.3 &&
    y < 0.6 &&
    span > 0.15 &&
    span < 0.45 &&
    Math.min(a, b) / Math.max(a, b) > 0.75
  );
}
