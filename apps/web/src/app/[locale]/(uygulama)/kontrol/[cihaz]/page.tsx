import { redirect } from "next/navigation";
import { checkPaths } from "@/server/wizard";

/** Cihaz adımı kaldırıldı; eski bağlantılar başlangıç ekranına gider. */
export default function OldOperationStep() {
  redirect(checkPaths.start());
}
