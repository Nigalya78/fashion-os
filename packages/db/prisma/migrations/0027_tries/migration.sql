-- Counts sign-in tries where every copy of the apps can see them. Keys are fingerprints, so no email, phone or address is kept.
CREATE TABLE "Try" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Try_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "Try_endsAt_idx" ON "Try"("endsAt");
