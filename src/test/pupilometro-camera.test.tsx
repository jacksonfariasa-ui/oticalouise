import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PupilMeasurement } from "@/components/PupilMeasurement";

const mocks = vi.hoisted(() => ({ getUserMedia: vi.fn(), stop: vi.fn(), detector: vi.fn() }));
vi.mock("@/lib/pupilometro-vision", () => ({ createPupilDetector: mocks.detector }));
vi.mock("@/components/PupilEyeSurface", () => ({ PupilOverlay: () => null, PupilEyeSurface: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: mocks.getUserMedia } });
  mocks.getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: mocks.stop }] });
  mocks.detector.mockRejectedValue(new Error("Model download failed"));
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function openCapture() {
  render(<PupilMeasurement clients={[]} saving={false} onSave={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Nome do cliente" }), { target: { value: "Teste" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar para captura" }));
  fireEvent.click(screen.getByRole("button", { name: "Ativar câmera" }));
}

describe("Abertura da câmera", () => {
  it("mantém a câmera ligada e permite revisão manual quando o modelo falha", async () => {
    openCapture();
    await screen.findByText(/Câmera ativa, mas o rastreamento está indisponível/);
    expect(mocks.stop).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Capturar Medida" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Alternar câmera" })).toBeEnabled();
    cleanup();
    expect(mocks.stop).toHaveBeenCalledTimes(1);
  });
  it("informa a permissão negada sem permitir captura", async () => {
    mocks.getUserMedia.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    openCapture();
    await screen.findByText(/Permissão de câmera negada/);
    expect(screen.getByRole("button", { name: "Capturar Medida" })).toBeDisabled();
  });
  it("tenta restrições básicas se o dispositivo rejeitar a resolução solicitada", async () => {
    mocks.getUserMedia.mockRejectedValueOnce(new DOMException("Constraints", "OverconstrainedError"));
    openCapture();
    await waitFor(() => expect(mocks.getUserMedia).toHaveBeenCalledTimes(2));
    expect(mocks.getUserMedia).toHaveBeenLastCalledWith({ video: true, audio: false });
    await screen.findByText(/Câmera ativa, mas o rastreamento está indisponível/);
  });
});