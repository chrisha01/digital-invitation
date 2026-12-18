import { useId } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Line, Text as SvgText } from 'react-native-svg';
import { Motif } from './StationeryMotif';
import EnvelopeTemplateArt from './EnvelopeTemplateArt';
import type { CardStyle, Design, DesignState, EnvelopeStyle, Layer } from './designer-api';

/** Match the web editor's standard text recomposition when a template is selected. */
export function previewCard(design: Design, current: DesignState): CardStyle {
  if (design.slug === current.designSlug) return current.card;
  const existing = current.card.layers ?? [];
  const byName = new Map(existing.map(layer => [layer.name, layer]));
  const layouts = design.layers ?? [];
  const standard = layouts.flatMap(layout => {
    const old = byName.get(layout.name);
    if (!old) return [];
    return [{ ...layout, id: old.id, text: old.text, visible: old.visible,
      color: design.card.ink, font: ['Hosts', 'Venue'].includes(layout.name) ? design.heading : design.body }];
  });
  const names = new Set(layouts.map(layer => layer.name));
  return { ...design.card, photoSource: current.card.photoSource, portraitSource: current.card.portraitSource,
    photoOpacity: current.card.photoOpacity, portraitShape: current.card.portraitShape,
    portraitSize: current.card.portraitSize, portraitX: current.card.portraitX, portraitY: current.card.portraitY,
    layers: [...standard, ...existing.filter(layer => !names.has(layer.name))] };
}

function nativeFont(font?: string) {
  if (!font) return undefined;
  if (/\bJost\b/i.test(font)) return 'GatherlyJost';
  if (/\bDM Sans\b/i.test(font)) return 'GatherlyDMSans';
  if (/mono|courier/i.test(font)) return Platform.OS === 'ios' ? 'Menlo' : 'monospace';
  if (/vibes|caveat|parisienne|allura|satisfy|cursive|script/i.test(font)) return Platform.OS === 'ios' ? 'SnellRoundhand' : 'cursive';
  if (/bodoni|playfair|cormorant|baskerville|fraunces|garamond|lora|georgia|times|\bserif\b/i.test(font) && !/sans-serif/i.test(font)) {
    if (Platform.OS !== 'ios') return 'serif';
    if (/bodoni|cormorant|garamond/i.test(font)) return 'TimesNewRomanPSMT';
    if (/baskerville|playfair/i.test(font)) return 'Baskerville';
    return 'Georgia';
  }
  return undefined;
}

// These names and finishes follow the web card's data-card-style treatments.
const signatureStyles: Record<string, string> = {
  'the-heirloom': 'heirloom', 'the-silk-veil': 'silk', 'the-grand-affair': 'grand',
  'the-secret-garden': 'garden', 'the-postmark': 'postmark', 'the-sculpture': 'sculpture',
  'the-celestial': 'celestial', 'the-wonderland': 'wonderland', 'the-origami': 'origami', 'the-epoque': 'epoque',
};

function SignatureFinish({ styleName }: { styleName?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!styleName) return null;
  const arch = styleName === 'garden' || styleName === 'celestial' || styleName === 'epoque';
  const edge = styleName === 'sculpture' ? 'M0 14L490 0 500 686 10 700Z'
    : styleName === 'origami' ? 'M20 0H480L500 20V680L480 700H20L0 680V20Z'
    : 'M1 1H499V699H1Z';
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={'finish' + id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity=".35" />
          <Stop offset=".35" stopColor="#ffffff" stopOpacity="0" />
          <Stop offset="1" stopColor="#75644e" stopOpacity=".12" />
        </LinearGradient>
      </Defs>
      {['silk', 'sculpture', 'origami', 'garden', 'epoque', 'heirloom'].includes(styleName) ? <Path d={edge} fill={'url(#finish' + id + ')'} /> : null}
      {styleName === 'heirloom' || styleName === 'epoque' ? <G stroke="#92734e" strokeOpacity=".55" fill="none">
        <Rect x="7" y="7" width="486" height="686" rx={styleName === 'epoque' ? 30 : 0} strokeWidth="1.5" />
        <Path d={Array.from({ length: 70 }, (_, i) => 'M0 ' + i * 10 + 'H500').join(' ')} strokeOpacity=".055" />
      </G> : null}
      {styleName === 'silk' ? <Rect x="5" y="5" width="490" height="690" fill="none" stroke="#ffffff" strokeOpacity=".65" /> : null}
      {styleName === 'grand' ? <G fill="none"><Rect x="4" y="4" width="492" height="692" stroke="#a78354" strokeWidth="8" /><Rect x="10" y="10" width="480" height="680" stroke="#f8edda" strokeWidth="1.5" /></G> : null}
      {arch ? <Rect x="8" y="8" width="484" height="684" rx="110" ry="85" stroke={styleName === 'celestial' ? '#c9a968' : '#718064'} fill="none" strokeWidth="1.5" /> : null}
      {styleName === 'postmark' ? <Rect x="7" y="7" width="486" height="686" fill="none" stroke="#9b5146" strokeWidth="2" strokeDasharray="5 4" /> : null}
      {styleName === 'wonderland' ? <G fill="none"><Rect x="4" y="4" width="492" height="692" rx="15" stroke="#583c53" strokeWidth="8" /><Rect x="10" y="10" width="480" height="680" rx="10" stroke="#f2d9aa" /></G> : null}
      {styleName === 'sculpture' || styleName === 'origami' ? <Path d={edge} fill="none" stroke="#78939a" strokeWidth="2" /> : null}
      {styleName === 'origami' ? <Path d="M0 0L45 0 0 56Z M500 700L455 700 500 644Z" fill="#78939a" fillOpacity=".18" /> : null}
      {styleName === 'celestial' ? <G fill="#c9a968" fillOpacity=".75"><Circle cx="70" cy="126" r="1.8" /><Circle cx="420" cy="196" r="1.8" /></G> : null}
    </Svg>
  </View>;
}

export function CardArtwork({ card, width, designSlug }: { card: CardStyle; width: number; designSlug?: string }) {
  const height = width * 1.4;
  const border = Math.max(0.5, width / 500);
  const secondRule = width * (card.border === 'frame' ? 22 : 4) / 500;
  const firstRule = width * (card.border === 'frame' ? 12 : 0) / 500;
  const signature = designSlug ? signatureStyles[designSlug] : undefined;
  const rounded = signature === 'garden' || signature === 'celestial' || signature === 'epoque';
  const shape = card.portraitShape || 'circle';
  const hosts = card.layers?.find(layer => layer.name === 'Hosts' && layer.visible !== false)
    ?? card.layers?.find(layer => layer.visible !== false);
  const topLine = Math.min(...(card.layers ?? []).filter(layer => layer.visible !== false).map(layer => layer.y), 100);
  const aspect = shape === 'arch' ? 1.16 : shape === 'oval' ? 4 / 3 : 1;
  const placed = typeof card.portraitX === 'number' && typeof card.portraitY === 'number';
  const portraitSize = width * (placed ? card.portraitSize ?? 20
    : Math.min(card.portraitSize ?? 20, Math.max(6, (topLine - 2) * 1.4 / aspect))) / 100;
  const portraitHeight = portraitSize * aspect;
  const portraitX = width * (placed ? card.portraitX! : hosts ? hosts.x + hosts.width / 2 : 50) / 100;
  const portraitY = placed ? height * card.portraitY! / 100
    : Math.max(height * (topLine - 1) / 100 - portraitHeight / 2, portraitHeight / 2 + height * .005);
  return <View accessible={false} style={[s.card, { width, height, backgroundColor: card.background,
    ...(rounded ? { borderTopLeftRadius: width * .22, borderTopRightRadius: width * .22 } : {}),
    ...(signature === 'wonderland' ? { borderTopLeftRadius: width * .04, borderTopRightRadius: width * .04 } : {}),
  }]}>
    <SignatureFinish styleName={signature} />
    {card.photoSource ? <Image source={card.photoSource} resizeMode="cover" fadeDuration={0}
      style={{ position: 'absolute', top: 0, left: 0, width, height, opacity: card.photoOpacity ?? 1 }} /> : null}
    {card.portraitSource && hosts ? <View pointerEvents="none" style={{ position: 'absolute',
      left: portraitX - portraitSize / 2, top: portraitY - portraitHeight / 2,
      width: portraitSize, height: portraitHeight, padding: width * .022,
      backgroundColor: card.background, borderColor: card.accent, borderWidth: Math.max(.5, width / 500),
      overflow: 'hidden', ...(shape === 'circle' || shape === 'oval'
        ? { borderRadius: portraitSize / 2 }
        : shape === 'arch' ? { borderTopLeftRadius: portraitSize / 2, borderTopRightRadius: portraitSize / 2,
          borderBottomLeftRadius: portraitSize * .1, borderBottomRightRadius: portraitSize * .1 }
        : { borderRadius: portraitSize * .14 }),
    }}><Image source={card.portraitSource} resizeMode="cover" fadeDuration={0}
      style={{ width: '100%', height: '100%', borderRadius: shape === 'circle' || shape === 'oval' ? portraitSize / 2 : portraitSize * .1 }} />
    </View> : null}
    {card.motif ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Motif id={card.motif} ink={card.ink} accent={card.accent} />
    </View> : null}
    {card.border !== 'none' ? <View pointerEvents="none" style={[s.border, {
      top: firstRule, bottom: firstRule, left: firstRule, right: firstRule,
      borderColor: card.borderColor, borderWidth: border,
    }]} /> : null}
    {card.border === 'double' || card.border === 'frame' ? <View pointerEvents="none" style={[s.border, {
      top: secondRule, bottom: secondRule, left: secondRule, right: secondRule,
      borderColor: card.borderColor, borderWidth: border,
    }]} /> : null}
    {(card.layers ?? []).filter(layer => layer.visible !== false && layer.text).map((layer, index) =>
      <CardText key={layer.id ?? layer.name + index} layer={layer} width={width} height={height} ink={card.ink} />)}
  </View>;
}

function CardText({ layer, width, height, ink }: { layer: Layer; width: number; height: number; ink: string }) {
  const size = Math.max(1, width * layer.size / 100);
  return <Text allowFontScaling={false} style={{
    position: 'absolute', top: height * layer.y / 100, left: width * layer.x / 100,
    width: width * layer.width / 100, color: layer.color || ink, fontSize: size,
    lineHeight: size * (layer.lineHeight || 1.35), textAlign: layer.align,
    fontFamily: nativeFont(layer.font), fontStyle: layer.italic ? 'italic' : 'normal',
    fontWeight: layer.weight && layer.weight >= 600 ? '600' : '400',
    letterSpacing: size * (layer.tracking || 0), textTransform: layer.uppercase ? 'uppercase' : 'none',
  }}>{layer.text}</Text>;
}

const gate = new Set(['opera-gatefold', 'garden-doors', 'theatre-rise', 'celestial-aperture']);
const bands = new Set(['vellum-belly-band', 'silk-veil', 'sculpture-lock']);
const folios = new Set(['heirloom-folio', 'saltwater-folio', 'letter-unfold', 'postmark-letter']);
const ribbons = new Set(['satin-ribbon-keepsake', 'lace-unveil', 'botanical-romance']);

/** A static material study of the selected envelope; opening is handled on the web. */
export function EnvelopeArtwork({ envelope: e, width, recipient, monogram }: {
  envelope: EnvelopeStyle; width: number; recipient?: string; monogram?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const form = e.form || 'classic';
  const template = e.templateId || '';
  const isGate = form === 'gatefold' || gate.has(template);
  const isBand = form === 'belly-band' || bands.has(template);
  const isFolio = form === 'folio' || form === 'slipcase' || folios.has(template);
  const isRibbon = form === 'ribbon-wrap' || ribbons.has(template);
  const hex = /^#([0-9a-f]{6})$/i.exec(e.color)?.[1];
  const rgb = hex ? [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)) : [255, 255, 255];
  const dark = .299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2] < 140;
  const ink = dark ? '#fff7e9' : '#302a25';
  const initial = monogram?.trim().charAt(0).toUpperCase() || '';
  const height = width * .7;
  return <View accessible={false} style={[s.envelope, { width, height, backgroundColor: e.color }]}>
    <Svg width="100%" height="100%" viewBox="0 0 500 350" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={'paper' + id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity=".13" />
          <Stop offset=".6" stopColor={e.color} stopOpacity="0" />
          <Stop offset="1" stopColor="#000000" stopOpacity=".09" />
        </LinearGradient>
        <LinearGradient id={'seal' + id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity=".32" />
          <Stop offset=".42" stopColor={e.sealColor} />
          <Stop offset="1" stopColor="#000000" stopOpacity=".22" />
        </LinearGradient>
      </Defs>
      <Rect width="500" height="350" fill={'url(#paper' + id + ')'} />
      {template ? <EnvelopeTemplateArt id={template} envelope={e} initial={initial} ink={ink} /> : null}
      {!template && (isGate ? <G stroke={ink} strokeOpacity=".3" strokeWidth="1.2" fill="none">
        <Path d="M250 0V350 M0 0L250 150 500 0 M0 350L250 205 500 350" />
        <Path d="M243 0V350" strokeOpacity=".13" />
      </G> : isFolio ? <G stroke={ink} strokeOpacity=".3" strokeWidth="1.3" fill="none">
        <Rect x="24" y="18" width="462" height="314" />
        <Path d="M35 0V350 M42 0V350" strokeOpacity=".5" />
      </G> : !isBand && !isRibbon ? <G>
        <Path d="M0 350L250 176 500 350Z" fill="#ffffff" fillOpacity=".07" />
        <Path d={e.flap === 'flat' ? 'M0 0H500V120L250 146 0 120Z'
          : e.flap === 'rounded' ? 'M0 0H500V92Q370 180 250 185Q130 180 0 92Z'
          : 'M0 0H500L250 184Z'} fill={e.color} />
        <Path d="M0 0L250 184 500 0 M0 350L215 190 M500 350L285 190" stroke={ink} strokeOpacity=".23" strokeWidth="1.3" fill="none" />
      </G> : null)}
      {!template && isBand ? <G>
        <Rect x="0" y="118" width="500" height="100" fill={e.linerColor} />
        <Path d="M0 124H500 M0 211H500" stroke={e.linerColor2} strokeWidth="1.5" />
      </G> : null}
      {!template && isRibbon ? <G>
        <Rect x="220" y="0" width="60" height="350" fill={e.linerColor} />
        <Rect x="0" y="142" width="500" height="57" fill={e.linerColor} />
        <Path d="M224 0V350 M276 0V350 M0 147H500 M0 194H500" stroke={e.linerColor2} strokeWidth="2" />
        <Path d="M248 168C175 101 140 129 180 169C202 187 229 177 248 168Z M252 168C325 101 360 129 320 169C298 187 271 177 252 168Z" fill={e.linerColor} stroke={e.linerColor2} strokeWidth="2" />
      </G> : null}
      {e.seal !== 'none' && !isRibbon && !template ? <G>
        <Circle cx="250" cy="178" r="23" fill={e.sealColor} />
        <Circle cx="250" cy="178" r="23" fill={'url(#seal' + id + ')'} />
        <Circle cx="250" cy="178" r="17" fill="none" stroke="#ffffff" strokeOpacity=".5" strokeWidth="1.2" />
        <G transform="translate(230 158)" stroke="#ffffff" strokeOpacity=".8" fill="none" strokeWidth="1.5">
          {e.seal === 'monogram' ? (e.showSealInitial !== false && initial
            ? <SvgText x="20" y="28" textAnchor="middle" fontFamily={Platform.OS === 'android' ? 'serif' : 'Georgia'} fontSize="24" fill="#ffffff" stroke="none">{initial}</SvgText>
            : <><Circle cx="20" cy="20" r="10.5" /><Circle cx="20" cy="20" r="6.5" /><Path d="M20 11v18M11 20h18" /></>)
            : e.seal === 'heart' ? <Path d="M20 31 8.8 20.5C2 13.6 12.5 5.4 20 13.1c7.5-7.7 18-0.5 11.2 7.4L20 31Z" />
            : e.seal === 'floral' ? <><Path d="M20 32V14m0 12c-5 0-8-2-9-7 5 0 8 2 9 7Zm0-5c5 0 8-2 9-7-5 0-8 2-9 7Z" /><Circle cx="20" cy="10" r="3.2" /></>
            : e.seal === 'crest' ? <><Path d="M8 8h24v12c0 7-5.1 11-12 14-6.9-3-12-7-12-14V8Z" />
              {e.showSealInitial !== false && initial ? <SvgText x="20" y="25" textAnchor="middle" fontSize="13" fill="#ffffff" stroke="none">{initial}</SvgText> : <Path d="M20 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />}</>
            : e.seal === 'rosette' ? <><Circle cx="20" cy="20" r="4" />
              {Array.from({ length: 8 }, (_, index) => <Path key={index} d="M20 15q-5-6 0-10q5 4 0 10Z" transform={'rotate(' + index * 45 + ' 20 20)'} />)}</>
            : <Path d="m20 5 3.7 10.6L35 20l-11.3 3.9L20 35l-3.7-11.1L5 20l11.3-4.4L20 5Z" />}
        </G>
      </G> : null}
      {e.stamp !== 'none' ? <G>
        <Rect x="446" y="19" width="32" height="42" fill={e.linerColor} stroke={e.stampColor} strokeWidth="1" />
        <Path d="M451 55L462 31 473 55Z" fill="none" stroke={e.stampColor} strokeWidth="1.5" />
      </G> : null}
      <Line x1="0" y1="0" x2="500" y2="0" stroke="#ffffff" strokeOpacity=".3" />
    </Svg>
    <View pointerEvents="none" style={[s.address, { top: height * .69 }]}>
      <Text allowFontScaling={false} style={{ color: ink, fontSize: width * .025, letterSpacing: width * .006 }}>FOR</Text>
      <Text allowFontScaling={false} numberOfLines={2} style={{ color: ink, fontSize: width * .06, fontFamily: nativeFont(e.font) || (Platform.OS === 'android' ? 'serif' : 'Georgia'), textAlign: 'center' }}>{recipient || 'Guest name'}</Text>
    </View>
  </View>;
}

const s = StyleSheet.create({
  card: { overflow: 'hidden' },
  border: { position: 'absolute' },
  envelope: { overflow: 'hidden' },
  address: { position: 'absolute', left: '8%', right: '8%', alignItems: 'center', gap: 2 },
});
