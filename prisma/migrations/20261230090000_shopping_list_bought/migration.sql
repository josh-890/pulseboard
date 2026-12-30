-- Shopping List (2026-12-30): "bought" and "done" per entry
ALTER TABLE "Set" ADD COLUMN "purchasedAt" TIMESTAMP(3), ADD COLUMN "shoppingDoneAt" TIMESTAMP(3);
ALTER TABLE "staging_set" ADD COLUMN "purchasedAt" TIMESTAMP(3), ADD COLUMN "shoppingDoneAt" TIMESTAMP(3);
