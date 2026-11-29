# Rencana Perbaikan Audit QA Senior Programmer

| Field | Nilai |
| --- | --- |
| **Feature** | Remediasi Temuan Audit QA (`laporan-qa-ruang-pintar.md`) |
| **Status** | `active` |

## Urutan Pengerjaan

1. **K1 & T7 (Keamanan & Akses):** Kunci `simulatePaymentSuccessAction` di produksi, sembunyikan tombol simulasi di produksi, batasi `/sekolah` & tab Billing dari guru biasa, dan perbaiki `/integrasi` agar tidak 500.
2. **K2 & K3 (Mobile Gradebook & Efisiensi Query Workers):** Perbaiki sticky column tabel buku nilai di HP, hilangkan N+1 query di `/presensi-kelas`, dan ringkaskan query di `listTeacherClasses` + `TeacherDashboard`.
3. **T1–T6 (Alur Guru, Timezone WIB, & Pencarian):** Tampilkan CTA presensi mobile di dashboard guru, sambungkan Presensi Kilat ke modal/sesi aktif & Perangkat Ajar ke `/materi`, auto-close sesi lewat hari, tampilkan jadwal berikutnya di hari libur, format jam `Asia/Jakarta` di server & client, dan sesuaikan pencarian Topbar per peran.
4. **S1–S7, Font & Keamanan Publik:** Perbaiki ketuntasan & metrik kosong (S1–S5), buat `/bantuan` (S7), ganti paksaan Space Mono ke Plus Jakarta Sans + `tabular-nums`, tambah security headers di `next.config.ts`, dan buat `src/app/not-found.tsx`.
5. **Verifikasi & Deploy:** Tambah/perbarui test Vitest untuk temuan kritis/tinggi, jalankan `typecheck`, `eslint`, `prettier`, Vitest, `npm run build:cloudflare`, deploy ke Cloudflare Workers, dan push ke GitHub.
