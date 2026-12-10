// The fields each search box knows for "key:" (2026-12-10) — shared by the services and the boxes' "?" help.
import type { SearchField } from "@/lib/search-query";

export const PERSON_SEARCH_FIELDS: SearchField[] = [
  { key: "name", label: "Common name" },
  { key: "alias", label: "the other aliases" },
  { key: "id", label: "ICG-ID" },
];
export const SET_SEARCH_FIELDS: SearchField[] = [
  { key: "title", label: "Title" },
];
export const ACT_SEARCH_FIELDS: SearchField[] = [
  { key: "name", label: "Name" },
  { key: "alias", label: "Aliases" },
  { key: "text", label: "Description" },
];
export const OBJECT_SEARCH_FIELDS: SearchField[] = [
  { key: "name", label: "Name" },
  { key: "alias", label: "Aliases" },
];
export const TAG_SEARCH_FIELDS: SearchField[] = [
  { key: "name", label: "Name" },
  { key: "group", label: "Group" },
  { key: "alias", label: "Aliases" },
];
