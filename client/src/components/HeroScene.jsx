import React from 'react';

/**
 * School-themed hero background: Holy Angels Comprehensive Secondary School
 * students in white tops with dark-blue skirts/trousers alongside a
 * respectfully dressed Reverend Father (Roman collar, black cassock),
 * in front of the school building. Rendered as an inline SVG so it ships
 * with zero external assets.
 */
export default function HeroScene() {
  return (
    <svg
      className="hero-scene"
      viewBox="0 0 1200 620"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bcd4ee" />
          <stop offset="55%" stopColor="#e8f0f9" />
          <stop offset="100%" stopColor="#f7efe0" />
        </linearGradient>
        <linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5f8f6b" />
          <stop offset="100%" stopColor="#3f6b4c" />
        </linearGradient>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbf7ee" />
          <stop offset="100%" stopColor="#eadfca" />
        </linearGradient>
        <linearGradient id="roof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d3b66" />
          <stop offset="100%" stopColor="#0f2747" />
        </linearGradient>
        <linearGradient id="path" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d8cdb8" />
          <stop offset="100%" stopColor="#bfb198" />
        </linearGradient>
      </defs>

      {/* sky */}
      <rect x="0" y="0" width="1200" height="620" fill="url(#sky)" />
      <circle cx="1010" cy="110" r="54" fill="#fff4d6" opacity="0.85" />
      <ellipse cx="170" cy="120" rx="120" ry="30" fill="#ffffff" opacity="0.55" />
      <ellipse cx="260" cy="150" rx="90" ry="24" fill="#ffffff" opacity="0.45" />
      <ellipse cx="880" cy="160" rx="110" ry="26" fill="#ffffff" opacity="0.4" />

      {/* distant trees */}
      <g fill="#33553f" opacity="0.9">
        <circle cx="70" cy="330" r="62" />
        <circle cx="140" cy="350" r="48" />
        <rect x="62" y="360" width="14" height="80" fill="#4a3826" />
        <circle cx="1120" cy="320" r="66" />
        <circle cx="1052" cy="346" r="46" />
        <rect x="1112" y="356" width="14" height="86" fill="#4a3826" />
      </g>

      {/* school building */}
      <g>
        <rect x="330" y="170" width="540" height="270" fill="url(#wall)" stroke="#d5c7ad" strokeWidth="2" />
        <polygon points="300,172 900,172 600,96" fill="url(#roof)" />
        <rect x="586" y="60" width="28" height="44" fill="#f3efe4" />
        <rect x="596" y="42" width="8" height="32" fill="#c9a227" />
        <rect x="580" y="52" width="40" height="8" fill="#c9a227" />
        {/* bell tower */}
        <rect x="556" y="110" width="88" height="120" fill="url(#wall)" stroke="#d5c7ad" strokeWidth="2" />
        <rect x="566" y="128" width="68" height="46" rx="23" fill="#0f2747" />
        <rect x="592" y="140" width="16" height="24" fill="#c9a227" />
        <rect x="600" y="90" width="0" height="0" />
        {/* windows */}
        <g fill="#27476f" stroke="#ffffff" strokeWidth="3">
          <rect x="368" y="210" width="46" height="64" rx="4" />
          <rect x="440" y="210" width="46" height="64" rx="4" />
          <rect x="700" y="210" width="46" height="64" rx="4" />
          <rect x="772" y="210" width="46" height="64" rx="4" />
          <rect x="368" y="320" width="46" height="64" rx="4" />
          <rect x="440" y="320" width="46" height="64" rx="4" />
          <rect x="700" y="320" width="46" height="64" rx="4" />
          <rect x="772" y="320" width="46" height="64" rx="4" />
          <rect x="512" y="320" width="46" height="64" rx="4" />
          <rect x="642" y="320" width="46" height="64" rx="4" />
        </g>
        {/* doorway */}
        <path d="M572 440 L572 330 Q600 296 628 330 L628 440 Z" fill="#27476f" stroke="#ffffff" strokeWidth="4" />
        <rect x="598" y="360" width="4" height="80" fill="#c9a227" />
        {/* steps */}
        <rect x="548" y="440" width="104" height="12" fill="#d8cdb8" />
        <rect x="532" y="452" width="136" height="12" fill="#c8bca5" />
        {/* sign */}
        <rect x="350" y="176" width="500" height="0" />
      </g>

      {/* lawn + walkway */}
      <rect x="0" y="460" width="1200" height="160" fill="url(#lawn)" />
      <polygon points="560,462 640,462 720,620 480,620" fill="url(#path)" />
      <polygon points="0,460 1200,460 1200,478 0,478" fill="#4b7a58" opacity="0.6" />

      {/* ---------- people ---------- */}

      {/* Reverend Father */}
      <g transform="translate(238 318)">
        <ellipse cx="52" cy="252" rx="52" ry="10" fill="#000" opacity="0.18" />
        {/* cassock */}
        <path d="M18 240 L26 96 Q52 80 78 96 L86 240 Z" fill="#161618" />
        <path d="M52 96 L52 240" stroke="#2a2a2f" strokeWidth="2" />
        {/* shoulders / arms */}
        <path d="M26 100 Q10 130 14 176 L28 174 Q28 132 38 108 Z" fill="#161618" />
        <path d="M78 100 Q94 130 90 176 L76 174 Q76 132 66 108 Z" fill="#161618" />
        {/* hands */}
        <circle cx="21" cy="186" r="9" fill="#8d5a3b" />
        <circle cx="83" cy="186" r="9" fill="#8d5a3b" />
        {/* holding a book */}
        <rect x="30" y="188" width="46" height="34" rx="3" fill="#0b2545" />
        <rect x="34" y="192" width="38" height="4" fill="#f3efe4" />
        <rect x="48" y="200" width="6" height="18" fill="#c9a227" />
        <rect x="41" y="205" width="20" height="6" fill="#c9a227" />
        {/* Roman collar */}
        <rect x="40" y="84" width="24" height="20" rx="4" fill="#ffffff" />
        <rect x="48" y="84" width="8" height="8" fill="#161618" />
        {/* neck */}
        <rect x="42" y="66" width="20" height="20" fill="#8d5a3b" />
        {/* head */}
        <ellipse cx="52" cy="44" rx="24" ry="27" fill="#8d5a3b" />
        {/* grey hair */}
        <path d="M28 40 Q30 12 52 12 Q74 12 76 40 Q70 22 52 22 Q34 22 28 40 Z" fill="#d9d9d9" />
        {/* face */}
        <circle cx="43" cy="44" r="2.6" fill="#1c1c1c" />
        <circle cx="61" cy="44" r="2.6" fill="#1c1c1c" />
        <path d="M42 57 Q52 64 62 57" stroke="#1c1c1c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M38 36 Q43 33 48 36 M56 36 Q61 33 66 36" stroke="#4a3a2a" strokeWidth="2" fill="none" />
      </g>

      {/* Girl 1 — white top, dark-blue skirt */}
      <g transform="translate(560 340)">
        <ellipse cx="54" cy="230" rx="44" ry="9" fill="#000" opacity="0.18" />
        {/* legs */}
        <rect x="34" y="190" width="14" height="40" rx="5" fill="#8d5a3b" />
        <rect x="58" y="190" width="14" height="40" rx="5" fill="#8d5a3b" />
        <rect x="30" y="224" width="22" height="10" rx="4" fill="#10233f" />
        <rect x="54" y="224" width="22" height="10" rx="4" fill="#10233f" />
        {/* socks */}
        <rect x="34" y="212" width="14" height="14" fill="#ffffff" />
        <rect x="58" y="212" width="14" height="14" fill="#ffffff" />
        {/* skirt */}
        <polygon points="24,150 82,150 92,196 14,196" fill="#12335c" />
        <polygon points="24,150 82,150 84,162 22,162" fill="#0d2848" />
        {/* blouse */}
        <path d="M26 66 Q54 54 82 66 L84 150 L24 150 Z" fill="#ffffff" />
        {/* sleeves + hands */}
        <rect x="10" y="70" width="16" height="52" rx="8" fill="#ffffff" />
        <rect x="82" y="70" width="16" height="52" rx="8" fill="#ffffff" />
        <circle cx="18" cy="128" r="8" fill="#8d5a3b" />
        <circle cx="90" cy="128" r="8" fill="#8d5a3b" />
        {/* collar + tie */}
        <polygon points="40,62 54,74 68,62 60,56 48,56" fill="#12335c" />
        <polygon points="50,74 58,74 56,96 52,96" fill="#12335c" />
        {/* books */}
        <rect x="86" y="110" width="34" height="10" rx="2" fill="#c9a227" />
        <rect x="88" y="120" width="30" height="9" rx="2" fill="#12335c" />
        {/* neck + head */}
        <rect x="46" y="44" width="16" height="16" fill="#8d5a3b" />
        <ellipse cx="54" cy="26" rx="21" ry="23" fill="#8d5a3b" />
        {/* hair with ribbons */}
        <path d="M33 24 Q33 2 54 2 Q75 2 75 24 Q68 10 54 10 Q40 10 33 24 Z" fill="#1d1a17" />
        <circle cx="30" cy="26" r="7" fill="#1d1a17" />
        <circle cx="78" cy="26" r="7" fill="#1d1a17" />
        <circle cx="28" cy="22" r="4" fill="#c9a227" />
        <circle cx="80" cy="22" r="4" fill="#c9a227" />
        <circle cx="46" cy="26" r="2.4" fill="#1c1c1c" />
        <circle cx="62" cy="26" r="2.4" fill="#1c1c1c" />
        <path d="M46 36 Q54 42 62 36" stroke="#1c1c1c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>

      {/* Boy 1 — white shirt, dark-blue trousers */}
      <g transform="translate(640 348)">
        <ellipse cx="50" cy="224" rx="42" ry="9" fill="#000" opacity="0.18" />
        <rect x="30" y="150" width="18" height="70" rx="4" fill="#12335c" />
        <rect x="52" y="150" width="18" height="70" rx="4" fill="#12335c" />
        <rect x="26" y="214" width="24" height="11" rx="4" fill="#0d1b30" />
        <rect x="50" y="214" width="24" height="11" rx="4" fill="#0d1b30" />
        <path d="M24 62 Q50 52 76 62 L78 152 L22 152 Z" fill="#ffffff" />
        <rect x="8" y="66" width="16" height="52" rx="8" fill="#ffffff" />
        <rect x="76" y="66" width="16" height="52" rx="8" fill="#ffffff" />
        <circle cx="16" cy="124" r="8" fill="#5c3a21" />
        <circle cx="84" cy="124" r="8" fill="#5c3a21" />
        <polygon points="38,58 50,70 62,58 55,52 45,52" fill="#12335c" />
        <polygon points="46,70 54,70 53,92 47,92" fill="#12335c" />
        <rect x="42" y="40" width="16" height="16" fill="#5c3a21" />
        <ellipse cx="50" cy="24" rx="20" ry="22" fill="#5c3a21" />
        <path d="M30 20 Q32 0 50 0 Q68 0 70 20 Q64 8 50 8 Q36 8 30 20 Z" fill="#121110" />
        <circle cx="43" cy="24" r="2.4" fill="#141414" />
        <circle cx="57" cy="24" r="2.4" fill="#141414" />
        <path d="M43 34 Q50 39 57 34" stroke="#141414" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>

      {/* Girl 2 — white top, dark-blue skirt, holding a folder */}
      <g transform="translate(716 344)">
        <ellipse cx="50" cy="228" rx="42" ry="9" fill="#000" opacity="0.18" />
        <rect x="32" y="186" width="14" height="40" rx="5" fill="#6b4423" />
        <rect x="54" y="186" width="14" height="40" rx="5" fill="#6b4423" />
        <rect x="28" y="220" width="22" height="10" rx="4" fill="#10233f" />
        <rect x="50" y="220" width="22" height="10" rx="4" fill="#10233f" />
        <rect x="32" y="208" width="14" height="14" fill="#ffffff" />
        <rect x="54" y="208" width="14" height="14" fill="#ffffff" />
        <polygon points="24,146 78,146 88,192 14,192" fill="#12335c" />
        <polygon points="24,146 78,146 80,158 22,158" fill="#0d2848" />
        <path d="M26 64 Q50 52 74 64 L78 146 L22 146 Z" fill="#ffffff" />
        <rect x="10" y="66" width="16" height="50" rx="8" fill="#ffffff" />
        <rect x="74" y="66" width="16" height="50" rx="8" fill="#ffffff" />
        <circle cx="18" cy="122" r="8" fill="#6b4423" />
        <circle cx="82" cy="122" r="8" fill="#6b4423" />
        <polygon points="38,58 50,70 62,58 55,52 45,52" fill="#12335c" />
        <polygon points="46,70 54,70 53,92 47,92" fill="#12335c" />
        <rect x="42" y="40" width="16" height="16" fill="#6b4423" />
        <ellipse cx="50" cy="24" rx="20" ry="22" fill="#6b4423" />
        <path d="M30 26 Q28 0 50 0 Q72 0 70 26 Q64 10 50 10 Q36 10 30 26 Z" fill="#151210" />
        <path d="M30 24 Q24 34 28 42 M70 24 Q76 34 72 42" stroke="#151210" strokeWidth="6" fill="none" strokeLinecap="round" />
        <circle cx="43" cy="26" r="2.4" fill="#141414" />
        <circle cx="57" cy="26" r="2.4" fill="#141414" />
        <path d="M44 36 Q50 41 56 36" stroke="#141414" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <rect x="78" y="104" width="30" height="38" rx="3" fill="#c9a227" />
        <rect x="82" y="112" width="22" height="4" fill="#12335c" />
      </g>

      {/* Boy 2 — white shirt, dark-blue trousers, waving */}
      <g transform="translate(796 352)">
        <ellipse cx="48" cy="220" rx="40" ry="9" fill="#000" opacity="0.18" />
        <rect x="30" y="148" width="17" height="68" rx="4" fill="#12335c" />
        <rect x="50" y="148" width="17" height="68" rx="4" fill="#12335c" />
        <rect x="26" y="210" width="23" height="11" rx="4" fill="#0d1b30" />
        <rect x="48" y="210" width="24" height="11" rx="4" fill="#0d1b30" />
        <path d="M24 60 Q48 50 72 60 L74 150 L22 150 Z" fill="#ffffff" />
        <rect x="8" y="62" width="15" height="50" rx="7" fill="#ffffff" />
        <circle cx="15" cy="118" r="8" fill="#a86f45" />
        <rect x="74" y="20" width="15" height="58" rx="7" fill="#ffffff" transform="rotate(24 81 49)" />
        <circle cx="90" cy="22" r="8" fill="#a86f45" />
        <polygon points="37,56 48,68 59,56 53,50 43,50" fill="#12335c" />
        <polygon points="44,68 52,68 51,90 45,90" fill="#12335c" />
        <rect x="40" y="38" width="16" height="16" fill="#a86f45" />
        <ellipse cx="48" cy="22" rx="19" ry="21" fill="#a86f45" />
        <path d="M29 20 Q30 0 48 0 Q66 0 67 20 Q60 8 48 8 Q36 8 29 20 Z" fill="#17130f" />
        <circle cx="41" cy="23" r="2.3" fill="#141414" />
        <circle cx="55" cy="22" r="2.3" fill="#141414" />
        <path d="M41 32 Q48 38 55 32" stroke="#141414" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>

      {/* foreground hedge */}
      <g fill="#2f5a41" opacity="0.9">
        <ellipse cx="60" cy="560" rx="80" ry="26" />
        <ellipse cx="150" cy="572" rx="70" ry="22" />
        <ellipse cx="1080" cy="560" rx="90" ry="26" />
        <ellipse cx="1160" cy="574" rx="60" ry="20" />
      </g>
    </svg>
  );
}
