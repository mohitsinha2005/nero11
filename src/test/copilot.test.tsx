import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Copilot } from "@/components/neuro/Copilot";

describe("Voice Copilot", () => {
  const speakMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ configured: false }), { status: 200 })),
    );
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        text: string;
        lang = "";
        rate = 1;
        voice: unknown = null;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(t: string) {
          this.text = t;
        }
      },
    );
    vi.stubGlobal("speechSynthesis", {
      cancel: vi.fn(),
      getVoices: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      speak: speakMock,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    speakMock.mockReset();
  });

  it("works in local adaptive fallback mode when Groq is unconfigured and redacts PII", async () => {
    render(<Copilot />);
    fireEvent.click(screen.getByRole("button", { name: /Open NeuroRoute Copilot/i }));

    await waitFor(() =>
      expect(screen.getByText(/Local Adaptive \+ Free Live APIs/i)).toBeInTheDocument(),
    );

    const input = screen.getByLabelText("Message");
    fireEvent.change(input, {
      target: { value: "What is the capital of France? my ssn 123-45-6789" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(screen.getByText(/The capital of France is Paris/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/\[SSN\]/)).toBeInTheDocument();
    expect(screen.queryByText(/123-45-6789/)).not.toBeInTheDocument();
    expect(speakMock).toHaveBeenCalled();
  });

  it("blocks script injection payloads inside Copilot", async () => {
    render(<Copilot />);
    fireEvent.click(screen.getByRole("button", { name: /Open NeuroRoute Copilot/i }));

    const input = screen.getByLabelText("Message");
    fireEvent.change(input, { target: { value: "<script>alert(1)</script>" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByText(/request blocked/i)).toBeInTheDocument());
  });

  it("toggles with Ctrl+K", async () => {
    render(<Copilot />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: /NeuroRoute Copilot/i })).toBeInTheDocument(),
    );
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
