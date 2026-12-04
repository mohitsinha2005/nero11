import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/live-apis", async (orig) => ({
  ...(await orig<typeof import("@/lib/live-apis")>()),
  liveAnswer: vi.fn(async () => {
    throw new Error("offline");
  }),
}));
import { Copilot } from "@/components/neuro/Copilot";

async function ask(text: string) {
  render(<Copilot />);
  fireEvent.click(screen.getByRole("button", { name: /Open NeuroRoute Copilot/i }));
  await waitFor(() =>
    expect(screen.getByText(/Local mode: there is no language model/i)).toBeInTheDocument(),
  );
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}

describe("Copilot local mode is honest", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ configured: false }), { status: 200 })),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("does not present a placeholder as an answer", async () => {
    await ask("Who won the 2018 football world cup?");
    await waitFor(() =>
      expect(screen.getByText(/can't answer that reliably/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/answered by the selected model/i)).not.toBeInTheDocument();
  });

  it("refuses to guess live data when the live API is unreachable", async () => {
    await ask("What is the weather in New Delhi?");
    await waitFor(() => expect(screen.getByText(/won't guess/i)).toBeInTheDocument());
    expect(screen.queryByText(/shown below/i)).not.toBeInTheDocument();
  });
});
