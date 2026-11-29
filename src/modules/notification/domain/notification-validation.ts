/**
 * Ruang Pintar — M17 Notification Validation Schemas (Zod)
 */

import { z } from "zod";

export const NotificationTypeEnum = z.enum([
  "PENGUMUMAN_BARU",
  "TUGAS_BARU",
  "NILAI_DITERBITKAN",
  "PENGAJUAN_IZIN",
  "JADWAL_BERUBAH",
  "SISTEM",
  "JOIN_REQUEST_RECEIVED",
  "JOIN_REQUEST_APPROVED",
  "JOIN_REQUEST_REJECTED",
]);

export const MarkNotificationReadSchema = z.object({
  notification_id: z.string().trim().min(1, "ID notifikasi wajib diisi"),
});

export const UpdateNotificationPreferenceSchema = z.object({
  in_app_aktif: z.boolean().optional(),
  whatsapp_aktif: z.boolean().optional(),
  email_aktif: z.boolean().optional(),
  notif_pengumuman: z.boolean().optional(),
  notif_tugas: z.boolean().optional(),
  notif_nilai: z.boolean().optional(),
  notif_presensi: z.boolean().optional(),
});

export const SavePushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url("Endpoint push notification tidak valid")
    .refine(
      (val) => val.startsWith("https://") || val.startsWith("http://localhost"),
      "Endpoint push harus menggunakan HTTPS"
    ),
  keys: z.object({
    p256dh: z.string().trim().min(10, "Kunci p256dh tidak valid"),
    auth: z.string().trim().min(8, "Kunci auth tidak valid"),
  }),
});
