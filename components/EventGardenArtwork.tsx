import { useId } from 'react';

/** Decorative cover from the Event Page design study. */
export default function EventGardenArtwork() {
  const id = useId().replace(/:/g, '');
  const sky = `${id}-sky`, hill = `${id}-hill`, grain = `${id}-grain`, tree = `${id}-tree`;
  return <svg viewBox="0 0 1000 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={sky} x2="0" y2="1"><stop stopColor="#d9e3d5" /><stop offset="1" stopColor="#f1dcb3" /></linearGradient>
      <linearGradient id={hill} x2="0" y2="1"><stop stopColor="#a7b794" /><stop offset="1" stopColor="#697f62" /></linearGradient>
      <pattern id={grain} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".65" fill="#77674d" opacity=".23" /></pattern>
      <g id={tree}>
        <path d="M0 0v94" stroke="#625b45" strokeWidth="7" />
        <path d="M0 67l-23-25M0 56l21-24" stroke="#625b45" strokeWidth="3" />
        <path d="M-38 38Q-52 15-29 4Q-20-20 1-13Q24-25 36-2Q56 8 43 31Q49 53 22 59Q0 75-20 57Q-43 56-38 38Z" fill="#607b59" />
        <path d="M-29 14Q-7-6 14 4M-28 35Q-4 20 22 28" fill="none" stroke="#8fa27b" strokeWidth="3" />
      </g>
    </defs>
    <path fill={`url(#${sky})`} d="M0 0h1000v330H0z" />
    <circle cx="752" cy="69" r="36" fill="#f8e6b9" />
    <path d="M0 183Q135 94 290 158T585 151Q725 102 1000 153v177H0Z" fill="#b9c6a5" />
    <path d="M0 220Q180 141 360 191Q530 220 713 176Q866 142 1000 185v145H0Z" fill={`url(#${hill})`} />
    <g opacity=".9">
      <use href={`#${tree}`} transform="translate(90 109) scale(1.25)" /><use href={`#${tree}`} transform="translate(172 133) scale(.85)" />
      <use href={`#${tree}`} transform="translate(900 103) scale(1.35)" /><use href={`#${tree}`} transform="translate(982 127) scale(1.05)" />
    </g>
    <g stroke="#7c7058" strokeLinejoin="round">
      <path d="M355 162l137-60 141 60Z" fill="#a68b67" strokeWidth="3" />
      <path d="M371 164h247v74H371z" fill="#ebd6af" strokeWidth="3" />
      <path d="M358 161h276v9H358zM365 232h264v8H365z" fill="#c7af89" strokeWidth="2" />
      <path d="M387 173h27v54h-27zM430 173h27v54h-27zM476 173h33v59h-33zM530 173h27v54h-27zM575 173h27v54h-27z" fill="#819284" strokeWidth="2" />
      <path d="M400 173v54m43-54v54m49-54v59m51-59v54m45-54v54" fill="none" stroke="#e8d2aa" strokeWidth="2" />
      <path d="M379 172v59m41-59v59m46-59v59m55-59v59m45-59v59m48-59v59" stroke="#f4e3c4" strokeWidth="5" />
    </g>
    <path d="M474 240h43l83 90H383Z" fill="#cfbf98" />
    <path d="M0 281Q160 239 316 274T626 264Q810 228 1000 269v61H0Z" fill="#738966" />
    <path d="M0 311Q150 271 342 302L383 330H0zm601 19q130-65 399-35v35Z" fill="#536f51" />
    <g fill="#e7cc95"><circle cx="107" cy="281" r="3" /><circle cx="129" cy="277" r="3" /><circle cx="154" cy="274" r="3" /><circle cx="810" cy="265" r="3" /><circle cx="838" cy="262" r="3" /><circle cx="861" cy="268" r="3" /></g>
    <path fill={`url(#${grain})`} d="M0 0h1000v330H0z" opacity=".5" />
  </svg>;
}
