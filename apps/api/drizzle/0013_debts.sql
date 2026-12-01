ALTER TYPE "public"."account_type" ADD VALUE 'debt';--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "due_on" date;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "due_notified_on" date;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "debt_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "debt_action" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_debt_id_accounts_id_fk" FOREIGN KEY ("debt_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_debt_id_idx" ON "transactions" USING btree ("debt_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_debt_both" CHECK (num_nonnulls("transactions"."debt_id", "transactions"."debt_action") in (0, 2));