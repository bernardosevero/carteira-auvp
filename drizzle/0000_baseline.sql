CREATE TYPE "public"."answer" AS ENUM('yes', 'no');--> statement-breakpoint
CREATE TYPE "public"."auvp_module" AS ENUM('finance', 'analytics', 'community', 'portfolio');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('BRL', 'USD');--> statement-breakpoint
CREATE TYPE "public"."indexer" AS ENUM('pre', 'ipca', 'cdi', 'selic');--> statement-breakpoint
CREATE TYPE "public"."mode" AS ENUM('questionnaire', 'manual');--> statement-breakpoint
CREATE TYPE "public"."questionnaire" AS ENUM('stocks', 'real_estate');--> statement-breakpoint
CREATE TYPE "public"."quote_status" AS ENUM('ok', 'error');--> statement-breakpoint
CREATE TYPE "public"."source" AS ENUM('B3', 'US', 'Crypto', 'Manual');--> statement-breakpoint
CREATE TYPE "public"."tag_field" AS ENUM('sector', 'exposure', 'tag');--> statement-breakpoint
CREATE TABLE "answers" (
	"asset_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"answer" "answer" NOT NULL,
	CONSTRAINT "answers_asset_id_question_id_pk" PRIMARY KEY("asset_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticker" text NOT NULL,
	"description" text,
	"type" text NOT NULL,
	"class_id" integer,
	"source" "source" NOT NULL,
	"quote_id" text,
	"currency" "currency" DEFAULT 'BRL' NOT NULL,
	"quantity" numeric DEFAULT 0 NOT NULL,
	"average_price" numeric,
	"manual_value" numeric,
	"manual_weight" numeric,
	"accepts_contribution" boolean DEFAULT true NOT NULL,
	"tag" text,
	"sector" text,
	"exposure" text,
	"imported_score" integer,
	"maturity_date" date,
	"purchase_date" date,
	"indexer" "indexer",
	"rate" numeric,
	"tax_exempt" boolean,
	"min_purchase" numeric,
	CONSTRAINT "assets_ticker_unique" UNIQUE("ticker")
);
--> statement-breakpoint
CREATE TABLE "auvp_credentials" (
	"module" "auvp_module" PRIMARY KEY NOT NULL,
	"ciphertext" text NOT NULL,
	"expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	"rejected_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "classes" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"target" numeric NOT NULL,
	"mode" "mode" NOT NULL,
	"questionnaire" "questionnaire",
	"sort_order" integer NOT NULL,
	"color" text,
	"min_purchase" numeric,
	CONSTRAINT "classes_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"questionnaire" "questionnaire" NOT NULL,
	"criterion" text NOT NULL,
	"text" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" text PRIMARY KEY NOT NULL,
	"price" numeric NOT NULL,
	"currency" "currency" NOT NULL,
	"provider" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"status" "quote_status" DEFAULT 'ok' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tag_limits" (
	"id" serial PRIMARY KEY NOT NULL,
	"field" "tag_field" NOT NULL,
	"value" text NOT NULL,
	"max_pct" numeric NOT NULL,
	CONSTRAINT "tag_limits_field_value_unique" UNIQUE("field","value")
);
--> statement-breakpoint
ALTER TABLE "answers" ADD CONSTRAINT "answers_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;