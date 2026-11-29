# Spesifikasi Perbaikan Audit QA Senior Programmer

| Field | Nilai |
| --- | --- |
| **Feature** | Remediasi Temuan Kritis, Tinggi, Sedang, Keamanan, dan Tipografi Audit QA |
| **Status** | `active` |
| **Sumber Audit** | `C:\Users\vitam\Downloads\laporan-qa-ruang-pintar.md` |

## 1. Tujuan

Menuntaskan seluruh temuan **Kritis (K1–K3)**, **Tinggi (T1–T7)**, dan temuan utama **Sedang / Keamanan / Tipografi / 404** dari laporan QA agar aplikasi sisi guru dan publik siap digunakan secara aman, responsif di HP, bebas error server, dan mudah dibaca.

## 2. Invariants & Aturan Domain

- **Missing Grade ≠ Zero Grade:** Siswa yang belum memiliki nilai (`nilai_akhir === null`) tidak boleh dihitung sebagai siswa gagal/remedial pada persentase ketuntasan kelas.
- **Server-Side Authorization & Billing Safety:** Simulasi pembayaran tidak boleh aktif di lingkungan produksi untuk peran mana pun; akses `/sekolah` dan tab tagihan institusi hanya untuk peran berwenang (`SUPER_ADMIN`, `SCHOOL_STAFF`, `is_owner_tenant`).
- **Timezone Consistency:** Seluruh format jam/tanggal server dan badge waktu menggunakan zona `Asia/Jakarta` (WIB) tanpa ketergantungan pada timezone UTC host.
- **No Unbounded N+1 Queries on D1/Workers:** Halaman operasional utama (`/dashboard`, `/presensi-kelas`, `/kelas-saya`, `/sesi-pembelajaran`) menghindari query N+1 dan query berat berulang.

## 3. Kriteria Penerimaan

1. **K1:** Akun guru non-owner tidak dapat membuka tab Langganan & Billing maupun `/sekolah` (redirect/tolak), tombol `Simulasi Lunas` tidak tampil di produksi, dan `simulatePaymentSuccessAction` menolak eksekusi di produksi (`NODE_ENV === "production"`).
2. **K2:** Pada layar HP (375px), tabel buku nilai `/penilaian/[id]` hanya mengunci kolom `Nama Siswa` (maks 140px) sehingga kolom kehadiran dan nilai dapat digeser penuh dan terbaca jelas.
3. **K3:** Query N+1 pada `/presensi-kelas` dan query berat di `listTeacherClasses` & `TeacherDashboard` dipangkas menjadi query agregasi/ringkas untuk menekan CPU Cloudflare Workers.
4. **T1–T7:**
   - T1: Tombol cepat **Presensi Kilat** dan **Perangkat Ajar** tampil di bagian atas dashboard guru pada layar HP.
   - T2 & S6: Tombol **Presensi Kilat 15 Detik** mengarah langsung ke sesi aktif/form presensi (teks petunjuk akurat), dan **Perangkat Ajar** mengarah ke `/materi`.
   - T3: Sesi `DIMULAI` dari hari sebelumnya otomatis ditutup (`SELESAI`) saat daftar sesi dimuat/dibuka dan pengingat sesi belum ditutup ditampilkan bila ada.
   - T4: Saat hari libur mengajar dan guru memiliki jadwal resmi, dashboard menampilkan `"Hari ini libur mengajar. Berikutnya: <Hari> <Jam> • <Rombel>"`.
   - T5: Jam pada dashboard dan `TeacherLiveBadge` / `TeachingTimelineRail` konsisten memakai zona `Asia/Jakarta` sejak render server (tidak muncul 02.00 WIB).
   - T6: Kotak pencarian Topbar mengarahkan sesuai peran pengguna (guru -> `/materi?q=...` atau `/kelas-saya?q=...`, siswa -> `/tugas-siswa?q=...`, disembunyikan untuk peran tanpa pencarian).
   - T7: `/integrasi` memeriksa izin dengan aman dan mengalihkan ke `/dashboard` (atau menampilkan akses ditolak) tanpa melempar HTTP 500.
5. **S1–S7, Tipografi & Keamanan Publik:**
   - S1–S5: Label rata-rata nilai dikoreksi, ketuntasan hanya menghitung siswa yang sudah dinilai (disertai rincian tuntas/remidi/belum dinilai), kondisi kosong "Belum Ada Tugas" tidak menampilkan `23 Tuntas`, `listTeacherClasses` menghitung `sesi_kelas_aktual`, dan `ClassSessionsView` menghitung jumlah rombel yang diajar guru.
   - S7: Halaman `/bantuan` tersedia dan tautan `Pusat Bantuan` mengarah ke `/bantuan`.
   - Tipografi: Menghapus paksaan `Space Mono !important` di `globals.css` sehingga memakai **Plus Jakarta Sans** dengan `tabular-nums` pada angka statistik & tabel.
   - Keamanan & 404: `next.config.ts` menonaktifkan `X-Powered-By` dan menyertakan header keamanan (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Content-Security-Policy`), serta `src/app/not-found.tsx` berbahasa Indonesia tersedia.
