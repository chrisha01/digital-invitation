# Immersive stationery

The six designs use the existing invitation, card layers, envelope settings and RSVP flow. Their persistent IDs live in `lib/types.ts` and their catalog entries in `lib/designs.ts`. No database migration or new dependency is required.

## Rendering

`components/immersive/ImmersiveScene.tsx` places the real InvitationCard between the recessed frame and the moving SVG surfaces. Each mechanism is a separately loaded module. Shared material definitions and frame artwork live in `scene-art.tsx`. The CSS in `scene.module.css` supplies the individual motion paths, attachment points and timing.

- Imperial Vault turns concentric rings, retracts bolts and swings rigid metal doors around their outer hinges. A warm light reveals the stationary card in the recessed chamber.
- Celestial Letter lifts its clasp and flap while the card slides beneath the fixed pocket.
- Secret Garden opens ten overlapping, veined petals in a staggered bloom. They settle around the stationary card as a botanical frame.
- Grand Theatre compresses the velvet wings and lifts the medallion to the valance.
- Crystal Chamber opens individual faceted surfaces around the stationary card.
- Japanese Puzzle retracts its rail and slides four panels into paired side tracks.

The editor, catalog, guest player and mobile web preview share the scene. The guest can skip, replay, or continue to the existing invitation details and RSVP. Reduced motion opens the final composition immediately. The renderer waits for its selected module before starting motion.

## Development lab

Run the local Next.js server and open `/dev/stationery`. This route returns 404 outside development. Select a scene, change its material colors, switch the preview width, or use Inspect frames to scrub the opening. Sample data stays in memory.

## Adding a mechanism

1. Add a stable template ID and catalog entry with suitable defaults and a card layout.
2. Create a separate SVG renderer in `components/immersive` using the shared material definitions and pivots. Keep the card behind its covering surfaces.
3. Register the ID in `scene-types.ts` and its lazy renderer in `ImmersiveScene.tsx`. Add mechanism-specific CSS and reduced-motion behavior.
4. Check the closed, intermediate and open frames in the lab at mobile and desktop widths. Verify preview, saved artwork, guest links, and RSVP continuation.

The physical simulations use SVG and CSS transforms. They do not model real fabric, refraction or mechanical physics. The mobile fallback used when the web preview cannot load remains the existing basic renderer. Full motion requires the shared web preview to load.
