import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuickSetScheduleModal } from "@/modules/learning/presentation/quick-set-schedule-modal";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

const mocks = vi.hoisted(() => ({
  getTeacherInitialScheduleOptionsAction: vi.fn(),
  createTeacherInitialScheduleAction: vi.fn(),
}));

vi.mock("@/app/actions/smart-onboarding-actions", () => ({
  getTeacherInitialScheduleOptionsAction: mocks.getTeacherInitialScheduleOptionsAction,
  createTeacherInitialScheduleAction: mocks.createTeacherInitialScheduleAction,
}));

describe("QuickSetScheduleModal — Jam Mulai & Jam Berakhir Mengajar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTeacherInitialScheduleOptionsAction.mockResolvedValue({
      success: true,
      data: { slots: [], isScheduleLocked: false },
    });
    mocks.createTeacherInitialScheduleAction.mockResolvedValue({ success: true });
  });

  it("langsung menampilkan input berlabel Jam Mulai dan Jam Berakhir saat modal dibuka", async () => {
    render(
      <QuickSetScheduleModal
        isOpen={true}
        onClose={vi.fn()}
        rombelId="rmb-1"
        rombelNama="X IPA 1"
        mataPelajaranNama="Matematika"
      />
    );

    const startInput = (await screen.findByLabelText("Jam Mulai")) as HTMLInputElement;
    const endInput = screen.getByLabelText("Jam Berakhir") as HTMLInputElement;

    expect(startInput).toBeInTheDocument();
    expect(endInput).toBeInTheDocument();
    expect(startInput.value).toBe("08:00");
    expect(endInput.value).toBe("09:30");
  });

  it("menampilkan pesan error yang jelas jika jam berakhir kosong atau tidak lebih besar dari jam mulai", async () => {
    render(
      <QuickSetScheduleModal
        isOpen={true}
        onClose={vi.fn()}
        rombelId="rmb-1"
        rombelNama="X IPA 1"
        mataPelajaranNama="Matematika"
      />
    );

    const startInput = await screen.findByLabelText("Jam Mulai");
    const endInput = screen.getByLabelText("Jam Berakhir");
    const form = endInput.closest("form")!;

    fireEvent.change(endInput, { target: { value: "" } });
    fireEvent.submit(form);

    expect(
      await screen.findByText("Sesi ke-1: jam mulai dan jam berakhir wajib diisi lengkap.")
    ).toBeInTheDocument();
    expect(mocks.createTeacherInitialScheduleAction).not.toHaveBeenCalled();

    fireEvent.change(startInput, { target: { value: "10:00" } });
    fireEvent.change(endInput, { target: { value: "09:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Jam" }));

    expect(
      await screen.findByText("Jam 1 tidak valid: jam selesai harus lebih dari jam mulai.")
    ).toBeInTheDocument();
    expect(mocks.createTeacherInitialScheduleAction).not.toHaveBeenCalled();
  });
});
