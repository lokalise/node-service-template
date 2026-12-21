CREATE SCHEMA "post";
--> statement-breakpoint
CREATE SCHEMA "user";
--> statement-breakpoint
CREATE TABLE "post"."post" (
	"id" uuid PRIMARY KEY,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	"title" varchar(256) NOT NULL,
	"content" varchar,
	"published" boolean DEFAULT false,
	"author_id" varchar NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user"."profile" (
	"id" uuid PRIMARY KEY,
	"bio" varchar,
	"age" integer,
	"email" varchar NOT NULL,
	"user_id" uuid NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "user"."user" (
	"id" uuid PRIMARY KEY,
	"age" integer,
	"email" varchar NOT NULL,
	"name" varchar NOT NULL,
	"internal_note" varchar NOT NULL
);
--> statement-breakpoint
CREATE INDEX "author_id_idx" ON "post"."post" ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_email_unique" ON "user"."profile" ("email");--> statement-breakpoint
CREATE INDEX "profile_user_id_idx" ON "user"."profile" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_unique" ON "user"."user" ("email");--> statement-breakpoint
CREATE INDEX "user_name_idx" ON "user"."user" ("name");