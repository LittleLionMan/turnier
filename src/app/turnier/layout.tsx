import type { ReactNode } from "react";
import { SubNav, type SubNavItem } from "@/components/SubNav";
import { LiveRefresh } from "@/components/LiveRefresh";
import { isTournamentPublished, loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import styles from "./turnier.module.css";

export default async function TournamentLayout({ children }: { children: ReactNode }) {
  const access = await tournamentAccess();

  if (!access.allowed) {
    return (
      <div className="wrap-schmal seite">
        <h1>Turnier</h1>
        <p className="lead">
          Teams, Spielplan und Tabelle erscheinen hier, sobald das Orga-Team das Turnier nach dem Anmeldeschluss
          freigibt. Du bekommst dann eine Mail mit deinem Team.
        </p>
      </div>
    );
  }

  const view = await loadTournamentView(access);
  const items: SubNavItem[] = [
    { href: "/turnier", label: "Spielplan" },
    { href: "/turnier/tabelle", label: "Tabelle" },
    { href: "/turnier/teams", label: "Teams" },
  ];
  if (view.myTeam) items.push({ href: "/turnier/mein-team", label: view.myTeam.name });
  const anyLive = view.matches.some((row) => row.status === "laeuft");
  const underway = view.matches.some((row) => row.status === "beendet") && view.matches.some((row) => row.status === "geplant");

  return (
    <div className="wrap seite">
      <h1>Turnier</h1>
      {!isTournamentPublished(access.eventRow) && (
        <p className={`hinweis ${styles.vorschau}`}>
          Vorschau: Das Turnier ist noch nicht freigegeben. Diese Seite sehen nur Admins.
        </p>
      )}
      <SubNav label="Turnierbereiche" items={items} />
      <LiveRefresh intervalSeconds={anyLive ? 10 : underway ? 60 : null} />
      {children}
    </div>
  );
}
