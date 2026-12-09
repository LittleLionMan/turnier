CREATE TABLE "captain_vote" (
	"voter_id" integer PRIMARY KEY NOT NULL,
	"candidate_id" integer NOT NULL,
	"team_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team" ADD COLUMN "captain_id" integer;--> statement-breakpoint
ALTER TABLE "team" ADD COLUMN "captain_elected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "captain_vote" ADD CONSTRAINT "captain_vote_voter_id_registration_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."registration"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captain_vote" ADD CONSTRAINT "captain_vote_candidate_id_registration_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."registration"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captain_vote" ADD CONSTRAINT "captain_vote_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_captain_id_registration_id_fk" FOREIGN KEY ("captain_id") REFERENCES "public"."registration"("id") ON DELETE set null ON UPDATE no action;