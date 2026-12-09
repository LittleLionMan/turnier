"use client";

import { useActionState } from "react";
import { FieldError, FormMessage, invalidProps, SubmitButton, textValue } from "@/components/form-bits";
import type { FormState } from "@/lib/validation";
import { renameTeamAction } from "../actions";
import styles from "../turnier.module.css";

export function RenameForm({ currentName }: { currentName: string }) {
  const [state, formAction] = useActionState(renameTeamAction, {
    status: "idle",
    values: { name: currentName },
  } satisfies FormState);

  return (
    <form action={formAction} className={styles.umbenennen} noValidate>
      <FormMessage state={state} />
      <div className="feld">
        <label htmlFor="team-name">Teamname</label>
        <input
          id="team-name"
          name="name"
          type="text"
          maxLength={30}
          autoComplete="off"
          defaultValue={textValue(state.values, "name")}
          {...invalidProps(state.fieldErrors, "name")}
        />
        <FieldError errors={state.fieldErrors} name="name" />
      </div>
      <SubmitButton label="Namen speichern" pendingLabel="Wird gespeichert …" />
    </form>
  );
}
