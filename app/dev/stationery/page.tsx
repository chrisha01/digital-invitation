import { notFound } from 'next/navigation';
import { defaultEnvelope, DESIGNS } from '@/lib/designs';
import { defaultCard } from '@/lib/designs';
import { sampleLayers } from '@/lib/defaults';
import { isImmersiveId } from '@/components/immersive/scene-types';
import StationeryLab from './stationery-lab';

export const dynamic = 'force-dynamic';

export default function StationeryLabPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const designs = DESIGNS.flatMap(design => {
    const envelope = defaultEnvelope(design);
    if (!isImmersiveId(envelope.templateId)) return [];
    return [{
      name: design.name, kind: envelope.templateId, envelope,
      artwork: { designSlug: design.slug, card: { ...defaultCard(design), layers: sampleLayers(design) } },
    }];
  });
  return <StationeryLab designs={designs} />;
}
