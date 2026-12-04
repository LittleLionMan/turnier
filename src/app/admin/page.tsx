import type { Metadata } from "next";
import Link from "next/link";
import { POSITIONS } from "@/lib/constants";
import { eveningSummary, type ShoppingLine } from "@/lib/evening";
import { formatFee, getCurrentEvent, getHelperRoles } from "@/lib/event";
import { prospectCounts } from "@/lib/prospects";
import { amountDue, headcount, listRegistrations } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

function lineDetail(line: ShoppingLine): string | null {
  const parts = [
    line.viaDefault > 0 ? `${line.viaDefault} ohne Angabe` : null,
    line.viaGuests > 0 ? `${line.viaGuests} Begleitung` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? ` (davon ${parts.join(", ")})` : null;
}

type ShoppingListProps = {
  title: string;
  lines: ShoppingLine[];
  childrenLabel: string;
  childCount: number;
  childDetail?: string;
};

function ShoppingList({ title, lines, childrenLabel, childCount, childDetail }: ShoppingListProps) {
  return (
    <div>
      <h3>{title}</h3>
      <ul>
        {lines.map((line) => (
          <li key={line.value}>
            <span>
              {line.label}
              <span className="leise">{lineDetail(line)}</span>
            </span>
            <span>{line.count}</span>
          </li>
        ))}
        {childCount > 0 && (
          <li>
            <span>
              {childrenLabel}
              {childDetail && <span className="leise"> ({childDetail})</span>}
            </span>
            <span>{childCount}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

export default async function AdminPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [entries, helperRoles, prospects] = await Promise.all([
    listRegistrations(eventRow.id),
    getHelperRoles(eventRow.id, false),
    prospectCounts(eventRow.id),
  ]);
  const paid = entries.filter((entry) => entry.paymentState === "bezahlt");
  const exempt = entries.filter((entry) => entry.paymentState === "befreit");
  const open = entries.filter((entry) => entry.paymentState === "offen");
  const players = entries.filter((entry) => entry.playsTournament);
  const evening = eveningSummary(entries);
  const totalPeople = entries.reduce((sum, entry) => sum + headcount(entry), 0);
  const collectedCents = paid.reduce((sum, entry) => sum + amountDue(eventRow.feeCents, entry).totalCents, 0);

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="ueberblick-titel">
        <h2 id="ueberblick-titel">Zahlen</h2>
        <dl className={styles.zahlen}>
          <div>
            <dt>Anmeldungen</dt>
            <dd>{entries.length}</dd>
          </div>
          <div>
            <dt>Teilnehmer</dt>
            <dd>{totalPeople}</dd>
          </div>
          <div>
            <dt>Bezahlt</dt>
            <dd>{paid.length}</dd>
          </div>
          <div>
            <dt>Beitragsfrei</dt>
            <dd>{exempt.length}</dd>
          </div>
          <div>
            <dt>Offen</dt>
            <dd>{open.length}</dd>
          </div>
          <div>
            <dt>Eingenommen</dt>
            <dd>{formatFee(collectedCents)}</dd>
          </div>
          <div>
            <dt>Über die Liste gewonnen</dt>
            <dd>{prospects.recruited}</dd>
          </div>
        </dl>
        {(prospects.pending > 0 || open.length > 0) && (
          <ul className={styles.aufgaben}>
            {prospects.pending > 0 && (
              <li>
                <Link href="/teilnehmer/ehemalige">
                  {prospects.pending === 1
                    ? "1 Vorschlag wartet auf Freigabe"
                    : `${prospects.pending} Vorschläge warten auf Freigabe`}
                </Link>
              </li>
            )}
            {open.length > 0 && (
              <li>
                <Link href="/admin/anmeldungen?status=offen">
                  {open.length === 1 ? "1 Beitrag ist noch offen" : `${open.length} Beiträge sind noch offen`}
                </Link>
              </li>
            )}
          </ul>
        )}
        <div className={styles.verteilung}>
          <div>
            <h3>Spieler nach Position ({players.length})</h3>
            <ul>
              {POSITIONS.map((position) => (
                <li key={position}>
                  <span>{position}</span>
                  <span>{players.filter((entry) => entry.positions.includes(position)).length}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Helfer nach Rolle</h3>
            <ul>
              {helperRoles.map((role) => (
                <li key={role.id}>
                  <span>{role.label}</span>
                  <span>{entries.filter((entry) => entry.helperRoleIds.includes(role.id)).length}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className={styles.abschnitt} aria-labelledby="abend-titel">
        <h2 id="abend-titel">Einkaufsliste für den Abend</h2>
        <p className="leise">
          Erwachsene pro Wunsch, Begleitung eingeschlossen. Ohne Angabe zählt Fleisch und Bier, bei Kindern Fleisch.
          Bei Getränken sind Mehrfachnennungen möglich.
        </p>
        <div className={styles.verteilung}>
          <ShoppingList
            title="Essen"
            lines={evening.food}
            childrenLabel="Kinderportionen"
            childCount={evening.children.total}
            childDetail={evening.children.byFood.map((line) => `${line.count} ${line.label}`).join(", ")}
          />
          <ShoppingList
            title="Getränke"
            lines={evening.drinks}
            childrenLabel="Kinder (alkoholfrei)"
            childCount={evening.children.total}
          />
        </div>
      </section>
    </>
  );
}
