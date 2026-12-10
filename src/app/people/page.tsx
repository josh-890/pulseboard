import { withTenantFromHeaders } from "@/lib/tenant-context";
import { PERSON_SEARCH_FIELDS } from "@/lib/search-fields";
import { listSavedFilters } from "@/lib/services/saved-filter-service";
import { Suspense } from "react";
import Link from "next/link";
import { Sparkles, Users, BookUser } from "lucide-react";
import {
  getPersonsPaginated,
  getDistinctNaturalHairColors,
  getDistinctBodyTypes,
  getDistinctEthnicities,
  getPersonFacetCounts,
} from "@/lib/services/person-service";
import type { PersonSort } from "@/lib/services/person-service";
import { getHeadshotsForPersons } from "@/lib/services/media-service";
import { getAllPhysicalAttributeGroups } from "@/lib/services/physical-attribute-catalog-service";
import { getProfileCategories } from "@/lib/services/category-service";
import { countActiveContacts } from "@/lib/services/relationship-service";
import type { PersonStatus } from "@/lib/types";
import { ICG_ID_ORIGINS, type IcgIdOrigin } from "@/lib/icg-id";
import { PersonList } from "@/components/people/person-list";
import { findTagMatchIds, getTagFacets, resolveTagFilterParam } from "@/lib/services/tag-filter-service";
import { getIntensityMax, hasIntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { intensityFilterOptions, withIntensityFilter } from "@/lib/intensity";
import { BrowserToolbar } from "@/components/shared/browser-toolbar";
import type { BrowserToolbarConfig, FilterGroup } from "@/components/shared/browser-toolbar";
import { SavedViewsBar } from "@/components/shared/saved-views-bar";
import { ProfileViewSelector } from "@/components/people/profile-view-selector";
import { BodyRegionFilterWrapper } from "@/components/people/body-region-filter-wrapper";
import { AddPersonSheet } from "@/components/people/add-person-sheet";
import { PeopleSearchPage } from "@/components/people/people-search-page";
import { ratingFilterOptions } from "@/components/shared/rating-filter-options";
import { FlagImage } from "@/components/shared/flag-image";
import { findCountryByCode } from "@/lib/constants/countries";

const ADVANCED_PREFIXES = ["cat.", "range.", "presence.", "region.", "text.", "attr."];
function hasAdvancedParams(params: Record<string, unknown>): boolean {
  if (params.mode === "advanced") return true;
  if (params.time === "ever" || params.time === "current") return true;
  return Object.keys(params).some((k) => ADVANCED_PREFIXES.some((p) => k.startsWith(p)));
}

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const MAX_LOADED = 500;

type PeoplePageProps = {
  searchParams: Promise<{
    q?: string;
    status?: string;
    watching?: string;
    favorite?: string;
    idOrigin?: string;
    hairColor?: string;
    bodyType?: string;
    ethnicity?: string;
    nationality?: string;
    bodyRegions?: string;
    bodyRegionMatch?: string;
    loaded?: string;
    slot?: string;
    sort?: string;
    completeness?: string;
    birthdateFrom?: string;
    birthdateTo?: string;
    createdFrom?: string;
    createdTo?: string;
    rating?: string;
    groupBy?: string;
    tags?: string;
    intensity?: string;
  }>;
};

const VALID_STATUSES = new Set<string>(["active", "inactive", "wishlist", "archived"]);
const VALID_SORTS = new Set<string>([
  "name-asc", "name-desc", "newest", "oldest",
  "age-asc", "age-desc", "rating-desc", "rating-asc", "updated",
  "completeness-asc", "completeness-desc",
]);
const VALID_COMPLETENESS = new Set<string>(["low", "medium", "high"]);
const VALID_GROUP_BYS = new Set<string>([
  "none", "nationality", "career_decade", "name_az", "age_current", "age_career_start",
]);

const PEOPLE_GROUP_OPTIONS = [
  { value: "none", label: "No grouping" },
  { value: "nationality", label: "Nationality" },
  { value: "career_decade", label: "Career decade" },
  { value: "name_az", label: "Name A–Z" },
  { value: "age_current", label: "Current age" },
  { value: "age_career_start", label: "Age at career start" },
];

function isPersonStatus(value: string): value is PersonStatus {
  return VALID_STATUSES.has(value);
}

function isPersonSort(value: string): value is PersonSort {
  return VALID_SORTS.has(value);
}

function isIcgIdOrigin(value: string | undefined): value is IcgIdOrigin {
  return value != null && (ICG_ID_ORIGINS as readonly string[]).includes(value);
}

const SORT_OPTIONS = [
  { value: "name-asc", label: "Name A→Z" },
  { value: "name-desc", label: "Name Z→A" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "age-asc", label: "Youngest first" },
  { value: "age-desc", label: "Oldest people" },
  { value: "rating-desc", label: "Highest rated" },
  { value: "rating-asc", label: "Lowest rated" },
  { value: "updated", label: "Recently updated" },
  { value: "completeness-asc", label: "Profile ↑" },
  { value: "completeness-desc", label: "Profile ↓" },
];

function parseDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}

export default async function PeoplePage({ searchParams }: PeoplePageProps) {
  return withTenantFromHeaders(async () => {
    const raw = await searchParams;
    if (hasAdvancedParams(raw as Record<string, unknown>)) {
      return <PeopleSearchPage searchParams={raw as Record<string, string>} />;
    }
    const {
      q, status, watching: watchingParam, favorite: favoriteParam, idOrigin: idOriginParam,
      hairColor, bodyType, ethnicity, nationality: nationalityParam,
      bodyRegions: bodyRegionsParam,
      bodyRegionMatch: bodyRegionMatchParam, loaded,
      slot: slotParam, sort: sortParam, completeness: completenessParam,
      birthdateFrom: birthdateFromParam, birthdateTo: birthdateToParam,
      createdFrom: createdFromParam, createdTo: createdToParam,
      rating: ratingParam,
      groupBy: groupByParam,
      tags: tagsParam,
      intensity: intensityParam,
    } = raw;

  const groupBy = groupByParam && VALID_GROUP_BYS.has(groupByParam) ? groupByParam : "none";

  const limit = groupBy !== "none"
    ? MAX_LOADED
    : Math.min(Math.max(PAGE_SIZE, parseInt(loaded ?? "", 10) || PAGE_SIZE), MAX_LOADED);

  const resolvedStatus =
    status && isPersonStatus(status) ? status : undefined;
  const resolvedSort =
    sortParam && isPersonSort(sortParam) ? sortParam : undefined;
  const resolvedBodyRegions = bodyRegionsParam?.split(",").filter(Boolean);
  const resolvedBodyRegionMatch =
    bodyRegionMatchParam === "all" ? ("all" as const) : ("any" as const);
  const resolvedCompleteness =
    completenessParam && VALID_COMPLETENESS.has(completenessParam)
      ? (completenessParam as "low" | "medium" | "high")
      : undefined;
  const resolvedIdOrigin = isIcgIdOrigin(idOriginParam) ? idOriginParam : undefined;
  const birthdateFrom = parseDate(birthdateFromParam);
  const birthdateTo = parseDate(birthdateToParam);
  const createdFrom = parseDate(createdFromParam);
  const createdTo = parseDate(createdToParam);
  // Multi-facet rating param: comma-separated values, each either
  // "1".."5" or the literal "unrated". Anything unrecognised is dropped.
  const resolvedRatings = ratingParam
    ? ratingParam.split(",").filter(Boolean).map((v) => (v === "unrated" ? ("unrated" as const) : parseInt(v, 10)))
        .filter((v): v is number | "unrated" => v === "unrated" || (typeof v === "number" && v >= 1 && v <= 5 && !isNaN(v)))
    : undefined;

  // ADR-0033: tag filter → the matching person ids, ANDed with every other filter
  // The Intensity filter rides on the same query (ADR-0036, slice 4)
  const intensityMax = await getIntensityMax();
  const tagFilter = await resolveTagFilterParam(withIntensityFilter(tagsParam, intensityParam, intensityMax), "PERSON");
  const tagMatchIds = tagFilter ? await findTagMatchIds("PERSON", tagFilter.resolved) : undefined;

  const filters = {
    ids: tagMatchIds,
    q: q?.trim() || undefined,
    status: resolvedStatus ?? ("all" as const),
    watching: watchingParam === "true" || undefined,
    favorite: favoriteParam === "true" || undefined,
    idOrigin: resolvedIdOrigin,
    naturalHairColor: hairColor || undefined,
    bodyType: bodyType || undefined,
    ethnicity: ethnicity || undefined,
    nationalities: nationalityParam?.split(",").filter(Boolean),
    bodyRegions: resolvedBodyRegions?.length ? resolvedBodyRegions : undefined,
    bodyRegionMatch: resolvedBodyRegionMatch,
    ratings: resolvedRatings,
    sort: resolvedSort,
    completeness: resolvedCompleteness,
    birthdateFrom,
    birthdateTo,
    createdFrom,
    createdTo,
  };

  const parsedSlot = slotParam ? parseInt(slotParam, 10) : undefined;

  const [paginated, hairColors, bodyTypes, ethnicities, profileFramings, facetCounts, attributeGroups, contactCount, tagFacets, hasIntensity] = await Promise.all([
    getPersonsPaginated(filters, undefined, limit),
    getDistinctNaturalHairColors(),
    getDistinctBodyTypes(),
    getDistinctEthnicities(),
    getProfileCategories(),
    getPersonFacetCounts(filters),
    getAllPhysicalAttributeGroups(),
    countActiveContacts(),
    getTagFacets("PERSON"),
    hasIntensityCatalog(),
  ]);

  // A non-default (non-avatar-source) Profile framing selected for the card photos;
  // a stale or avatar-source slot falls back to the default Headshot avatar.
  const selectableSlots = new Set(profileFramings.filter((f) => !f.isAvatarSource).map((f) => f.slot));
  const slot = parsedSlot && selectableSlots.has(parsedSlot) ? parsedSlot : undefined;

  // Batch-load profile photos for visible persons (MediaItem-only)
  const personIds = paginated.items.map((p) => p.id);
  const headshotMap = await getHeadshotsForPersons(personIds, slot);

  const photoMap: Record<string, { url: string; focalX: number | null; focalY: number | null }> = {};
  for (const id of personIds) {
    const headshot = headshotMap.get(id);
    if (headshot) {
      photoMap[id] = headshot;
    }
  }

  // Build filter groups for toolbar
  const filterGroups: FilterGroup[] = [
    {
      type: "pill",
      param: "status",
      label: "Status",
      options: [
        { value: "all", label: "All" },
        { value: "active", label: "Active", count: facetCounts.status["active"] },
        { value: "inactive", label: "Inactive", count: facetCounts.status["inactive"] },
        { value: "wishlist", label: "Wishlist", count: facetCounts.status["wishlist"] },
        { value: "archived", label: "Archived", count: facetCounts.status["archived"] },
      ],
    },
  ];

  filterGroups.push({
    type: "toggle",
    param: "watching",
    label: "Watching",
  });

  filterGroups.push({
    type: "toggle",
    param: "favorite",
    label: "Favorite",
  });

  if (hasIntensity) {
    filterGroups.push({
      type: "facet",
      param: "intensity",
      label: "Peak intensity",
      options: intensityFilterOptions(intensityMax),
    });
  }

  filterGroups.push({
    type: "tags",
    param: "tags",
    entityType: "PERSON",
    facets: tagFacets,
    countNoun: "people",
    problems: tagFilter?.problems,
  });

  // ADR-0026: "Self-assigned" = the person is absent from the external
  // database, so their ICG-ID was minted here. Derived from the ID itself.
  filterGroups.push({
    type: "pill",
    param: "idOrigin",
    label: "ICG-ID",
    options: [
      { value: "all", label: "All" },
      { value: "external", label: "External", count: facetCounts.idOrigin["external"] },
      { value: "self", label: "Self-assigned", count: facetCounts.idOrigin["self"] },
    ],
  });

  filterGroups.push({
    type: "pill",
    param: "completeness",
    label: "Profile",
    options: [
      { value: "all", label: "All" },
      { value: "low", label: "Incomplete" },
      { value: "medium", label: "Partial" },
      { value: "high", label: "Complete" },
    ],
  });

  filterGroups.push({
    type: "daterange",
    paramFrom: "birthdateFrom",
    paramTo: "birthdateTo",
    label: "Birthdate",
  });

  filterGroups.push({
    type: "daterange",
    paramFrom: "createdFrom",
    paramTo: "createdTo",
    label: "Added",
  });

  filterGroups.push({
    type: "multifacet",
    param: "rating",
    label: "Rating",
    searchable: false,
    options: ratingFilterOptions(facetCounts.rating ?? {}),
  });

  if (hairColors.length > 0) {
    filterGroups.push({
      type: "facet",
      param: "hairColor",
      label: "Hair Color",
      options: hairColors.map((c) => ({
        value: c,
        label: c,
        count: facetCounts.naturalHairColor[c],
      })),
    });
  }

  // Only nations somebody in the list actually carries — the facet counts are
  // already computed under the other filters, so an empty option can never
  // appear. Sorted A–Z here; the dropdown can re-sort by count.
  const nationalityOptions = Object.entries(facetCounts.nationality)
    .map(([code, count]) => ({ code, count, country: findCountryByCode(code) }))
    .sort((a, b) => (a.country?.name ?? a.code).localeCompare(b.country?.name ?? b.code))
    .map(({ code, count, country }) => ({
      value: code,
      label: country?.name ?? code,
      displayLabel: (
        <span className="flex min-w-0 items-center gap-2">
          <FlagImage code={code} size={16} className="shrink-0" />
          <span className="truncate">{country?.name ?? code}</span>
        </span>
      ),
      count,
    }));

  if (nationalityOptions.length > 0) {
    filterGroups.push({
      type: "multifacet",
      param: "nationality",
      label: "Nationality",
      searchable: true,
      sortable: true,
      options: nationalityOptions,
    });
  }

  if (bodyTypes.length > 0) {
    filterGroups.push({
      type: "facet",
      param: "bodyType",
      label: "Body Type",
      options: bodyTypes.map((t) => ({
        value: t,
        label: t,
        count: facetCounts.bodyType[t],
      })),
    });
  }

  if (ethnicities.length > 0) {
    filterGroups.push({
      type: "facet",
      param: "ethnicity",
      label: "Ethnicity",
      options: ethnicities.map((e) => ({
        value: e,
        label: e,
        count: facetCounts.ethnicity[e],
      })),
    });
  }

  const toolbarConfig: BrowserToolbarConfig = {
    basePath: "/people",
    searchPlaceholder: "Search people…  (name:mar* · *ez · !x)",
    searchFields: PERSON_SEARCH_FIELDS,
    sortOptions: SORT_OPTIONS,
    defaultSort: "name-asc",
    filterGroups,
    resultCount: paginated.items.length,
    totalCount: paginated.totalCount,
    browseContextKey: "pulseboard-browse-context",
    groupByOptions: PEOPLE_GROUP_OPTIONS,
    defaultGroupBy: "none",
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-entity-person/15">
            <Users size={20} className="text-entity-person" />
          </div>
          <div>
            <h1 className="text-2xl font-bold leading-tight">People</h1>
            <p className="text-sm text-muted-foreground">
              {paginated.totalCount} {paginated.totalCount === 1 ? "person" : "people"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/people/contacts"
            className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-card/50 px-3 py-1.5 text-xs text-muted-foreground hover:bg-card/80 hover:text-foreground"
          >
            <BookUser size={12} />
            Contacts
            {contactCount > 0 && (
              <span className="ml-0.5 rounded-full bg-muted/70 px-1.5 text-[10px] font-medium tabular-nums">
                {contactCount}
              </span>
            )}
          </Link>
          <Link
            href="/people?mode=advanced"
            className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs text-blue-700 dark:text-blue-300 hover:bg-blue-500/20"
          >
            <Sparkles size={12} />
            Advanced filters
          </Link>
          <AddPersonSheet attributeGroups={attributeGroups} />
        </div>
      </div>

      {/* Saved views */}
      <Suspense>
        <SavedViewsBar scope="people" basePath="/people" views={await listSavedFilters("people")} legacyStorageKey="pulseboard-views-/people" />
      </Suspense>

      {/* Unified toolbar */}
      <Suspense>
        <BrowserToolbar config={toolbarConfig}>
          <BodyRegionFilterWrapper />
          <ProfileViewSelector framings={profileFramings} />
        </BrowserToolbar>
      </Suspense>

      {/* People grid */}
      <PersonList
        key={JSON.stringify(filters) + groupBy}
        persons={paginated.items}
        photoMap={photoMap}
        nextCursor={paginated.nextCursor}
        totalCount={paginated.totalCount}
        filters={filters}
        slot={slot}
        groupBy={groupBy}
      />
    </div>
    );
  });
}
