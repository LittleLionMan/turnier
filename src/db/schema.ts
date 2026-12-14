import { relations } from "drizzle-orm";
import type { DrinkChoice } from "@/lib/constants";
import {
  boolean,
  date,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const event = pgTable("event", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  eventDate: date("event_date"),
  startTime: text("start_time"),
  location: text("location"),
  feeCents: integer("fee_cents").notNull().default(1000),
  paypalMeUrl: text("paypal_me_url"),
  whatsappGroupUrl: text("whatsapp_group_url"),
  paymentEnabled: boolean("payment_enabled").notNull().default(false),
  genderEnabled: boolean("gender_enabled").notNull().default(false),
  tournamentPublishedAt: timestamp("tournament_published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AdultGuestPreference = {
  food: FoodChoice | null;
  drinks: DrinkChoice[];
};

export type ChildGuestPreference = {
  food: FoodChoice | null;
};

export type GuestPreferences = {
  adults: AdultGuestPreference[];
  children: ChildGuestPreference[];
};

export const EMPTY_GUEST_PREFERENCES: GuestPreferences = { adults: [], children: [] };

export const genderEnum = pgEnum("gender", ["weiblich", "maennlich", "divers"]);
export const paymentStatusEnum = pgEnum("payment_status", ["offen", "bezahlt"]);
export const foodChoiceEnum = pgEnum("food_choice", ["fleisch", "vegetarisch", "vegan"]);

export const PHASE_KEYS = ["gruppe", "achtelfinale", "viertelfinale", "halbfinale", "platz3", "finale"] as const;

export type PhaseKey = (typeof PHASE_KEYS)[number];

export type PhaseTime = {
  halves: 1 | 2;
  halfMinutes: number;
  halftimeMinutes: number;
};

export type PhaseTimes = Record<PhaseKey, PhaseTime>;

export const DEFAULT_PHASE_TIMES: PhaseTimes = {
  gruppe: { halves: 1, halfMinutes: 15, halftimeMinutes: 0 },
  achtelfinale: { halves: 1, halfMinutes: 15, halftimeMinutes: 0 },
  viertelfinale: { halves: 1, halfMinutes: 15, halftimeMinutes: 0 },
  halbfinale: { halves: 2, halfMinutes: 10, halftimeMinutes: 3 },
  platz3: { halves: 2, halfMinutes: 10, halftimeMinutes: 3 },
  finale: { halves: 2, halfMinutes: 15, halftimeMinutes: 5 },
};

export const phaseEnum = pgEnum("phase", PHASE_KEYS);

export type TeamSource =
  | { kind: "team"; teamId: number }
  | { kind: "group"; group: number; place: number }
  | { kind: "winner"; code: string }
  | { kind: "loser"; code: string };

export const matchStatusEnum = pgEnum("match_status", ["geplant", "laeuft", "beendet"]);
export const programKindEnum = pgEnum("program_kind", ["programm", "turnier"]);
export const divisionEnum = pgEnum("division", ["gemischt", "herren", "damen"]);
export const tournamentFormatEnum = pgEnum("tournament_format", ["jeder_gegen_jeden", "gruppen_ko", "ko"]);
export const prospectStatusEnum = pgEnum("prospect_status", ["vorgeschlagen", "offen", "informiert", "angemeldet"]);
export const contactMethodEnum = pgEnum("contact_method", ["anruf", "nachricht", "persoenlich", "social_media"]);

export const prospect = pgTable("prospect", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => event.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  hint: text("hint"),
  status: prospectStatusEnum("status").notNull().default("vorgeschlagen"),
  suggestedById: text("suggested_by_id").references(() => user.id, { onDelete: "set null" }),
  informedById: text("informed_by_id").references(() => user.id, { onDelete: "set null" }),
  contactMethod: contactMethodEnum("contact_method"),
  contactNote: text("contact_note"),
  informedAt: timestamp("informed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const registration = pgTable(
  "registration",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    nickname: text("nickname"),
    activeFrom: integer("active_from"),
    activeTo: integer("active_to"),
    showPublicly: boolean("show_publicly").notNull().default(false),
    playsTournament: boolean("plays_tournament").notNull().default(false),
    positions: text("positions").array().notNull().default([]),
    gender: genderEnum("gender"),
    assignedDivision: divisionEnum("assigned_division"),
    insuranceAccepted: boolean("insurance_accepted").notNull().default(false),
    foodChoice: foodChoiceEnum("food_choice"),
    drinkChoices: text("drink_choices").array().notNull().default([]),
    guestAdults: integer("guest_adults").notNull().default(0),
    guestChildren: integer("guest_children").notNull().default(0),
    guestPreferences: jsonb("guest_preferences").$type<GuestPreferences>().notNull().default(EMPTY_GUEST_PREFERENCES),
    paymentStatus: paymentStatusEnum("payment_status").notNull().default("offen"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("registration_event_user_idx").on(table.eventId, table.userId)],
);

export const helperRole = pgTable("helper_role", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => event.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  exemptsFromFee: boolean("exempts_from_fee").notNull().default(false),
  maxCount: integer("max_count"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const registrationHelperRole = pgTable(
  "registration_helper_role",
  {
    registrationId: integer("registration_id")
      .notNull()
      .references(() => registration.id, { onDelete: "cascade" }),
    helperRoleId: integer("helper_role_id")
      .notNull()
      .references(() => helperRole.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.registrationId, table.helperRoleId] })],
);

export const programItem = pgTable("program_item", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => event.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  startTime: text("start_time"),
  title: text("title").notNull(),
  description: text("description"),
  kind: programKindEnum("kind").notNull().default("programm"),
  fieldCount: integer("field_count").notNull().default(1),
  gapMinutes: integer("gap_minutes").notNull().default(5),
  refereesPerMatch: integer("referees_per_match").notNull().default(2),
});

export const tournament = pgTable(
  "tournament",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    division: divisionEnum("division").notNull(),
    format: tournamentFormatEnum("format").notNull().default("gruppen_ko"),
    minTeamSize: integer("min_team_size").notNull().default(8),
    groupCount: integer("group_count").notNull().default(2),
    advancePerGroup: integer("advance_per_group").notNull().default(2),
    thirdPlaceMatch: boolean("third_place_match").notNull().default(false),
    phaseTimes: jsonb("phase_times").$type<PhaseTimes>().notNull().default(DEFAULT_PHASE_TIMES),
  },
  (table) => [uniqueIndex("tournament_event_division_idx").on(table.eventId, table.division)],
);

export const team = pgTable("team", {
  id: serial("id").primaryKey(),
  tournamentId: integer("tournament_id")
    .notNull()
    .references(() => tournament.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  name: text("name").notNull(),
  groupIndex: integer("group_index"),
  captainId: integer("captain_id").references(() => registration.id, { onDelete: "set null" }),
  captainElectedAt: timestamp("captain_elected_at", { withTimezone: true }),
});

export const captainVote = pgTable("captain_vote", {
  voterId: integer("voter_id")
    .primaryKey()
    .references(() => registration.id, { onDelete: "cascade" }),
  candidateId: integer("candidate_id")
    .notNull()
    .references(() => registration.id, { onDelete: "cascade" }),
  teamId: integer("team_id")
    .notNull()
    .references(() => team.id, { onDelete: "cascade" }),
});

export const teamMember = pgTable("team_member", {
  registrationId: integer("registration_id")
    .primaryKey()
    .references(() => registration.id, { onDelete: "cascade" }),
  teamId: integer("team_id")
    .notNull()
    .references(() => team.id, { onDelete: "cascade" }),
});

export const match = pgTable(
  "match",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournament.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    phase: phaseEnum("phase").notNull(),
    groupIndex: integer("group_index"),
    sequence: integer("sequence").notNull(),
    field: integer("field").notNull(),
    startMinute: integer("start_minute").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    homeSource: jsonb("home_source").$type<TeamSource>().notNull(),
    awaySource: jsonb("away_source").$type<TeamSource>().notNull(),
    homeTeamId: integer("home_team_id").references(() => team.id, { onDelete: "set null" }),
    awayTeamId: integer("away_team_id").references(() => team.id, { onDelete: "set null" }),
    timekeeperTeamId: integer("timekeeper_team_id").references(() => team.id, { onDelete: "set null" }),
    status: matchStatusEnum("status").notNull().default("geplant"),
    homeGoals: integer("home_goals").notNull().default(0),
    awayGoals: integer("away_goals").notNull().default(0),
    homeSevenMeters: integer("home_seven_meters"),
    awaySevenMeters: integer("away_seven_meters"),
    half: integer("half").notNull().default(1),
    clockSeconds: integer("clock_seconds").notNull().default(0),
    clockRunningSince: timestamp("clock_running_since", { withTimezone: true }),
  },
  (table) => [uniqueIndex("match_tournament_code_idx").on(table.tournamentId, table.code)],
);

export const matchReferee = pgTable(
  "match_referee",
  {
    matchId: integer("match_id")
      .notNull()
      .references(() => match.id, { onDelete: "cascade" }),
    registrationId: integer("registration_id")
      .notNull()
      .references(() => registration.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.registrationId] })],
);

export const registrationRelations = relations(registration, ({ one, many }) => ({
  user: one(user, { fields: [registration.userId], references: [user.id] }),
  event: one(event, { fields: [registration.eventId], references: [event.id] }),
  helperRoles: many(registrationHelperRole),
}));

export const registrationHelperRoleRelations = relations(registrationHelperRole, ({ one }) => ({
  registration: one(registration, {
    fields: [registrationHelperRole.registrationId],
    references: [registration.id],
  }),
  helperRole: one(helperRole, {
    fields: [registrationHelperRole.helperRoleId],
    references: [helperRole.id],
  }),
}));

export type Gender = (typeof genderEnum.enumValues)[number];
export type PaymentStatus = (typeof paymentStatusEnum.enumValues)[number];
export type FoodChoice = (typeof foodChoiceEnum.enumValues)[number];
export type Division = (typeof divisionEnum.enumValues)[number];
export type TournamentFormat = (typeof tournamentFormatEnum.enumValues)[number];
export type ProgramItemRow = typeof programItem.$inferSelect;
export type TournamentRow = typeof tournament.$inferSelect;
export type TeamRow = typeof team.$inferSelect;
export type MatchRow = typeof match.$inferSelect;
export type MatchStatus = (typeof matchStatusEnum.enumValues)[number];
export type ProspectStatus = (typeof prospectStatusEnum.enumValues)[number];
export type ContactMethod = (typeof contactMethodEnum.enumValues)[number];
export type EventRow = typeof event.$inferSelect;
export type RegistrationRow = typeof registration.$inferSelect;
export type HelperRoleRow = typeof helperRole.$inferSelect;
