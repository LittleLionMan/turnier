ALTER TABLE "match" ADD COLUMN "half" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "clock_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "clock_running_since" timestamp with time zone;