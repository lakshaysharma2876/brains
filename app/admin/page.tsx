import { notFound } from "next/navigation";
import { AdminPortal } from "@/components/admin/AdminPortal";

export default function AdminPage() {
  if (process.env.ENABLE_MISTY_OWNER_PORTAL !== "1") {
    notFound();
  }
  return <AdminPortal />;
}
