import { EntityTagsPanel } from "@/components/tags";
import { readsSpheres } from "@/lib/services/intensity-catalog-service";
import { getPhotoTemplates } from "@/lib/services/description-template-service";
import { getPhotoSphereActs, getSphereSummary } from "@/lib/services/photo-act-value-service";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Gauge, Tag } from "lucide-react";
import { cookies } from "next/headers";
import { SetBrowseNavBar, SetBrowseBackLink } from "@/components/sets/set-browse-nav-bar";
import { TrailHeaderRow } from "@/components/shared/trail-header-row";
import { RecordRecent } from "@/components/shared/record-recent";
import { TrailScope } from "@/components/shared/trail-scope";
import { getSetById, getChannelsForSelect, getSetParticipantEraMap } from "@/lib/services/set-service";
import { getSetMediaGallery, getCoverPhotosForSets, getHeadshotsForPersons, getGalleryCastDirectory } from "@/lib/services/media-service";
import { getHeroBackdropEnabled } from "@/lib/services/setting-service";
import { getAllContributionRoleGroups } from "@/lib/services/contribution-role-service";
import { SetDetailGallery } from "@/components/sets/set-detail-gallery";
import { hasComposer } from "@/lib/services/composer-service";
import { getComposerSummary } from "@/lib/services/composer-summary-service";
import { ComposerSummaryCard } from "@/components/composer/composer-summary-card";
import { CoverArtButton } from "@/components/gallery/cover-art-button";
import { getEffectiveTags } from "@/lib/services/tag-effective-service";
import { findTagMatchIds, getTagFacets, resolveTagFilterParam } from "@/lib/services/tag-filter-service";
import { EditSetSheet } from "@/components/sets/edit-set-sheet";
import { deleteSet } from "@/lib/actions/set-actions";
import { SetActionsMenu } from "@/components/sets/set-actions-menu";
import { SetHero } from "@/components/sets/set-hero";
import { getCastBonds } from "@/lib/services/relationship-service";
import { SetArchivePanel } from "@/components/sets/set-archive-panel";
import { getSetArchiveCastGap } from "@/lib/services/attribution-confirm-service";
import { toArchiveStub } from "@/lib/archive-stub";
import { SetArchiveChipSheet } from "@/components/sets/set-archive-chip-sheet";
import { SetAboutCard } from "@/components/sets/set-about-card";
import { SetUploadFailedCard } from "@/components/sets/set-upload-failed-card";
import { reconcileArchiveUploadFailed } from "@/lib/services/archive-upload-failed";
import { CreditsPanel } from "@/components/sets/credits-panel";
import { ProductionPanel } from "@/components/sets/production-panel";
import { getArchiveSuggestionsForSet, parseVideoFiles } from "@/lib/services/archive-service";
import { prisma } from "@/lib/db";
import { getSetIntensity } from "@/lib/services/intensity-service";
import { getIntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { buildPhotoIntensity } from "@/components/intensity/photo-intensity";
import {
  INTENSITY_PANEL_COOKIE,
  IntensityPanelProvider,
  RatingProvider,
  SessionWorkspace,
  SetIntensityPanel,
  SetIntensitySummary,
  sessionIntensityCatalog,
} from "@/components/sessions/intensity";


export const dynamic = "force-dynamic";

type SetDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tags?: string; photo?: string }>;
};

export default async function SetDetailPage({ params, searchParams }: SetDetailPageProps) {
  return withTenantFromHeaders(async () => {
    const [{ id }, { tags: tagsParam, photo: photoParam }] = await Promise.all([params, searchParams]);

    const [set, channels, roleGroups, setEntityTags, backdropEnabled, archiveSuggestions, setIntensity, intensityCatalogFull, cookieStore, composer] =
      await Promise.all([
        getSetById(id),
        getChannelsForSelect(),
        getAllContributionRoleGroups(),
        getEffectiveTags("SET", id),
        getHeroBackdropEnabled(),
        getArchiveSuggestionsForSet(id),
        getSetIntensity(id),
        getIntensityCatalog(),
        cookies(),
        hasComposer(),
      ]);
    // Intensity on the set (2026-10-24): its sessions', minus what it leaves out — once the catalog has acts
    const intensityCatalog = sessionIntensityCatalog(intensityCatalogFull);
    // The spheres model (S5b): the sidebar's values from the photo acts on the set's photos
    const sphereSummary = readsSpheres(intensityCatalog?.model) ? await getSphereSummary(setIntensity.sessions.map((s) => s.id), id) : undefined;
    // Rating an act on a photo in the viewer (2026-11-28)
    const sphereActs = readsSpheres(intensityCatalog?.model) ? await getPhotoSphereActs(setIntensity.sessions.map((s) => s.id)) : null;
    const photoTemplates = readsSpheres(intensityCatalog?.model) ? await getPhotoTemplates(setIntensity.sessions.map((s) => s.id)) : null;
    const photoIntensity = intensityCatalog
      ? {
          ...buildPhotoIntensity(intensityCatalog, setIntensity.sessions.map((s) => ({ id: s.id, contributions: s.contributions }))),
          ...(sphereActs && { spheres: sphereActs.byPhoto, spheresNoPhoto: sphereActs.noPhoto }), ...(photoTemplates && { templates: photoTemplates }),
        }
      : undefined;
    const intensityPanelOpen = cookieStore.get(INTENSITY_PANEL_COOKIE)?.value === "1";

    if (!set) notFound();


    const { participants: _participants, ...setData } = set;
    const participants = set.participants;
    // ADR-0042, S5: the set as its photos are tagged in the Composer
    const composerSummary = composer && setData.type === "photo" ? await getComposerSummary(id) : null;

    const participantIds = participants.map((p) => p.personId);
    // Family in the cast (2026-12-03): side by side in the hero, joined by a sign — ⚢ twins, ♀♀ sisters …
    const castBonds = await getCastBonds(participantIds);
    const [galleryItems, coverArt, coverPhotoMap, headshotMap, participantEraMap, referenceTargets, castDirectory] = await Promise.all([
      getSetMediaGallery(id, setData.coverMediaItemId),
      // The set's cover art, apart from the photos (ADR-0040)
      getSetMediaGallery(id, setData.coverMediaItemId, "art"),
      getCoverPhotosForSets([id]),
      getHeadshotsForPersons(participantIds),
      getSetParticipantEraMap(id),
      // Reference-session IDs per participant — feeds the lightbox's "Copy
      // to reference" picker. Persons without a referenceSession appear in
      // the picker greyed out with an explanation.
      participantIds.length > 0
        ? prisma.person.findMany({
            where: { id: { in: participantIds } },
            select: {
              id: true,
              referenceSession: { select: { id: true } },
              aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
            },
          })
        : Promise.resolve([] as Array<{ id: string; referenceSession: { id: string } | null; aliases: Array<{ name: string }> }>),
      // Per-image "people shown" cast directory (ADR-0023) — the set's on-camera
      // participants (union across sessions); covers any image's session cast.
      getGalleryCastDirectory(participantIds),
    ]);
    const copyToReferenceTargets = referenceTargets.map((p) => ({
      personId: p.id,
      name: p.aliases[0]?.name ?? "Unknown",
      referenceSessionId: p.referenceSession?.id ?? null,
    }));
    const coverPhoto = coverPhotoMap.get(id) ?? null;

    // Derive archive state
    const al = setData.archiveLinks[0] ?? null;
    const archiveStatus = al?.archiveStatus ?? "UNKNOWN";
    const archiveFileCount = al?.archiveFileCount ?? null;
    const hasSuggestion = archiveSuggestions.length > 0;
    // Who the archive names for this set's folder and the set does not credit.
    // Reported, never resolved here: the cast is a cache of SessionContribution.
    const archiveCastGap = await getSetArchiveCastGap(id);
    // Files that are in the set by now come off the "did not upload" list (2026-12-05)
    const uploadFailed = (await reconcileArchiveUploadFailed([setData])).get(id) ?? [];
    const showArchivePanel = archiveStatus !== "OK" || hasSuggestion;
    // Seeds for the manual "Link folder" picker (improves folder-search matching).
    const releaseYear = setData.releaseDate ? new Date(setData.releaseDate).getFullYear() : null;

    const roleDefinitions = roleGroups.flatMap((g) =>
      g.definitions.map((d) => ({ id: d.id, name: d.name, groupName: g.name, groupKind: g.kind })),
    );

    const credits = setData.creditsRaw.map((c) => ({
      id: c.id,
      roleDefinitionId: c.roleDefinitionId ?? null,
      roleName: c.roleDefinition?.name ?? null,
      roleGroupName: c.roleDefinition?.group?.name ?? null,
      roleGroupKind: c.roleDefinition?.group?.kind ?? null,
      rawName: c.rawName,
      resolutionStatus: c.resolutionStatus,
      resolvedAlias: c.resolvedAlias ? { id: c.resolvedAlias.id, name: c.resolvedAlias.name } : null,
      resolvedPerson: c.resolvedPerson
        ? {
            id: c.resolvedPerson.id,
            icgId: c.resolvedPerson.icgId,
            aliases: c.resolvedPerson.aliases.map((a) => ({
              name: a.name,
              isCommon: a.isCommon,
            })),
          }
        : null,
      resolvedArtist: c.resolvedArtist
        ? { id: c.resolvedArtist.id, name: c.resolvedArtist.name }
        : null,
      resolvedContact: c.resolvedContact
        ? {
            id: c.resolvedContact.id,
            name: c.resolvedContact.name,
            icgId: c.resolvedContact.icgId,
            aids: [c.resolvedContact.nationality, c.resolvedContact.birthYear].filter(Boolean).join(" · ") || null,
          }
        : null,
    }));

    // ADR-0033: tag filter over this set's images (facet counts within the set)
    const galleryIds = galleryItems.map((g) => g.id);
    const [tagFilter, galleryTagFacets] = await Promise.all([
      resolveTagFilterParam(tagsParam, "MEDIA_ITEM"),
      getTagFacets("MEDIA_ITEM", galleryIds),
    ]);
    const tagMatchIds = tagFilter ? await findTagMatchIds("MEDIA_ITEM", tagFilter.resolved, galleryIds) : null;

    return (
      <div className="space-y-6">
        {/* Back link + browse nav + actions row */}
        <RecordRecent type="set" id={id} name={setData.title} />
        <TrailHeaderRow
          entityType="set"
          entityId={id}
          fallbackBack={<SetBrowseBackLink />}
          fallbackNav={
            <Suspense fallback={null}>
              <SetBrowseNavBar setId={id} />
            </Suspense>
          }
          actions={
            <>
            <EditSetSheet
              set={{
                id: setData.id,
                type: setData.type,
                title: setData.title,
                channelId: setData.channelId,
                description: setData.description,
                notes: setData.notes,
                releaseDate: setData.releaseDate,
                releaseDatePrecision: setData.releaseDatePrecision,
                category: setData.category,
                genre: setData.genre,
                isCompilation: setData.isCompilation,
                isComplete: setData.isComplete,
                imageCount: setData.imageCount,
                videoLength: setData.videoLength,
                externalId: setData.externalId,
              }}
              channels={channels}
            />
            <SetActionsMenu
              setId={id}
              setTitle={setData.title}
              setType={setData.type}
              session={(() => {
                const link = setData.sessionLinks?.find((l) => l.isPrimary) ?? setData.sessionLinks?.[0];
                return link ? { id: link.sessionId, name: link.session.name, thumbUrl: coverPhoto?.url ?? null } : undefined;
              })()}
              onDelete={deleteSet.bind(null, id)}
              redirectTo="/sets"
            />
            </>
          }
        />

        {/* Hero card — when the archive link is healthy we replace the static
            green chip with a clickable button that opens a management Sheet,
            so users can still inspect / re-link / unlink a healthy manual
            link (otherwise invisible because showArchivePanel below hides the
            inline panel on the calm-path). */}
        <SetHero
          set={set}
          coverPhoto={coverPhoto}
          coverAction={
            // The cover art (ADR-0040), managed in a sheet from the hero's cover
            <CoverArtButton
              items={coverArt}
              coverMediaItemId={setData.coverMediaItemId ?? null}
              coverPhotoUrl={coverPhoto?.url ?? null}
              context={{ kind: "set", setId: id, sessionId: setData.sessionLinks?.find((l) => l.isPrimary)?.sessionId ?? null }}
            />
          }
          headshotMap={headshotMap}
          bonds={castBonds}
          participantEraMap={Object.fromEntries(participantEraMap)}
          backdropEnabled={backdropEnabled}
          mediaCount={galleryItems.length}
          archiveStatus={archiveStatus}
          archiveFileCount={archiveFileCount}
          hasSuggestion={hasSuggestion}
          archiveStub={al?.archiveFolder ? toArchiveStub(al.archiveFolder) : null}
          archiveOkChip={al ? (
            <SetArchiveChipSheet
              setId={id}
              isVideo={setData.type === "video"}
              archiveLinkId={al.id}
              archiveFolderId={al.archiveFolder?.id ?? null}
              archivePath={al.archivePath ?? null}
              archiveStatus={archiveStatus}
              archiveLastChecked={al.archiveLastChecked ?? null}
              archiveFileCount={al.archiveFileCount ?? null}
              archiveFileCountPrev={al.archiveFileCountPrev ?? null}
              archiveVideoPresent={al.archiveVideoPresent ?? null}
              archiveVideoFiles={parseVideoFiles(al.archiveVideoFiles)}
              archiveVideoFilename={al.archiveVideoFilename ?? null}
              mediaPriority={setData.mediaPriority ?? null}
              mediaQueueAt={setData.mediaQueueAt ?? null}
              folderName={al.archiveFolder?.folderName ?? null}
              archiveStub={al.archiveFolder ? toArchiveStub(al.archiveFolder) : null}
              archiveSuggestions={archiveSuggestions}
              fileCount={archiveFileCount}
              setTitle={setData.title}
              releaseYear={releaseYear}
            />
          ) : undefined}
        />

        {/* Files the archive upload agent could not upload — the full list (2026-12-05) */}
        {uploadFailed.length > 0 && <SetUploadFailedCard setId={id} title={setData.title} entries={uploadFailed} />}

        {/* About card — hidden when description + notes both empty */}
        <SetAboutCard setId={id} description={setData.description} notes={setData.notes} />

        {/* 2-column layout: gallery left, metadata sidebar right — or the intensity panel (2026-10-24) */}
        <IntensityPanelProvider initialOpen={intensityPanelOpen}>
        <RatingProvider setScoped data={photoIntensity} cast={castDirectory ?? []} sessionId={setData.sessionLinks?.find((l) => l.isPrimary)?.sessionId}>
        <SessionWorkspace
          panel={intensityCatalog ? <SetIntensityPanel intensity={setIntensity} catalog={intensityCatalog} /> : null}
          main={
          <SetDetailGallery
            items={galleryItems}
            tagFilter={{ facets: galleryTagFacets, matchIds: tagMatchIds, problems: tagFilter?.problems ?? [] }}
            entityId={id}
            primarySessionId={setData.sessionLinks?.find((l) => l.isPrimary)?.sessionId}
            coverMediaItemId={setData.coverMediaItemId}
            initialPhotoId={photoParam ?? null}
            setType={setData.type as "photo" | "video"}
            isCompilation={setData.isCompilation}
            sessionLinks={setData.sessionLinks?.map((l) => ({
              sessionId: l.sessionId,
              sessionName: l.session.name,
              sessionDate: l.session.date,
              isPrimary: l.isPrimary,
            }))}
            copyToReferenceTargets={copyToReferenceTargets}
            cast={castDirectory}
            composeHref={composer && setData.type === "photo" ? `/sets/${id}/compose` : undefined}
            photoIntensity={photoIntensity}
          />
          }
          sidebar={<>
            {composerSummary && (
              <ComposerSummaryCard summary={composerSummary} setHref={`/sets/${id}`} composeHref={`/sets/${id}/compose`} />
            )}
            {intensityCatalog && (
              <div className="rounded-2xl border border-white/20 bg-card/70 p-4 shadow-md backdrop-blur-sm">
                <div className="mb-3 flex items-center gap-2">
                  <Gauge size={14} className="text-muted-foreground" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Intensity</h2>
                </div>
                <SetIntensitySummary intensity={setIntensity} catalog={intensityCatalog} spheres={sphereSummary} />
              </div>
            )}

            <TrailScope title={`${setData.title} · Credits`}>
              <CreditsPanel
                setId={id}
                channelId={setData.channelId}
                credits={credits}
                roleDefinitions={roleDefinitions}
              />
            </TrailScope>

            {/* Production (ADR-0025): session(s) + producer label, and the
                publisher (channel owner) when it diverges. */}
            <ProductionPanel
              sessions={(setData.sessionLinks ?? []).map((l) => ({
                sessionId: l.sessionId,
                name: l.session.name,
                date: l.session.date,
                datePrecision: l.session.datePrecision,
                isPrimary: l.isPrimary,
                producerLabel: l.session.label ? { id: l.session.label.id, name: l.session.label.name } : null,
              }))}
              publisherLabel={setData.channel?.label ? { id: setData.channel.label.id, name: setData.channel.label.name } : null}
            />

            <div className="rounded-2xl border border-white/20 bg-card/70 p-4 shadow-md backdrop-blur-sm">
              <div className="mb-3 flex items-center gap-2">
                <Tag size={14} className="text-muted-foreground" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Tags</h2>
              </div>
              {/* Own tags + those inherited from the set's sessions (ADR-0033) */}
              <EntityTagsPanel entityType="SET" entityId={id} initialTags={setEntityTags} />
            </div>

            {showArchivePanel && (
              <SetArchivePanel
                setId={id}
                isVideo={setData.type === "video"}
                archiveLinkId={al?.id ?? null}
                archiveFolderId={al?.archiveFolder?.id ?? null}
                archivePath={al?.archivePath ?? null}
                archiveStatus={archiveStatus}
                archiveLastChecked={al?.archiveLastChecked ?? null}
                archiveFileCount={al?.archiveFileCount ?? null}
                archiveFileCountPrev={al?.archiveFileCountPrev ?? null}
                archiveVideoPresent={al?.archiveVideoPresent ?? null}
                archiveVideoFiles={parseVideoFiles(al?.archiveVideoFiles)}
                archiveVideoFilename={al?.archiveVideoFilename ?? null}
                mediaPriority={setData.mediaPriority ?? null}
                mediaQueueAt={setData.mediaQueueAt ?? null}
                archiveSuggestions={archiveSuggestions}
                archiveCastGap={archiveCastGap}
                archiveStub={al?.archiveFolder ? toArchiveStub(al.archiveFolder) : null}
                setTitle={setData.title}
                releaseYear={releaseYear}
              />
            )}
          </>}
        />
        </RatingProvider>
        </IntensityPanelProvider>
      </div>
    );
  });
}
