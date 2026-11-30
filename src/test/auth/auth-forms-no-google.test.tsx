import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/app/login/login-form";
import { RegisterForm } from "@/app/register/register-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/actions/auth-actions", () => ({
  loginAction: vi.fn(),
}));

vi.mock("@/app/actions/smart-onboarding-actions", () => ({
  completeGoogleTeacherRegistrationAction: vi.fn(),
  registerTeacherAction: vi.fn(),
  searchSchoolsAction: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));

vi.mock("@/app/actions/guardian-actions", () => ({
  registerGuardianAction: vi.fn(),
  getAvailableSchoolsAction: vi.fn().mockResolvedValue([]),
}));

describe("Halaman Masuk dan Daftar tanpa tombol Google", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tidak menampilkan tombol Masuk dengan Google pada LoginForm", () => {
    render(<LoginForm />);

    expect(screen.getByRole("button", { name: "Masuk" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /masuk dengan google/i })).not.toBeInTheDocument();
  });

  it("tidak menampilkan tombol Daftar Cepat dengan Google pada RegisterForm", () => {
    render(<RegisterForm googleOAuthEnabled={false} />);

    expect(screen.getByRole("button", { name: /mulai coba gratis/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /daftar cepat dengan google/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/atau isi data manual/i)).not.toBeInTheDocument();
  });
});
