"use client";

import { useActionState, useState } from "react";
import { checked, FieldError, FormMessage, invalidProps, SubmitButton, textValue } from "@/components/form-bits";
import type { PhaseKey, TournamentFormat } from "@/db/schema";
import {
  bracketSize,
  estimateTeams,
  FORMAT_OPTIONS,
  koTeamCount,
  PHASE_LABELS,
  phasesFor,
  type TeamEstimate,
} from "@/lib/tournament";
import type { FormState, RawFormValues } from "@/lib/validation";
import { addProgramItemAction, updateProgramItemAction, updateTournamentAction } from "./actions";
import styles from "./page.module.css";

type ProgramItemFormProps = {
  itemId?: number;
  isTournament?: boolean;
  initialValues?: RawFormValues;
};

export function ProgramItemForm({ itemId, isTournament = false, initialValues }: ProgramItemFormProps) {
  const [round, setRound] = useState(0);
  const action = itemId === undefined ? addProgramItemAction : updateProgramItemAction.bind(null, itemId);
  const [state, formAction] = useActionState(async (previous: FormState, formData: FormData) => {
    const result = await action(previous, formData);
    if (result.status === "success" && itemId === undefined) setRound((value) => value + 1);
    return result;
  }, { status: "idle", values: initialValues } satisfies FormState);
  const errors = state.fieldErrors;
  const values = state.values;
  const prefix = itemId === undefined ? "neu-" : `punkt-${itemId}-`;

  return (
    <form key={round} action={formAction} className={styles.formular} noValidate>
      <FormMessage state={state} />
      <div className={styles.zeitTitel}>
        <div className="feld">
          <label htmlFor={`${prefix}startTime`}>Uhrzeit</label>
          <input
            id={`${prefix}startTime`}
            name="startTime"
            type="time"
            defaultValue={textValue(values, "startTime")}
            {...invalidProps(errors, "startTime", prefix)}
          />
          <FieldError errors={errors} name="startTime" idPrefix={prefix} />
        </div>
        <div className="feld">
          <label htmlFor={`${prefix}title`}>Titel</label>
          <input
            id={`${prefix}title`}
            name="title"
            type="text"
            maxLength={80}
            placeholder="z. B. Siegerehrung"
            defaultValue={textValue(values, "title")}
            {...invalidProps(errors, "title", prefix)}
          />
          <FieldError errors={errors} name="title" idPrefix={prefix} />
        </div>
      </div>
      <div className="feld">
        <label htmlFor={`${prefix}description`}>Beschreibung (optional)</label>
        <textarea
          id={`${prefix}description`}
          name="description"
          rows={2}
          maxLength={300}
          defaultValue={textValue(values, "description")}
          {...invalidProps(errors, "description", prefix)}
        />
        <FieldError errors={errors} name="description" idPrefix={prefix} />
      </div>
      {isTournament && (
        <div className="zeile">
          <div className="feld">
            <label htmlFor={`${prefix}fieldCount`}>Spielfelder</label>
            <input
              id={`${prefix}fieldCount`}
              name="fieldCount"
              type="number"
              inputMode="numeric"
              min={1}
              max={6}
              defaultValue={textValue(values, "fieldCount")}
              {...invalidProps(errors, "fieldCount", prefix)}
            />
            <FieldError errors={errors} name="fieldCount" idPrefix={prefix} />
          </div>
          <div className="feld">
            <label htmlFor={`${prefix}gapMinutes`}>Pause zwischen den Spielen (min)</label>
            <input
              id={`${prefix}gapMinutes`}
              name="gapMinutes"
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              defaultValue={textValue(values, "gapMinutes")}
              {...invalidProps(errors, "gapMinutes", prefix)}
            />
            <FieldError errors={errors} name="gapMinutes" idPrefix={prefix} />
            <p className="feld-hilfe">Puffer für Wechsel und kleine Verzögerungen.</p>
          </div>
          <div className="feld">
            <label htmlFor={`${prefix}refereesPerMatch`}>Schiedsrichter pro Spiel</label>
            <select
              id={`${prefix}refereesPerMatch`}
              name="refereesPerMatch"
              defaultValue={textValue(values, "refereesPerMatch") || "2"}
            >
            <label htmlFor={`${prefix}refereesPerMatch`}>Schiedsrichter pro Spiel, höchstens</label>
              <option value="1">1</option>
              <option value="2">2</option>
            </select>
            <p className="feld-hilfe">Zwei gibt es nur, wenn dabei niemand mehr als zwei Spiele pfeifen muss.</p>
          </div>
        </div>
      )}
      <SubmitButton label={itemId === undefined ? "Programmpunkt hinzufügen" : "Speichern"} pendingLabel="Wird gespeichert …" />
    </form>
  );
}

function estimateSentence(estimate: TeamEstimate, minTeamSize: number): string {
  if (estimate.players === 0) return "Noch niemand hat sich fürs Turnier angemeldet.";
  if (estimate.teams === 0) return `${estimate.players} Spieler reichen noch nicht für ein Team mit mindestens ${minTeamSize}.`;
  const sizes =
    estimate.largeTeams === 0
      ? `je ${estimate.smallSize} Spieler`
      : estimate.largeTeams === estimate.teams
        ? `je ${estimate.smallSize + 1} Spieler`
        : `${estimate.teams - estimate.largeTeams} × ${estimate.smallSize} und ${estimate.largeTeams} × ${estimate.smallSize + 1} Spieler`;
  const reason =
    estimate.limitedBy === "torhueter" ? ` Begrenzt durch ${estimate.goalkeepers} Torhüter.` : "";
  return `Stand jetzt: ${estimate.players} Spieler, ${estimate.goalkeepers} Torhüter. Ergibt ${estimate.teams === 1 ? "1 Team" : `${estimate.teams} Teams`} (${sizes}).${reason}`;
}

type TournamentRulesFormProps = {
  tournamentId: number;
  initialValues: RawFormValues;
  pool: { players: number; goalkeepers: number };
};

export function TournamentRulesForm({ tournamentId, initialValues, pool }: TournamentRulesFormProps) {
  const [state, formAction] = useActionState(updateTournamentAction.bind(null, tournamentId), {
    status: "idle",
    values: initialValues,
  } satisfies FormState);
  const errors = state.fieldErrors;
  const values = { ...initialValues, ...state.values };
  const prefix = `turnier-${tournamentId}-`;

  const [format, setFormat] = useState<TournamentFormat>(
    (FORMAT_OPTIONS.find((option) => option.value === textValue(values, "format"))?.value ?? "gruppen_ko"),
  );
  const [minTeamSize, setMinTeamSize] = useState(Number(textValue(values, "minTeamSize")) || 8);
  const [groupCount, setGroupCount] = useState(Number(textValue(values, "groupCount")) || 2);
  const [advance, setAdvance] = useState(Number(textValue(values, "advancePerGroup")) || 2);
  const [thirdPlace, setThirdPlace] = useState(checked(values, "thirdPlaceMatch"));

  const estimate = estimateTeams(pool.players, pool.goalkeepers, minTeamSize);
  const koTeams = koTeamCount(format, estimate.teams, groupCount, advance);
  const phases = phasesFor(format, koTeams, thirdPlace);
  const groupsTooSmall = format === "gruppen_ko" && estimate.teams > 0 && estimate.teams < groupCount * (advance + 1);
  const byes = format === "ko" && estimate.teams > 1 ? bracketSize(estimate.teams) - estimate.teams : 0;

  return (
    <form action={formAction} className={styles.formular} noValidate>
      <FormMessage state={state} />

      <div className="feld">
        <span className="label" id={`${prefix}modus`}>
          Modus
        </span>
        <div className="kacheln" role="radiogroup" aria-labelledby={`${prefix}modus`}>
          {FORMAT_OPTIONS.map((option) => (
            <label key={option.value} className="haken">
              <input
                type="radio"
                name="format"
                value={option.value}
                checked={format === option.value}
                onChange={() => setFormat(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        <p className="feld-hilfe">{FORMAT_OPTIONS.find((option) => option.value === format)?.hint}</p>
      </div>

      <div className="feld">
        <label htmlFor={`${prefix}minTeamSize`}>Mindestgröße pro Team</label>
        <input
          id={`${prefix}minTeamSize`}
          name="minTeamSize"
          type="number"
          inputMode="numeric"
          min={2}
          max={30}
          value={minTeamSize}
          onChange={(event) => setMinTeamSize(Number(event.target.value))}
          {...invalidProps(errors, "minTeamSize", prefix)}
        />
        <FieldError errors={errors} name="minTeamSize" idPrefix={prefix} />
        <p className={styles.vorschau}>{estimateSentence(estimate, minTeamSize)}</p>
        {pool.players > 0 && pool.goalkeepers === 0 && (
          <p className="feld-fehler">Kein Torhüter angemeldet. Die Teamzahl richtet sich dann nur nach der Mindestgröße.</p>
        )}
      </div>

      {format === "gruppen_ko" ? (
        <div className="zeile">
          <div className="feld">
            <label htmlFor={`${prefix}groupCount`}>Gruppen</label>
            <input
              id={`${prefix}groupCount`}
              name="groupCount"
              type="number"
              inputMode="numeric"
              min={1}
              max={8}
              value={groupCount}
              onChange={(event) => setGroupCount(Number(event.target.value))}
              {...invalidProps(errors, "groupCount", prefix)}
            />
            <FieldError errors={errors} name="groupCount" idPrefix={prefix} />
          </div>
          <div className="feld">
            <label htmlFor={`${prefix}advancePerGroup`}>Weiter pro Gruppe</label>
            <input
              id={`${prefix}advancePerGroup`}
              name="advancePerGroup"
              type="number"
              inputMode="numeric"
              min={1}
              max={4}
              value={advance}
              onChange={(event) => setAdvance(Number(event.target.value))}
              {...invalidProps(errors, "advancePerGroup", prefix)}
            />
            <FieldError errors={errors} name="advancePerGroup" idPrefix={prefix} />
          </div>
        </div>
      ) : (
        <>
          <input type="hidden" name="groupCount" value={groupCount} />
          <input type="hidden" name="advancePerGroup" value={advance} />
        </>
      )}
      {groupsTooSmall && (
        <p className="feld-fehler">
          Mit {estimate.teams} Teams sind die Gruppen zu klein, damit {advance} pro Gruppe weiterkommen.
        </p>
      )}
      {byes > 0 && (
        <p className="feld-hilfe">
          {byes} {byes === 1 ? "Team bekommt" : "Teams bekommen"} in der ersten Runde ein Freilos.
        </p>
      )}

      {format !== "jeder_gegen_jeden" && (
        <label className="haken">
          <input
            type="checkbox"
            name="thirdPlaceMatch"
            checked={thirdPlace}
            onChange={(event) => setThirdPlace(event.target.checked)}
          />
          <span>Spiel um Platz 3</span>
        </label>
      )}
      {format === "jeder_gegen_jeden" && thirdPlace && <input type="hidden" name="thirdPlaceMatch" value="on" />}

      <fieldset className={styles.phasen}>
        <legend>Spielzeiten</legend>
        <p className="feld-hilfe">Unentschieden in der K.‑o.-Runde werden per 7‑m-Werfen entschieden.</p>
        {phases.map((phase) => (
          <PhaseFields key={phase} phase={phase} format={format} values={values} errors={errors} prefix={prefix} />
        ))}
      </fieldset>

      <SubmitButton label="Turnierregeln speichern" pendingLabel="Wird gespeichert …" />
    </form>
  );
}

type PhaseFieldsProps = {
  phase: PhaseKey;
  format: TournamentFormat;
  values: RawFormValues | undefined;
  errors: FormState["fieldErrors"];
  prefix: string;
};

function PhaseFields({ phase, format, values, errors, prefix }: PhaseFieldsProps) {
  const [halves, setHalves] = useState(textValue(values, `${phase}_halves`) === "2" ? "2" : "1");
  const label = phase === "gruppe" && format === "jeder_gegen_jeden" ? "Spiele" : PHASE_LABELS[phase];
  const id = (field: string) => `${prefix}${phase}-${field}`;

  return (
    <div className={styles.phase}>
      <span className={styles.phaseName}>{label}</span>
      <div className={styles.phaseFelder}>
        <div className="feld">
          <label htmlFor={id("halves")}>Halbzeiten</label>
          <select id={id("halves")} name={`${phase}_halves`} value={halves} onChange={(event) => setHalves(event.target.value)}>
            <option value="1">1</option>
            <option value="2">2</option>
          </select>
        </div>
        <div className="feld">
          <label htmlFor={id("halfMinutes")}>{halves === "2" ? "Minuten je Halbzeit" : "Minuten"}</label>
          <input
            id={id("halfMinutes")}
            name={`${phase}_halfMinutes`}
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            defaultValue={textValue(values, `${phase}_halfMinutes`)}
            {...invalidProps(errors, `${phase}_halfMinutes`, prefix)}
          />
          <FieldError errors={errors} name={`${phase}_halfMinutes`} idPrefix={prefix} />
        </div>
        {halves === "2" ? (
          <div className="feld">
            <label htmlFor={id("halftimeMinutes")}>Halbzeitpause</label>
            <input
              id={id("halftimeMinutes")}
              name={`${phase}_halftimeMinutes`}
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              defaultValue={textValue(values, `${phase}_halftimeMinutes`)}
              {...invalidProps(errors, `${phase}_halftimeMinutes`, prefix)}
            />
            <FieldError errors={errors} name={`${phase}_halftimeMinutes`} idPrefix={prefix} />
          </div>
        ) : (
          <input type="hidden" name={`${phase}_halftimeMinutes`} value="0" />
        )}
      </div>
    </div>
  );
}
