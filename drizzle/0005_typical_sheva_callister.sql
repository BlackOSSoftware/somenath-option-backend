ALTER TABLE "users" ADD COLUMN "public_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_public_id_unique" ON "users" USING btree ("public_id");