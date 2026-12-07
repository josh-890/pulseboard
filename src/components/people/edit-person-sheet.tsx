"use client";
/* eslint-disable react-hooks/incompatible-library */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  updatePersonSchema,
  type UpdatePersonFormValues,
  type UpdatePersonInput,
} from "@/lib/validations/person";
import { EthnicityFields } from "@/components/people/ethnicity-fields";
import { IntensityTraitsFields, type IntensityTraitDraft } from "@/components/people/intensity-traits-fields";
import { setPersonTraitsAction } from "@/lib/actions/intensity-actions";
import { CountryPicker } from "@/components/shared/country-picker";
import { updatePerson } from "@/lib/actions/person-actions";
import { PartialDateInput } from "@/components/shared/partial-date-input";
import { ChangeIcgIdDialog } from "@/components/people/change-icg-id-dialog";
import type { getPersonWithDetails } from "@/lib/services/person-service";

type PersonDetail = NonNullable<Awaited<ReturnType<typeof getPersonWithDetails>>>;

type EditPersonSheetProps = {
  person: PersonDetail;
  /** Intensity traits (ADR-0036 round 6, S7): what she can carry and what she carries, with the reasons */
  traits?: { options: { id: string; name: string; points: number }[]; selected: { extraId: string; reason: string | null }[] };
};

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-4 w-0.5 rounded-full bg-primary" />
      <h3 className="text-sm font-semibold text-foreground">{children}</h3>
    </div>
  );
}

export function EditPersonSheet({ person, traits }: EditPersonSheetProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const initialTraits = (): IntensityTraitDraft[] => (traits?.selected ?? []).map((t) => ({ extraId: t.extraId, reason: t.reason ?? "" }));
  const [traitDraft, setTraitDraft] = useState<IntensityTraitDraft[]>(initialTraits);

  const commonAlias = person.aliases.find((a) => a.isCommon);

  // Phase G Slice 16C T3: ethnicity now lives as two baseline ScalarDeltas.
  // Pull them off the included eras[] to pre-fill the split form fields.
  const baselineEra = person.eras.find((e) => e.isBaseline);
  const ethnicityBroadDelta = baselineEra?.scalarDeltas.find(
    (d) => d.attributeDefinitionId === "cattr-ethnicity-broad",
  );
  const ethnicitySpecificDelta = baselineEra?.scalarDeltas.find(
    (d) => d.attributeDefinitionId === "cattr-ethnicity-specific",
  );

  const getDefaults = (): UpdatePersonFormValues => ({
    id: person.id,
    commonName: commonAlias?.name ?? "",
    status: person.status,
    sexAtBirth: (person.sexAtBirth as "male" | "female" | undefined) ?? undefined,
    birthdate: person.birthdate
      ? person.birthdate.toISOString().slice(0, 10)
      : "",
    birthdatePrecision: (person.birthdatePrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? "UNKNOWN",
    birthdateModifier: (person.birthdateModifier as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER") ?? "EXACT",
    birthdateSource: person.birthdateSource ?? "",
    birthdateUnknown: person.birthdateUnknown ?? false,
    birthPlace: person.birthPlace ?? "",
    nationality: person.nationality ?? "",
    nationalityUnknown: person.nationalityUnknown ?? false,
    ethnicityBroad: ethnicityBroadDelta?.value ?? undefined,
    ethnicitySpecific: ethnicitySpecificDelta?.value ?? undefined,
    location: person.location ?? "",
    notes: person.notes ?? "",
    activeFrom: person.activeFrom
      ? person.activeFrom.toISOString().slice(0, 10)
      : "",
    activeFromPrecision: (person.activeFromPrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? "UNKNOWN",
    activeFromModifier: (person.activeFromModifier as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER") ?? "EXACT",
    activeFromSource: person.activeFromSource ?? "",
    retiredAt: person.retiredAt
      ? person.retiredAt.toISOString().slice(0, 10)
      : "",
    retiredAtPrecision: (person.retiredAtPrecision as "UNKNOWN" | "YEAR" | "MONTH" | "DAY") ?? "UNKNOWN",
    retiredAtModifier: (person.retiredAtModifier as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER") ?? "EXACT",
    retiredAtSource: person.retiredAtSource ?? "",
    specialization: person.specialization ?? "",
    rating: person.rating ?? undefined,
    pgrade: person.pgrade ?? undefined,
    claimedPhotosets: person.claimedPhotosets ?? undefined,
    claimedVideos: person.claimedVideos ?? undefined,
    claimedStatsNote: person.claimedStatsNote ?? "",
    watching: person.watching,
    watchPriority: person.watchPriority,
    watchNote: person.watchNote ?? "",
    watchSourceUrl: person.watchSourceUrl ?? "",
  });

  const form = useForm<UpdatePersonFormValues, unknown, UpdatePersonInput>({
    resolver: zodResolver(updatePersonSchema),
    defaultValues: getDefaults(),
  });

  const { isSubmitting } = form.formState;

  async function onSubmit(values: UpdatePersonInput) {
    const result = await updatePerson(values);

    if (result.success && traits) {
      const draft = traitDraft.map((t) => ({ extraId: t.extraId, reason: t.reason.trim() || null }));
      if (JSON.stringify(draft) !== JSON.stringify(traits.selected.map((t) => ({ extraId: t.extraId, reason: t.reason })))) {
        const r = await setPersonTraitsAction(person.id, draft);
        if (!r.success) {
          toast.error(r.error ?? "Could not save the intensity traits");
          return;
        }
      }
    }

    if (result.success) {
      toast.success("Person updated");
      setOpen(false);
      router.refresh();
      return;
    }

    if (typeof result.error === "object" && "fieldErrors" in result.error) {
      const fieldErrors = result.error.fieldErrors as Record<string, string[]>;
      for (const [field, messages] of Object.entries(fieldErrors)) {
        form.setError(field as keyof UpdatePersonInput, { message: messages[0] });
      }
      return;
    }

    toast.error(typeof result.error === "string" ? result.error : "Failed to update person");
  }

  return (
    <Sheet open={open} onOpenChange={(v) => {
      setOpen(v);
      if (v) {
        form.reset(getDefaults());
        setTraitDraft(initialTraits());
      }
    }}>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} data-edit-person-trigger>
        <Pencil size={16} />
        Edit
      </Button>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-2xl">
        <SheetHeader className="border-b pb-4 px-4">
          <SheetTitle className="text-lg font-semibold">Edit Person</SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Changes apply when you click Save.
          </SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="space-y-6">

                {/* Section 1 — Identity */}
                <section className="rounded-xl border bg-muted/30 dark:bg-muted/20 p-4 space-y-4">
                  <SectionHeader>Identity</SectionHeader>
                  <div className="grid grid-cols-2 gap-3">
                    <FormItem className="col-span-2">
                      <FormLabel className="flex items-center gap-1.5">
                        ICG-ID
                        <span className="ml-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          unique — change with care
                        </span>
                      </FormLabel>
                      <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm">
                        {person.icgId}
                        <ChangeIcgIdDialog
                          personId={person.id}
                          currentIcgId={person.icgId}
                          onSuccess={() => setOpen(false)}
                        />
                      </div>
                    </FormItem>

                    <FormField
                      control={form.control}
                      name="commonName"
                      render={({ field }) => (
                        <FormItem className="col-span-2">
                          <FormLabel>Display Name <span className="text-destructive">*</span></FormLabel>
                          <FormControl>
                            <Input placeholder="Common alias / display name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="status"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Status</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select status" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="active">Active</SelectItem>
                              <SelectItem value="inactive">Inactive</SelectItem>
                              <SelectItem value="wishlist">Wishlist</SelectItem>
                              <SelectItem value="archived">Archived</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="specialization"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Specialization</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Glamour" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="claimedPhotosets"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Claimed photosets</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              placeholder="from bio"
                              {...field}
                              value={(field.value as number | undefined) ?? ""}
                              onChange={(e) =>
                                field.onChange(e.target.value === "" ? undefined : e.target.value)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="claimedVideos"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Claimed videos</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              placeholder="from bio"
                              {...field}
                              value={(field.value as number | undefined) ?? ""}
                              onChange={(e) =>
                                field.onChange(e.target.value === "" ? undefined : e.target.value)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="claimedStatsNote"
                      render={({ field }) => (
                        <FormItem className="col-span-2">
                          <FormLabel>Claimed figures — source</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. THENUDE bio 2024 · manual count"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="location"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Location</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Los Angeles" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem className="col-span-2">
                          <FormLabel>Notes</FormLabel>
                          <FormControl>
                            <Textarea rows={3} placeholder="Internal notes…" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </section>

                {/* Section 2 — Career & Rating */}
                <section className="rounded-xl border bg-muted/30 dark:bg-muted/20 p-4 space-y-4">
                  <SectionHeader>Career &amp; Rating</SectionHeader>
                  <div className="grid grid-cols-4 gap-3">
                    <FormItem className="col-span-2">
                      <FormLabel>Active From</FormLabel>
                      <PartialDateInput
                        dateValue={form.watch("activeFrom") ?? ""}
                        precisionValue={form.watch("activeFromPrecision") ?? "UNKNOWN"}
                        onDateChange={(val) => form.setValue("activeFrom", val || undefined)}
                        onPrecisionChange={(val) => form.setValue("activeFromPrecision", val as "UNKNOWN" | "YEAR" | "MONTH" | "DAY")}
                        showModifier
                        modifierValue={form.watch("activeFromModifier") ?? "EXACT"}
                        onModifierChange={(val) => form.setValue("activeFromModifier", val as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER")}
                        showSource
                        sourceValue={form.watch("activeFromSource") ?? ""}
                        onSourceChange={(val) => form.setValue("activeFromSource", val || undefined)}
                      />
                    </FormItem>

                    <FormItem className="col-span-2">
                      <FormLabel>Retired At</FormLabel>
                      <PartialDateInput
                        dateValue={form.watch("retiredAt") ?? ""}
                        precisionValue={form.watch("retiredAtPrecision") ?? "UNKNOWN"}
                        onDateChange={(val) => form.setValue("retiredAt", val || undefined)}
                        onPrecisionChange={(val) => form.setValue("retiredAtPrecision", val as "UNKNOWN" | "YEAR" | "MONTH" | "DAY")}
                        showModifier
                        modifierValue={form.watch("retiredAtModifier") ?? "EXACT"}
                        onModifierChange={(val) => form.setValue("retiredAtModifier", val as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER")}
                        showSource
                        sourceValue={form.watch("retiredAtSource") ?? ""}
                        onSourceChange={(val) => form.setValue("retiredAtSource", val || undefined)}
                      />
                    </FormItem>

                    <FormField
                      control={form.control}
                      name="rating"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Rating (1–5)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              max={5}
                              placeholder="1–5"
                              {...field}
                              value={(field.value as number | undefined) ?? ""}
                              onChange={(e) =>
                                field.onChange(e.target.value === "" ? undefined : e.target.value)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="pgrade"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>PGRADE (1–10)</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              max={10}
                              placeholder="1–10"
                              {...field}
                              value={(field.value as number | undefined) ?? ""}
                              onChange={(e) =>
                                field.onChange(e.target.value === "" ? undefined : e.target.value)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </section>

                {/* Section 2½ — Watchlist */}
                <section className="rounded-xl border bg-muted/30 dark:bg-muted/20 p-4 space-y-4">
                  <SectionHeader>Watchlist</SectionHeader>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="watching"
                      render={({ field }) => (
                        <FormItem className="col-span-2 flex items-center justify-between gap-3">
                          <FormLabel className="mb-0">Monitor for new sets</FormLabel>
                          <FormControl>
                            <Switch
                              checked={field.value ?? false}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="watchPriority"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Priority</FormLabel>
                          <Select
                            value={field.value ?? "NORMAL"}
                            onValueChange={field.onChange}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="HIGH">High</SelectItem>
                              <SelectItem value="NORMAL">Normal</SelectItem>
                              <SelectItem value="LOW">Low</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="watchSourceUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Source URL</FormLabel>
                          <FormControl>
                            <Input placeholder="where new sets appear" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="watchNote"
                      render={({ field }) => (
                        <FormItem className="col-span-2">
                          <FormLabel>Watch note</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. check FemJoy monthly" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </section>

                {/* Section 3 — Origin */}
                <section className="rounded-xl border bg-muted/30 dark:bg-muted/20 p-4 space-y-4">
                  <SectionHeader>Origin</SectionHeader>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="sexAtBirth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Sex at Birth</FormLabel>
                          <Select
                            onValueChange={(v) => field.onChange(v === "_none" ? undefined : v)}
                            value={field.value ?? "_none"}
                          >
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select…" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="_none">— not specified —</SelectItem>
                              <SelectItem value="male">Male</SelectItem>
                              <SelectItem value="female">Female</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormItem className="col-span-2">
                      <FormLabel className="flex items-center justify-between gap-2">
                        <span>Birthdate</span>
                        {/* Slice 16 follow-up: verified-unknown affordance. */}
                        <label className="flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={form.watch("birthdateUnknown") ?? false}
                            onChange={(e) => {
                              const v = e.target.checked;
                              form.setValue("birthdateUnknown", v);
                              if (v) {
                                form.setValue("birthdate", undefined);
                                form.setValue("birthdatePrecision", "UNKNOWN");
                              }
                            }}
                            className="rounded border-white/15"
                          />
                          don&apos;t know
                        </label>
                      </FormLabel>
                      {form.watch("birthdateUnknown") ? (
                        <p className="text-sm italic text-muted-foreground/70">
                          Marked unknown.
                        </p>
                      ) : (
                        <PartialDateInput
                          dateValue={form.watch("birthdate") ?? ""}
                          precisionValue={form.watch("birthdatePrecision") ?? "UNKNOWN"}
                          onDateChange={(val) => form.setValue("birthdate", val || undefined)}
                          onPrecisionChange={(val) => form.setValue("birthdatePrecision", val as "UNKNOWN" | "YEAR" | "MONTH" | "DAY")}
                          showModifier
                          modifierValue={form.watch("birthdateModifier") ?? "EXACT"}
                          onModifierChange={(val) => form.setValue("birthdateModifier", val as "EXACT" | "APPROXIMATE" | "ESTIMATED" | "BEFORE" | "AFTER")}
                          showSource
                          sourceValue={form.watch("birthdateSource") ?? ""}
                          onSourceChange={(val) => form.setValue("birthdateSource", val || undefined)}
                        />
                      )}
                    </FormItem>

                    <FormField
                      control={form.control}
                      name="birthPlace"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Birth Place</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Berlin, Germany" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="nationality"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center justify-between gap-2">
                            <span>Nationality</span>
                            <label className="flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                              <input
                                type="checkbox"
                                checked={form.watch("nationalityUnknown") ?? false}
                                onChange={(e) => {
                                  const v = e.target.checked;
                                  form.setValue("nationalityUnknown", v);
                                  if (v) field.onChange("");
                                }}
                                className="rounded border-white/15"
                              />
                              don&apos;t know
                            </label>
                          </FormLabel>
                          <FormControl>
                            {form.watch("nationalityUnknown") ? (
                              <p className="text-sm italic text-muted-foreground/70">
                                Marked unknown.
                              </p>
                            ) : (
                              <CountryPicker
                                value={field.value || undefined}
                                onChange={(code) => field.onChange(code ?? "")}
                              />
                            )}
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Phase G Slice 16C T3+T4: Ethnicity = Broad SELECT +
                        Specific SELECT (filtered by Broad). */}
                    <EthnicityFields
                      broadName="ethnicityBroad"
                      specificName="ethnicitySpecific"
                      className="col-span-2"
                    />

                    {traits && (
                      <IntensityTraitsFields options={traits.options} value={traitDraft} onChange={setTraitDraft} className="col-span-2" />
                    )}
                  </div>
                </section>

              </div>
            </div>

            <SheetFooter className="border-t px-4 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving…" : "Save Changes"}
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
