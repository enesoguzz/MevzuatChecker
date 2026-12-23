import { redirect } from "next/navigation";

/** Yükleme formu tarama sayfasının içinde; eski bağlantılar oraya gider. */
export default function OldNewScanPage() {
  redirect("/taramalar");
}
