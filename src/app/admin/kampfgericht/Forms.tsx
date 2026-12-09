"use client";

import { useActionState } from "react";
import { FieldError, FormMessage, invalidProps, SubmitButton, textValue } from "@/components/form-bits";
import type { FormState } from "@/lib/validation";
import { shiftScheduleAction } from "./actions";
import styles from "./page.module.css";

type ResultFormProps = {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  prefix: string;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  homeSevenMeters: number | null;
  awaySevenMeters: number | null;
  knockout: boolean;
  submitLabel: string;
};

export function ResultForm(props: ResultFormProps) {
  const [state, formAction] = useActionState(props.action, {
    status: "idle",
    values: {
      homeGoals: String(props.homeGoals),
      awayGoals: String(props.awayGoals),
      homeSevenMeters: props.homeSevenMeters === null ? "" : String(props.homeSevenMeters),
      awaySevenMeters: props.awaySevenMeters === null ? "" : String(props.awaySevenMeters),
    },
  } satisfies FormState);
  const errors = state.fieldErrors;
  const field = (name: string, label: string) => (
    <div className="feld">
      <label htmlFor={`${props.prefix}${name}`}>{label}</label>
      <input
        id={`${props.prefix}${name}`}
        name={name}
        type="number"
        inputMode="numeric"
        min={0}
        max={99}
        defaultValue={textValue(state.values, name)}
        {...invalidProps(errors, name, props.prefix)}
      />
      <FieldError errors={errors} name={name} idPrefix={props.prefix} />
    </div>
  );

  return (
    <form action={formAction} className={styles.ergebnis} noValidate>
      <FormMessage state={state} />
      <div className={styles.ergebnisFelder}>
        {field("homeGoals", props.homeName)}
        {field("awayGoals", props.awayName)}
      </div>
      {props.knockout && (
        <>
          <p className="feld-hilfe">7-m-Werfen, nur bei Unentschieden:</p>
          <div className={styles.ergebnisFelder}>
            {field("homeSevenMeters", `${props.homeName} (7 m)`)}
            {field("awaySevenMeters", `${props.awayName} (7 m)`)}
          </div>
        </>
      )}
      <SubmitButton label={props.submitLabel} pendingLabel="Wird gespeichert …" />
    </form>
  );
}

export function DelayForm() {
  const [state, formAction] = useActionState(shiftScheduleAction, { status: "idle" } satisfies FormState);
  return (
    <form action={formAction} className={styles.verzug} noValidate>
      <FormMessage state={state} />
      <div className="feld">
        <label htmlFor="verzug-minuten">Alle noch nicht angepfiffenen Spiele verschieben um (min)</label>
        <input
          id="verzug-minuten"
          name="minutes"
          type="number"
          inputMode="numeric"
          min={-60}
          max={120}
          placeholder="z. B. 10"
          {...invalidProps(state.fieldErrors, "minutes")}
        />
        <FieldError errors={state.fieldErrors} name="minutes" />
        <p className="feld-hilfe">Negative Werte ziehen die Spiele vor.</p>
      </div>
      <SubmitButton label="Verschieben" pendingLabel="Wird verschoben …" />
    </form>
  );
}
