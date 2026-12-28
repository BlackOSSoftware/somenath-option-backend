CREATE TABLE "broker_tokens" (
	"provider" text PRIMARY KEY NOT NULL,
	"access_token_enc" text NOT NULL,
	"account_id" text,
	"account_name" text,
	"expires_at" timestamp with time zone NOT NULL,
	"connected_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "broker_tokens" ADD CONSTRAINT "broker_tokens_connected_by_users_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;