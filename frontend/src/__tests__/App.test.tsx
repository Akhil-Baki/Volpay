import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Mail } from "lucide-react";
import { SubscriptionTierGrid } from "@/components/pricing/SubscriptionTierGrid";
import { MorphingOnboardingWizard } from "@/components/onboarding/MorphingOnboardingWizard";
import { Input, PasswordInput, SearchInput } from "@/components/ui/FormPrimitives";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import type { Plan } from "@/types";

const MOCK_PLANS: Plan[] = [
  {
    code: "starter",
    name: "Starter",
    tagline: "Free forever",
    is_popular: false,
    cta: "Get Started Free",
    max_active_projects: 2,
    max_members: 1,
    max_clients: 3,
    features: ["2 active projects", "Claude MCP integration"],
    prices: [
      { currency: "INR", interval: "monthly", amount_minor: 0, display_amount: "₹0" },
      { currency: "INR", interval: "annual", amount_minor: 0, display_amount: "₹0" },
      { currency: "USD", interval: "monthly", amount_minor: 0, display_amount: "$0" },
      { currency: "USD", interval: "annual", amount_minor: 0, display_amount: "$0" },
    ],
  },
  {
    code: "solo",
    name: "Solo",
    tagline: "For freelancers",
    is_popular: true,
    cta: "Get Solo",
    max_active_projects: 10,
    max_members: 3,
    max_clients: null,
    features: ["10 active projects", "Full Claude MCP integration"],
    prices: [
      { currency: "INR", interval: "monthly", amount_minor: 14900, display_amount: "₹149" },
      { currency: "INR", interval: "annual", amount_minor: 149900, display_amount: "₹1,499", annual_savings_percent: 16 },
      { currency: "USD", interval: "monthly", amount_minor: 599, display_amount: "$5.99" },
      { currency: "USD", interval: "annual", amount_minor: 5999, display_amount: "$59.99", annual_savings_percent: 16 },
    ],
  },
  {
    code: "studio",
    name: "Studio",
    tagline: "For agencies",
    is_popular: false,
    cta: "Get Studio",
    max_active_projects: 50,
    max_members: 5,
    max_clients: null,
    features: ["50 active projects", "Team collaboration"],
    prices: [
      { currency: "INR", interval: "monthly", amount_minor: 39900, display_amount: "₹399" },
      { currency: "INR", interval: "annual", amount_minor: 399900, display_amount: "₹3,999", annual_savings_percent: 16 },
      { currency: "USD", interval: "monthly", amount_minor: 1499, display_amount: "$14.99" },
      { currency: "USD", interval: "annual", amount_minor: 14999, display_amount: "$149.99", annual_savings_percent: 16 },
    ],
  },
];

describe("FormPrimitives", () => {
  it("applies pl-10 when leftIcon is present on Input and SearchInput to prevent icon overlap", () => {
    render(
      <div>
        <Input leftIcon={<Mail className="h-4 w-4" />} placeholder="Email input" />
        <SearchInput placeholder="Search tasks..." value="abc" onChange={() => {}} onClear={() => {}} />
        <PasswordInput placeholder="Secret password" />
      </div>
    );

    const emailInput = screen.getByPlaceholderText("Email input");
    const searchInput = screen.getByPlaceholderText("Search tasks...");
    const passInput = screen.getByPlaceholderText("Secret password");

    expect(emailInput.className).toContain("pl-10");
    expect(emailInput.className).toContain("h-11");
    expect(searchInput.className).toContain("pl-10");
    expect(searchInput.className).toContain("pr-10");
    expect(passInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByLabelText("Show password"));
    expect(passInput).toHaveAttribute("type", "text");
  });
});

describe("SubscriptionTierGrid", () => {
  it("renders INR monthly prices by default and switches to Annual and USD cleanly", () => {
    const onSelect = vi.fn();
    render(<SubscriptionTierGrid plans={MOCK_PLANS} onSelectPlan={onSelect} />);

    expect(screen.getByText("MOST POPULAR")).toBeInTheDocument();
    expect(screen.getByText("₹149")).toBeInTheDocument();
    expect(screen.getByText("₹399")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Annual"));
    expect(screen.getByText("₹1,499")).toBeInTheDocument();
    expect(screen.getByText("₹3,999")).toBeInTheDocument();

    fireEvent.click(screen.getByText("International (USD $)"));
    expect(screen.getByText("$59.99")).toBeInTheDocument();
    expect(screen.getByText("$149.99")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Monthly"));
    expect(screen.getByText("$5.99")).toBeInTheDocument();
    expect(screen.getByText("$14.99")).toBeInTheDocument();
  });
});

describe("MorphingOnboardingWizard", () => {
  it("renders Step 1 of 4, displays Sign in link, and validates account form before advancing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ detail: "Unauthorized" }),
      })
    );

    render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <MorphingOnboardingWizard />
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("Create your account")).toBeInTheDocument();
    expect(screen.getByText("Sign in")).toHaveAttribute("href", "/login");
    fireEvent.click(screen.getByText("Continue"));
    expect(await screen.findByText(/Please enter your full name/i)).toBeInTheDocument();
  });
});
