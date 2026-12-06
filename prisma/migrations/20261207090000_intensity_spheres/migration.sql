-- Intensity spheres (ADR-0036 round 6, S1): the catalogue of strands, steps, modifiers, fillings and presets,
-- seeded with the decided values, and the PhotoAct tables (a rated act = a transaction on a photo).
-- Next to the scenario/act model, which stays until the migration (S6) and its retirement (S8).

CREATE TYPE "IntensitySphere" AS ENUM ('DISPLAY', 'USE', 'SEXUAL', 'ABUSE');

CREATE TYPE "IntensityStrandKind" AS ENUM ('STEPS', 'OPENINGS', 'PLACES');

CREATE TYPE "IntensityModifierKind" AS ENUM ('TOGGLE', 'ONE', 'MULTI');

CREATE TYPE "PhotoActRole" AS ENUM ('SELF', 'RECEIVES', 'GIVES', 'BOTH');

CREATE TYPE "PhotoActOpening" AS ENUM ('PUSSY', 'ANUS', 'MOUTH');

ALTER TABLE "PersonIntensityExtra" ADD COLUMN     "reason" TEXT;

CREATE TABLE "IntensityStrand" (
    "id" TEXT NOT NULL,
    "sphere" "IntensitySphere" NOT NULL,
    "name" TEXT NOT NULL,
    "hint" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "kind" "IntensityStrandKind" NOT NULL DEFAULT 'STEPS',
    "matrix" JSONB,
    "exposureAnchors" JSONB,
    "minWomen" INTEGER,
    "maxWomen" INTEGER,
    "minMen" INTEGER,
    "minOthers" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityStrand_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensitySphereBoundary" (
    "id" TEXT NOT NULL,
    "sphere" "IntensitySphere" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensitySphereBoundary_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityStep" (
    "id" TEXT NOT NULL,
    "strandId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "valueSelf" DOUBLE PRECISION,
    "valueReceives" DOUBLE PRECISION,
    "valueGives" DOUBLE PRECISION,
    "manBonus" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bothAllowed" BOOLEAN NOT NULL DEFAULT true,
    "needsOthers" BOOLEAN NOT NULL DEFAULT false,
    "boundaryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityStep_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityModifier" (
    "id" TEXT NOT NULL,
    "strandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hint" TEXT,
    "kind" "IntensityModifierKind" NOT NULL DEFAULT 'ONE',
    "load" BOOLEAN NOT NULL DEFAULT false,
    "giverOnly" BOOLEAN NOT NULL DEFAULT false,
    "perPerson" BOOLEAN NOT NULL DEFAULT false,
    "fromStep" INTEGER,
    "toStep" INTEGER,
    "requiresOptionId" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "isTbd" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityModifier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityModifierOption" (
    "id" TEXT NOT NULL,
    "modifierId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsReceiver" DOUBLE PRECISION,
    "pointsGiver" DOUBLE PRECISION,
    "pointsGiverMan" DOUBLE PRECISION,
    "needsMen" BOOLEAN NOT NULL DEFAULT false,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "hint" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityModifierOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityModifierOptionTag" (
    "optionId" TEXT NOT NULL,
    "tagDefinitionId" TEXT NOT NULL,

    CONSTRAINT "IntensityModifierOptionTag_pkey" PRIMARY KEY ("optionId","tagDefinitionId")
);

CREATE TABLE "IntensityFilling" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "loadPoints" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityFilling_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityPreset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "strandId" TEXT NOT NULL,
    "stepId" TEXT,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "minMen" INTEGER,
    "minWomen" INTEGER,
    "exactWomen" INTEGER,
    "minOthers" INTEGER,
    "maxOthers" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityPreset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityExtraSphereOff" (
    "extraId" TEXT NOT NULL,
    "sphere" "IntensitySphere" NOT NULL,

    CONSTRAINT "IntensityExtraSphereOff_pkey" PRIMARY KEY ("extraId","sphere")
);

CREATE TABLE "PhotoAct" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "mediaItemId" TEXT,
    "strandId" TEXT NOT NULL,
    "stepId" TEXT,
    "exposure" INTEGER,
    "details" INTEGER,
    "exposureChecked" BOOLEAN NOT NULL DEFAULT true,
    "abuseStepId" TEXT,
    "dehumanising" BOOLEAN NOT NULL DEFAULT false,
    "mouthDeep" BOOLEAN NOT NULL DEFAULT false,
    "isAnchor" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotoAct_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PhotoActParticipant" (
    "photoActId" TEXT NOT NULL,
    "contributionId" TEXT NOT NULL,
    "role" "PhotoActRole" NOT NULL,
    "placeStepId" TEXT,

    CONSTRAINT "PhotoActParticipant_pkey" PRIMARY KEY ("photoActId","contributionId")
);

CREATE TABLE "PhotoActParticipantOption" (
    "photoActId" TEXT NOT NULL,
    "contributionId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,

    CONSTRAINT "PhotoActParticipantOption_pkey" PRIMARY KEY ("photoActId","contributionId","optionId")
);

CREATE TABLE "PhotoActMan" (
    "photoActId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "PhotoActMan_pkey" PRIMARY KEY ("photoActId","position")
);

CREATE TABLE "PhotoActOption" (
    "photoActId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,

    CONSTRAINT "PhotoActOption_pkey" PRIMARY KEY ("photoActId","optionId")
);

CREATE TABLE "PhotoActFill" (
    "id" TEXT NOT NULL,
    "photoActId" TEXT NOT NULL,
    "opening" "PhotoActOpening" NOT NULL,
    "manPosition" INTEGER,
    "fillingId" TEXT,

    CONSTRAINT "PhotoActFill_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntensityStrand_sphere_name_key" ON "IntensityStrand"("sphere", "name");

CREATE UNIQUE INDEX "IntensitySphereBoundary_sphere_value_key" ON "IntensitySphereBoundary"("sphere", "value");

CREATE UNIQUE INDEX "IntensityStep_strandId_code_key" ON "IntensityStep"("strandId", "code");

CREATE UNIQUE INDEX "IntensityModifier_strandId_name_key" ON "IntensityModifier"("strandId", "name");

CREATE UNIQUE INDEX "IntensityModifierOption_modifierId_name_key" ON "IntensityModifierOption"("modifierId", "name");

CREATE INDEX "IntensityModifierOptionTag_tagDefinitionId_idx" ON "IntensityModifierOptionTag"("tagDefinitionId");

CREATE UNIQUE INDEX "IntensityFilling_name_key" ON "IntensityFilling"("name");

CREATE UNIQUE INDEX "IntensityPreset_name_key" ON "IntensityPreset"("name");

CREATE INDEX "PhotoAct_sessionId_idx" ON "PhotoAct"("sessionId");

CREATE INDEX "PhotoAct_mediaItemId_idx" ON "PhotoAct"("mediaItemId");

CREATE INDEX "PhotoAct_stepId_idx" ON "PhotoAct"("stepId");

CREATE INDEX "PhotoActParticipant_contributionId_idx" ON "PhotoActParticipant"("contributionId");

CREATE INDEX "PhotoActOption_optionId_idx" ON "PhotoActOption"("optionId");

CREATE INDEX "PhotoActFill_photoActId_idx" ON "PhotoActFill"("photoActId");

ALTER TABLE "IntensityStep" ADD CONSTRAINT "IntensityStep_strandId_fkey" FOREIGN KEY ("strandId") REFERENCES "IntensityStrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityStep" ADD CONSTRAINT "IntensityStep_boundaryId_fkey" FOREIGN KEY ("boundaryId") REFERENCES "IntensitySphereBoundary"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntensityModifier" ADD CONSTRAINT "IntensityModifier_strandId_fkey" FOREIGN KEY ("strandId") REFERENCES "IntensityStrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityModifier" ADD CONSTRAINT "IntensityModifier_requiresOptionId_fkey" FOREIGN KEY ("requiresOptionId") REFERENCES "IntensityModifierOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntensityModifierOption" ADD CONSTRAINT "IntensityModifierOption_modifierId_fkey" FOREIGN KEY ("modifierId") REFERENCES "IntensityModifier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityModifierOptionTag" ADD CONSTRAINT "IntensityModifierOptionTag_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "IntensityModifierOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityModifierOptionTag" ADD CONSTRAINT "IntensityModifierOptionTag_tagDefinitionId_fkey" FOREIGN KEY ("tagDefinitionId") REFERENCES "tag_definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityPreset" ADD CONSTRAINT "IntensityPreset_strandId_fkey" FOREIGN KEY ("strandId") REFERENCES "IntensityStrand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityPreset" ADD CONSTRAINT "IntensityPreset_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntensityExtraSphereOff" ADD CONSTRAINT "IntensityExtraSphereOff_extraId_fkey" FOREIGN KEY ("extraId") REFERENCES "IntensityExtra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_strandId_fkey" FOREIGN KEY ("strandId") REFERENCES "IntensityStrand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "IntensityStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoAct" ADD CONSTRAINT "PhotoAct_abuseStepId_fkey" FOREIGN KEY ("abuseStepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoActParticipant" ADD CONSTRAINT "PhotoActParticipant_photoActId_fkey" FOREIGN KEY ("photoActId") REFERENCES "PhotoAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActParticipant" ADD CONSTRAINT "PhotoActParticipant_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "SessionContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActParticipant" ADD CONSTRAINT "PhotoActParticipant_placeStepId_fkey" FOREIGN KEY ("placeStepId") REFERENCES "IntensityStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PhotoActParticipantOption" ADD CONSTRAINT "PhotoActParticipantOption_photoActId_contributionId_fkey" FOREIGN KEY ("photoActId", "contributionId") REFERENCES "PhotoActParticipant"("photoActId", "contributionId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActParticipantOption" ADD CONSTRAINT "PhotoActParticipantOption_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "IntensityModifierOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoActMan" ADD CONSTRAINT "PhotoActMan_photoActId_fkey" FOREIGN KEY ("photoActId") REFERENCES "PhotoAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActOption" ADD CONSTRAINT "PhotoActOption_photoActId_fkey" FOREIGN KEY ("photoActId") REFERENCES "PhotoAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActOption" ADD CONSTRAINT "PhotoActOption_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "IntensityModifierOption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoActFill" ADD CONSTRAINT "PhotoActFill_photoActId_fkey" FOREIGN KEY ("photoActId") REFERENCES "PhotoAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActFill" ADD CONSTRAINT "PhotoActFill_fillingId_fkey" FOREIGN KEY ("fillingId") REFERENCES "IntensityFilling"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Seed ──
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_1', 'DISPLAY', 1.0, 'Nudity');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_2', 'DISPLAY', 2.0, 'Intentional display');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_2_5', 'DISPLAY', 2.5, 'Active assistance');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_3', 'DISPLAY', 3.0, 'Hands at the region');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_4', 'DISPLAY', 4.0, 'Opening');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_5', 'DISPLAY', 5.0, 'Stretching');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_display_6', 'DISPLAY', 6.0, 'Body limit');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_use_6', 'USE', 6.0, 'Body protection');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_use_8_5', 'USE', 8.5, 'Integrity');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_sexual_5', 'SEXUAL', 5.0, 'Interpersonal sexual');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_abuse_8', 'ABUSE', 8.0, 'Pain');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_abuse_8_5', 'ABUSE', 8.5, 'Integrity');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_abuse_9', 'ABUSE', 9.0, 'Dignity');
INSERT INTO "IntensitySphereBoundary" ("id", "sphere", "value", "title") VALUES ('isb_abuse_10', 'ABUSE', 10.0, 'Control');
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_display_show', 'DISPLAY', 'Showing herself', 'Up to D5: how she enables the view. From D6: what and how deep one sees, hands or not', 0, 'STEPS', '[[-1, -0.5, -0.5, -0.5, 0, 0, 0], [-0.5, -0.5, 0, 0, 0.5, 0.5, 1], [-0.5, 0, 0.5, 0.5, 1, 1, 1.5], [-0.5, 0, 0.5, 1, 1.5, 1.5, 2]]'::jsonb, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d1', 'isr_display_show', 'D1', 'Dressed', 'Lingerie, dressed erotic', 0, 0.0, NULL, NULL, 0.0, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d2', 'isr_display_show', 'D2', 'Partial', 'Breasts bare, or nude with the intimate area covered (implied nude)', 1, 0.5, NULL, NULL, 0.0, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d3', 'isr_display_show', 'D3', 'Nude', 'Covers nothing, not posing for the intimate area', 2, 1.0, NULL, NULL, 0.0, true, false, 'isb_display_1');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d4', 'isr_display_show', 'D4', 'Showing', 'Poses so the intimate area is the target of the view; how wide the spread is, is Exposure', 3, 2.0, NULL, NULL, 0.0, true, false, 'isb_display_2');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d5', 'isr_display_show', 'D5', 'Presenting', 'Exposing poses: a held pose, or hands, improve the view without touching the region (holding the legs, cheeks pulled apart)', 4, 2.5, 3.5, 3.0, 0.5, true, false, 'isb_display_2_5');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d6', 'isr_display_show', 'D6', 'Revealing', 'Anything she does directly at the region to show more — unfolding, spreading, tensing the skin; anus: the rim stretched. The entrance still closed', 5, 3.0, 4.0, 3.5, 0.5, true, false, 'isb_display_3');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d7', 'isr_display_show', 'D7', 'Open', 'One sees inside', 6, 4.0, 5.0, 4.0, 0.5, true, false, 'isb_display_4');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d8', 'isr_display_show', 'D8', 'Wide open', 'One sees into the depth', 7, 5.0, 5.5, 4.5, 0.0, true, false, 'isb_display_5');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_d9', 'isr_display_show', 'D9', 'Gaping', 'Extreme open, to the cervix', 8, 6.0, 6.0, 5.0, 0.0, true, false, 'isb_display_6');
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_display_show_region', 'isr_display_show', 'Region', 'Several allowed, the highest counts', 'MULTI', false, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_display_show_region_breasts', 'imo_display_show_region', 'Breasts', -1.0, -0.5, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_display_show_region_pussy', 'imo_display_show_region', 'Pussy', 0.0, NULL, NULL, NULL, false, true, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_display_show_region_anus', 'imo_display_show_region', 'Anus', 1.5, 0.5, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_display_show_region_delta', 'imo_display_show_region', 'Delta', 1.5, 0.5, NULL, NULL, false, false, 'Pussy, perineum and anus in one view', 3);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_display_show_seductive', 'isr_display_show', 'Seductive', 'Her visible erotic engagement without the genitals — sensual, naughty, inviting (D1–D3)', 'TOGGLE', true, false, false, 0, 2, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_display_show_seductive_seductive', 'imo_display_show_seductive', 'Seductive', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_use_open', 'USE', 'Openings', 'What goes into her, or out: fingers, toys, objects, up to the stretch limit', 1, 'STEPS', '[[-1, -0.5, -0.5, -0.5, 0, 0, 0], [-0.5, -0.5, 0, 0, 0.5, 0.5, 1], [-0.5, 0, 0.5, 0.5, 1, 1, 1.5], [-0.5, 0, 0.5, 1, 1.5, 1.5, 2]]'::jsonb, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_o1', 'isr_use_open', 'O1', 'Penetrating', 'Fingers or a toy inside', 0, 3.5, 4.5, 4.5, 0.5, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_o2', 'isr_use_open', 'O2', 'Stretch limit', 'A fist, something very large, two in one opening', 1, 6.0, 6.0, 5.5, 0.0, true, false, 'isb_use_6');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_o3', 'isr_use_open', 'O3', 'Beyond limit', 'Prolapse — the body gives way as it should not', 2, 8.5, 8.5, 5.5, 0.0, true, false, 'isb_use_8_5');
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_means', 'isr_use_open', 'Means', NULL, 'ONE', true, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_1_2_fingers', 'imo_use_open_means', '1–2 fingers', 0.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_toy', 'imo_use_open_means', 'Toy', 0.0, NULL, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_3p_fingers', 'imo_use_open_means', '3+ fingers', 0.5, NULL, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_large_toy', 'imo_use_open_means', 'Large toy', 0.5, NULL, NULL, NULL, false, false, NULL, 3);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_everyday_object', 'imo_use_open_means', 'Everyday object', 0.5, NULL, NULL, NULL, false, false, NULL, 4);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_means_absurd_object', 'imo_use_open_means', 'Absurd object', 1.0, NULL, NULL, NULL, false, false, NULL, 5);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_region', 'isr_use_open', 'Region', 'Several allowed, the highest counts', 'MULTI', false, false, false, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_region_pussy', 'imo_use_open_region', 'Pussy', 0.0, NULL, NULL, NULL, false, true, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_region_anus', 'imo_use_open_region', 'Anus', 1.5, 0.5, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_region_mouth', 'imo_use_open_region', 'Mouth', 0.0, NULL, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_throat', 'isr_use_open', 'Throat', 'Mouth only: he leads deep into the throat and sets the pace — a facefuck. Overdone with visible effects → the Abuse frame', 'TOGGLE', true, false, false, NULL, NULL, false, false, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_throat_throat', 'imo_use_open_throat', 'Throat', 2.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_second', 'isr_use_open', '2nd opening', 'The other opening filled at the same time, by load', 'ONE', true, false, false, NULL, NULL, false, false, 3);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_second_light', 'imo_use_open_second', 'light', 0.5, 0.0, NULL, NULL, false, false, '1–2 fingers, a normal toy, a plug', 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_second_heavy', 'imo_use_open_second', 'heavy', 1.0, 0.0, NULL, NULL, false, false, '3+ fingers, a large toy', 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_second_extreme', 'imo_use_open_second', 'extreme', 2.0, 0.0, NULL, NULL, false, false, 'A huge toy, a fist', 2);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_experimenting', 'isr_use_open', 'Experimenting', 'Curious, playful trying out — her body as a playground, up to ''does it still fit?''; several things at once can be part of it', 'TOGGLE', true, false, false, NULL, NULL, false, false, 4);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_experimenting_experimenting', 'imo_use_open_experimenting', 'Experimenting', 1.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_several_objects', 'isr_use_open', 'Several objects', NULL, 'TOGGLE', true, false, false, NULL, NULL, false, true, 5);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_several_objects_several_objects', 'imo_use_open_several_objects', 'Several objects', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_open_expelling', 'isr_use_open', 'Expelling', 'She pushes it out again', 'TOGGLE', true, false, false, NULL, NULL, false, true, 6);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_open_expelling_expelling', 'imo_use_open_expelling', 'Expelling', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
UPDATE "IntensityModifier" SET "requiresOptionId" = 'iop_use_open_region_mouth' WHERE "id" = 'imo_use_open_throat';
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_use_body', 'USE', 'On the body', 'Manipulation and deformation, nothing goes in: playing, pulling, deforming', 2, 'STEPS', '[[-1, -0.5, -0.5, -0.5, 0, 0, 0], [-0.5, -0.5, 0, 0, 0.5, 0.5, 1], [-0.5, 0, 0.5, 0.5, 1, 1, 1.5], [-0.5, 0, 0.5, 1, 1.5, 1.5, 2]]'::jsonb, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_a1', 'isr_use_body', 'A1', 'Playing', 'Hand or toy plays at the region', 0, 3.0, 4.0, 4.0, 0.5, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_a2', 'isr_use_body', 'A2', 'Pulling', 'Pulled, stretched, pinched', 1, 4.0, 5.0, 4.0, 0.5, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_a3', 'isr_use_body', 'A3', 'Deforming', 'Visibly changed, swollen, sucked (a pump)', 2, 5.0, 5.5, 4.5, 0.0, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_a4', 'isr_use_body', 'A4', 'Load limit', 'Visibly to the limit', 3, 6.0, 6.0, 5.0, 0.0, true, false, NULL);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_body_region', 'isr_use_body', 'Region', 'Several allowed, the highest counts', 'MULTI', false, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_region_nipples', 'imo_use_body_region', 'Nipples', -1.0, -0.5, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_region_outer_labia', 'imo_use_body_region', 'Outer labia', -0.5, 0.0, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_region_inner_labia', 'imo_use_body_region', 'Inner labia', 0.0, NULL, NULL, NULL, false, true, NULL, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_region_clitoris', 'imo_use_body_region', 'Clitoris', 0.5, 0.0, NULL, NULL, false, false, NULL, 3);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_region_anus', 'imo_use_body_region', 'Anus', 1.5, 0.5, NULL, NULL, false, false, NULL, 4);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_body_means', 'isr_use_body', 'Means', NULL, 'ONE', true, false, false, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_means_fingers', 'imo_use_body_means', 'Fingers', 0.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_means_toy', 'imo_use_body_means', 'Toy', 0.0, NULL, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_means_pump', 'imo_use_body_means', 'Pump', 0.0, NULL, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_body_experimenting', 'isr_use_body', 'Experimenting', 'Curious, playful trying out — her body as a playground; several things at once can be part of it', 'TOGGLE', true, false, false, NULL, NULL, false, false, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_body_experimenting_experimenting', 'imo_use_body_experimenting', 'Experimenting', 1.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_use_func', 'USE', 'Body function', 'Where the fluid goes; the disgust is the theme. The giver gets 6 wherever it lands', 3, 'STEPS', '[[-1, -0.5, -0.5, -0.5, 0, 0, 0], [-0.5, -0.5, 0, 0, 0.5, 0.5, 1], [-0.5, 0, 0.5, 0.5, 1, 1, 1.5], [-0.5, 0, 0.5, 1, 1.5, 1.5, 2]]'::jsonb, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_k1', 'isr_use_func', 'K1', 'Letting go', 'Peeing, expelling, an enema', 0, 5.5, NULL, NULL, 0.0, false, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_k2', 'isr_use_func', 'K2', 'On her body', NULL, 1, 6.0, 6.0, 6.0, 0.0, false, false, 'isb_use_6');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_k3', 'isr_use_func', 'K3', 'On her face', NULL, 2, 6.5, 6.5, 6.0, 0.0, false, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_k4', 'isr_use_func', 'K4', 'In her mouth', NULL, 3, 7.0, 7.0, 6.0, 0.0, false, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_k5', 'isr_use_func', 'K5', 'Swallowed', NULL, 4, 7.5, 7.5, 6.0, 0.0, false, false, NULL);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_func_from', 'isr_use_func', 'From', 'Where it comes from — counts for the one letting go', 'MULTI', false, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_func_from_urethra', 'imo_use_func_from', 'Urethra', 0.0, NULL, NULL, NULL, false, true, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_func_from_anus', 'imo_use_func_from', 'Anus', 1.5, 1.5, 0.0, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_use_func_means', 'isr_use_func', 'Means', NULL, 'ONE', false, false, false, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_func_means_urine', 'imo_use_func_means', 'Urine', 0.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_func_means_cum', 'imo_use_func_means', 'Cum', 0.0, NULL, NULL, NULL, true, false, 'Only when being used is the theme — otherwise it is Finish', 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_use_func_means_fecal', 'imo_use_func_means', 'Fecal', 0.5, 0.0, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_sex_stim', 'SEXUAL', 'Stimulation', 'From light closeness to pleasuring with lust', 4, 'STEPS', '[[-0.5, -0.5, -0.5, -0.5, 0.0, 0.0, 0.0], [-0.5, -0.5, 0.0, 0.0, 0.5, 0.5, 0.5], [-0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 1.0], [-0.5, 0.0, 0.5, 0.5, 1.0, 1.0, 1.0]]'::jsonb, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_st1', 'isr_sex_stim', 'St1', 'Touching', 'Erotic, not genital', 0, 1.0, 2.0, 2.0, 0.5, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_st2', 'isr_sex_stim', 'St2', 'Kissing', 'Always mutual', 1, NULL, 3.0, 3.0, 0.5, true, true, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_st3', 'isr_sex_stim', 'St3', 'Petting', 'Intimate, not genital; also touching herself', 2, 3.0, 4.0, 4.0, 0.5, true, false, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_st4', 'isr_sex_stim', 'St4', 'Pleasuring', 'Hand or toy, with lust · with another person: the interpersonal boundary', 3, 3.5, 5.0, 5.0, 0.0, true, false, 'isb_sexual_5');
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_stim_means', 'isr_sex_stim', 'Means', NULL, 'ONE', true, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_1_2_fingers', 'imo_sex_stim_means', '1–2 fingers', 0.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_toy', 'imo_sex_stim_means', 'Toy', 0.0, NULL, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_3p_fingers', 'imo_sex_stim_means', '3+ fingers', 0.5, NULL, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_large_toy', 'imo_sex_stim_means', 'Large toy', 0.5, NULL, NULL, NULL, false, false, NULL, 3);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_everyday_object', 'imo_sex_stim_means', 'Everyday object', 0.5, NULL, NULL, NULL, false, false, NULL, 4);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_means_absurd_object', 'imo_sex_stim_means', 'Absurd object', 0.5, NULL, NULL, NULL, false, false, NULL, 5);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_stim_climax', 'isr_sex_stim', 'Climax', 'Her reaction — only the one stimulated', 'ONE', true, false, true, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_climax_orgasm', 'imo_sex_stim_climax', 'Orgasm', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_climax_squirting', 'imo_sex_stim_climax', 'Squirting', 1.5, NULL, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_stim_region', 'isr_sex_stim', 'Region', 'Where she is pleasured (Pleasuring only)', 'MULTI', false, false, false, 3, 3, false, false, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_region_pussy', 'imo_sex_stim_region', 'Pussy', 0.0, NULL, NULL, NULL, false, true, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_region_anus', 'imo_sex_stim_region', 'Anus', 1.5, 0.5, NULL, NULL, false, false, NULL, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_stim_region_nipples', 'imo_sex_stim_region', 'Nipples', -0.5, 0.0, NULL, NULL, false, false, NULL, 2);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_sex_oral', 'SEXUAL', 'Oral', 'Roles giver / receiver; the target follows from who receives', 5, 'STEPS', '[[-0.5, -0.5, -0.5, -0.5, 0.0, 0.0, 0.0], [-0.5, -0.5, 0.0, 0.0, 0.5, 0.5, 0.5], [-0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 1.0], [-0.5, 0.0, 0.5, 0.5, 1.0, 1.0, 1.0]]'::jsonb, NULL, NULL, NULL, 1);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_or', 'isr_sex_oral', 'Or', 'Oral', 'Mouth on the genitals or the anus', 0, NULL, 5.0, 5.5, 0.0, true, true, 'isb_sexual_5');
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_oral_target', 'isr_sex_oral', 'Target', 'Genital means pussy or penis, from who receives', 'ONE', false, false, false, NULL, NULL, true, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_oral_target_genital', 'imo_sex_oral_target', 'Genital', 0.0, NULL, NULL, NULL, false, true, NULL, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_oral_target_anus', 'imo_sex_oral_target', 'Anus', 0.5, 0.5, NULL, 1.0, false, false, NULL, 1);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_oral_deep', 'isr_sex_oral', 'Deep', 'Into the throat, gag reflex — the giver, on a penis', 'TOGGLE', false, true, false, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_oral_deep_deep', 'imo_sex_oral_deep', 'Deep', 1.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_sex_pen', 'SEXUAL', 'Penetration', 'One woman, one or more men; every opening carries what fills it', 6, 'OPENINGS', '[[-0.5, -0.5, -0.5, -0.5, 0.0, 0.0, 0.0], [-0.5, -0.5, 0.0, 0.0, 0.5, 0.5, 0.5], [-0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 1.0], [-0.5, 0.0, 0.5, 0.5, 1.0, 1.0, 1.0]]'::jsonb, 1, 1, 1, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_pe', 'isr_sex_pen', 'Pe', 'Penetration', 'A man in her pussy or anus', 0, NULL, 5.5, NULL, 0.0, false, true, 'isb_sexual_5');
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_pen_condom', 'isr_sex_pen', 'Condom', NULL, 'TOGGLE', false, false, false, NULL, NULL, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_pen_condom_condom', 'imo_sex_pen_condom', 'Condom', -0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_pen_in_turn', 'isr_sex_pen', 'In turn', 'Several partners one after another', 'TOGGLE', false, false, false, NULL, NULL, false, false, 1);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_pen_in_turn_in_turn', 'imo_sex_pen_in_turn', 'In turn', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_pen_rough', 'isr_sex_pen', 'Rough', NULL, 'TOGGLE', false, false, false, NULL, NULL, false, false, 2);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_pen_rough_rough', 'imo_sex_pen_rough', 'Rough', 1.0, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_sex_fin', 'SEXUAL', 'Finish', 'Roles: he comes, she receives; the place is hers', 7, 'PLACES', '[[-0.5, -0.5, -0.5, -0.5, 0.0, 0.0, 0.0], [-0.5, -0.5, 0.0, 0.0, 0.5, 0.5, 0.5], [-0.5, 0.0, 0.5, 0.5, 0.5, 0.5, 1.0], [-0.5, 0.0, 0.5, 0.5, 1.0, 1.0, 1.0]]'::jsonb, NULL, NULL, 1, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_f1', 'isr_sex_fin', 'F1', 'On the body', NULL, 0, NULL, 5.5, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_f2', 'isr_sex_fin', 'F2', 'On the face', NULL, 1, NULL, 6.0, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_f3', 'isr_sex_fin', 'F3', 'In the mouth', NULL, 2, NULL, 6.5, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_f4', 'isr_sex_fin', 'F4', 'Swallowed', NULL, 3, NULL, 7.0, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_f5', 'isr_sex_fin', 'F5', 'Inside her', 'Creampie', 4, NULL, 7.0, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityModifier" ("id", "strandId", "name", "hint", "kind", "load", "giverOnly", "perPerson", "fromStep", "toStep", "required", "isTbd", "sortOrder") VALUES ('imo_sex_fin_region', 'isr_sex_fin', 'Region', 'Inside her anus (F5)', 'MULTI', false, false, false, 4, 4, false, false, 0);
INSERT INTO "IntensityModifierOption" ("id", "modifierId", "name", "points", "pointsGiver", "pointsReceiver", "pointsGiverMan", "needsMen", "isDefault", "hint", "sortOrder") VALUES ('iop_sex_fin_region_anus', 'imo_sex_fin_region', 'Anus', 0.5, NULL, NULL, NULL, false, false, NULL, 0);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_abuse_phys', 'ABUSE', 'Physical', 'Judged by what is visible · self-inflicted counts as herself', 8, 'STEPS', NULL, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_b1', 'isr_abuse_phys', 'B1', 'Rough', 'Force with a visible reaction but no marks: grabbing, hair pulling, a slap; an overdone throat — heavy saliva, gagging, tears', 0, 8.0, 8.0, NULL, 0.0, false, false, 'isb_abuse_8');
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_b2', 'isr_abuse_phys', 'B2', 'Marks', 'The body visibly overwhelmed: welts, redness, wax, vomiting · also self-inflicted', 1, 8.5, 8.5, NULL, 0.0, false, false, 'isb_abuse_8_5');
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_abuse_ctrl', 'ABUSE', 'Control', 'Readable on the photo · total control is the session extra Max', 9, 'STEPS', NULL, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_c1', 'isr_abuse_ctrl', 'C1', 'Forced reaction', 'A reaction forced from her that she cannot resist: forced orgasm, held or tied and overwhelmed', 0, NULL, 8.0, NULL, 0.0, false, true, NULL);
INSERT INTO "IntensityStrand" ("id", "sphere", "name", "hint", "sortOrder", "kind", "matrix", "minWomen", "maxWomen", "minMen", "minOthers") VALUES ('isr_abuse_psy', 'ABUSE', 'Psychological', 'The degrading is certain to see; dehumanising is an interpretation (+0.5)', 10, 'STEPS', NULL, NULL, NULL, NULL, NULL);
INSERT INTO "IntensityStep" ("id", "strandId", "code", "name", "description", "sortOrder", "valueSelf", "valueReceives", "valueGives", "manBonus", "bothAllowed", "needsOthers", "boundaryId") VALUES ('ist_p1', 'isr_abuse_psy', 'P1', 'Humiliation', 'Visibly degrading acts: spitting, writing on the body, crawling, a leash', 0, 9.0, 9.0, NULL, 0.0, false, false, 'isb_abuse_9');
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_toy', 'Toy', 0.5, 0);
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_large_toy', 'Large toy', 1.0, 1);
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_huge_toy', 'Huge toy', 2.0, 2);
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_1_2_fingers', '1–2 fingers', 0.5, 3);
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_3p_fingers', '3+ fingers', 1.0, 4);
INSERT INTO "IntensityFilling" ("id", "name", "loadPoints", "sortOrder") VALUES ('ifl_fist', 'Fist', 2.0, 5);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_showing', 'Showing', ARRAY['spread legs', 'presenting']::text[], 'isr_display_show', 'ist_d4', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 0);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_spread_pussy', 'Spread pussy', ARRAY['opening', 'open lips']::text[], 'isr_display_show', 'ist_d7', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 1);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_gaping', 'Gaping', ARRAY['gape', 'cervix', 'extreme open']::text[], 'isr_display_show', 'ist_d9', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 2);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_masturbation', 'Masturbation', ARRAY['fingering herself', 'touching herself']::text[], 'isr_sex_stim', 'ist_st4', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, 0, 3);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_fingering', 'Fingering', ARRAY['fingers', 'heavy petting']::text[], 'isr_sex_stim', 'ist_st4', '{"options": [["Means", "1\u20132 fingers"]], "roles": ["RECEIVES", "GIVES"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, NULL, 4);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_handjob', 'Handjob', ARRAY['hand job', 'wank']::text[], 'isr_sex_stim', 'ist_st4', '{"options": [], "roles": ["GIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, NULL, NULL, NULL, 5);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_kissing', 'Kissing', ARRAY['kiss', 'making out']::text[], 'isr_sex_stim', 'ist_st2', '{"options": [], "roles": ["BOTH", "BOTH"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, NULL, 6);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_blowjob', 'Blowjob', ARRAY['bj', 'oral', 'sucking']::text[], 'isr_sex_oral', 'ist_or', '{"options": [["Target", "Genital"]], "roles": ["GIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, 1, NULL, NULL, 7);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_deepthroat', 'Deepthroat', ARRAY['deep throat', 'gagging']::text[], 'isr_sex_oral', 'ist_or', '{"options": [["Target", "Genital"], ["Deep", "Deep"]], "roles": ["GIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, 1, NULL, NULL, 8);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_cunnilingus', 'Cunnilingus', ARRAY['licking', 'eating pussy', 'oral']::text[], 'isr_sex_oral', 'ist_or', '{"options": [["Target", "Genital"]], "roles": ["RECEIVES", "GIVES"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, NULL, 9);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_rimming', 'Rimming', ARRAY['rimjob', 'anilingus']::text[], 'isr_sex_oral', 'ist_or', '{"options": [["Target", "Anus"]], "roles": ["GIVES", "RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, NULL, 10);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_69', '69', ARRAY['sixty-nine']::text[], 'isr_sex_oral', 'ist_or', '{"options": [["Target", "Genital"]], "roles": ["BOTH", "BOTH"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, 1, 11);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_sex', 'Sex', ARRAY['vaginal', 'fucking', 'intercourse']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["PUSSY", 0]], "mouthDeep": false}'::jsonb, 1, NULL, 1, NULL, NULL, 12);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_anal', 'Anal', ARRAY['anal sex']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["ANUS", 0]], "mouthDeep": false}'::jsonb, 1, NULL, 1, NULL, NULL, 13);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_spitroast', 'Spitroast', ARRAY['spit roast']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["PUSSY", 0], ["MOUTH", 1]], "mouthDeep": false}'::jsonb, 2, NULL, 1, NULL, NULL, 14);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_dp', 'DP', ARRAY['double penetration']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["PUSSY", 0], ["ANUS", 1]], "mouthDeep": false}'::jsonb, 2, NULL, 1, NULL, NULL, 15);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_dvp', 'DVP', ARRAY['double vaginal']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["PUSSY", 0], ["PUSSY", 1]], "mouthDeep": false}'::jsonb, 2, NULL, 1, NULL, NULL, 16);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_dap', 'DAP', ARRAY['double anal']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["ANUS", 0], ["ANUS", 1]], "mouthDeep": false}'::jsonb, 2, NULL, 1, NULL, NULL, 17);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_airtight', 'Airtight', ARRAY['all three holes']::text[], 'isr_sex_pen', 'ist_pe', '{"options": [], "roles": ["RECEIVES"], "fills": [["PUSSY", 0], ["ANUS", 1], ["MOUTH", 2]], "mouthDeep": false}'::jsonb, 3, NULL, 1, NULL, NULL, 18);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_facial', 'Facial', ARRAY['cum on face']::text[], 'isr_sex_fin', 'ist_f2', '{"options": [], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, NULL, NULL, NULL, 19);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_cum_in_mouth', 'Cum in mouth', ARRAY['cim']::text[], 'isr_sex_fin', 'ist_f3', '{"options": [], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, NULL, NULL, NULL, 20);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_swallow', 'Swallow', ARRAY['cum swallowing']::text[], 'isr_sex_fin', 'ist_f4', '{"options": [], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, NULL, NULL, NULL, 21);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_creampie', 'Creampie', ARRAY['cum inside']::text[], 'isr_sex_fin', 'ist_f5', '{"options": [], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, NULL, NULL, NULL, 22);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_facefuck', 'Facefuck', ARRAY['face fuck', 'throat fuck', 'mouth used']::text[], 'isr_use_open', 'ist_o1', '{"options": [["Region", "Mouth"], ["Throat", "Throat"]], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 1, NULL, 1, NULL, NULL, 23);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_experimenting', 'Experimenting', ARRAY['body as playground', 'curious', 'trying out']::text[], 'isr_use_open', 'ist_o1', '{"options": [["Experimenting", "Experimenting"]], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 24);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_toy_insertion', 'Toy insertion', ARRAY['dildo', 'vibrator inside']::text[], 'isr_use_open', 'ist_o1', '{"options": [["Means", "Toy"]], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 25);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_fisting', 'Fisting', ARRAY['fist']::text[], 'isr_use_open', 'ist_o2', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 26);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_prolapse', 'Prolapse', ARRAY['rosebud']::text[], 'isr_use_open', 'ist_o3', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 27);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_labia_pulling', 'Labia pulling', ARRAY['pulling lips', 'stretching']::text[], 'isr_use_body', 'ist_a2', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 28);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_pussy_pump', 'Pussy pump', ARRAY['pumping', 'vacuum']::text[], 'isr_use_body', 'ist_a3', '{"options": [["Means", "Pump"]], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 29);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_pissing', 'Pissing', ARRAY['peeing', 'pee']::text[], 'isr_use_func', 'ist_k1', '{"options": [], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 30);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_golden_shower', 'Golden shower', ARRAY['pissed on']::text[], 'isr_use_func', 'ist_k2', '{"options": [], "roles": ["RECEIVES", "GIVES"], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, 1, NULL, 31);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_bukkake', 'Bukkake', ARRAY['many men cum']::text[], 'isr_use_func', 'ist_k3', '{"options": [["Means", "Cum"]], "roles": ["RECEIVES"], "fills": [], "mouthDeep": false}'::jsonb, 2, NULL, NULL, NULL, NULL, 32);
INSERT INTO "IntensityPreset" ("id", "name", "aliases", "strandId", "stepId", "payload", "minMen", "minWomen", "exactWomen", "minOthers", "maxOthers", "sortOrder") VALUES ('ipr_ass_to_mouth', 'Ass to mouth', ARRAY['atm']::text[], 'isr_use_func', 'ist_k4', '{"options": [["Means", "Fecal"]], "roles": [], "fills": [], "mouthDeep": false}'::jsonb, NULL, NULL, NULL, NULL, NULL, 33);
-- Signs: "Visibly Aroused" and "Real Arousal" become one sign "Signs of Arousal" (physiology)
DO $$
DECLARE keep_id text; drop_id text;
BEGIN
  SELECT id INTO keep_id FROM "IntensitySign" WHERE name = 'Visibly Aroused';
  SELECT id INTO drop_id FROM "IntensitySign" WHERE name = 'Real Arousal';
  IF keep_id IS NULL AND drop_id IS NOT NULL THEN keep_id := drop_id; drop_id := NULL; END IF;
  IF keep_id IS NOT NULL THEN
    UPDATE "IntensitySign" SET name = 'Signs of Arousal', description = 'Physical signs of arousal: wet, flushed, nipples erect, swollen — physiology only; lust as an impression is the switch to Sexual' WHERE id = keep_id;
    IF drop_id IS NOT NULL THEN
      INSERT INTO "ContributionMediaSign" ("contributionId", "mediaItemId", "signId", "createdAt")
        SELECT "contributionId", "mediaItemId", keep_id, "createdAt" FROM "ContributionMediaSign" WHERE "signId" = drop_id
        ON CONFLICT DO NOTHING;
      UPDATE "IntensityExtra" SET "placeAsSignId" = keep_id WHERE "placeAsSignId" = drop_id;
      DELETE FROM "IntensitySign" WHERE id = drop_id;
    END IF;
  END IF;
END $$;
-- Pain signs gain weights (where the Pain group exists)
INSERT INTO "IntensitySign" (id, name, description, points, "groupId", "sortOrder")
  SELECT 'isg_weights', 'Weights', 'Weights hanging from her — worn, a state on top of her act', 1, g.id, 10 FROM "IntensitySignGroup" g WHERE g.name = 'Pain'
  ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySign" (id, name, description, points, "groupId", "sortOrder")
  SELECT 'isg_heavy_weights', 'Heavy weights', 'Heavy weights hanging from her — worn, a state on top of her act', 1.5, g.id, 11 FROM "IntensitySignGroup" g WHERE g.name = 'Pain'
  ON CONFLICT DO NOTHING;
-- Extras: Cultural Taboo does not count in Abuse (the treatment sets the value)
INSERT INTO "IntensityExtraSphereOff" ("extraId", sphere) SELECT id, 'ABUSE' FROM "IntensityExtra" WHERE name = 'Cultural Taboo' ON CONFLICT DO NOTHING;
