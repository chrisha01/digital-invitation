/**
 * The invitation faces. Loaded only on pages that render a card or font picker.
 *
 * They are only worth a request where a card, a design grid or a font picker
 * can appear. The app's own screens read names and numbers in the UI faces the
 * root layout loads, so they never ask for these.
 */
const DESIGN_FONTS =
  'https://fonts.googleapis.com/css2?family=Allura&family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..700;1,6..96,400..700&family=Caveat:wght@400..700&family=Cormorant+Garamond:ital,wght@0,300..700;1,300..700&family=EB+Garamond:ital,wght@0,400..800;1,400..800&family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..700&family=Great+Vibes&family=Inter:wght@300..700&family=Libre+Baskerville:ital@0;1&family=Lora:ital,wght@0,400..700;1,400..700&family=Parisienne&family=Satisfy&display=swap';

export default function DesignFonts() {
  // A stylesheet, not a preload: the card should paint in its own face rather
  // than swap into it after the words have already been read.
  return <link rel="stylesheet" href={DESIGN_FONTS} precedence="design-fonts" />;
}
