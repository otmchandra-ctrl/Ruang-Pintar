-- CreateTable: langganan_push
CREATE TABLE IF NOT EXISTS "langganan_push" (
    "id" TEXT NOT NULL,
    "sekolah_id" TEXT,
    "pengguna_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "terakhir_sukses_pada" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "langganan_push_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "langganan_push_endpoint_key" ON "langganan_push"("endpoint");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "langganan_push_pengguna_id_aktif_idx" ON "langganan_push"("pengguna_id", "aktif");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "langganan_push_sekolah_id_idx" ON "langganan_push"("sekolah_id");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "langganan_push" ADD CONSTRAINT "langganan_push_sekolah_id_fkey" FOREIGN KEY ("sekolah_id") REFERENCES "sekolah"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "langganan_push" ADD CONSTRAINT "langganan_push_pengguna_id_fkey" FOREIGN KEY ("pengguna_id") REFERENCES "pengguna"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
