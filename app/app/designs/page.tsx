import DesignFonts from '@/components/DesignFonts';
import DesignGallery from '@/components/app/DesignGallery';
import { requireUser } from '@/lib/auth';
import { sampleLayers } from '@/lib/defaults';
import { defaultCard, defaultEnvelope, DESIGNS } from '@/lib/designs';

export const dynamic = 'force-dynamic';

export default async function AppDesignsPage() {
  await requireUser('/app/designs');
  const groups = new Map<string, typeof DESIGNS>();
  for (const design of DESIGNS) {
    const group = groups.get(design.category);
    if (group) group.push(design);
    else groups.set(design.category, [design]);
  }

  return (
    <main className="m-page m-page-designs">
      <DesignFonts />
      <header className="m-head">
        <h1 className="m-title">Designs</h1>
        <p className="m-sub">Every design is included on every plan. Choose one to start a draft.</p>
      </header>
      <p className="m-meta">{DESIGNS.length} designs, all available</p>
      <DesignGallery
        showCategory
        groups={[...groups].map(([category, designs]) => ({
          category,
          designs: designs.map((design) => ({
            name: design.name,
            isNew: design.newTemplate,
            artwork: {
              designSlug: design.slug,
              card: { ...defaultCard(design), layers: sampleLayers(design) },
              envelope: defaultEnvelope(design),
            },
          })),
        }))}
      />
    </main>
  );
}
