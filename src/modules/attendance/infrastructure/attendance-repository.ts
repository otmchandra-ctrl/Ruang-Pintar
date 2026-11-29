/**
 * Ruang Pintar — M12 Class Session Attendance Infrastructure Repository
 */

import { prisma } from "@/shared/infrastructure/database/prisma";
import { ulid } from "ulidx";
import {
  AttendanceStatus,
  ClassAttendanceRecapDTO,
  ClassAttendanceSessionDateDTO,
  ClassSessionAttendanceDTO,
  EvaluationAttendanceStatus,
  SaveSessionAttendanceInput,
  SessionAttendanceHistoryItemDTO,
  SessionAttendanceSummaryDTO,
  StudentAttendanceItemDTO,
  StudentClassAttendanceRecapItemDTO,
} from "../domain/attendance-types";

export class AttendanceRepository {
  /**
   * Mengambil sesi kelas aktual beserta daftar seluruh siswa aktif di rombel tersebut
   * dan rekaman presensi yang sudah ada (jika sudah dicatat).
   */
  async findSessionWithStudents(
    sesiId: string,
    sekolahId: string
  ): Promise<ClassSessionAttendanceDTO | null> {
    const session = await prisma.sesiKelasAktual.findFirst({
      where: { id: sesiId, sekolah_id: sekolahId },
      include: {
        rombel: {
          include: {
            tingkat: true,
          },
        },
        mata_pelajaran: true,
        guru: true,
        guru_pengganti: true,
      },
    });

    if (!session) return null;

    // Ambil seluruh siswa aktif di rombel sesi ini
    const activePlacements = await prisma.penempatanRombel.findMany({
      where: {
        sekolah_id: sekolahId,
        rombel_id: session.rombel_id,
        status: "AKTIF",
      },
      include: {
        keikutsertaan: {
          include: {
            siswa: true,
          },
        },
      },
      orderBy: [{ nomor_absen: "asc" }, { keikutsertaan: { siswa: { nama_lengkap: "asc" } } }],
    });

    // Ambil data presensi yang sudah dicatat pada sesi ini
    const existingAttendances = await prisma.presensiSesiKelas.findMany({
      where: {
        sekolah_id: sekolahId,
        sesi_kelas_id: sesiId,
      },
    });

    const attendanceMap = new Map(existingAttendances.map((a) => [a.siswa_id, a]));

    const daftar_siswa: StudentAttendanceItemDTO[] = activePlacements.map((p) => {
      const siswa = p.keikutsertaan.siswa;
      const record = attendanceMap.get(siswa.id);

      return {
        siswa_id: siswa.id,
        nama_lengkap: siswa.nama_lengkap,
        nis: siswa.nis,
        nisn: siswa.nisn,
        nomor_absen: p.nomor_absen,
        foto_url: siswa.foto_url,
        telepon_wali: siswa.telepon_wali || null,
        nama_wali: siswa.nama_wali || null,
        penempatan_rombel_id: p.id,
        presensi_id: record ? record.id : null,
        status: (record ? record.status : "HADIR") as AttendanceStatus,
        catatan: record ? record.catatan : null,
        waktu_presensi: record ? record.waktu_presensi : null,
      };
    });

    const total_siswa = daftar_siswa.length;
    const sudah_diabsen = existingAttendances.length > 0;

    let jumlah_hadir = 0;
    let jumlah_izin = 0;
    let jumlah_sakit = 0;
    let jumlah_alpha = 0;
    let jumlah_dispensasi = 0;
    let jumlah_terlambat = 0;

    for (const item of daftar_siswa) {
      if (item.status === "HADIR") jumlah_hadir++;
      else if (item.status === "IZIN") jumlah_izin++;
      else if (item.status === "SAKIT") jumlah_sakit++;
      else if (item.status === "ALPHA") jumlah_alpha++;
      else if (item.status === "DISPENSASI") jumlah_dispensasi++;
      else if (item.status === "TERLAMBAT") jumlah_terlambat++;
    }

    const persentase_kehadiran =
      total_siswa > 0
        ? Math.round(((jumlah_hadir + jumlah_terlambat + jumlah_dispensasi) / total_siswa) * 100)
        : 0;

    return {
      sesi_id: session.id,
      sekolah_id: session.sekolah_id,
      penugasan_mengajar_id: session.penugasan_mengajar_id,
      rombel_id: session.rombel_id,
      rombel_nama: session.rombel.nama,
      mata_pelajaran_id: session.mata_pelajaran_id,
      mata_pelajaran_nama: session.mata_pelajaran.nama,
      guru_id: session.guru_id,
      guru_nama: session.guru.nama_lengkap,
      tanggal: session.tanggal,
      status_sesi: session.status,
      ruangan: session.ruangan_aktual,
      topik_pembelajaran: session.topik_pembelajaran,
      catatan: session.catatan,
      total_siswa,
      jumlah_hadir,
      jumlah_izin,
      jumlah_sakit,
      jumlah_alpha,
      jumlah_dispensasi,
      jumlah_terlambat,
      persentase_kehadiran,
      sudah_diabsen,
      daftar_siswa,
    };
  }

  /**
   * Menyimpan / memperbarui presensi seluruh siswa pada sesi kelas secara transaksional.
   */
  async saveSessionAttendance(
    input: SaveSessionAttendanceInput,
    actorUserId: string
  ): Promise<SessionAttendanceSummaryDTO> {
    const { sesi_kelas_id, sekolah_id, items, alasan_koreksi } = input;

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const existing = await tx.presensiSesiKelas.findUnique({
          where: {
            sesi_kelas_id_siswa_id: {
              sesi_kelas_id,
              siswa_id: item.siswa_id,
            },
          },
        });

        if (existing) {
          await tx.presensiSesiKelas.update({
            where: { id: existing.id },
            data: {
              status: item.status,
              catatan: item.catatan !== undefined ? item.catatan : existing.catatan,
              penempatan_rombel_id: item.penempatan_rombel_id || existing.penempatan_rombel_id,
              diubah_terakhir_oleh: actorUserId,
              alasan_koreksi: alasan_koreksi || existing.alasan_koreksi,
              waktu_presensi: new Date(),
            },
          });
        } else {
          await tx.presensiSesiKelas.create({
            data: {
              id: ulid(),
              sekolah_id,
              sesi_kelas_id,
              siswa_id: item.siswa_id,
              penempatan_rombel_id: item.penempatan_rombel_id || null,
              status: item.status,
              catatan: item.catatan || null,
              diinput_oleh: actorUserId,
              waktu_presensi: new Date(),
            },
          });
        }
      }

      // Update status sesi dari TERJADWAL menjadi DIMULAI jika belum, dan perbarui jurnal KBM
      const currentSession = await tx.sesiKelasAktual.findUnique({
        where: { id: sesi_kelas_id },
        select: {
          status: true,
          jam_mulai_aktual: true,
          penugasan_mengajar_id: true,
          guru_id: true,
          tanggal: true,
        },
      });

      const sessionUpdateData: Record<string, any> = {};
      if (currentSession && currentSession.status === "TERJADWAL") {
        sessionUpdateData.status = "DIMULAI";
        sessionUpdateData.jam_mulai_aktual = currentSession.jam_mulai_aktual || new Date();
      }
      if (input.topik_pembelajaran !== undefined) {
        sessionUpdateData.topik_pembelajaran = input.topik_pembelajaran;
      }
      if (input.catatan_jurnal !== undefined) {
        sessionUpdateData.catatan = input.catatan_jurnal;
      }
      if (Object.keys(sessionUpdateData).length > 0) {
        await tx.sesiKelasAktual.update({
          where: { id: sesi_kelas_id },
          data: sessionUpdateData,
        });
      }

      // Sinkronisasi otomatis ke Jurnal Administrasi Pembelajaran jika topik materi diisi
      if (input.topik_pembelajaran && input.topik_pembelajaran.trim() && currentSession) {
        const existingAdmin = await tx.administrasiPembelajaran.findFirst({
          where: { sesi_kelas_aktual_id: sesi_kelas_id },
        });

        if (existingAdmin) {
          await tx.administrasiPembelajaran.update({
            where: { id: existingAdmin.id },
            data: {
              materi_disampaikan: input.topik_pembelajaran.trim(),
              kegiatan_pembelajaran:
                input.catatan_jurnal?.trim() || existingAdmin.kegiatan_pembelajaran,
              status_realisasi: "TERLAKSANA",
            },
          });
        } else {
          const prevCount = await tx.administrasiPembelajaran.count({
            where: { penugasan_mengajar_id: currentSession.penugasan_mengajar_id },
          });
          await tx.administrasiPembelajaran.create({
            data: {
              id: ulid(),
              sekolah_id,
              penugasan_mengajar_id: currentSession.penugasan_mengajar_id,
              sesi_kelas_aktual_id: sesi_kelas_id,
              guru_id: currentSession.guru_id,
              tanggal: currentSession.tanggal,
              pertemuan_ke: prevCount + 1,
              materi_disampaikan: input.topik_pembelajaran.trim(),
              kegiatan_pembelajaran: input.catatan_jurnal?.trim() || null,
              status_realisasi: "TERLAKSANA",
            },
          });
        }
      }
    });

    // Hitung ringkasan
    const saved = await prisma.presensiSesiKelas.findMany({
      where: { sesi_kelas_id, sekolah_id },
    });

    const total_siswa = saved.length;
    let jumlah_hadir = 0;
    let jumlah_izin = 0;
    let jumlah_sakit = 0;
    let jumlah_alpha = 0;
    let jumlah_dispensasi = 0;
    let jumlah_terlambat = 0;

    for (const s of saved) {
      if (s.status === "HADIR") jumlah_hadir++;
      else if (s.status === "IZIN") jumlah_izin++;
      else if (s.status === "SAKIT") jumlah_sakit++;
      else if (s.status === "ALPHA") jumlah_alpha++;
      else if (s.status === "DISPENSASI") jumlah_dispensasi++;
      else if (s.status === "TERLAMBAT") jumlah_terlambat++;
    }

    const persentase_kehadiran =
      total_siswa > 0
        ? Math.round(((jumlah_hadir + jumlah_terlambat + jumlah_dispensasi) / total_siswa) * 100)
        : 0;

    return {
      total_siswa,
      jumlah_hadir,
      jumlah_izin,
      jumlah_sakit,
      jumlah_alpha,
      jumlah_dispensasi,
      jumlah_terlambat,
      persentase_kehadiran,
      sudah_diabsen: true,
    };
  }

  /**
   * Mengambil riwayat sesi kelas dan ringkasan presensi untuk suatu penugasan mengajar
   */
  async getTeachingAssignmentAttendanceHistory(
    penugasanId: string,
    sekolahId: string
  ): Promise<SessionAttendanceHistoryItemDTO[]> {
    const sessions = await prisma.sesiKelasAktual.findMany({
      where: {
        sekolah_id: sekolahId,
        penugasan_mengajar_id: penugasanId,
      },
      include: {
        presensi_siswa: true,
      },
      orderBy: {
        tanggal: "desc",
      },
    });

    // Ambil rombel_id untuk menghitung total siswa aktif di kelas
    const firstSession = sessions[0];
    let totalRombelStudents = 0;
    if (firstSession) {
      totalRombelStudents = await prisma.penempatanRombel.count({
        where: {
          sekolah_id: sekolahId,
          rombel_id: firstSession.rombel_id,
          status: "AKTIF",
        },
      });
    }

    return sessions.map((s) => {
      const records = s.presensi_siswa;
      const sudah_diabsen = records.length > 0;
      const total_siswa = sudah_diabsen ? records.length : totalRombelStudents;

      let jumlah_hadir = 0;
      let jumlah_izin = 0;
      let jumlah_sakit = 0;
      let jumlah_alpha = 0;
      let jumlah_dispensasi = 0;
      let jumlah_terlambat = 0;

      for (const r of records) {
        if (r.status === "HADIR") jumlah_hadir++;
        else if (r.status === "IZIN") jumlah_izin++;
        else if (r.status === "SAKIT") jumlah_sakit++;
        else if (r.status === "ALPHA") jumlah_alpha++;
        else if (r.status === "DISPENSASI") jumlah_dispensasi++;
        else if (r.status === "TERLAMBAT") jumlah_terlambat++;
      }

      const persentase_kehadiran =
        total_siswa > 0 && sudah_diabsen
          ? Math.round(((jumlah_hadir + jumlah_terlambat + jumlah_dispensasi) / total_siswa) * 100)
          : 0;

      return {
        sesi_id: s.id,
        tanggal: s.tanggal,
        status_sesi: s.status,
        topik_pembelajaran: s.topik_pembelajaran,
        ruangan: s.ruangan_aktual,
        total_siswa,
        jumlah_hadir,
        jumlah_izin,
        jumlah_sakit,
        jumlah_alpha,
        jumlah_dispensasi,
        jumlah_terlambat,
        persentase_kehadiran,
        sudah_diabsen,
      };
    });
  }

  /**
   * Mengambil agregat kehadiran global untuk penugasan mengajar tertentu
   */
  async getOverallAttendanceStats(
    penugasanId: string,
    sekolahId: string
  ): Promise<{
    total_sesi_terjadwal: number;
    total_sesi_selesai: number;
    total_presensi_diambil: number;
    rata_rata_kehadiran: number;
  }> {
    const history = await this.getTeachingAssignmentAttendanceHistory(penugasanId, sekolahId);

    const total_sesi_terjadwal = history.length;
    const total_sesi_selesai = history.filter((h) => h.status_sesi === "SELESAI").length;
    const sessionsWithAttendance = history.filter((h) => h.sudah_diabsen);
    const total_presensi_diambil = sessionsWithAttendance.length;

    const rata_rata_kehadiran =
      sessionsWithAttendance.length > 0
        ? Math.round(
            sessionsWithAttendance.reduce((acc, cur) => acc + cur.persentase_kehadiran, 0) /
              sessionsWithAttendance.length
          )
        : 0;

    return {
      total_sesi_terjadwal,
      total_sesi_selesai,
      total_presensi_diambil,
      rata_rata_kehadiran,
    };
  }

  /**
   * Mengambil agregat kehadiran global untuk banyak penugasan mengajar sekaligus (anti N+1).
   */
  async getOverallAttendanceStatsBatch(
    penugasanIds: string[],
    sekolahId: string
  ): Promise<
    Record<
      string,
      {
        total_sesi_terjadwal: number;
        total_sesi_selesai: number;
        total_presensi_diambil: number;
        rata_rata_kehadiran: number;
      }
    >
  > {
    const emptyStats = {
      total_sesi_terjadwal: 0,
      total_sesi_selesai: 0,
      total_presensi_diambil: 0,
      rata_rata_kehadiran: 0,
    };

    if (penugasanIds.length === 0) {
      return {};
    }

    const sessions = await prisma.sesiKelasAktual.findMany({
      where: {
        sekolah_id: sekolahId,
        penugasan_mengajar_id: { in: penugasanIds },
      },
      select: {
        id: true,
        penugasan_mengajar_id: true,
        rombel_id: true,
        status: true,
        presensi_siswa: {
          select: { status: true },
        },
      },
    });

    const rombelIds = Array.from(new Set(sessions.map((s) => s.rombel_id)));
    const studentCounts =
      rombelIds.length > 0
        ? await prisma.penempatanRombel.groupBy({
            by: ["rombel_id"],
            where: {
              sekolah_id: sekolahId,
              rombel_id: { in: rombelIds },
              status: "AKTIF",
            },
            _count: { _all: true },
          })
        : [];

    const rombelStudentCountMap = new Map<string, number>();
    for (const row of studentCounts) {
      rombelStudentCountMap.set(row.rombel_id, row._count._all);
    }

    const sessionsByPenugasan = new Map<string, typeof sessions>();
    for (const s of sessions) {
      const list = sessionsByPenugasan.get(s.penugasan_mengajar_id);
      if (list) list.push(s);
      else sessionsByPenugasan.set(s.penugasan_mengajar_id, [s]);
    }

    const result: Record<string, typeof emptyStats> = {};
    for (const penugasanId of penugasanIds) {
      const list = sessionsByPenugasan.get(penugasanId);
      if (!list || list.length === 0) {
        result[penugasanId] = { ...emptyStats };
        continue;
      }

      const total_sesi_terjadwal = list.length;
      let total_sesi_selesai = 0;
      let total_presensi_diambil = 0;
      let percentageSum = 0;

      for (const s of list) {
        if (s.status === "SELESAI") total_sesi_selesai++;
        const records = s.presensi_siswa;
        if (records.length > 0) {
          total_presensi_diambil++;
          const totalSiswa = records.length || rombelStudentCountMap.get(s.rombel_id) || 0;
          let hadirCount = 0;
          for (const r of records) {
            if (r.status === "HADIR" || r.status === "TERLAMBAT" || r.status === "DISPENSASI") {
              hadirCount++;
            }
          }
          percentageSum += totalSiswa > 0 ? Math.round((hadirCount / totalSiswa) * 100) : 0;
        }
      }

      result[penugasanId] = {
        total_sesi_terjadwal,
        total_sesi_selesai,
        total_presensi_diambil,
        rata_rata_kehadiran:
          total_presensi_diambil > 0 ? Math.round(percentageSum / total_presensi_diambil) : 0,
      };
    }

    return result;
  }

  /**
   * Mengambil rekapitulasi kehadiran seluruh siswa pada satu penugasan mengajar rombel (M12).
   */
  async getClassAttendanceRecap(
    penugasanId: string,
    sekolahId: string
  ): Promise<ClassAttendanceRecapDTO> {
    const assignment = await prisma.penugasanMengajar.findFirst({
      where: { id: penugasanId, sekolah_id: sekolahId },
      include: {
        rombel: {
          include: {
            tingkat: true,
          },
        },
        mata_pelajaran: true,
        guru: true,
      },
    });

    if (!assignment) {
      throw new Error(`Penugasan mengajar dengan ID ${penugasanId} tidak ditemukan.`);
    }

    // Ambil seluruh sesi KBM aktual untuk penugasan ini
    const sessions = await prisma.sesiKelasAktual.findMany({
      where: {
        sekolah_id: sekolahId,
        penugasan_mengajar_id: penugasanId,
      },
      include: {
        presensi_siswa: true,
      },
      orderBy: {
        tanggal: "asc",
      },
    });

    // Sesi yang sudah tercatat presensinya
    const sessionsWithAttendance = sessions.filter((s) => s.presensi_siswa.length > 0);
    const total_sesi_terjadwal = sessions.length;
    const total_sesi_tercatat = sessionsWithAttendance.length;

    // Ambil seluruh siswa aktif di rombel penugasan ini
    const activePlacements = await prisma.penempatanRombel.findMany({
      where: {
        sekolah_id: sekolahId,
        rombel_id: assignment.rombel_id,
        status: "AKTIF",
      },
      include: {
        keikutsertaan: {
          include: {
            siswa: true,
          },
        },
      },
      orderBy: [{ nomor_absen: "asc" }, { keikutsertaan: { siswa: { nama_lengkap: "asc" } } }],
    });

    // Petakan data presensi per siswa_id
    const studentAttendanceMap = new Map<string, { status: string }[]>();
    for (const s of sessionsWithAttendance) {
      for (const p of s.presensi_siswa) {
        const list = studentAttendanceMap.get(p.siswa_id) || [];
        list.push({ status: p.status });
        studentAttendanceMap.set(p.siswa_id, list);
      }
    }

    let sumPercentages = 0;
    let jumlahPerluPerhatian = 0;

    const daftar_siswa: StudentClassAttendanceRecapItemDTO[] = activePlacements.map((p) => {
      const siswa = p.keikutsertaan.siswa;
      const records = studentAttendanceMap.get(siswa.id) || [];

      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alpha = 0;
      let dispensasi = 0;
      let terlambat = 0;

      for (const r of records) {
        const s = (r.status || "").toUpperCase();
        if (s === "HADIR") hadir++;
        else if (s === "SAKIT") sakit++;
        else if (s === "IZIN") izin++;
        else if (s === "ALPHA" || s === "ALPA") alpha++;
        else if (s === "DISPENSASI") dispensasi++;
        else if (s === "TERLAMBAT") terlambat++;
      }

      // Hitung persentase kehadiran: (Hadir + Terlambat + Dispensasi) / Total Sesi Tercatat
      // Jika belum ada sesi tercatat, persentase kehadiran 0 (belum ada KBM terlaksana)
      const effectivePresent = hadir + terlambat + dispensasi;
      const persentase =
        total_sesi_tercatat > 0 ? Math.round((effectivePresent / total_sesi_tercatat) * 100) : 0;

      if (total_sesi_tercatat > 0) {
        sumPercentages += persentase;
      }

      let status_evaluasi: EvaluationAttendanceStatus = "Belum Ada Sesi";
      if (total_sesi_tercatat > 0) {
        if (persentase < 75 || alpha >= 3) {
          status_evaluasi = "Perlu Perhatian";
          jumlahPerluPerhatian++;
        } else if (persentase < 85) {
          status_evaluasi = "Cukup";
        } else if (persentase < 95) {
          status_evaluasi = "Baik";
        } else {
          status_evaluasi = "Sangat Baik";
        }
      }

      return {
        siswa_id: siswa.id,
        nomor_absen: p.nomor_absen,
        nis: siswa.nis,
        nisn: siswa.nisn,
        nama_lengkap: siswa.nama_lengkap,
        foto_url: siswa.foto_url,
        hadir,
        sakit,
        izin,
        alpha,
        dispensasi,
        terlambat,
        total_sesi_tercatat,
        persentase_kehadiran: persentase,
        status_evaluasi,
      };
    });

    // Petakan sesi pertemuan beserta tanggal (DD/MM) dan status per siswa
    const sesi_pertemuan: ClassAttendanceSessionDateDTO[] = sessionsWithAttendance.map((s) => {
      const tanggalIso = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
      }).format(s.tanggal);
      const [, monthPart, dayPart] = tanggalIso.split("-");
      const statusPerSiswa: Record<string, string> = {};
      for (const p of s.presensi_siswa) {
        statusPerSiswa[p.siswa_id] = p.status;
      }

      return {
        sesi_id: s.id,
        tanggal_iso: tanggalIso,
        label_tanggal: `${dayPart}/${monthPart}`,
        bulan_key: tanggalIso.slice(0, 7),
        status_per_siswa: statusPerSiswa,
      };
    });

    const total_siswa = daftar_siswa.length;
    const rerata_kehadiran_kelas =
      total_sesi_tercatat > 0 && total_siswa > 0 ? Math.round(sumPercentages / total_siswa) : 0;

    return {
      penugasan_id: assignment.id,
      rombel_id: assignment.rombel_id,
      rombel_nama: assignment.rombel.nama,
      tingkat_nama: assignment.rombel.tingkat?.nama ?? null,
      mata_pelajaran_id: assignment.mata_pelajaran_id,
      mata_pelajaran_nama: assignment.mata_pelajaran.nama,
      mata_pelajaran_kode: assignment.mata_pelajaran.kode,
      guru_id: assignment.guru_id,
      guru_nama: assignment.guru.nama_lengkap,
      total_sesi_terjadwal,
      total_sesi_tercatat,
      total_siswa,
      rerata_kehadiran_kelas,
      jumlah_perlu_perhatian: jumlahPerluPerhatian,
      sesi_pertemuan,
      daftar_siswa,
    };
  }
}

export const attendanceRepository = new AttendanceRepository();
