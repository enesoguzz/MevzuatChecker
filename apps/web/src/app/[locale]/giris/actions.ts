"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth";

export type SignInState = { error?: "invalidCredentials" | "signInFailed" } | null;

/** Yalnızca site içi yollara yönlendir (açık yönlendirme önlemi). */
function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function signInAction(_prev: SignInState, fd: FormData): Promise<SignInState> {
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  try {
    await getAuth().api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) {
      if (e.statusCode === 401) return { error: "invalidCredentials" };
      console.error("Giriş hatası", e.statusCode, e.message);
      return { error: "signInFailed" };
    }
    throw e;
  }
  redirect(safeNext(String(fd.get("next") ?? "/admin")));
}

export async function signOutAction(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/");
}
