# Rencana Implementasi Notifikasi Push PWA

| Field | Nilai |
| --- | --- |
| **Feature** | Notifikasi Push PWA & Sorotan Dashboard Siswa/Wali |
| **Status** | `active` |

## Urutan Pengerjaan

1. Tambahkan model `LanggananPush` pada `prisma/schema.prisma`, `prisma/schema.sqlite.prisma`, dan `prisma/postgres/schema.prisma`; buat migrasi SQLite baru, validasi skema, dan terapkan tabel ke database lokal + Cloudflare D1 (`ruangpintar-db`).
2. Buat utilitas Web Push standar berbasis Web Crypto (`src/shared/lib/web-push.ts`) untuk enkripsi `aes128gcm` (RFC 8291) dan signing VAPID JWT ES256 (RFC 8292), serta siapkan VAPID keypair pada `.env`, `.env.example`, `wrangler.jsonc` (public key), dan Cloudflare Worker secret (`VAPID_PRIVATE_KEY`).
3. Perluas `NotificationRepository` dan `NotificationService` untuk menyimpan/menghapus langganan push serta men-dispatch notifikasi in-app + Web Push (`dispatchAssignmentPublishedNotifications` dan `dispatchAssessmentPublishedNotifications`).
4. Buat route handler `/api/notifications/push-subscription` (`GET`, `POST`, `DELETE`) dengan otorisasi ketat, serta perbarui `public/sw.js` untuk `push` dan `notificationclick` menuju `/dashboard`.
5. Sambungkan trigger di `LearningService.createTugas` dan `AssessmentService.publishAssessment` / `saveGrades` (hanya untuk asesmen `PUBLISHED`, non-blocking).
6. Tambahkan komponen opt-in notifikasi PWA (`PushNotificationBanner`) dan sorotan pemberitahuan terbaru pada `StudentDashboard` (serta opsi opt-in pada `GuardianDashboardClient`).
7. Tulis dan jalankan pengujian Vitest (Web Push crypto + VAPID JWT, endpoint `/api/notifications/push-subscription`, dispatch notifikasi tugas & nilai, dan render dashboard siswa), lalu jalankan `typecheck`, `eslint`, `prettier`, dan `npm run build:cloudflare`.
8. Deploy versi terbaru ke Cloudflare Workers dan sinkronkan commit ke GitHub (`origin` & `cloudflare` `main`).

## Verification Commands

```bash
npx prisma validate --schema prisma/schema.prisma
npx prisma validate --schema prisma/schema.sqlite.prisma
npx prisma validate --schema prisma/postgres/schema.prisma
npm run typecheck
npx eslint ...
npx prettier --check ...
npx vitest run src/test/notification/ src/test/learning/ src/test/assessment/ src/test/shell/dashboard-views.test.tsx
npm run build:cloudflare
```

## Rollback

- Jika migrasi D1 perlu dibatalkan, tabel `langganan_push` bersifat aditif dan terpisah sehingga tidak memengaruhi tabel lain; menonaktifkan fitur cukup dengan menghapus secret/var VAPID atau membalikkan commit.
