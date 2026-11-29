"use client";

import * as React from "react";
import Link from "next/link";
import { Award, Bell, BookOpen, CheckCheck, Megaphone, Sparkles, ArrowRight } from "lucide-react";
import {
  getNotificationSummaryAction,
  markNotificationReadAction,
} from "@/app/actions/notification-actions";
import { InAppNotificationItem } from "@/modules/notification/domain/notification-types";

export interface StudentNotificationsCardProps {
  initialItems?: InAppNotificationItem[];
  targetGradeHref?: string;
  targetTaskHref?: string;
}

function resolveNotificationDestination(
  item: InAppNotificationItem,
  targetTaskHref: string,
  targetGradeHref: string
): string {
  if (item.tipe === "TUGAS_BARU") return targetTaskHref;
  if (item.tipe === "NILAI_DITERBITKAN") return targetGradeHref;
  if (item.tipe === "PENGUMUMAN_BARU") return "/pengumuman";
  return "/dashboard";
}

function subscribeLocationSearch(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearchSnapshot() {
  return typeof window !== "undefined" ? window.location.search : "";
}

function getLocationSearchServerSnapshot() {
  return "";
}

function StudentNotificationsInner({
  initialItems,
  targetGradeHref = "/rapor-siswa",
  targetTaskHref = "/tugas-siswa",
}: StudentNotificationsCardProps) {
  const locationSearch = React.useSyncExternalStore(
    subscribeLocationSearch,
    getLocationSearchSnapshot,
    getLocationSearchServerSnapshot
  );
  const searchParams = React.useMemo(() => new URLSearchParams(locationSearch), [locationSearch]);
  const notifKind = searchParams.get("notif");
  const notifRef = searchParams.get("ref");

  const [items, setItems] = React.useState<InAppNotificationItem[]>(initialItems ?? []);
  const [loaded, setLoaded] = React.useState(Boolean(initialItems));

  React.useEffect(() => {
    if (initialItems) return;
    let mounted = true;
    getNotificationSummaryAction(8)
      .then((res) => {
        if (mounted && res.success && res.data) {
          const data = res.data as { items: InAppNotificationItem[] };
          setItems(data.items || []);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, [initialItems]);

  const relevantItems = React.useMemo(() => {
    return items
      .filter((item) => {
        if (!item.apakah_dibaca) return true;
        if (notifRef && item.data_tambahan?.includes(notifRef)) return true;
        return false;
      })
      .slice(0, 4);
  }, [items, notifRef]);

  const handleMarkRead = async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, apakah_dibaca: true } : n)));
    await markNotificationReadAction(id).catch(() => undefined);
  };

  const hasPushLandingBanner =
    (notifKind === "tugas" || notifKind === "nilai") && relevantItems.length === 0;

  if (!loaded && relevantItems.length === 0 && !hasPushLandingBanner) {
    return null;
  }

  if (relevantItems.length === 0 && !hasPushLandingBanner) {
    return null;
  }

  return (
    <section
      aria-label="Pemberitahuan Terbaru"
      className="rounded-3xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-blue-200/80 dark:border-blue-800/60 p-4 sm:p-5 shadow-sm space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Pemberitahuan Terbaru
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tugas baru dan nilai resmi yang baru diterbitkan guru
            </p>
          </div>
        </div>

        {(notifKind === "tugas" || notifKind === "nilai") && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-300 text-[11px] font-bold border border-blue-200/80 dark:border-blue-800/60 whitespace-nowrap">
            <Sparkles className="h-3 w-3" />
            <span>Dari Notifikasi HP</span>
          </span>
        )}
      </div>

      {hasPushLandingBanner ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {notifKind === "nilai"
                ? "Ada pembaruan nilai asesmen dari guru Anda"
                : "Ada tugas baru yang diterbitkan guru Anda"}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Klik tombol di samping untuk langsung melihat detailnya.
            </p>
          </div>
          <Link
            href={notifKind === "nilai" ? targetGradeHref : targetTaskHref}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            <span>{notifKind === "nilai" ? "Lihat Nilai" : "Buka Tugas"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {relevantItems.map((item) => {
            const isHighlighted = Boolean(notifRef && item.data_tambahan?.includes(notifRef));
            const destHref = resolveNotificationDestination(item, targetTaskHref, targetGradeHref);

            return (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-3 p-3.5 rounded-2xl border transition-all ${
                  isHighlighted
                    ? "bg-blue-50/85 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600 ring-2 ring-blue-500/20"
                    : "bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-white/10"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-white/10 shrink-0">
                    {item.tipe === "TUGAS_BARU" ? (
                      <BookOpen className="h-4 w-4 text-amber-600" />
                    ) : item.tipe === "NILAI_DITERBITKAN" ? (
                      <Award className="h-4 w-4 text-purple-600" />
                    ) : (
                      <Megaphone className="h-4 w-4 text-blue-600" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.judul}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                      {item.pesan}
                    </p>
                    <div className="pt-1 flex items-center gap-3">
                      <Link
                        href={destHref}
                        onClick={() => {
                          if (!item.apakah_dibaca) void handleMarkRead(item.id);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] dark:text-blue-400 hover:underline"
                      >
                        <span>
                          {item.tipe === "NILAI_DITERBITKAN"
                            ? "Lihat Nilai"
                            : item.tipe === "TUGAS_BARU"
                              ? "Kerjakan Tugas"
                              : "Buka Detail"}
                        </span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                      {!item.apakah_dibaca && (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(item.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <CheckCheck className="h-3 w-3" />
                          <span>Tandai Dibaca</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function StudentNotificationsCard(props: StudentNotificationsCardProps) {
  return (
    <React.Suspense fallback={null}>
      <StudentNotificationsInner {...props} />
    </React.Suspense>
  );
}
