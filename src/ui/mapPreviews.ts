import { MapId } from '../game/types';

/**
 * Hand-crafted Chinese Ink-Wash (水墨丹青) miniature landscape preview illustrations
 * for each selectable stage card in the Stage Select gallery.
 */
export function getMapPreviewSvg(mapId: MapId): string {
  if (mapId === 'chibi') {
    return `
      <svg viewBox="0 0 360 190" xmlns="http://www.w3.org/2000/svg" class="map-preview-svg" aria-hidden="true">
        <defs>
          <linearGradient id="cb-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1c2530"/>
            <stop offset="58%" stop-color="#2e3c4c"/>
            <stop offset="100%" stop-color="#454e56"/>
          </linearGradient>
          <linearGradient id="cb-river" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#25343c"/>
            <stop offset="55%" stop-color="#3a5258"/>
            <stop offset="100%" stop-color="#4c6466"/>
          </linearGradient>
          <linearGradient id="cb-cliff" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#9c4130"/>
            <stop offset="100%" stop-color="#4a221b"/>
          </linearGradient>
          <radialGradient id="cb-fire" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffbe5c" stop-opacity="0.95"/>
            <stop offset="45%" stop-color="#d94b2b" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#d94b2b" stop-opacity="0"/>
          </radialGradient>
        </defs>

        <!-- Night Sky -->
        <rect width="360" height="190" fill="url(#cb-sky)"/>

        <!-- Pale Moon & Mist Halo -->
        <circle cx="72" cy="42" r="24" fill="#d9e4ee" opacity="0.16"/>
        <circle cx="72" cy="42" r="14" fill="#f5eed9" opacity="0.92"/>

        <!-- Distant Ink Mountains -->
        <path d="M0 105 Q45 64 95 92 T190 82 T275 72 L360 95 L360 118 L0 118 Z" fill="#2c3742" opacity="0.72"/>

        <!-- Yangtze River -->
        <rect x="0" y="106" width="258" height="84" fill="url(#cb-river)"/>
        <path d="M18 124 Q55 120 92 125 M115 144 Q158 139 200 145 M34 166 Q82 162 128 168 M142 175 Q185 170 228 176"
              stroke="#d7e4e2" stroke-opacity="0.26" stroke-width="2" fill="none" stroke-linecap="round"/>

        <!-- Towering Cinnabar Red Cliffs on Right -->
        <path d="M232 190 L244 106 L262 62 L292 42 L322 52 L346 34 L360 48 L360 190 Z" fill="url(#cb-cliff)"/>
        <path d="M244 106 L262 62 L276 74 L268 124 L250 190 L232 190 Z" fill="#5b281f" opacity="0.55"/>

        <!-- "赤壁" Cliff Inscription -->
        <rect x="278" y="64" width="26" height="44" rx="2" fill="#6f2f23" stroke="#2a1612" stroke-width="1.4"/>
        <text x="291" y="82" text-anchor="middle" fill="#f6e3c6" font-size="13" font-weight="700" font-family="Songti SC, serif">赤</text>
        <text x="291" y="100" text-anchor="middle" fill="#f6e3c6" font-size="13" font-weight="700" font-family="Songti SC, serif">壁</text>

        <!-- Blazing Beacon Fire & Glow on Cliff Ridge -->
        <circle cx="326" cy="56" r="22" fill="url(#cb-fire)"/>
        <rect x="321" y="57" width="10" height="16" fill="#4f352c"/>
        <path d="M326 42 Q333 52 326 59 Q319 52 326 42 Z" fill="#ff8438"/>

        <!-- Command Camp Gatehouse on Elevated Shore -->
        <rect x="298" y="126" width="44" height="22" fill="#5c473c" stroke="#1a1716" stroke-width="1.5"/>
        <polygon points="292,126 320,111 348,126" fill="#1e2226"/>
        <rect x="313" y="135" width="14" height="13" fill="#141414"/>
        <circle cx="308" cy="133" r="3" fill="#ff7338"/>
        <circle cx="332" cy="133" r="3" fill="#ff7338"/>

        <!-- Chained Warships (铁索连舟) crossing the Yangtze -->
        <!-- Ship 1 (Enemy Flagship) -->
        <path d="M18 134 L66 134 L58 148 L24 148 Z" fill="#2c2018" stroke="#141618" stroke-width="1.4"/>
        <line x1="40" y1="134" x2="40" y2="96" stroke="#221912" stroke-width="2.5"/>
        <path d="M41 99 L62 108 L59 128 L41 126 Z" fill="#23272c" stroke="#141618" stroke-width="1.2"/>
        <circle cx="62" cy="128" r="5" fill="none" stroke="#e34d34" stroke-width="2"/>

        <!-- Ship 2 (Mid Fleet) -->
        <path d="M90 150 L142 150 L134 163 L98 163 Z" fill="#3a2a1f" stroke="#141618" stroke-width="1.4"/>
        <line x1="116" y1="150" x2="116" y2="118" stroke="#221912" stroke-width="2.2"/>
        <path d="M117 121 L136 128 L134 144 L117 143 Z" fill="#d8cbb2" stroke="#26292e" stroke-width="1.1"/>
        <circle cx="96" cy="145" r="3" fill="#ff8438"/>

        <!-- Ship 3 (Vanguard Fleet) -->
        <path d="M168 136 L220 136 L212 149 L176 149 Z" fill="#3a2a1f" stroke="#141618" stroke-width="1.4"/>
        <line x1="194" y1="136" x2="194" y2="106" stroke="#221912" stroke-width="2.2"/>
        <path d="M195 109 L213 116 L211 131 L195 130 Z" fill="#d8cbb2" stroke="#26292e" stroke-width="1.1"/>
        <circle cx="176" cy="131" r="3" fill="#ff8438"/>

        <!-- Iron Chains & Boarding Planks connecting fleet to shore -->
        <path d="M62 140 Q78 150 93 153 M138 154 Q154 148 171 141 M216 141 Q236 138 258 138"
              stroke="#141618" stroke-width="2.4" stroke-dasharray="4 2" fill="none"/>
        <path d="M254 139 L298 142" stroke="#d5c5ab" stroke-width="5" stroke-linecap="round"/>

        <!-- Highlighted Build Pad Dots -->
        <circle cx="84" cy="124" r="5" fill="#d9cfba" stroke="#b83a28" stroke-width="1.8"/>
        <circle cx="156" cy="166" r="5" fill="#d9cfba" stroke="#b83a28" stroke-width="1.8"/>
        <circle cx="272" cy="156" r="5" fill="#d9cfba" stroke="#b83a28" stroke-width="1.8"/>
      </svg>
    `;
  }

  // Default: 'valley' (溪桥古道)
  return `
    <svg viewBox="0 0 360 190" xmlns="http://www.w3.org/2000/svg" class="map-preview-svg" aria-hidden="true">
      <defs>
        <linearGradient id="vl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d8d1c0"/>
          <stop offset="55%" stop-color="#ede6d5"/>
          <stop offset="100%" stop-color="#e3dac6"/>
        </linearGradient>
        <linearGradient id="vl-mtn1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5d6f6c" stop-opacity="0.7"/>
          <stop offset="100%" stop-color="#e6decb" stop-opacity="0.1"/>
        </linearGradient>
        <linearGradient id="vl-mtn2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3c4b4c" stop-opacity="0.82"/>
          <stop offset="100%" stop-color="#ded6c2" stop-opacity="0.12"/>
        </linearGradient>
      </defs>

      <!-- Warm Xuan-Paper Sky -->
      <rect width="360" height="190" fill="url(#vl-sky)"/>

      <!-- Vermilion Morning Sun -->
      <circle cx="276" cy="44" r="24" fill="#c84834" opacity="0.16"/>
      <circle cx="276" cy="44" r="13" fill="#b83a28" opacity="0.78"/>

      <!-- Guilin-Style Layered Ink Mountains -->
      <path d="M0 112 Q35 44 74 96 T152 62 T230 92 T308 54 L360 98 L360 128 L0 128 Z" fill="url(#vl-mtn1)"/>
      <path d="M0 122 Q54 78 106 112 T202 84 T294 108 L360 88 L360 132 L0 132 Z" fill="url(#vl-mtn2)"/>

      <!-- Valley Floor -->
      <rect x="0" y="112" width="360" height="78" fill="#e4dbc6"/>

      <!-- Ink-Teal Winding River -->
      <path d="M168 112 Q160 138 176 156 T194 190 L214 190 Q206 164 192 146 T184 112 Z" fill="#7a948e" opacity="0.88"/>

      <!-- Winding Ancient Flagstone Road -->
      <path d="M36 124 L98 124 L98 158 L228 158 L228 128 L286 128 L286 146 L318 146"
            stroke="#2c3035" stroke-width="11" stroke-linejoin="round" stroke-linecap="round" fill="none" opacity="0.72"/>
      <path d="M36 124 L98 124 L98 158 L228 158 L228 128 L286 128 L286 146 L318 146"
            stroke="#dcd2bc" stroke-width="7.5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>

      <!-- Chinese Stone Arch Bridge over the River -->
      <path d="M162 158 Q186 140 210 158" stroke="#c8c0b0" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M162 158 Q186 140 210 158" stroke="#282c30" stroke-width="2" fill="none"/>

      <!-- Enemy Spawn Paifang Archway (Left) -->
      <line x1="26" y1="126" x2="26" y2="96" stroke="#23272b" stroke-width="3"/>
      <line x1="48" y1="126" x2="48" y2="96" stroke="#23272b" stroke-width="3"/>
      <path d="M20 98 L37 89 L54 98 Z" fill="#181b1e"/>
      <circle cx="37" cy="112" r="5" fill="none" stroke="#c83c28" stroke-width="2"/>

      <!-- Ancient Fortress Citadel Gatehouse (Right) -->
      <rect x="304" y="122" width="42" height="28" fill="#bfb7a6" stroke="#25292d" stroke-width="1.5"/>
      <rect x="319" y="135" width="12" height="15" fill="#1a1c1f"/>
      <rect x="310" y="109" width="30" height="13" fill="#4f3526"/>
      <polygon points="300,111 325,95 350,111" fill="#23272b"/>
      <polygon points="308,98 325,86 342,98" fill="#181b1e"/>
      <circle cx="315" cy="133" r="2.6" fill="#e65336"/>
      <circle cx="335" cy="133" r="2.6" fill="#e65336"/>

      <!-- Ink Pine Trees -->
      <g fill="#2b453d">
        <rect x="74" y="100" width="3" height="16" fill="#25292d"/>
        <ellipse cx="75" cy="99" rx="12" ry="5"/>
        <ellipse cx="70" cy="94" rx="8" ry="4"/>
        <rect x="256" y="102" width="3" height="16" fill="#25292d"/>
        <ellipse cx="257" cy="101" rx="12" ry="5"/>
      </g>

      <!-- Highlighted Build Pad Dots -->
      <circle cx="132" cy="138" r="5" fill="#ddd3be" stroke="#b83a28" stroke-width="1.8"/>
      <circle cx="256" cy="144" r="5" fill="#ddd3be" stroke="#b83a28" stroke-width="1.8"/>
    </svg>
  `;
}
