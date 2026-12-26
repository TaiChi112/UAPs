import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";
const SESSION_COOKIE_NAME =
  process.env.NEXT_PUBLIC_SESSION_COOKIE_NAME ?? "uaps_session";
const LOGOUT_REQUEST_TIMEOUT_MS = 15_000;

export async function POST() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    LOGOUT_REQUEST_TIMEOUT_MS,
  );

  try {
    const logoutResponse = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: sessionCookie
        ? {
            cookie: `${SESSION_COOKIE_NAME}=${sessionCookie.value}`,
          }
        : undefined,
      signal: controller.signal,
    });

    if (!logoutResponse.ok) {
      console.error(
        "[logout] API returned non-ok status:",
        logoutResponse.status,
      );
    }
  } catch (error) {
    console.error("[logout] API fetch error:", error);
  } finally {
    clearTimeout(timeoutId);
  }

  try {
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // Cookie store delete may not work in all server contexts
  }

  revalidatePath("/", "layout");

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE_NAME);

  return response;
}
