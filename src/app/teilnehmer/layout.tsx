import type { ReactNode } from "react";
import { SubNav } from "@/components/SubNav";
import { getCurrentEvent } from "@/lib/event";
import { prospectCounts } from "@/lib/prospects";
import { listRegistrations } from "@/lib/registrations";
import { getSessionUser } from "@/lib/session";

export default async function ParticipantsLayout({ children }: { children: ReactNode }) {
  const [eventRow, sessionUser] = await Promise.all([getCurrentEvent(), getSessionUser()]);
  const [entries, counts] = await Promise.all([
    listRegistrations(eventRow.id),
    sessionUser ? prospectCounts(eventRow.id) : null,
  ]);

  return (
    <div className="wrap seite">
      <h1>Wer ist dabei?</h1>
      <SubNav
        label="Bereiche"
        items={[
          { href: "/teilnehmer", label: "Dabei", count: entries.length },
          { href: "/teilnehmer/ehemalige", label: "Noch erreichen", count: counts?.open },
        ]}
      />
      {children}
    </div>
  );
}
