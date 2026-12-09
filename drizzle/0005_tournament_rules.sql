CREATE TYPE "public"."division" AS ENUM('gemischt', 'herren', 'damen');--> statement-breakpoint
CREATE TYPE "public"."program_kind" AS ENUM('programm', 'turnier');--> statement-breakpoint
CREATE TYPE "public"."tournament_format" AS ENUM('jeder_gegen_jeden', 'gruppen_ko', 'ko');--> statement-breakpoint
CREATE TABLE "program_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer NOT NULL,
	"position" integer NOT NULL,
	"start_time" text,
	"title" text NOT NULL,
	"description" text,
	"kind" "program_kind" DEFAULT 'programm' NOT NULL,
	"field_count" integer DEFAULT 1 NOT NULL,
	"gap_minutes" integer DEFAULT 5 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tournament" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer NOT NULL,
	"division" "division" NOT NULL,
	"format" "tournament_format" DEFAULT 'gruppen_ko' NOT NULL,
	"min_team_size" integer DEFAULT 8 NOT NULL,
	"group_count" integer DEFAULT 2 NOT NULL,
	"advance_per_group" integer DEFAULT 2 NOT NULL,
	"third_place_match" boolean DEFAULT false NOT NULL,
	"phase_times" jsonb DEFAULT '{"gruppe":{"halves":1,"halfMinutes":15,"halftimeMinutes":0},"achtelfinale":{"halves":1,"halfMinutes":15,"halftimeMinutes":0},"viertelfinale":{"halves":1,"halfMinutes":15,"halftimeMinutes":0},"halbfinale":{"halves":2,"halfMinutes":10,"halftimeMinutes":3},"platz3":{"halves":2,"halfMinutes":10,"halftimeMinutes":3},"finale":{"halves":2,"halfMinutes":15,"halftimeMinutes":5}}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "program_item" ADD CONSTRAINT "program_item_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament" ADD CONSTRAINT "tournament_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tournament_event_division_idx" ON "tournament" USING btree ("event_id","division");