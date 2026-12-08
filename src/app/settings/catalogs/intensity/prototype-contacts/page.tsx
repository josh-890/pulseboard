import { Suspense } from "react";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import { getSpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { PrototypeContacts } from "@/components/prototype-contacts/prototype-contacts";

export const dynamic = "force-dynamic";

// PROTOTYPE (2026-12-08) — throwaway route: entering contacts (site · action · who · with what). Nothing is saved.
export default async function PrototypeContactsPage() {
  return withTenantFromHeaders(async () => {
    const cat = await getSpheresCatalog();
    const objects = cat.objects.map((o) => ({ name: o.name, diameterCm: o.diameterCm }));
    return (
      <div className="space-y-4 pb-20">
        <div>
          <h1 className="text-2xl font-bold">Prototype · contacts</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Throwaway. Enter what happens on her body — place · action · who · with what — in three ways (← → at the
            bottom). The question: can you describe exactly and unambiguously what is going on? Try mixed scenes: W2
            fingers her pussy while M1 is in her anus; clamps with weights on her nipples; she spreads her own labia while
            M1 licks her clitoris; her own fist in her pussy. Note what you cannot say. Nothing is saved.
          </p>
        </div>
        <Suspense>
          <PrototypeContacts objects={objects} />
        </Suspense>
      </div>
    );
  });
}
