# Spesifikasi Notifikasi Push PWA (Tugas & Nilai Terbit)

| Field | Nilai |
| --- | --- |
| **Feature** | Notifikasi Push PWA & Sorotan Dashboard Siswa/Wali saat Tugas/Nilai Terbit |
| **Status** | `active` |
| **Scope** | Schema Prisma + SQLite/D1/Postgres, Web Push VAPID engine (Web Crypto), Service Worker `push` & `notificationclick`, trigger publikasi tugas & nilai, UI opt-in & sorotan di dashboard |

## 1. Tujuan

Mengirim pemberitahuan langsung (*Web Push Notification*) ke perangkat siswa (dan wali murid untuk nilai terbit sesuai target publikasi) yang telah mengaktifkan notifikasi pada PWA Ruang Pintar ketika guru menerbitkan tugas baru atau memublikasikan nilai asesmen, serta memastikan klik pada pemberitahuan membuka halaman `/dashboard` dengan sorotan pemberitahuan terbaru langsung terlihat di dashboard siswa.

## 2. Invariants & Aturan Domain

- **Draft ≠ Published:** Nilai berstatus `DRAFT` tidak pernah memicu notifikasi ke siswa atau wali murid. Notifikasi nilai hanya dikirim saat asesmen resmi dipublikasikan (`PUBLISHED`) atau diperbarui pada asesmen yang sudah `PUBLISHED`.
- **Fail-Safe Delivery:** Kegagalan pengiriman Web Push atau ketiadaan langganan perangkat tidak boleh menggagalkan aksi guru menyimpan/menerbitkan tugas atau nilai.
- **Tenant & User Isolation:** Langganan push (`LanggananPush`) terikat pada `pengguna_id` terautentikasi dan `sekolah_id`; pengguna hanya dapat mendaftarkan/menghapus perangkat miliknya sendiri.
- **Zero-Cost Standard Web Push (Cloudflare & Node Compatible):** Enkripsi payload (RFC 8291 `aes128gcm`) dan tanda tangan VAPID (RFC 8292 ES256) menggunakan Web Crypto API standar (`crypto.subtle`) agar berjalan identik di Node.js dan Cloudflare Workers tanpa kunci privat masuk ke Git.
- **Stale Endpoint Cleanup:** Endpoint push yang mengembalikan HTTP `404` atau `410` otomatis dinonaktifkan agar tidak dikirim ulang.

## 3. Kriteria Penerimaan

1. Model `LanggananPush` tersedia di `prisma/schema.prisma`, `prisma/schema.sqlite.prisma`, `prisma/postgres/schema.prisma`, migrasi SQLite, dan database Cloudflare D1.
2. Endpoint `/api/notifications/push-subscription` (`GET`, `POST`, `DELETE`) membutuhkan sesi aktif (`requireAuth`/`getCurrentUser`), menyimpan/menonaktifkan endpoint milik pengguna, dan tidak membocorkan `VAPID_PRIVATE_KEY`.
3. `public/sw.js` menangani event `push` untuk menampilkan notifikasi dengan ikon Ruang Pintar dan event `notificationclick` untuk membuka/memfokuskan `/dashboard` (dengan query sorotan `?notif=...`).
4. Saat guru membuat/menerbitkan tugas (`createTugas`), siswa pada rombel terkait menerima notifikasi in-app (`TUGAS_BARU`) dan Web Push.
5. Saat guru memublikasikan asesmen (`publishAssessment`) atau memperbarui nilai pada asesmen yang sudah `PUBLISHED`, siswa (dan wali murid bila target `SEMUA`/`WALI`) menerima notifikasi in-app (`NILAI_DITERBITKAN`) dan Web Push.
6. Dashboard Siswa (dan Portal Wali) menyediakan kontrol opt-in **"Aktifkan Notifikasi HP"** (dengan panduan ramah iOS PWA) serta kartu sorotan pemberitahuan terbaru langsung di dashboard saat dibuka maupun saat diklik dari notifikasi.
7. Seluruh quality gates (`typecheck`, `eslint`, `prettier`, unit/integration tests, dan `build:cloudflare`) lulus sebelum deploy.

## 4. Out of Scope

- Pengiriman notifikasi terjadwal otomatis (cron reminder H-1 deadline) pada tahap ini.
- Pengiriman WhatsApp berbayar otomatis untuk setiap tugas/nilai.

## 5. Risiko

- Browser iOS Safari mewajibkan aplikasi di-install ke Layar Utama (*Add to Home Screen*) sebelum `PushManager` tersedia; UI harus memberi penjelasan singkat tanpa error.
- Pengiriman ke banyak siswa dalam 1 request Cloudflare Worker harus dijalankan secara paralel aman (`Promise.allSettled`) dengan batas wajar agar tidak melebihi batas CPU/subrequest Worker.
