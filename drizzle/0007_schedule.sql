CREATE TYPE "public"."phase" AS ENUM('gruppe', 'achtelfinale', 'viertelfinale', 'halbfinale', 'platz3', 'finale');--> statement-breakpoint
CREATE TABLE "match" (
	"id" serial PRIMARY KEY NOT NULL,
	"tournament_id" integer NOT NULL,
	"code" text NOT NULL,
	"phase" "phase" NOT NULL,
	"group_index" integer,
	"sequence" integer NOT NULL,
	"field" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"duration_minutes" integer NOT NULL,
	"home_source" jsonb NOT NULL,
	"away_source" jsonb NOT NULL,
	"home_team_id" integer,
	"away_team_id" integer,
	"timekeeper_team_id" integer
);
--> statement-breakpoint
CREATE TABLE "match_referee" (
	"match_id" integer NOT NULL,
	"registration_id" integer NOT NULL,
	CONSTRAINT "match_referee_match_id_registration_id_pk" PRIMARY KEY("match_id","registration_id")
);
--> statement-breakpoint
ALTER TABLE "program_item" ADD COLUMN "referees_per_match" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "team" ADD COLUMN "group_index" integer;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_tournament_id_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_home_team_id_team_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_away_team_id_team_id_fk" FOREIGN KEY ("away_team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match" ADD CONSTRAINT "match_timekeeper_team_id_team_id_fk" FOREIGN KEY ("timekeeper_team_id") REFERENCES "public"."team"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_referee" ADD CONSTRAINT "match_referee_match_id_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."match"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_referee" ADD CONSTRAINT "match_referee_registration_id_registration_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registration"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "match_tournament_code_idx" ON "match" USING btree ("tournament_id","code");