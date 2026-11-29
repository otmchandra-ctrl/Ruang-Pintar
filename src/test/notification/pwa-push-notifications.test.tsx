import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  createVapidAuthHeader,
  encryptWebPushPayload,
  fromBase64Url,
  generateVapidKeys,
  sendWebPushNotification,
  toBase64Url,
} from "@/shared/lib/web-push";
import { NotificationService } from "@/modules/notification/application/notification-service";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { generateUlid } from "@/shared/lib/ulid";
import { StudentNotificationsCard } from "@/shared/components/dashboard/cockpit/student-notifications-card";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("notif=tugas&ref=TUG_999"),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("PWA Web Push Engine, Triggers & Student Dashboard Highlight", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("generates P-256 VAPID keys, signs verifiable ES256 JWT, and encrypts RFC 8291 aes128gcm payload", async () => {
    const vapid = await generateVapidKeys();
    const pubBytes = fromBase64Url(vapid.publicKey);
    expect(pubBytes.length).toBe(65);
    expect(pubBytes[0]).toBe(0x04);

    const endpoint = "https://fcm.googleapis.com/fcm/send/sample-endpoint";
    const authHeader = await createVapidAuthHeader(endpoint, {
      ...vapid,
      subject: "mailto:admin@ruangpintar.id",
    });

    expect(authHeader.startsWith("vapid t=")).toBe(true);
    const jwtPart = authHeader.split(" ")[1].replace("t=", "").replace(/,$/, "");
    const [hdrB64, payloadB64, sigB64] = jwtPart.split(".");
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    expect(payload.aud).toBe("https://fcm.googleapis.com");
    expect(payload.sub).toBe("mailto:admin@ruangpintar.id");

    const verifyKey = await crypto.subtle.importKey(
      "raw",
      pubBytes.buffer as ArrayBuffer,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const sigValid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      fromBase64Url(sigB64).buffer as ArrayBuffer,
      new TextEncoder().encode(`${hdrB64}.${payloadB64}`)
    );
    expect(sigValid).toBe(true);

    // Generate subscriber ECDH keypair + auth secret and verify decryption round-trip
    const uaKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]);
    const uaPubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", uaKeys.publicKey));
    const authSecret = crypto.getRandomValues(new Uint8Array(16));

    const message = JSON.stringify({
      title: "Tugas Baru: Matematika",
      body: "Latihan Aljabar",
      url: "/dashboard?notif=tugas&ref=TUG_1",
    });
    const encrypted = await encryptWebPushPayload(
      message,
      toBase64Url(uaPubRaw),
      toBase64Url(authSecret)
    );

    // Parse RFC 8188 header: 16B salt + 4B rs + 1B idlen(65) + 65B asPub + ciphertext
    const salt = encrypted.slice(0, 16);
    const idLen = encrypted[20];
    expect(idLen).toBe(65);
    const asPubBytes = encrypted.slice(21, 21 + idLen);
    const ciphertext = encrypted.slice(21 + idLen);

    const asPubKey = await crypto.subtle.importKey(
      "raw",
      asPubBytes.buffer as ArrayBuffer,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    );
    const shared = new Uint8Array(
      await crypto.subtle.deriveBits({ name: "ECDH", public: asPubKey }, uaKeys.privateKey, 256)
    );
    const ikmKey = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveBits"]);
    const info = new Uint8Array([
      ...new TextEncoder().encode("WebPush: info\0"),
      ...uaPubRaw,
      ...asPubBytes,
    ]);
    const ikm = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "HKDF", hash: "SHA-256", salt: authSecret, info },
        ikmKey,
        256
      )
    );
    const prkKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    const cek = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt,
          info: new TextEncoder().encode("Content-Encoding: aes128gcm\0"),
        },
        prkKey,
        128
      )
    );
    const nonce = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt,
          info: new TextEncoder().encode("Content-Encoding: nonce\0"),
        },
        prkKey,
        96
      )
    );
    const cekKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const decrypted = new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, cekKey, ciphertext)
    );
    expect(decrypted[decrypted.length - 1]).toBe(0x02);
    const decodedJson = new TextDecoder().decode(decrypted.slice(0, -1));
    expect(decodedJson).toBe(message);
  });

  it("marks push subscription as expired when endpoint returns HTTP 410", async () => {
    const vapid = await generateVapidKeys();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 410 }));

    const uaKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]);
    const uaPubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", uaKeys.publicKey));
    const authSecret = crypto.getRandomValues(new Uint8Array(16));

    const result = await sendWebPushNotification(
      {
        endpoint: "https://push.example.com/gone-device",
        p256dh: toBase64Url(uaPubRaw),
        auth: toBase64Url(authSecret),
      },
      { title: "Test", body: "Body", url: "/dashboard" },
      vapid
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
    expect(result.status).toBe(410);
    expect(result.expired).toBe(true);
  });

  it("saves push subscriptions and dispatches assignment & published grade notifications to student dashboard URL", async () => {
    const suffix = generateUlid();
    const schoolId = generateUlid();
    const taId = generateUlid();
    const tingkatId = generateUlid();
    const rombelId = generateUlid();
    const guruUserId = generateUlid();
    const guruId = generateUlid();
    const mapelId = generateUlid();
    const penugasanId = generateUlid();
    const studentUserId = generateUlid();
    const studentId = generateUlid();
    const keikutsertaanId = generateUlid();
    const penempatanId = generateUlid();
    const guardianUserId = generateUlid();
    const guardianId = generateUlid();
    const asesmenId = generateUlid();

    await prisma.sekolah.create({
      data: { id: schoolId, nama: `Sekolah Push ${suffix}`, jenjang: "SMA" },
    });
    await prisma.tahunAjaran.create({
      data: {
        id: taId,
        sekolah_id: schoolId,
        nama: `2026/2027-${suffix.slice(-4)}`,
        tanggal_mulai: new Date("2026-07-01"),
        tanggal_selesai: new Date("2027-06-30"),
        status: "AKTIF",
      },
    });
    await prisma.tingkatKelas.create({
      data: { id: tingkatId, sekolah_id: schoolId, kode: "10", nama: "X", urutan: 10 },
    });
    await prisma.rombel.create({
      data: {
        id: rombelId,
        sekolah_id: schoolId,
        tahun_ajaran_id: taId,
        tingkat_id: tingkatId,
        nama: `X IPA ${suffix.slice(-3)}`,
      },
    });
    await prisma.pengguna.createMany({
      data: [
        {
          id: guruUserId,
          sekolah_id: schoolId,
          username: `guru_push_${suffix.toLowerCase()}`,
          password_hash: "hash",
          nama_lengkap: "Guru Push",
          peran_dasar: "TEACHER",
        },
        {
          id: studentUserId,
          sekolah_id: schoolId,
          username: `siswa_push_${suffix.toLowerCase()}`,
          password_hash: "hash",
          nama_lengkap: "Siswa Push",
          peran_dasar: "STUDENT",
        },
        {
          id: guardianUserId,
          sekolah_id: schoolId,
          username: `wali_push_${suffix.toLowerCase()}`,
          password_hash: "hash",
          nama_lengkap: "Wali Push",
          peran_dasar: "GUARDIAN",
        },
      ],
    });
    await prisma.guru.create({
      data: {
        id: guruId,
        sekolah_id: schoolId,
        pengguna_id: guruUserId,
        nama_lengkap: "Guru Push",
        jenis_kelamin: "L",
      },
    });
    await prisma.mataPelajaran.create({
      data: {
        id: mapelId,
        sekolah_id: schoolId,
        kode: `MTK-${suffix.slice(-4)}`,
        nama: "Matematika",
      },
    });
    await prisma.penugasanMengajar.create({
      data: {
        id: penugasanId,
        sekolah_id: schoolId,
        guru_id: guruId,
        mata_pelajaran_id: mapelId,
        tahun_ajaran_id: taId,
        rombel_id: rombelId,
      },
    });
    await prisma.siswa.create({
      data: {
        id: studentId,
        sekolah_id: schoolId,
        pengguna_id: studentUserId,
        nis: `NIS-${suffix.slice(-6)}`,
        nama_lengkap: "Siswa Push",
        jenis_kelamin: "L",
      },
    });
    await prisma.keikutsertaanSiswa.create({
      data: {
        id: keikutsertaanId,
        sekolah_id: schoolId,
        siswa_id: studentId,
        tahun_ajaran_id: taId,
      },
    });
    await prisma.penempatanRombel.create({
      data: {
        id: penempatanId,
        sekolah_id: schoolId,
        keikutsertaan_id: keikutsertaanId,
        rombel_id: rombelId,
        status: "AKTIF",
      },
    });
    await prisma.waliMurid.create({
      data: {
        id: guardianId,
        sekolah_id: schoolId,
        pengguna_id: guardianUserId,
        nama_lengkap: "Wali Push",
      },
    });
    await prisma.hubunganWaliSiswa.create({
      data: {
        id: generateUlid(),
        sekolah_id: schoolId,
        wali_id: guardianId,
        siswa_id: studentId,
        jenis_hubungan: "AYAH",
        status_verifikasi: "TERVERIFIKASI",
      },
    });
    await prisma.definisiAsesmen.create({
      data: {
        id: asesmenId,
        sekolah_id: schoolId,
        penugasan_mengajar_id: penugasanId,
        judul: "UH Trigonometri",
        status: "PUBLISHED",
      },
    });

    const service = new NotificationService();
    const pushSpy = vi.spyOn(service, "sendWebPushToUsers").mockResolvedValue(1);

    await service.savePushSubscription({
      sekolah_id: schoolId,
      pengguna_id: studentUserId,
      endpoint: `https://push.example.com/${suffix}`,
      p256dh: "B" + "A".repeat(86),
      auth: "A".repeat(22),
      user_agent: "Vitest",
    });

    expect(await service.getPushSubscriptionCount(studentUserId)).toBe(1);

    const tugasId = generateUlid();
    const tugasCount = await service.dispatchAssignmentPublishedNotifications({
      sekolah_id: schoolId,
      penugasan_mengajar_id: penugasanId,
      tugas_id: tugasId,
      judul: "PR Persamaan Kuadrat",
    });
    expect(tugasCount).toBe(1);
    expect(pushSpy).toHaveBeenCalledWith(
      [studentUserId],
      expect.objectContaining({
        title: "Tugas Baru: Matematika",
        url: `/dashboard?notif=tugas&ref=${tugasId}`,
      })
    );

    const nilaiCount = await service.dispatchAssessmentPublishedNotifications({
      sekolah_id: schoolId,
      asesmen_id: asesmenId,
      target_audience: "SEMUA",
    });
    expect(nilaiCount).toBe(2); // Student + verified Guardian
    expect(pushSpy).toHaveBeenLastCalledWith(
      expect.arrayContaining([studentUserId, guardianUserId]),
      expect.objectContaining({
        title: "Nilai Diterbitkan: Matematika",
        url: `/dashboard?notif=nilai&ref=${asesmenId}`,
      })
    );

    const studentNotifs = await service.getNotificationCenterSummary(studentUserId, 10);
    expect(studentNotifs.unread_count).toBe(2);
    expect(studentNotifs.items[0].tautan_url).toBe(`/dashboard?notif=nilai&ref=${asesmenId}`);
    expect(studentNotifs.items[1].tautan_url).toBe(`/dashboard?notif=tugas&ref=${tugasId}`);

    await service.removePushSubscription(studentUserId);
    expect(await service.getPushSubscriptionCount(studentUserId)).toBe(0);
  });

  it("renders StudentNotificationsCard and highlights notification opened from push click", () => {
    window.history.replaceState({}, "", "/dashboard?notif=tugas&ref=TUG_999");
    render(
      <StudentNotificationsCard
        initialItems={[
          {
            id: "N1",
            sekolah_id: "S1",
            pengguna_id: "U1",
            judul: "Tugas Baru: Matematika",
            pesan: "Latihan Aljabar",
            tipe: "TUGAS_BARU",
            tautan_url: "/dashboard?notif=tugas&ref=TUG_999",
            apakah_dibaca: false,
            dibaca_pada: null,
            data_tambahan: JSON.stringify({ tugas_id: "TUG_999" }),
            created_at: new Date(),
          },
        ]}
      />
    );

    expect(screen.getByText("Pemberitahuan Terbaru")).toBeInTheDocument();
    expect(screen.getByText("Dari Notifikasi HP")).toBeInTheDocument();
    expect(screen.getByText("Tugas Baru: Matematika")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Kerjakan Tugas/i })).toHaveAttribute(
      "href",
      "/tugas-siswa"
    );
  });
});
