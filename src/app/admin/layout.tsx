import type { ReactNode } from "react";
import { SubNav } from "@/components/SubNav";
import { getCurrentEvent } from "@/lib/event";
import { prospectCounts } from "@/lib/prospects";
import { listRegistrations } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [entries, prospects] = await Promise.all([listRegistrations(eventRow.id), prospectCounts(eventRow.id)]);

  return (
    <div className="wrap seite">
      <h1>Admin</h1>
      <SubNav
        label="Adminbereiche"
        items={[
          { href: "/admin", label: "Überblick" },
          { href: "/admin/anmeldungen", label: "Anmeldungen", count: entries.length },
          { href: "/admin/ehemalige", label: "Ehemalige", count: prospects.pending > 0 ? prospects.pending : undefined },
          { href: "/admin/turnier", label: "Turnier" },
          { href: "/admin/kampfgericht", label: "Kampfgericht" },
          { href: "/admin/einstellungen", label: "Einstellungen" },
        ]}
      />
      {children}
    </div>
  );
}
