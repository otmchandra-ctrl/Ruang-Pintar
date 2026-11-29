import { describe, it, expect, afterEach, vi } from "vitest";
import { subscriptionService } from "@/modules/billing/application/subscription-service";
import { ClassSessionService } from "@/modules/schedule/application/class-session-service";
import {
  formatFullIndonesianDate,
  formatLiveDateBadge,
  formatTimeWIB,
} from "@/shared/components/dashboard/cockpit/teacher-compact-header";

describe("QA Audit Remediation Verification", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("K1 — Production Billing Simulation Lock", () => {
    it("rejects simulatePaymentSuccess when NODE_ENV is production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      await expect(
        subscriptionService.simulatePaymentSuccess("RP-PRO-TEST-001", "SCH_01")
      ).rejects.toThrow("Simulasi pembayaran dinonaktifkan di lingkungan produksi.");
    });
  });

  describe("T5 — Asia/Jakarta Timezone Formatting on UTC Servers", () => {
    it("formats UTC timestamp 02:30Z as 09:30 WIB consistently", () => {
      const sampleUtc = new Date("2026-05-24T02:30:00.000Z");

      expect(formatTimeWIB(sampleUtc)).toBe("09:30 WIB");
      expect(formatLiveDateBadge(sampleUtc)).toContain("09:30 WIB");
      expect(formatLiveDateBadge(sampleUtc)).toContain("24 Mei");
      expect(formatFullIndonesianDate(sampleUtc)).toContain("24 Mei 2026");
    });
  });

  describe("T3 — Auto-close Stale DIMULAI Class Sessions", () => {
    it("invokes autoCloseExpiredSessions with Asia/Jakarta start-of-day cutoff before listing", async () => {
      const mockRepo: any = {
        autoCloseExpiredSessions: vi.fn().mockResolvedValue(2),
        listSessions: vi.fn().mockResolvedValue([]),
      };
      const service = new ClassSessionService(mockRepo);

      await service.listSessions("SCH_01", { guru_id: "GURU_01" });

      expect(mockRepo.autoCloseExpiredSessions).toHaveBeenCalledTimes(1);
      const [sekolahArg, cutoffDate, guruArg] = mockRepo.autoCloseExpiredSessions.mock.calls[0];
      expect(sekolahArg).toBe("SCH_01");
      expect(guruArg).toBe("GURU_01");
      expect(cutoffDate).toBeInstanceOf(Date);
      expect(mockRepo.listSessions).toHaveBeenCalledWith("SCH_01", { guru_id: "GURU_01" });
    });
  });
});
