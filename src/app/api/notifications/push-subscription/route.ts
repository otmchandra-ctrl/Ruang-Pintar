import { NextResponse } from "next/server";
import { getCurrentUser } from "@/shared/infrastructure/auth/auth-guard";
import { NotificationService } from "@/modules/notification/application/notification-service";
import { SavePushSubscriptionSchema } from "@/modules/notification/domain/notification-validation";
import { getPublicVapidKey } from "@/shared/lib/web-push";

const notificationService = new NotificationService();

export async function GET(): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const [subscribedCount, vapidPublicKey] = await Promise.all([
    notificationService.getPushSubscriptionCount(user.id),
    Promise.resolve(getPublicVapidKey()),
  ]);

  return NextResponse.json({
    subscribed: subscribedCount > 0,
    subscribedCount,
    vapidPublicKey,
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = SavePushSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(", ") },
      { status: 400 }
    );
  }

  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

  const saved = await notificationService.savePushSubscription({
    sekolah_id: user.sekolah_id ?? null,
    pengguna_id: user.id,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: userAgent,
  });

  return NextResponse.json({
    success: true,
    id: saved.id,
  });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let endpoint: string | undefined;
  try {
    const body = (await request.json()) as { endpoint?: unknown };
    if (typeof body?.endpoint === "string" && body.endpoint.trim()) {
      endpoint = body.endpoint.trim();
    }
  } catch {
    // Allow empty body to deactivate all push subscriptions for this user
  }

  const count = await notificationService.removePushSubscription(user.id, endpoint);
  return NextResponse.json({ success: true, deactivatedCount: count });
}
