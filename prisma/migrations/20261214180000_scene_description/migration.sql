-- Scene-description model S2a (2026-12-14): the Bildbeschreibung (photo or Szene description) with its people and
-- sentences, the Szenen of a session (assignment by hand, absent people, played roles, moods, the public frame) and
-- the played role pairs. Empty tables — nothing reads them before the switch; PhotoAct.descriptionId marks a cache row.

CREATE TYPE "SentenceLead" AS ENUM ('SOURCE', 'TARGET', 'BOTH');

ALTER TABLE "PhotoAct" ADD COLUMN     "descriptionId" TEXT;

ALTER TABLE "Session" ADD COLUMN     "scenePublicId" TEXT;

CREATE TABLE "IntensityPlayedRole" (
    "id" TEXT NOT NULL,
    "sideA" TEXT NOT NULL,
    "sideB" TEXT NOT NULL,
    "leads" TEXT,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityPlayedRole_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SessionScene" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT,
    "publicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionScene_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SceneAbsent" (
    "id" TEXT NOT NULL,
    "sceneId" TEXT NOT NULL,
    "contributionId" TEXT,
    "manPosition" INTEGER,

    CONSTRAINT "SceneAbsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ScenePlayed" (
    "id" TEXT NOT NULL,
    "sceneId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "aContributionId" TEXT,
    "aManPosition" INTEGER,
    "bContributionId" TEXT,
    "bManPosition" INTEGER,

    CONSTRAINT "ScenePlayed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SceneMood" (
    "sceneId" TEXT NOT NULL,
    "contributionId" TEXT NOT NULL,
    "moodId" TEXT NOT NULL,

    CONSTRAINT "SceneMood_pkey" PRIMARY KEY ("sceneId","contributionId")
);

CREATE TABLE "SceneAssignment" (
    "mediaItemId" TEXT NOT NULL,
    "sceneId" TEXT NOT NULL,

    CONSTRAINT "SceneAssignment_pkey" PRIMARY KEY ("mediaItemId")
);

CREATE TABLE "PhotoDescription" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "mediaItemId" TEXT,
    "sceneId" TEXT,
    "focusContributionId" TEXT,
    "focusSiteId" TEXT,
    "exposure" INTEGER,
    "details" INTEGER,
    "exposureChecked" BOOLEAN NOT NULL DEFAULT true,
    "publicId" TEXT,
    "templateId" TEXT,
    "anchors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sitsOff" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "stale" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotoDescription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DescriptionPerson" (
    "id" TEXT NOT NULL,
    "descriptionId" TEXT NOT NULL,
    "contributionId" TEXT,
    "manPosition" INTEGER,
    "aroused" BOOLEAN NOT NULL DEFAULT false,
    "visibleSigns" BOOLEAN NOT NULL DEFAULT false,
    "moodId" TEXT,
    "abuseStepId" TEXT,

    CONSTRAINT "DescriptionPerson_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DescriptionSentence" (
    "id" TEXT NOT NULL,
    "descriptionId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "fromContributionId" TEXT,
    "fromManPosition" INTEGER,
    "fromSomeone" BOOLEAN NOT NULL DEFAULT false,
    "fromSiteId" TEXT,
    "objectId" TEXT,
    "size" TEXT,
    "fluid" TEXT,
    "toContributionId" TEXT,
    "toManPosition" INTEGER,
    "toSiteId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "leads" "SentenceLead",
    "depth" TEXT,
    "manners" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "result" TEXT,
    "gradeStepId" TEXT,
    "extraOptionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sits" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DescriptionSentence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntensityPlayedRole_sideA_sideB_key" ON "IntensityPlayedRole"("sideA", "sideB");

CREATE UNIQUE INDEX "SessionScene_sessionId_number_key" ON "SessionScene"("sessionId", "number");

CREATE INDEX "SceneAbsent_sceneId_idx" ON "SceneAbsent"("sceneId");

CREATE INDEX "ScenePlayed_sceneId_idx" ON "ScenePlayed"("sceneId");

CREATE INDEX "ScenePlayed_roleId_idx" ON "ScenePlayed"("roleId");

CREATE INDEX "SceneAssignment_sceneId_idx" ON "SceneAssignment"("sceneId");

CREATE UNIQUE INDEX "PhotoDescription_mediaItemId_key" ON "PhotoDescription"("mediaItemId");

CREATE UNIQUE INDEX "PhotoDescription_sceneId_key" ON "PhotoDescription"("sceneId");

CREATE INDEX "PhotoDescription_sessionId_idx" ON "PhotoDescription"("sessionId");

CREATE INDEX "DescriptionPerson_descriptionId_idx" ON "DescriptionPerson"("descriptionId");

CREATE INDEX "DescriptionSentence_descriptionId_idx" ON "DescriptionSentence"("descriptionId");

CREATE INDEX "DescriptionSentence_actionId_idx" ON "DescriptionSentence"("actionId");

CREATE INDEX "PhotoAct_descriptionId_idx" ON "PhotoAct"("descriptionId");

ALTER TABLE "Session" ADD CONSTRAINT "Session_scenePublicId_fkey" FOREIGN KEY ("scenePublicId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_descriptionId_fkey" FOREIGN KEY ("descriptionId") REFERENCES "PhotoDescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SessionScene" ADD CONSTRAINT "SessionScene_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SessionScene" ADD CONSTRAINT "SessionScene_publicId_fkey" FOREIGN KEY ("publicId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SceneAbsent" ADD CONSTRAINT "SceneAbsent_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SceneAbsent" ADD CONSTRAINT "SceneAbsent_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ScenePlayed" ADD CONSTRAINT "ScenePlayed_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ScenePlayed" ADD CONSTRAINT "ScenePlayed_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "IntensityPlayedRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScenePlayed" ADD CONSTRAINT "ScenePlayed_aContributionId_fkey" FOREIGN KEY ("aContributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ScenePlayed" ADD CONSTRAINT "ScenePlayed_bContributionId_fkey" FOREIGN KEY ("bContributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SceneMood" ADD CONSTRAINT "SceneMood_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SceneMood" ADD CONSTRAINT "SceneMood_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SceneMood" ADD CONSTRAINT "SceneMood_moodId_fkey" FOREIGN KEY ("moodId") REFERENCES "IntensityMood"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SceneAssignment" ADD CONSTRAINT "SceneAssignment_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SceneAssignment" ADD CONSTRAINT "SceneAssignment_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "SessionScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_focusContributionId_fkey" FOREIGN KEY ("focusContributionId") REFERENCES "SessionContribution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_focusSiteId_fkey" FOREIGN KEY ("focusSiteId") REFERENCES "IntensitySite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_publicId_fkey" FOREIGN KEY ("publicId") REFERENCES "IntensityExtra"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoDescription" ADD CONSTRAINT "PhotoDescription_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "IntensityPreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DescriptionPerson" ADD CONSTRAINT "DescriptionPerson_descriptionId_fkey" FOREIGN KEY ("descriptionId") REFERENCES "PhotoDescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DescriptionPerson" ADD CONSTRAINT "DescriptionPerson_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DescriptionPerson" ADD CONSTRAINT "DescriptionPerson_moodId_fkey" FOREIGN KEY ("moodId") REFERENCES "IntensityMood"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DescriptionPerson" ADD CONSTRAINT "DescriptionPerson_abuseStepId_fkey" FOREIGN KEY ("abuseStepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_descriptionId_fkey" FOREIGN KEY ("descriptionId") REFERENCES "PhotoDescription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_fromContributionId_fkey" FOREIGN KEY ("fromContributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_fromSiteId_fkey" FOREIGN KEY ("fromSiteId") REFERENCES "IntensitySite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "IntensityObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_toContributionId_fkey" FOREIGN KEY ("toContributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_toSiteId_fkey" FOREIGN KEY ("toSiteId") REFERENCES "IntensitySite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DescriptionSentence" ADD CONSTRAINT "DescriptionSentence_gradeStepId_fkey" FOREIGN KEY ("gradeStepId") REFERENCES "IntensityStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
