"use client";

import * as React from "react";
import { BellRing, BellOff, CheckCircle2, Loader2, Smartphone } from "lucide-react";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushNotificationBannerProps {
  audienceLabel?: string;
}

export function PushNotificationBanner({
  audienceLabel = "tugas baru dan nilai terbit",
}: PushNotificationBannerProps) {
  const [status, setStatus] = React.useState<
    "checking" | "unsupported" | "ios-install-needed" | "denied" | "ready" | "active"
  >("checking");
  const [vapidPublicKey, setVapidPublicKey] = React.useState<string | null>(null);
  const [isBusy, setIsBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function inspectPushSupport() {
      if (typeof window === "undefined") return;

      const ua = navigator.userAgent || "";
      const isIos =
        /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
      const isStandalone =
        (typeof window.matchMedia === "function" &&
          window.matchMedia("(display-mode: standalone)").matches) ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;

      if (isIos && !isStandalone) {
        if (active) setStatus("ios-install-needed");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active) setStatus("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (active) setStatus("denied");
        return;
      }

      try {
        const res = await fetch("/api/notifications/push-subscription", { cache: "no-store" });
        if (!res.ok) {
          if (active) setStatus("unsupported");
          return;
        }
        const data = (await res.json()) as {
          subscribed?: boolean;
          vapidPublicKey?: string | null;
        };

        if (!data.vapidPublicKey) {
          if (active) setStatus("unsupported");
          return;
        }

        if (!active) return;
        setVapidPublicKey(data.vapidPublicKey);

        const reg = await navigator.serviceWorker.getRegistration();
        const existingSub = reg ? await reg.pushManager.getSubscription() : null;

        if (Notification.permission === "granted" && existingSub && data.subscribed) {
          setStatus("active");
        } else {
          setStatus("ready");
        }
      } catch {
        if (active) setStatus("unsupported");
      }
    }

    inspectPushSupport();
    return () => {
      active = false;
    };
  }, []);

  const handleEnable = async () => {
    if (!vapidPublicKey || isBusy) return;
    setIsBusy(true);
    setFeedback(null);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "ready");
        setFeedback("Izin notifikasi belum diberikan.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = subscription.toJSON();
      const endpoint = json.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;

      if (!endpoint || !p256dh || !auth) {
        setFeedback("Perangkat belum menghasilkan kunci langganan push yang valid.");
        return;
      }

      const res = await fetch("/api/notifications/push-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint,
          keys: { p256dh, auth },
        }),
      });

      if (!res.ok) {
        setFeedback("Gagal menyimpan langganan notifikasi perangkat.");
        return;
      }

      setStatus("active");
      setFeedback("Notifikasi HP aktif! Anda akan langsung diberi tahu saat ada pembaruan.");
    } catch {
      setFeedback("Tidak dapat mengaktifkan notifikasi di browser ini.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisable = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setFeedback(null);

    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint;

      if (sub) {
        await sub.unsubscribe().catch(() => undefined);
      }

      await fetch("/api/notifications/push-subscription", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(endpoint ? { endpoint } : {}),
      });

      setStatus("ready");
      setFeedback("Notifikasi perangkat dimatikan.");
    } catch {
      setFeedback("Gagal menonaktifkan notifikasi perangkat.");
    } finally {
      setIsBusy(false);
    }
  };

  if (status === "checking" || status === "unsupported") {
    return null;
  }

  if (status === "ios-install-needed") {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200">
        <Smartphone className="h-4 w-4 text-[#2563EB] shrink-0" />
        <span>
          Untuk menerima notifikasi {audienceLabel} di iPhone/iPad, tekan <strong>Bagikan</strong>{" "}
          lalu pilih <strong>Tambah ke Layar Utama</strong>.
        </span>
      </div>
    );
  }

  if (status === "denied") {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200">
        <BellOff className="h-4 w-4 text-amber-600 shrink-0" />
        <span>
          Izin notifikasi HP diblokir di browser Anda. Aktifkan izin notifikasi pada pengaturan
          situs untuk menerima info {audienceLabel}.
        </span>
      </div>
    );
  }

  if (status === "active") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50/85 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 text-xs">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-medium">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            <strong>Notifikasi HP Aktif</strong> — pemberitahuan {audienceLabel} akan langsung
            muncul di perangkat ini.
          </span>
        </div>
        <button
          type="button"
          onClick={handleDisable}
          disabled={isBusy}
          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {isBusy ? "Memproses..." : "Matikan"}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-blue-200/80 dark:border-blue-800/60 shadow-2xs">
      <div className="flex items-start sm:items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 shrink-0">
          <BellRing className="h-4 w-4" />
        </div>
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Aktifkan Notifikasi HP (PWA)
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {feedback ||
              `Terima pemberitahuan langsung di HP saat guru menerbitkan ${audienceLabel}.`}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleEnable}
        disabled={isBusy}
        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap min-h-[38px]"
      >
        {isBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <BellRing className="h-3.5 w-3.5" />
        )}
        <span>{isBusy ? "Mengaktifkan..." : "Aktifkan Notifikasi"}</span>
      </button>
    </div>
  );
}
