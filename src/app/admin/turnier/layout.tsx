import type { ReactNode } from "react";
import { SubNav } from "@/components/SubNav";

export default function TournamentAdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SubNav
        label="Turnierbereiche"
        secondary
        items={[
          { href: "/admin/turnier", label: "Regeln" },
          { href: "/admin/turnier/teams", label: "Teams" },
          { href: "/admin/turnier/spielplan", label: "Spielplan" },
          { href: "/admin/turnier/freigabe", label: "Freigabe" },
        ]}
      />
      {children}
    </>
  );
}
