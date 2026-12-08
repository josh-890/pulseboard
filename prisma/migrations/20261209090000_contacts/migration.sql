-- The contact model (2026-12-09): who · action · where (person + site) · with what — tables and its catalogue.
CREATE TYPE "IntensitySiteOwner" AS ENUM ('WOMAN', 'MAN', 'BOTH');

ALTER TABLE "IntensityStrand" ADD COLUMN     "usesContacts" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "PhotoAct" ADD COLUMN     "inTurn" INTEGER;

CREATE TABLE "IntensitySite" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner" "IntensitySiteOwner" NOT NULL DEFAULT 'WOMAN',
    "opening" "PhotoActOpening",
    "area" TEXT NOT NULL DEFAULT 'Body',
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensitySite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityAction" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "fills" BOOLEAN NOT NULL DEFAULT false,
    "instruments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntensityAction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensitySiteAction" (
    "siteId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsGiver" DOUBLE PRECISION,

    CONSTRAINT "IntensitySiteAction_pkey" PRIMARY KEY ("siteId","actionId")
);

CREATE TABLE "IntensityActionExtraGroup" (
    "id" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "siteIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "withWhat" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IntensityActionExtraGroup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntensityActionExtraOption" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsGiver" DOUBLE PRECISION,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IntensityActionExtraOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PhotoActContact" (
    "id" TEXT NOT NULL,
    "photoActId" TEXT NOT NULL,
    "actorContributionId" TEXT,
    "actorManPosition" INTEGER,
    "targetContributionId" TEXT,
    "targetManPosition" INTEGER,
    "siteId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "objectId" TEXT,
    "instrument" TEXT,
    "extraOptionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PhotoActContact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntensitySite_name_key" ON "IntensitySite"("name");

CREATE UNIQUE INDEX "IntensityAction_name_key" ON "IntensityAction"("name");

CREATE UNIQUE INDEX "IntensityActionExtraGroup_actionId_name_key" ON "IntensityActionExtraGroup"("actionId", "name");

CREATE UNIQUE INDEX "IntensityActionExtraOption_groupId_name_key" ON "IntensityActionExtraOption"("groupId", "name");

CREATE INDEX "PhotoActContact_photoActId_idx" ON "PhotoActContact"("photoActId");

ALTER TABLE "IntensitySiteAction" ADD CONSTRAINT "IntensitySiteAction_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "IntensitySite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensitySiteAction" ADD CONSTRAINT "IntensitySiteAction_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityActionExtraGroup" ADD CONSTRAINT "IntensityActionExtraGroup_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IntensityActionExtraOption" ADD CONSTRAINT "IntensityActionExtraOption_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "IntensityActionExtraGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActContact" ADD CONSTRAINT "PhotoActContact_photoActId_fkey" FOREIGN KEY ("photoActId") REFERENCES "PhotoAct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PhotoActContact" ADD CONSTRAINT "PhotoActContact_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "IntensitySite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoActContact" ADD CONSTRAINT "PhotoActContact_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "IntensityAction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PhotoActContact" ADD CONSTRAINT "PhotoActContact_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "IntensityObject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The contact model's catalogue, from the draft of 2026-12-09 (Kontakt-Tabelle). Editable later in the editor.
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_mouth','Mouth','WOMAN'::"IntensitySiteOwner",'MOUTH'::"PhotoActOpening",'Openings','Mouth and throat; how deep is an extra',0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_pussy','Pussy','WOMAN'::"IntensitySiteOwner",'PUSSY'::"PhotoActOpening",'Openings','The vagina — its entrance and inside',1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_anus','Anus','WOMAN'::"IntensitySiteOwner",'ANUS'::"PhotoActOpening",'Openings','The rim and inside',2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_clitoris','Clitoris','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','The clitoris and its hood',3) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_inner_labia','Inner labia','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','The inner labia',4) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_outer_labia','Outer labia','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','The outer labia',5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_perineum','Perineum','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','Between pussy and anus',6) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_urethra','Urethra','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','Where urine comes from',7) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_delta','Delta','WOMAN'::"IntensitySiteOwner",NULL,'Intimate','Pussy, perineum and anus in one view — shown only',8) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_nipples','Nipples','WOMAN'::"IntensitySiteOwner",NULL,'Body','The nipples; a count instead of left / right',9) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_breasts','Breasts','WOMAN'::"IntensitySiteOwner",NULL,'Body','The breasts without the nipples',10) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_buttocks','Buttocks','WOMAN'::"IntensitySiteOwner",NULL,'Body','The cheeks',11) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_face','Face','WOMAN'::"IntensitySiteOwner",NULL,'Body','Her face — where something lands',12) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_body','Body','WOMAN'::"IntensitySiteOwner",NULL,'Body','Belly, chest, back, legs — where something lands',13) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_penis','Penis','MAN'::"IntensitySiteOwner",NULL,'His','His penis',14) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_his_anus','His anus','MAN'::"IntensitySiteOwner",'ANUS'::"PhotoActOpening",'His','His anus',15) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_his_mouth','His mouth','MAN'::"IntensitySiteOwner",'MOUTH'::"PhotoActOpening",'His','His mouth',16) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySite" ("id","name","owner","opening","area","description","sortOrder") VALUES ('ist_his_nipples','His nipples','MAN'::"IntensitySiteOwner",NULL,'His','His nipples',17) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_show','show','She presents the site',false,ARRAY[]::TEXT[],0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_spread','spread','Opened, pulled apart',false,ARRAY['fingers','hands','speculum']::TEXT[],1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_touch','touch','Touched, rubbed, played with',false,ARRAY['fingers','hand','tongue','penis','foot']::TEXT[],2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_lick','lick','Licked',false,ARRAY['tongue']::TEXT[],3) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_insert','insert','Something goes in — a catalogue object (fingers, penis, toy, strap-on …)',true,ARRAY[]::TEXT[],4) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_clamp','clamp','Clamped',false,ARRAY['clamps','clothespins','chain clamps']::TEXT[],5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_pull','pull','Pulled, stretched',false,ARRAY['fingers','clamps + chain','weights']::TEXT[],6) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_pump','pump','Sucked by a pump',false,ARRAY['nipple pump','clit pump','pussy pump']::TEXT[],7) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_weight','weight','Weights hang from it',false,ARRAY['weights']::TEXT[],8) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_expel','expel','She pushes something out',false,ARRAY[]::TEXT[],9) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_lets_go','lets go','Urine or more comes out of her',false,ARRAY[]::TEXT[],10) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityAction" ("id","name","description","fills","instruments","sortOrder") VALUES ('iac_lands','lands','Cum or urine lands there',false,ARRAY[]::TEXT[],11) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_mouth','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_mouth','iac_insert',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_mouth','iac_lands',1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_show',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_spread',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_lick',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_insert',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_pump',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_expel',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_pussy','iac_lands',1.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_show',0.5,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_spread',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_touch',0.5,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_lick',0.5,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_insert',1.0,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_expel',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_lets_go',1.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_anus','iac_lands',2.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_touch',0.5,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_lick',0.5,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_clamp',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_pull',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_pump',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_clitoris','iac_weight',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_spread',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_lick',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_clamp',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_pull',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_inner_labia','iac_weight',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_outer_labia','iac_spread',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_outer_labia','iac_touch',-0.5,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_outer_labia','iac_lick',-0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_outer_labia','iac_clamp',-0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_outer_labia','iac_pull',-0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_perineum','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_perineum','iac_lick',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_urethra','iac_lets_go',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_delta','iac_show',1.5,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_touch',-0.5,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_lick',-0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_clamp',-1.0,-0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_pull',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_pump',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_nipples','iac_weight',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_breasts','iac_show',-1.0,-0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_breasts','iac_touch',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_breasts','iac_lick',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_breasts','iac_pump',-1.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_breasts','iac_lands',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_buttocks','iac_show',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_buttocks','iac_spread',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_buttocks','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_buttocks','iac_lands',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_face','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_face','iac_lick',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_face','iac_lands',0.5,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_body','iac_touch',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_body','iac_lick',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_body','iac_lands',0.0,NULL) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_penis','iac_touch',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_penis','iac_lick',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_anus','iac_touch',0.0,0.5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_anus','iac_lick',0.0,1.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_anus','iac_insert',0.0,1.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_mouth','iac_insert',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_nipples','iac_touch',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_nipples','iac_lick',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensitySiteAction" ("siteId","actionId","points","pointsGiver") VALUES ('ist_his_nipples','iac_clamp',0.0,0.0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_insert_depth','iac_insert','Depth',ARRAY['ist_pussy','ist_anus']::TEXT[],ARRAY[]::TEXT[],0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_normal','iag_insert_depth','normal',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_deep','iag_insert_depth','deep',0.5,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_very_deep','iag_insert_depth','very deep',1.0,NULL,2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_insert_depth_mouth','iac_insert','Depth · mouth',ARRAY['ist_mouth']::TEXT[],ARRAY[]::TEXT[],1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_mouth_normal','iag_insert_depth_mouth','normal',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_mouth_deep','iag_insert_depth_mouth','deep',1.0,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_depth_mouth_throat_he_leads','iag_insert_depth_mouth','throat, he leads',2.0,NULL,2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_insert_pace','iac_insert','Pace',ARRAY[]::TEXT[],ARRAY[]::TEXT[],2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_pace_rough','iag_insert_pace','rough',1.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_insert_condom','iac_insert','Condom',ARRAY[]::TEXT[],ARRAY['Penis']::TEXT[],3) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_insert_condom_condom','iag_insert_condom','condom',-0.5,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_clamp_count','iac_clamp','Count',ARRAY[]::TEXT[],ARRAY[]::TEXT[],4) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_count_1','iag_clamp_count','1',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_count_2','iag_clamp_count','2',0.0,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_count_more','iag_clamp_count','more',0.0,NULL,2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_clamp_loaded','iac_clamp','Loaded',ARRAY[]::TEXT[],ARRAY[]::TEXT[],5) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_loaded_light','iag_clamp_loaded','light',0.5,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_loaded_heavy','iag_clamp_loaded','heavy',1.0,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_clamp_pulled','iac_clamp','Pulled',ARRAY[]::TEXT[],ARRAY[]::TEXT[],6) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_clamp_pulled_pulled','iag_clamp_pulled','pulled',0.5,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_pull_strength','iac_pull','Strength',ARRAY[]::TEXT[],ARRAY[]::TEXT[],7) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_pull_strength_light','iag_pull_strength','light',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_pull_strength_hard','iag_pull_strength','hard',0.5,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_pump_degree','iac_pump','Degree',ARRAY[]::TEXT[],ARRAY[]::TEXT[],8) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_pump_degree_light','iag_pump_degree','light',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_pump_degree_strong','iag_pump_degree','strong',0.5,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_weight_load','iac_weight','Load',ARRAY[]::TEXT[],ARRAY[]::TEXT[],9) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_weight_load_light','iag_weight_load','light',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_weight_load_heavy','iag_weight_load','heavy',1.0,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_lands_substance','iac_lands','Substance',ARRAY[]::TEXT[],ARRAY[]::TEXT[],10) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lands_substance_cum','iag_lands_substance','cum',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lands_substance_urine','iag_lands_substance','urine',0.5,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lands_substance_fecal','iag_lands_substance','fecal',1.0,NULL,2) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_lands_swallowed','iac_lands','Swallowed',ARRAY['ist_mouth']::TEXT[],ARRAY[]::TEXT[],11) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lands_swallowed_swallowed','iag_lands_swallowed','swallowed',0.5,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraGroup" ("id","actionId","name","siteIds","withWhat","sortOrder") VALUES ('iag_lets_go_substance','iac_lets_go','Substance',ARRAY[]::TEXT[],ARRAY[]::TEXT[],12) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lets_go_substance_urine','iag_lets_go_substance','urine',0.0,NULL,0) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityActionExtraOption" ("id","groupId","name","points","pointsGiver","sortOrder") VALUES ('iag_lets_go_substance_fecal','iag_lets_go_substance','fecal',0.5,NULL,1) ON CONFLICT DO NOTHING;
INSERT INTO "IntensityObject" ("id","name","kind","groupId","diameterCm","form","texture","weird","openings","isGeneric","sortOrder")
  SELECT 'iob_penis', 'Penis', 'BODY', (SELECT id FROM "IntensityObjectGroup" WHERE name = 'Body'), 3.8, 2, 1, 0, ARRAY['PUSSY','ANUS','MOUTH']::"PhotoActOpening"[], false, 0
  ON CONFLICT ("name") DO NOTHING;
INSERT INTO "IntensityObject" ("id","name","kind","groupId","diameterCm","form","texture","weird","openings","isGeneric","sortOrder")
  SELECT 'iob_tongue', 'Tongue', 'BODY', (SELECT id FROM "IntensityObjectGroup" WHERE name = 'Body'), 2.0, 1, 2, 0, ARRAY['PUSSY','ANUS','MOUTH']::"PhotoActOpening"[], false, 1
  ON CONFLICT ("name") DO NOTHING;
INSERT INTO "Setting" ("key","value","updatedAt") VALUES ('intensity-connection-bonus', '{"sameOpeningPartner": 2, "sameOpeningObject": 0.5, "openings": [[2, 1], [3, 2]], "several": [[2, 1], [3, 1.5], [5, 2]], "inTurn": 0.5}', now()) ON CONFLICT ("key") DO NOTHING;
