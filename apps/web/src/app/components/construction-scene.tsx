export default function ConstructionScene() {
  return (
    <svg className="construction-scene" viewBox="0 0 900 570" role="img" aria-label="مشهد توضيحي متحرك لموقع بناء مع رافعة وعمال ومعدات">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d8eee4"/><stop offset="1" stopColor="#f4e8cf"/></linearGradient>
        <linearGradient id="building" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9e1d9"/><stop offset="1" stopColor="#91a99b"/></linearGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c79a60"/><stop offset="1" stopColor="#89633f"/></linearGradient>
        <clipPath id="sceneClip"><rect x="0" y="0" width="900" height="570" rx="26"/></clipPath>
      </defs>
      <g clipPath="url(#sceneClip)">
        <rect width="900" height="570" fill="url(#sky)"/>
        <circle cx="720" cy="92" r="43" fill="#f2c66e" opacity=".7"/>
        <path d="M0 315 Q130 260 260 315 T520 305 T900 300 V570 H0Z" fill="#b8cdbd"/>
        <path d="M0 390 L900 340 V570 H0Z" fill="url(#ground)"/>
        <path d="M0 435 L900 390" stroke="#e6c58d" strokeWidth="5" opacity=".65"/>
        {/* distant buildings */}
        <g opacity=".48" fill="#8da99a">
          <path d="M30 245h105v145H30z"/><path d="M150 205h90v175h-90z"/><path d="M770 235h90v130h-90z"/>
        </g>
        {/* main building structure */}
        <g className="scene-building">
          <path d="M300 165 L625 165 L690 205 L365 205Z" fill="#edf1e8"/>
          <path d="M365 205 L690 205 L690 430 L365 430Z" fill="url(#building)" stroke="#557866" strokeWidth="5"/>
          <path d="M300 165 L365 205 L365 430 L300 392Z" fill="#829d8e" stroke="#557866" strokeWidth="5"/>
          <path d="M300 165h325v24H300z" fill="#f5f0df"/>
          {[0,1,2].map((n) => <g key={n}>
            <path d={`M365 ${245+n*60}h325`} stroke="#587966" strokeWidth="7"/>
            {[0,1,2,3].map((m) => <path key={m} d={`M${395+m*72} ${210+n*60}v${35}`} stroke="#edf2e9" strokeWidth="5"/>)}
            {[0,1,2,3].map((m) => <rect key={m} x={382+m*75} y={216+n*60} width="48" height="29" rx="2" fill="#bdd4c7" stroke="#557866" strokeWidth="3"/>)}
          </g>)}
          <path d="M300 165v-24h325v24" fill="none" stroke="#557866" strokeWidth="7"/>
          <path d="M280 165h365" stroke="#d7a94c" strokeWidth="8"/>
          <path d="M315 141v-20m70 20v-20m70 20v-20m70 20v-20m70 20v-20" stroke="#d7a94c" strokeWidth="5"/>
          {/* scaffolding */}
          <g stroke="#d6a34a" strokeWidth="4" fill="none" opacity=".95">
            <path d="M278 180v250m-20-220h105m-105 65h105m-105 65h105m-105 65h105"/>
            <path d="M258 210l105 65m-105 0l105 65m-105 0l105 65"/>
          </g>
        </g>
        {/* tower crane */}
        <g className="scene-crane">
          <path d="M160 405L185 110L210 405Z" fill="#d6a343" stroke="#9b7029" strokeWidth="4"/>
          <path d="M185 110L170 405M185 110L198 405" stroke="#f5d28a" strokeWidth="4"/>
          <path d="M185 110L730 110" stroke="#d6a343" strokeWidth="12" strokeLinecap="round"/>
          <path d="M185 110L75 110L48 135L185 135" fill="#d6a343" stroke="#9b7029" strokeWidth="4"/>
          <path d="M185 110L250 55L730 110L690 130L250 78Z" fill="#e2b451" stroke="#9b7029" strokeWidth="3"/>
          <path d="M710 110v150" stroke="#46594e" strokeWidth="4" className="crane-cable"/>
          <g className="crane-load">
            <path d="M690 260h40v9h-40z" fill="#8b5d36"/>
            <rect x="682" y="269" width="56" height="38" rx="3" fill="#c58a4d" stroke="#704b2d" strokeWidth="3"/>
            <path d="M682 282h56" stroke="#e6bd7e" strokeWidth="4"/>
          </g>
          <circle cx="185" cy="110" r="16" fill="#f5d28a" stroke="#9b7029" strokeWidth="5"/>
        </g>
        {/* excavator and moving arm */}
        <g className="scene-excavator">
          <path d="M80 435h150l-12 28H90Z" fill="#3e5147"/>
          <path d="M98 423h110l18 20H82Z" fill="#d6a343" stroke="#805e2c" strokeWidth="4"/>
          <path d="M115 385h75l25 40h-112Z" fill="#e6b94f" stroke="#805e2c" strokeWidth="4"/>
          <path d="M135 365h50l10 35h-68Z" fill="#526b5d"/>
          <g className="excavator-arm" fill="none" stroke="#d6a343" strokeWidth="15" strokeLinecap="round">
            <path d="M165 385L230 330L275 375"/>
            <path d="M275 375l25 28" strokeWidth="11"/>
          </g>
          <path d="M288 394l28 7-12 25-29-9Z" fill="#6f5032"/>
          <circle cx="110" cy="445" r="13" fill="#1f3028"/><circle cx="205" cy="445" r="13" fill="#1f3028"/>
        </g>
        {/* concrete mixer truck */}
        <g className="scene-truck">
          <rect x="540" y="410" width="140" height="52" rx="8" fill="#f0eee3" stroke="#526b5d" strokeWidth="4"/>
          <path d="M650 420h48l25 42h-73Z" fill="#d6a343" stroke="#805e2c" strokeWidth="4"/>
          <path d="M675 426h18l14 20h-32Z" fill="#b7d2c3"/>
          <path d="M565 410l28-35h50l18 35Z" fill="#e8b84c" stroke="#805e2c" strokeWidth="4"/>
          <g className="mixer-drum"><ellipse cx="610" cy="390" rx="35" ry="22" fill="#e8eee7" stroke="#526b5d" strokeWidth="5"/><path d="M585 376l50 28m-42-36l45 24" stroke="#8ba598" strokeWidth="5"/></g>
          <circle cx="575" cy="464" r="15" fill="#26382f"/><circle cx="682" cy="464" r="15" fill="#26382f"/>
        </g>
        {/* workers */}
        <g className="worker worker-one" transform="translate(420 385)">
          <circle cx="0" cy="0" r="11" fill="#8d5b3b"/><path d="M-13 -11q13-15 26 0Z" fill="#e0ad43"/>
          <path d="M-12 13h24l8 47h-40Z" fill="#e0a83f"/><path d="M-9 60l-5 25m24-25l7 25" stroke="#354d40" strokeWidth="8"/>
          <path d="M-10 20l-20 25m40-25l18 18" stroke="#8d5b3b" strokeWidth="7" strokeLinecap="round"/>
        </g>
        <g className="worker worker-two" transform="translate(490 405)">
          <circle cx="0" cy="0" r="10" fill="#8d5b3b"/><path d="M-12 -10q12-14 24 0Z" fill="#e0ad43"/>
          <path d="M-12 12h24l6 42h-36Z" fill="#e7e8dc"/><path d="M-8 54l-5 24m19-24l6 24" stroke="#354d40" strokeWidth="8"/>
          <path d="M-9 18l-14 22m26-22l18 22" stroke="#8d5b3b" strokeWidth="7" strokeLinecap="round"/>
        </g>
        <g className="worker worker-three" transform="translate(760 410)">
          <circle cx="0" cy="0" r="10" fill="#8d5b3b"/><path d="M-12 -10q12-14 24 0Z" fill="#e0ad43"/>
          <path d="M-12 12h24l6 42h-36Z" fill="#e0a83f"/><path d="M-8 54l-5 24m19-24l6 24" stroke="#354d40" strokeWidth="8"/>
          <path d="M-9 18l-14 22m26-22l18 22" stroke="#8d5b3b" strokeWidth="7" strokeLinecap="round"/>
        </g>
        <path d="M0 485Q200 455 400 485T900 480v90H0Z" fill="#795638" opacity=".55"/>
        <path d="M0 500h900" stroke="#e8c58b" strokeWidth="3" strokeDasharray="15 12" opacity=".7"/>
        <g fill="#f4e4bd" opacity=".85"><circle cx="40" cy="370" r="4"/><circle cx="250" cy="465" r="3"/><circle cx="820" cy="350" r="4"/></g>
      </g>
    </svg>
  );
}
