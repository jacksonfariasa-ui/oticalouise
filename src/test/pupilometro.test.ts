import { describe, expect, it } from "vitest";
import { alignment, defaultGeometry, geometryFromLandmarks, measure } from "@/lib/pupilometro";

describe("Pupilômetro Virtual", () => {
  const g = {
    ...defaultGeometry(1000, 800),
    od: { x: 350, y: 320 },
    oe: { x: 650, y: 320 },
    nose: { x: 495, y: 340 },
    odInner: { x: 321, y: 320 },
    odOuter: { x: 379.5, y: 320 },
    oeInner: { x: 621, y: 320 },
    oeOuter: { x: 679.5, y: 320 },
  };
  it("usa diâmetro médio de 11,7 mm e calcula DNP de cada lado", () => {
    expect(measure(g, "iris")).toMatchObject({
      dp: 60,
      dnpOd: 29,
      dnpOe: 31,
      pxPerMm: 5,
      altura: null,
    });
  });
  it("usa a largura do cartão de 85,6 mm sem reutilizar a escala da íris", () => {
    expect(
      measure({ ...g, cardStart: { x: 100, y: 600 }, cardEnd: { x: 528, y: 600 } }, "card"),
    ).toMatchObject({ dp: 60, dnpOd: 29, dnpOe: 31 });
  });
  it("calcula altura opcional da pupila até a base da armação", () => {
    expect(measure({ ...g, baseY: 420 }, "iris")?.altura).toBe(20);
  });
  it("rejeita referência sem largura e centro nasal fora das pupilas", () => {
    expect(measure({ ...g, cardEnd: g.cardStart }, "card")).toBeNull();
    expect(measure({ ...g, nose: { x: 900, y: 320 } }, "iris")).toBeNull();
  });
  it("só sinaliza alinhamento com rosto centralizado, nivelado e em boa distância", () => {
    expect(alignment(g, 1000, 800)).toBe(true);
    expect(alignment({ ...g, oe: { x: 650, y: 420 } }, 1000, 800)).toBe(false);
    expect(alignment(g, 3000, 800)).toBe(false);
  });
  it("não inventa pupilas quando landmarks estão ausentes", () => {
    expect(geometryFromLandmarks([], 1000, 800)).toBeNull();
  });
  it("usa landmarks 468/473 e mantém os lados anatômicos OD/OE", () => {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.4 }));
    points[468] = { x: 0.7, y: 0.4 };
    points[473] = { x: 0.3, y: 0.4 };
    const geometry = geometryFromLandmarks(points, 1000, 800);
    expect(geometry?.od.x).toBe(700);
    expect(geometry?.oe.x).toBe(300);
  });
});
