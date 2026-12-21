import { describe, expect, it } from 'vitest';
import { IMMERSIVE_IDS, isImmersiveId } from '@/components/immersive/scene-types';
import { defaultEnvelope, DESIGNS } from '@/lib/designs';
import { buildInvitation } from '@/lib/defaults';
import { applyMobileDesignSettings } from '@/lib/mobile-design-settings';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import GuestView from '@/components/GuestView';
import { sampleInvitation, sampleViewer } from '@/lib/sample-invitation';

describe('immersive stationery catalog', () => {
  it('registers exactly one new design for each independent mechanism', () => {
    const entries = DESIGNS.filter(design => isImmersiveId(design.envelope.templateId));
    expect(entries).toHaveLength(6);
    expect(new Set(entries.map(design => design.envelope.templateId)).size).toBe(6);
    expect(entries.map(design => design.envelope.templateId)).toEqual(expect.arrayContaining([...IMMERSIVE_IDS]));
    expect(entries.every(design => design.newTemplate && !!design.cardLayout)).toBe(true);
    expect(isImmersiveId('botanical-romance')).toBe(false);
    expect(isImmersiveId(undefined)).toBe(false);
  });

  it.each(DESIGNS.filter(design => isImmersiveId(design.envelope.templateId)))(
    'preserves $name through serialized invitation and artwork edits', design => {
      const invitation = buildInvitation(design.slug);
      const saved = JSON.parse(JSON.stringify(invitation)) as typeof invitation;
      expect(saved.envelope.templateId).toBe(defaultEnvelope(design).templateId);
      const event = { ...saved.event };
      applyMobileDesignSettings(saved, { envelope: { color: '#123456', showSealInitial: false } });
      expect(saved.envelope).toMatchObject({
        templateId: design.envelope.templateId, color: '#123456', showSealInitial: false,
      });
      expect(saved.event).toEqual(event);
      expect(saved.card.layers.length).toBeGreaterThan(0);
    },
  );

  it('uses the accessible scene player for a guest invitation', () => {
    const invitation = buildInvitation('imperial-vault');
    const html = renderToStaticMarkup(createElement(GuestView, {
      inv: { ...sampleInvitation, designSlug: invitation.designSlug, envelope: invitation.envelope, card: invitation.card },
      viewer: sampleViewer,
    }));
    expect(html).toContain('Open invitation packaging');
    expect(html).toContain('Skip to invitation');
    expect(html).toContain('immersive-imperial-vault');
  });
});
