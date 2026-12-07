import { withTenantFromHeaders } from "@/lib/tenant-context";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BrowseNavBar, BrowseBackLink } from "@/components/people/browse-nav-bar";
import { TrailHeaderRow } from "@/components/shared/trail-header-row";
import { RecordRecent } from "@/components/shared/record-recent";
import {
  getPersonWithDetails,
  getPersonWorkHistory,
  getPersonSessionWorkHistory,
  getPersonProductionSessions,
  deriveCurrentState,
  deriveAffiliations,
} from "@/lib/services/person-service";
import { getPersonActEvidence, getPersonIntensity, getPersonStandingExtraIds } from "@/lib/services/intensity-service";
import { getIntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { getPersonSphereIntensity } from "@/lib/services/person-sphere-intensity-service";
import type { PersonIntensityData } from "@/components/people/intensity";
import { getPersonReferenceSession } from "@/lib/services/session-service";
import { getPersonMediaGallery, getPersonEntityMedia, getHeadshotsForPersons, getMediaGalleryItemsByIds } from "@/lib/services/media-service";
import type { EntityMediaThumbnail } from "@/lib/services/media-service";
import { getAllCategoryGroups, getPopulatedCategoriesForPerson, ensureEntityCategories, PROFILE_GROUP_ID } from "@/lib/services/category-service";
import { getAllPhysicalAttributeGroups } from "@/lib/services/physical-attribute-catalog-service";
import { getPersonAliases, getAliasPromotionQueue } from "@/lib/services/alias-service";
import { getPersonDigitalIdentities } from "@/lib/services/digital-identity-service";
import { getPersonResearch } from "@/lib/services/research-service";
import { getStagingWorkHistoryForPerson } from "@/lib/services/import/staging-set-service";
import { getImportHistoryForPerson } from "@/lib/services/import/staging-service";
import { getEffectiveTags } from "@/lib/services/tag-effective-service";
import { getPersonEraContributions } from "@/lib/services/era-service";
import {
  getCareerTimeline,
  getCareerStats,
  getCareerFacetCounts,
  getCareerChannelsForPerson,
  getCareerErasForPerson,
  type CareerSort,
  type CareerArchiveStatusBucket,
  type CareerRowStatus,
  type CareerScope,
} from "@/lib/services/career-service";
import { PersonDetailTabs } from "@/components/people/person-detail-tabs";
import { PersonCatalogueHint } from "@/components/catalogue/person-catalogue-hint";
import { getPersonHint } from "@/lib/services/catalogue-develop-service";
import { getPersonKnownFor, getPersonOverviewShowcase } from "@/lib/services/person-showcase-service";
import { getConnectionsForPerson, getRelationshipRoles } from "@/lib/services/relationship-service";
import { computePlausibilityIssues } from "@/lib/services/plausibility-service";
import { EditPersonSheet } from "@/components/people/edit-person-sheet";
import { PersonActionsMenu } from "@/components/people/person-actions-menu";
import { deletePerson } from "@/lib/actions/person-actions";

export const dynamic = "force-dynamic";

type PersonDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    ctype?: string;
    channel?: string;
    crating?: string;
    era?: string;
    archive?: string;
    clabel?: string;
    csort?: string;
    cstatus?: string;
    cscope?: string;
  }>;
};

const VALID_CAREER_SORTS = new Set<CareerSort>([
  "date-desc",
  "date-asc",
  "rating-desc",
  "rating-asc",
]);

const VALID_ARCHIVE_BUCKETS = new Set<CareerArchiveStatusBucket>([
  "linked",
  "unlinked",
  "missing",
  "changed",
]);

const VALID_CAREER_STATUSES = new Set<CareerRowStatus>([
  "promoted",
  "approved",
  "reviewing",
  "pending",
]);

export default async function PersonDetailPage({ params, searchParams }: PersonDetailPageProps) {
  return withTenantFromHeaders(async () => {
    const { id } = await params;
    const sp = await searchParams;
    const initialTab = sp.tab;

    // Parse career-tab URL searchParams. Type defaults to "photo".
    const ctype = sp.ctype === "video" ? "video" : "photo";
    const channelIds = sp.channel ? sp.channel.split(",").filter(Boolean) : [];
    const ratingsRaw = sp.crating ? sp.crating.split(",").filter(Boolean) : [];
    const activeRatings = ratingsRaw
      .map((v) => (v === "unrated" ? ("unrated" as const) : parseInt(v, 10)))
      .filter((v): v is number | "unrated" =>
        v === "unrated" || (typeof v === "number" && !isNaN(v) && v >= 1 && v <= 5),
      );
    const eraIds = sp.era ? sp.era.split(",").filter(Boolean) : [];
    const labelIds = sp.clabel ? sp.clabel.split(",").filter(Boolean) : [];
    const archiveStatuses = sp.archive
      ? (sp.archive.split(",").filter(Boolean) as CareerArchiveStatusBucket[]).filter((v) =>
          VALID_ARCHIVE_BUCKETS.has(v),
        )
      : [];
    const careerSort: CareerSort =
      sp.csort && VALID_CAREER_SORTS.has(sp.csort as CareerSort)
        ? (sp.csort as CareerSort)
        : "date-desc";
    const activeStatuses = sp.cstatus
      ? (sp.cstatus.split(",").filter(Boolean) as CareerRowStatus[]).filter((v) =>
          VALID_CAREER_STATUSES.has(v),
        )
      : [];

    // The tab opens on the collection (promoted, approved, in the archive);
    // `cscope=all` shows the whole pipeline
    const careerScope: CareerScope = sp.cscope === "all" ? "all" : "library";

    const careerFilters = {
      type: ctype as "photo" | "video",
      channelIds: channelIds.length > 0 ? channelIds : undefined,
      ratings: activeRatings.length > 0 ? activeRatings : undefined,
      eraIds: eraIds.length > 0 ? eraIds : undefined,
      archiveStatuses: archiveStatuses.length > 0 ? archiveStatuses : undefined,
      labelIds: labelIds.length > 0 ? labelIds : undefined,
      statuses: activeStatuses.length > 0 ? activeStatuses : undefined,
      scope: careerScope,
      sort: careerSort,
    };

  // Ensure system entity categories exist before loading category data
  await ensureEntityCategories();

  const [person, workHistory, connectionsData, relationshipRoles, refSession, categoryGroups, populatedCounts, aliasesWithChannels, sessionWorkHistory, productionSessions, entityMediaMap, physicalAttributeGroups, personEntityTags, digitalIdentities, researchEntries, stagingWorkHistory, eraContributionsMap, careerTimeline, careerAppearsIn, careerStats, careerFacetCounts, careerChannels, careerEras, importHistory, aliasPromotionQueue, showcase, knownFor, personIntensity, intensityCatalog, personActEvidence] =
    await Promise.all([
      getPersonWithDetails(id),
      getPersonWorkHistory(id),
      getConnectionsForPerson(id),
      getRelationshipRoles(),
      getPersonReferenceSession(id),
      getAllCategoryGroups(),
      getPopulatedCategoriesForPerson(id),
      getPersonAliases(id),
      getPersonSessionWorkHistory(id),
      getPersonProductionSessions(id),
      getPersonEntityMedia(id),
      getAllPhysicalAttributeGroups(),
      getEffectiveTags("PERSON", id),
      getPersonDigitalIdentities(id),
      getPersonResearch(id),
      getStagingWorkHistoryForPerson(id),
      getPersonEraContributions(id),
      getCareerTimeline(id, careerFilters),
      getCareerTimeline(id, { presence: "SUPPORT" }),
      getCareerStats(id),
      getCareerFacetCounts(id, careerFilters),
      getCareerChannelsForPerson(id),
      getCareerErasForPerson(id),
      getImportHistoryForPerson(id),
      getAliasPromotionQueue(id),
      getPersonOverviewShowcase(id),
      getPersonKnownFor(id),
      getPersonIntensity(id),
      getIntensityCatalog(),
      getPersonActEvidence(id),
    ]);

  // Flatten Map → Record for client-component serialization.
  const eraContributions = Object.fromEntries(eraContributionsMap);

  if (!person) notFound();
  const catalogueHint = await getPersonHint(person.icgId);

  const currentState = deriveCurrentState(person);
  const affiliations = deriveAffiliations(workHistory, stagingWorkHistory);

  const plausibilityIssues = computePlausibilityIssues({
    birthdate: person.birthdate,
    birthdatePrecision: person.birthdatePrecision,
    birthdateModifier: person.birthdateModifier,
    status: person.status,
    activeFrom: person.activeFrom,
    activeFromPrecision: person.activeFromPrecision,
    retiredAt: person.retiredAt,
    retiredAtPrecision: person.retiredAtPrecision,
    aliases: person.aliases,
    eras: person.eras.map((e) => ({
      id: e.id,
      isBaseline: e.isBaseline,
      date: e.date,
      datePrecision: e.datePrecision,
      scalarDeltas: e.scalarDeltas,
    })),
    contributions: sessionWorkHistory.map((s) => ({
      confidence: s.confidence,
      sessionDate: s.sessionDate,
      sessionDatePrecision: s.sessionDatePrecision,
      eraId: s.eraId,
    })),
  });

  // Intensity (ADR-0036): the header gauge and the tab — once the catalog has acts. The spheres model (S5b): the
  // spheres stand where the scenarios stood, the photo acts' descriptions where the acts stood, plus the profile
  const spheres = intensityCatalog.model === "spheres" ? await getPersonSphereIntensity(id) : null;
  const intensity: PersonIntensityData | null = spheres
    ? {
        summary: spheres.summary,
        max: intensityCatalog.max,
        scale: intensityCatalog.scale,
        boundaries: intensityCatalog.boundaries.map((b) => ({ value: b.value, title: b.title, description: b.description })),
        scenarios: spheres.scenarios,
        evidence: spheres.evidence,
        evidenceItems: await getMediaGalleryItemsByIds([...new Set(Object.values(spheres.evidence).flat().map((p) => p.id))]),
        profile: spheres.profile,
        standing: {
          personId: id,
          extras: intensityCatalog.extras
            .filter((e) => !e.isMax && !e.groupId && !e.placeAsSignId)
            .map((e) => ({ id: e.id, name: e.name, points: e.points })),
          selected: await getPersonStandingExtraIds(id),
        },
      }
    : intensityCatalog.scenarios.some((sc) => sc.acts.length > 0)
    ? {
        summary: personIntensity,
        max: intensityCatalog.max,
        scale: intensityCatalog.scale,
        boundaries: intensityCatalog.boundaries.map((b) => ({ value: b.value, title: b.title, description: b.description })),
        scenarios: intensityCatalog.scenarios.map((sc) => ({
          id: sc.id,
          name: sc.name,
          acts: sc.acts.map((a) => ({
            id: a.id,
            name: a.name,
            description: a.description,
            level: a.level,
            actlets: a.actlets.map((x) => ({ id: x.id, name: x.name, points: x.points, isRegion: a.actletGroups.some((g) => g.id === x.groupId && g.isRegion) })),
          })),
        })),
        evidence: personActEvidence,
        // The evidence photos for the tab's viewer (2026-11-28)
        evidenceItems: await getMediaGalleryItemsByIds([...new Set(Object.values(personActEvidence).flat().map((p) => p.id))]),
        // Extras standing for her in every session (2026-11-30): free ones only — not Max, grouped or retired
        standing: {
          personId: id,
          extras: intensityCatalog.extras
            .filter((e) => !e.isMax && !e.groupId && !e.placeAsSignId)
            .map((e) => ({ id: e.id, name: e.name, points: e.points })),
          selected: await getPersonStandingExtraIds(id),
        },
      }
    : null;

  // Load MediaItems from reference session (authoritative source)
  const galleryItems = refSession
    ? await getPersonMediaGallery(id, refSession.id)
    : [];

  // Flatten categories for the Details tab
  const flatCategories = categoryGroups.flatMap((g) =>
    g.categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      groupId: g.id,
      groupName: g.name,
      entityModel: c.entityModel,
      alignmentTemplateId: c.alignmentTemplateId,
      isProfileFraming: g.id === PROFILE_GROUP_ID,
    })),
  );

  const categoryCounts = Array.from(populatedCounts.entries()).map(([categoryId, count]) => ({
    categoryId,
    count,
  }));

  // Serialize entity media map for client components
  const entityMedia: Record<string, EntityMediaThumbnail[]> = Object.fromEntries(entityMediaMap);

  // Canonical headshot for the hero lead slide — the Profile→Headshot representative
  // (ADR-0016). The media-item id de-dupes it from the gallery carousel.
  const heroHeadshot = (await getHeadshotsForPersons([id])).get(id) ?? null;
  const heroLead = heroHeadshot
    ? { id: heroHeadshot.mediaItemId, url: heroHeadshot.url, focalX: heroHeadshot.focalX, focalY: heroHeadshot.focalY }
    : null;

  return (
    <div className="space-y-6">
      {/* Back link + browse nav + actions row */}
      <RecordRecent type="person" id={id} name={`${person.aliases.find((a) => a.isCommon)?.name ?? person.icgId}${person.aliases.some((a) => a.isCommon) ? ` (${person.icgId})` : ""}`} />
      <TrailHeaderRow
        entityType="person"
        entityId={id}
        fallbackBack={<BrowseBackLink />}
        fallbackNav={
          <Suspense fallback={null}>
            <BrowseNavBar personId={id} />
          </Suspense>
        }
        actions={
          <>
            <EditPersonSheet person={person} />
            <PersonActionsMenu personId={id} onDelete={deletePerson.bind(null, id)} redirectTo="/people" />
          </>
        }
      />

      {catalogueHint && <PersonCatalogueHint personId={id} hint={catalogueHint} />}

      <PersonDetailTabs
        person={person}
        initialTab={initialTab}
        currentState={currentState}
        workHistory={workHistory}
        affiliations={affiliations}
        connections={connectionsData}
        relationshipRoles={relationshipRoles}
        photos={galleryItems}
        referenceSessionId={refSession?.id}
        refMediaCount={refSession?._count.mediaItems ?? 0}
        heroLead={heroLead}
        categories={flatCategories}
        categoryCounts={categoryCounts}
        physicalAttributeGroups={physicalAttributeGroups}
        intensity={intensity}
        aliasesWithChannels={aliasesWithChannels}
        aliasPromotionQueue={aliasPromotionQueue}
        sessionWorkHistory={sessionWorkHistory}
        productionSessions={productionSessions}
        entityMedia={entityMedia}
        plausibilityIssues={plausibilityIssues}
        digitalIdentities={digitalIdentities}
        researchEntries={researchEntries}
        importHistory={importHistory}
        stagingWorkHistory={stagingWorkHistory}
        careerTimeline={careerTimeline}
        careerAppearsIn={careerAppearsIn}
        careerStats={careerStats}
        careerFacetCounts={careerFacetCounts}
        careerChannels={careerChannels}
        careerEras={careerEras}
        careerActiveType={ctype as "photo" | "video"}
        careerActiveChannelIds={channelIds}
        careerActiveRatings={activeRatings}
        careerActiveEraIds={eraIds}
        careerActiveArchiveStatuses={archiveStatuses}
        careerActiveLabelIds={labelIds}
        careerActiveStatuses={activeStatuses}
        careerScope={careerScope}
        careerActiveSort={careerSort}
        eraContributions={eraContributions}
        entityTags={personEntityTags}
        showcase={showcase}
        knownFor={knownFor}
      />
    </div>
    );
  });
}
