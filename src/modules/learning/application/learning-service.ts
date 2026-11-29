/**
 * Ruang Pintar — M11 Learning Application Service
 */

import { recordAuditEvent } from "@/shared/infrastructure/audit/audit-logger";
import { NotificationService } from "@/modules/notification/application/notification-service";
import {
  CreateAdministrasiInput,
  CreateLingkupMateriInput,
  CreateMateriInput,
  CreateTugasInput,
  CreateTujuanPembelajaranInput,
  LingkupMateriDTO,
  MateriPembelajaranDTO,
  TeacherClassCardDTO,
  TeacherClassWorkspaceDTO,
  TujuanPembelajaranDTO,
  UpdateAdministrasiInput,
  UpdateLingkupMateriInput,
  UpdateMateriInput,
  UpdateTujuanPembelajaranInput,
  AdministrasiPembelajaranDTO,
  DefinisiTugasDTO,
  CapaianPembelajaranDTO,
  CreateCapaianPembelajaranInput,
  UpdateCapaianPembelajaranInput,
  KriteriaKetercapaianTpDTO,
  UpsertKktpInput,
  CurriculumLineageNodeDTO,
  ClassActivityItemDTO,
} from "../domain/learning-types";
import {
  CreateAdministrasiSchema,
  CreateLingkupMateriSchema,
  CreateMateriSchema,
  CreateTugasSchema,
  CreateTujuanPembelajaranSchema,
  UpdateAdministrasiSchema,
  UpdateLingkupMateriSchema,
  UpdateMateriSchema,
  UpdateTujuanPembelajaranSchema,
  CreateCapaianPembelajaranSchema,
  UpdateCapaianPembelajaranSchema,
  UpsertKriteriaKetercapaianTpSchema,
} from "../domain/learning-validation";
import { LearningRepository, learningRepository } from "../infrastructure/learning-repository";
import {
  LingkupMateriNotFoundError,
  TeacherClassAccessDeniedError,
} from "../domain/learning-errors";

export class LearningService {
  constructor(
    private readonly repository: LearningRepository = learningRepository,
    private readonly notificationService: NotificationService = new NotificationService()
  ) {}

  /**
   * Mengambil daftar kelas yang diampu guru atau seluruh kelas (supervisi admin)
   */
  async listTeacherClasses(
    sekolahId: string,
    guruId?: string | null
  ): Promise<TeacherClassCardDTO[]> {
    return this.repository.listTeacherClasses(sekolahId, guruId);
  }

  /**
   * Mengambil daftar guru yang memiliki penugasan mengajar aktif
   */
  async listTeachersWithAssignments(sekolahId: string) {
    return this.repository.listTeachersWithAssignments(sekolahId);
  }

  /**
   * Mengambil detail Workspace Kelas Terpadu
   */
  async getClassWorkspace(
    penugasanId: string,
    sekolahId: string,
    actorGuruId?: string | null,
    isSuperAdmin: boolean = false
  ): Promise<TeacherClassWorkspaceDTO> {
    const workspace = await this.repository.getTeacherClassWorkspace(penugasanId, sekolahId);
    if (!workspace) {
      throw new Error(`Kelas dengan penugasan '${penugasanId}' tidak ditemukan.`);
    }

    // Akses guard: pastikan guru adalah pengampu kelas tersebut kecuali Super Admin / Staff
    if (!isSuperAdmin && actorGuruId && workspace.penugasan.guru_id !== actorGuruId) {
      throw new TeacherClassAccessDeniedError(
        `${workspace.penugasan.rombel_nama} - ${workspace.penugasan.mata_pelajaran_nama}`
      );
    }

    return workspace;
  }

  // ==========================================
  // LINGKUP MATERI (BAB)
  // ==========================================

  async createLingkupMateri(
    actorId: string,
    actorRole: string,
    input: CreateLingkupMateriInput
  ): Promise<LingkupMateriDTO> {
    const validated = CreateLingkupMateriSchema.parse(input);
    const created = await this.repository.createLingkupMateri(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "LINGKUP_MATERI",
      id_sumber: created.id,
      aksi: "CREATE_LINGKUP_MATERI",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateLingkupMateri(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string,
    input: UpdateLingkupMateriInput
  ): Promise<LingkupMateriDTO> {
    const validated = UpdateLingkupMateriSchema.parse(input);
    const updated = await this.repository.updateLingkupMateri(id, validated, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "LINGKUP_MATERI",
      id_sumber: id,
      aksi: "UPDATE_LINGKUP_MATERI",
      payload_sesudah: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async deleteLingkupMateri(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteLingkupMateri(id, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "LINGKUP_MATERI",
      id_sumber: id,
      aksi: "DELETE_LINGKUP_MATERI",
    });
  }

  // ==========================================
  // TUJUAN PEMBELAJARAN (TP)
  // ==========================================

  async createTujuanPembelajaran(
    actorId: string,
    actorRole: string,
    input: CreateTujuanPembelajaranInput
  ): Promise<TujuanPembelajaranDTO> {
    const validated = CreateTujuanPembelajaranSchema.parse(input);
    const created = await this.repository.createTujuanPembelajaran(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "TUJUAN_PEMBELAJARAN",
      id_sumber: created.id,
      aksi: "CREATE_TUJUAN_PEMBELAJARAN",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateTujuanPembelajaran(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string,
    input: UpdateTujuanPembelajaranInput
  ): Promise<TujuanPembelajaranDTO> {
    const validated = UpdateTujuanPembelajaranSchema.parse(input);
    const updated = await this.repository.updateTujuanPembelajaran(id, validated, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "TUJUAN_PEMBELAJARAN",
      id_sumber: id,
      aksi: "UPDATE_TUJUAN_PEMBELAJARAN",
      payload_sesudah: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async deleteTujuanPembelajaran(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteTujuanPembelajaran(id, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "TUJUAN_PEMBELAJARAN",
      id_sumber: id,
      aksi: "DELETE_TUJUAN_PEMBELAJARAN",
    });
  }

  // ==========================================
  // MATERI PEMBELAJARAN
  // ==========================================

  async createMateri(
    actorId: string,
    actorRole: string,
    input: CreateMateriInput
  ): Promise<MateriPembelajaranDTO> {
    const validated = CreateMateriSchema.parse(input);
    const created = await this.repository.createMateri(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "MATERI_PEMBELAJARAN",
      id_sumber: created.id,
      aksi: "CREATE_MATERI",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateMateri(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string,
    input: UpdateMateriInput
  ): Promise<MateriPembelajaranDTO> {
    const validated = UpdateMateriSchema.parse(input);
    const updated = await this.repository.updateMateri(id, validated, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "MATERI_PEMBELAJARAN",
      id_sumber: id,
      aksi: "UPDATE_MATERI",
      payload_sesudah: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async deleteMateri(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteMateri(id, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "MATERI_PEMBELAJARAN",
      id_sumber: id,
      aksi: "DELETE_MATERI",
    });
  }

  // ==========================================
  // TUGAS PEMBELAJARAN
  // ==========================================

  async createTugas(
    actorId: string,
    actorRole: string,
    input: CreateTugasInput
  ): Promise<DefinisiTugasDTO> {
    const validated = CreateTugasSchema.parse(input);
    const created = await this.repository.createTugas(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "DEFINISI_TUGAS",
      id_sumber: created.id,
      aksi: "CREATE_TUGAS",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    try {
      await this.notificationService.dispatchAssignmentPublishedNotifications({
        sekolah_id: validated.sekolah_id,
        penugasan_mengajar_id: validated.penugasan_mengajar_id,
        tugas_id: created.id,
        judul: created.judul,
        batas_waktu: validated.batas_waktu,
      });
    } catch {
      // Fail-safe delivery: kegagalan notifikasi tidak membatalkan pembuatan tugas
    }

    return created;
  }

  async deleteTugas(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteTugas(id, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "DEFINISI_TUGAS",
      id_sumber: id,
      aksi: "DELETE_TUGAS",
    });
  }

  // ==========================================
  // ADMINISTRASI PEMBELAJARAN (JURNAL KBM)
  // ==========================================

  async createAdministrasi(
    actorId: string,
    actorRole: string,
    input: CreateAdministrasiInput
  ): Promise<AdministrasiPembelajaranDTO> {
    const validated = CreateAdministrasiSchema.parse(input);
    const created = await this.repository.createAdministrasi(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "ADMINISTRASI_PEMBELAJARAN",
      id_sumber: created.id,
      aksi: "CREATE_ADMINISTRASI",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateAdministrasi(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string,
    input: UpdateAdministrasiInput
  ): Promise<AdministrasiPembelajaranDTO> {
    const validated = UpdateAdministrasiSchema.parse(input);
    const updated = await this.repository.updateAdministrasi(id, validated, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "ADMINISTRASI_PEMBELAJARAN",
      id_sumber: id,
      aksi: "UPDATE_ADMINISTRASI",
      payload_sesudah: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async deleteAdministrasi(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteAdministrasi(id, sekolahId);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "ADMINISTRASI_PEMBELAJARAN",
      id_sumber: id,
      aksi: "DELETE_ADMINISTRASI",
    });
  }

  // ==========================================
  // CAPAIAN PEMBELAJARAN (CP)
  // ==========================================

  async listCapaianPembelajaran(
    sekolahId: string,
    filter?: { mataPelajaranId?: string; faseId?: string; status?: string }
  ): Promise<CapaianPembelajaranDTO[]> {
    return this.repository.listCapaianPembelajaran(sekolahId, filter);
  }

  async getCapaianPembelajaranById(
    sekolahId: string,
    id: string
  ): Promise<CapaianPembelajaranDTO | null> {
    return this.repository.getCapaianPembelajaranById(sekolahId, id);
  }

  async createCapaianPembelajaran(
    actorId: string,
    actorRole: string,
    input: CreateCapaianPembelajaranInput
  ): Promise<CapaianPembelajaranDTO> {
    const validated = CreateCapaianPembelajaranSchema.parse(input);
    const created = await this.repository.createCapaianPembelajaran(validated);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "CAPAIAN_PEMBELAJARAN",
      id_sumber: created.id,
      aksi: "CREATE_CAPAIAN_PEMBELAJARAN",
      payload_sesudah: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateCapaianPembelajaran(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string,
    input: UpdateCapaianPembelajaranInput
  ): Promise<CapaianPembelajaranDTO> {
    const validated = UpdateCapaianPembelajaranSchema.parse(input);
    const updated = await this.repository.updateCapaianPembelajaran(sekolahId, id, validated);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "CAPAIAN_PEMBELAJARAN",
      id_sumber: id,
      aksi: "UPDATE_CAPAIAN_PEMBELAJARAN",
      payload_sesudah: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async deleteCapaianPembelajaran(
    actorId: string,
    actorRole: string,
    id: string,
    sekolahId: string
  ): Promise<void> {
    await this.repository.deleteCapaianPembelajaran(sekolahId, id);

    await recordAuditEvent({
      sekolah_id: sekolahId,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "CAPAIAN_PEMBELAJARAN",
      id_sumber: id,
      aksi: "DELETE_CAPAIAN_PEMBELAJARAN",
    });
  }

  // ==========================================
  // KRITERIA KETERCAPAIAN TP (KKTP)
  // ==========================================

  async getKktpByTpId(
    sekolahId: string,
    tujuanPembelajaranId: string
  ): Promise<KriteriaKetercapaianTpDTO | null> {
    return this.repository.getKktpByTpId(sekolahId, tujuanPembelajaranId);
  }

  async upsertKktp(
    actorId: string,
    actorRole: string,
    input: UpsertKktpInput
  ): Promise<KriteriaKetercapaianTpDTO> {
    const validated = UpsertKriteriaKetercapaianTpSchema.parse(input);
    const saved = await this.repository.upsertKktp(validated as UpsertKktpInput);

    await recordAuditEvent({
      sekolah_id: validated.sekolah_id,
      aktor_id: actorId,
      aktor_role: actorRole,
      tipe_sumber: "KRITERIA_KETERCAPAIAN_TP",
      id_sumber: saved.id,
      aksi: "UPSERT_KKTP",
      payload_sesudah: saved as unknown as Record<string, unknown>,
    });

    return saved;
  }

  // ==========================================
  // CURRICULUM LINEAGE
  // ==========================================

  async getCurriculumLineage(
    sekolahId: string,
    mataPelajaranId: string,
    penugasanMengajarId?: string
  ): Promise<CurriculumLineageNodeDTO[]> {
    return this.repository.getCurriculumLineage(sekolahId, mataPelajaranId, penugasanMengajarId);
  }

  // ==========================================
  // CLASS ACTIVITY FEED (RINGKASAN AKTUAL)
  // ==========================================

  async getClassActivityFeed(
    penugasanId: string,
    sekolahId: string,
    limit: number = 8
  ): Promise<ClassActivityItemDTO[]> {
    return this.repository.getClassActivityFeed(penugasanId, sekolahId, limit);
  }
}

export const learningService = new LearningService();
