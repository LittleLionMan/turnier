CREATE TYPE "public"."match_status" AS ENUM('geplant', 'laeuft', 'beendet');--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "tournament_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "status" "match_status" DEFAULT 'geplant' NOT NULL;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "home_goals" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "away_goals" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "home_seven_meters" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "away_seven_meters" integer;