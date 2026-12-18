// Оригинальные векторные SVG-анимации упражнений на турнике

window.ILLUSTRATIONS = (function () {
  function getBarMarkup(gripType) {
    const gripColor = '#ff6b35';
    let hands = '';
    if (gripType === 'wide') {
      hands = `<circle cx="72" cy="36" r="6" fill="${gripColor}"/><circle cx="188" cy="36" r="6" fill="${gripColor}"/>`;
    } else if (gripType === 'narrow') {
      hands = `<circle cx="114" cy="36" r="6" fill="${gripColor}"/><circle cx="146" cy="36" r="6" fill="${gripColor}"/>`;
    } else if (gripType === 'towel') {
      hands = `
        <path d="M98 34 L98 78" stroke="#38bdf8" stroke-width="9" stroke-linecap="round"/>
        <path d="M162 34 L162 78" stroke="#38bdf8" stroke-width="9" stroke-linecap="round"/>
        <circle cx="98" cy="70" r="6" fill="${gripColor}"/>
        <circle cx="162" cy="70" r="6" fill="${gripColor}"/>`;
    } else if (gripType === 'commando') {
      hands = `<circle cx="124" cy="36" r="6" fill="${gripColor}"/><circle cx="136" cy="36" r="6" fill="#fb923c"/>`;
    } else {
      hands = `<circle cx="94" cy="36" r="6" fill="${gripColor}"/><circle cx="166" cy="36" r="6" fill="${gripColor}"/>`;
    }

    return `
      <!-- Кронштейны и перекладина -->
      <line x1="28" y1="16" x2="28" y2="54" stroke="rgba(148,163,184,0.35)" stroke-width="5" stroke-linecap="round"/>
      <line x1="232" y1="16" x2="232" y2="54" stroke="rgba(148,163,184,0.35)" stroke-width="5" stroke-linecap="round"/>
      <line x1="28" y1="36" x2="232" y2="36" stroke="#94a3b8" stroke-width="7" stroke-linecap="round"/>
      <line x1="28" y1="34" x2="232" y2="34" stroke="rgba(255,255,255,0.35)" stroke-width="2" stroke-linecap="round"/>
      ${hands}
    `;
  }

  function render(animType) {
    switch (animType) {
      case 'warmup':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="76" fill="rgba(255,107,53,0.07)"/>
            <line x1="56" y1="186" x2="204" y2="186" stroke="rgba(148,163,184,0.28)" stroke-width="3" stroke-linecap="round"/>
            <!-- Атлет стоит и вращает руками -->
            <circle cx="130" cy="58" r="15" fill="currentColor"/>
            <path d="M130 76 L130 132" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
            <path d="M124 132 L112 182 M136 132 L148 182" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
            <g class="svg-arm-spin-l">
              <line x1="118" y1="88" x2="72" y2="88" stroke="#ff6b35" stroke-width="9" stroke-linecap="round"/>
            </g>
            <g class="svg-arm-spin-r">
              <line x1="142" y1="88" x2="188" y2="88" stroke="#ff6b35" stroke-width="9" stroke-linecap="round"/>
            </g>
            <circle cx="84" cy="88" r="24" fill="none" stroke="rgba(255,107,53,0.35)" stroke-width="2" stroke-dasharray="5 5"/>
            <circle cx="176" cy="88" r="24" fill="none" stroke="rgba(255,107,53,0.35)" stroke-width="2" stroke-dasharray="5 5"/>
          </svg>`;

      case 'hang':
      case 'active-hang':
      case 'towel': {
        const isActive = animType === 'active-hang';
        const isTowel = animType === 'towel';
        const cls = isActive ? 'svg-scap-pulse' : 'svg-gentle-sway';
        const armTopY = isTowel ? 70 : 36;
        const bodyShift = isTowel ? 22 : 0;
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="72" fill="rgba(56,189,248,0.07)"/>
            ${getBarMarkup(isTowel ? 'towel' : 'normal')}
            <g class="${cls}">
              <path d="M94 ${armTopY} L112 ${88 + bodyShift} M166 ${armTopY} L148 ${88 + bodyShift}" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
              <circle cx="130" cy="${74 + bodyShift}" r="13" fill="currentColor"/>
              <rect x="114" y="${88 + bodyShift}" width="32" height="48" rx="12" fill="${isActive ? '#22c55e' : 'currentColor'}"/>
              <path d="M122 ${134 + bodyShift} L120 ${184 + Math.min(bodyShift, 12)} M138 ${134 + bodyShift} L140 ${184 + Math.min(bodyShift, 12)}" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
            </g>
            ${isActive ? `
              <path d="M58 92 L58 112 M52 106 L58 112 L64 106" stroke="#22c55e" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M202 92 L202 112 M196 106 L202 112 L208 106" stroke="#22c55e" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            ` : `
              <path d="M62 110 L62 138 M56 132 L62 138 L68 132" stroke="#38bdf8" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            `}
          </svg>`;
      }

      case 'scapular':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="72" fill="rgba(34,197,94,0.08)"/>
            ${getBarMarkup('normal')}
            <g class="svg-scap-move">
              <path d="M94 36 L112 90 M166 36 L148 90" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
              <circle cx="130" cy="76" r="13" fill="currentColor"/>
              <rect x="114" y="90" width="32" height="46" rx="12" fill="#22c55e"/>
              <path d="M122 134 L120 186 M138 134 L140 186" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
            </g>
            <path d="M54 96 L54 78 M48 84 L54 78 L60 84" stroke="#22c55e" stroke-width="3" fill="none" stroke-linecap="round"/>
            <path d="M54 114 L54 132 M48 126 L54 132 L60 126" stroke="#94a3b8" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'wide':
      case 'pullup':
      case 'chinup':
      case 'negative':
      case 'explosive':
      case 'commando': {
        const grip = animType === 'wide' ? 'wide' : animType === 'commando' ? 'commando' : 'normal';
        const animClass =
          animType === 'negative'
            ? 'svg-negative-body'
            : animType === 'explosive'
            ? 'svg-explosive-body'
            : 'svg-pullup-body';
        const accent = animType === 'chinup' ? '#38bdf8' : '#ff6b35';
        const hxL = grip === 'wide' ? 72 : grip === 'commando' ? 124 : 94;
        const hxR = grip === 'wide' ? 188 : grip === 'commando' ? 136 : 166;
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="74" fill="rgba(255,107,53,0.08)"/>
            ${getBarMarkup(grip)}
            <!-- Верхние плечи/предплечья соединяющие гриф -->
            <g class="${animClass}">
              <!-- Локти -->
              <path d="M${hxL} 36 Q${hxL - 10} 68 112 90" stroke="${accent}" stroke-width="8.5" fill="none" stroke-linecap="round"/>
              <path d="M${hxR} 36 Q${hxR + 10} 68 148 90" stroke="${accent}" stroke-width="8.5" fill="none" stroke-linecap="round"/>
              <!-- Тело -->
              <circle cx="130" cy="74" r="13" fill="currentColor"/>
              <path d="M110 89 L150 89 L142 136 L118 136 Z" fill="${accent}" opacity="0.92"/>
              <rect x="115" y="89" width="30" height="47" rx="10" fill="currentColor" opacity="0.22"/>
              <path d="M123 135 L119 184 M137 135 L141 184" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
            </g>
            <!-- Индикатор направления -->
            <path d="M44 128 L44 74 M37 83 L44 74 L51 83" stroke="${accent}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
            ${animType === 'negative' ? `<text x="206" y="114" fill="#fb923c" font-size="13" font-weight="700">4–5с ↓</text>` : ''}
            ${animType === 'explosive' ? `<text x="196" y="100" fill="#ff6b35" font-size="13" font-weight="700">⚡ вверх</text>` : ''}
          </svg>`;
      }

      case 'top-hold':
      case 'mid-hold': {
        const isTop = animType === 'top-hold';
        const shiftY = isTop ? -36 : -18;
        const accent = isTop ? '#22c55e' : '#f59e0b';
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="112" r="74" fill="rgba(245,158,11,0.08)"/>
            ${getBarMarkup('normal')}
            <g class="svg-iso-pulse" transform="translate(0, ${shiftY})">
              <path d="M94 ${36 - shiftY} L86 78 L112 88" stroke="${accent}" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M166 ${36 - shiftY} L174 78 L148 88" stroke="${accent}" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="130" cy="70" r="13" fill="currentColor"/>
              <path d="M111 86 L149 86 L142 134 L118 134 Z" fill="${accent}"/>
              <path d="M123 134 L120 182 M137 134 L140 182" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
            </g>
            <text x="194" y="108" fill="${accent}" font-size="13" font-weight="700">${isTop ? 'СТОП' : '90°'}</text>
          </svg>`;
      }

      case 'archer':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="74" fill="rgba(239,68,68,0.08)"/>
            ${getBarMarkup('wide')}
            <g class="svg-archer-move">
              <path d="M72 36 L112 84 M188 36 L148 84" stroke="#ef4444" stroke-width="8.5" stroke-linecap="round"/>
              <circle cx="130" cy="68" r="13" fill="currentColor"/>
              <path d="M112 84 L148 84 L141 132 L119 132 Z" fill="#ef4444"/>
              <path d="M123 132 L120 182 M137 132 L140 182" stroke="currentColor" stroke-width="9" stroke-linecap="round"/>
            </g>
            <path d="M88 192 L172 192 M96 186 L88 192 L96 198 M164 186 L172 192 L164 198" stroke="#ef4444" stroke-width="2.5" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'knee-raise':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="72" fill="rgba(56,189,248,0.08)"/>
            ${getBarMarkup('normal')}
            <path d="M94 36 L112 84 M166 36 L148 84" stroke="currentColor" stroke-width="8.5" stroke-linecap="round"/>
            <circle cx="130" cy="68" r="13" fill="currentColor"/>
            <rect x="115" y="84" width="30" height="46" rx="10" fill="#38bdf8"/>
            <g class="svg-knee-raise">
              <path d="M123 128 L123 162 L134 186" stroke="currentColor" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M137 128 L137 162 L148 186" stroke="currentColor" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <path d="M188 156 Q200 132 184 114 M183 122 L184 114 L192 117" stroke="#38bdf8" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'leg-raise':
      case 'toes-bar': {
        const isHigh = animType === 'toes-bar';
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="72" fill="rgba(56,189,248,0.08)"/>
            ${getBarMarkup('normal')}
            <path d="M94 36 L112 84 M166 36 L148 84" stroke="currentColor" stroke-width="8.5" stroke-linecap="round"/>
            <circle cx="130" cy="68" r="13" fill="currentColor"/>
            <rect x="115" y="84" width="30" height="46" rx="10" fill="#38bdf8"/>
            <g class="${isHigh ? 'svg-toes-bar' : 'svg-leg-raise'}">
              <line x1="126" y1="128" x2="126" y2="188" stroke="#38bdf8" stroke-width="10" stroke-linecap="round"/>
              <line x1="135" y1="128" x2="135" y2="188" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
            </g>
            <path d="M184 162 Q204 128 182 96 M180 105 L182 96 L191 100" stroke="#38bdf8" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;
      }

      case 'lsit':
      case 'lsit-pullup': {
        const moves = animType === 'lsit-pullup';
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="74" fill="rgba(168,85,247,0.08)"/>
            ${getBarMarkup('normal')}
            <g class="${moves ? 'svg-pullup-body' : 'svg-iso-pulse'}">
              <path d="M94 36 L110 86 M166 36 L146 86" stroke="${moves ? '#ff6b35' : 'currentColor'}" stroke-width="8.5" stroke-linecap="round"/>
              <circle cx="126" cy="70" r="13" fill="currentColor"/>
              <rect x="112" y="86" width="28" height="46" rx="10" fill="#a855f7"/>
              <!-- Прямые ноги в уголке -->
              <line x1="128" y1="128" x2="196" y2="128" stroke="#a855f7" stroke-width="10" stroke-linecap="round"/>
              <line x1="128" y1="132" x2="194" y2="132" stroke="currentColor" stroke-width="6" stroke-linecap="round" opacity="0.5"/>
            </g>
            <text x="176" y="156" fill="#a855f7" font-size="13" font-weight="700">L-90°</text>
          </svg>`;
      }

      case 'wipers':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="115" r="74" fill="rgba(236,72,153,0.08)"/>
            ${getBarMarkup('normal')}
            <path d="M94 36 L112 88 M166 36 L148 88" stroke="currentColor" stroke-width="8.5" stroke-linecap="round"/>
            <circle cx="130" cy="72" r="12" fill="currentColor"/>
            <rect x="116" y="88" width="28" height="40" rx="10" fill="#ec4899"/>
            <g class="svg-wipers-legs">
              <line x1="130" y1="122" x2="130" y2="184" stroke="#ec4899" stroke-width="11" stroke-linecap="round"/>
            </g>
            <path d="M84 170 Q130 194 176 170" stroke="rgba(236,72,153,0.55)" stroke-width="3" fill="none" stroke-dasharray="5 5"/>
          </svg>`;

      case 'pushup':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="122" r="74" fill="rgba(255,107,53,0.08)"/>
            <line x1="28" y1="176" x2="232" y2="176" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-pushup-body">
              <circle cx="192" cy="108" r="13" fill="currentColor"/>
              <line x1="176" y1="118" x2="96" y2="148" stroke="#ff6b35" stroke-width="14" stroke-linecap="round"/>
              <line x1="96" y1="148" x2="48" y2="170" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
              <path d="M174 122 L182 148 L178 172" stroke="#fb923c" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <path d="M214 96 L214 146 M208 139 L214 146 L220 139 M208 103 L214 96 L220 103" stroke="#ff6b35" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'pike-pushup':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(249,115,22,0.08)"/>
            <line x1="28" y1="178" x2="232" y2="178" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-pike-body">
              <!-- Перевёрнутая V -->
              <line x1="66" y1="174" x2="124" y2="66" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
              <line x1="124" y1="66" x2="174" y2="126" stroke="#f97316" stroke-width="14" stroke-linecap="round"/>
              <circle cx="182" cy="144" r="12" fill="currentColor"/>
              <path d="M168 124 L190 148 L194 174" stroke="#f97316" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <text x="198" y="88" fill="#f97316" font-size="13" font-weight="700">ПЛЕЧИ</text>
          </svg>`;

      case 'chair-dips':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(56,189,248,0.08)"/>
            <line x1="24" y1="180" x2="236" y2="180" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <!-- Опора/стул -->
            <rect x="34" y="106" width="58" height="14" rx="5" fill="#64748b"/>
            <line x1="44" y1="120" x2="44" y2="178" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
            <line x1="82" y1="120" x2="82" y2="178" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
            <g class="svg-dips-body">
              <circle cx="122" cy="68" r="13" fill="currentColor"/>
              <line x1="122" y1="84" x2="124" y2="132" stroke="#38bdf8" stroke-width="14" stroke-linecap="round"/>
              <path d="M118 92 L92 106 L84 112" stroke="#38bdf8" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M124 132 L172 136 L208 174" stroke="currentColor" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
          </svg>`;

      case 'plank':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="122" r="74" fill="rgba(34,197,94,0.08)"/>
            <line x1="24" y1="176" x2="236" y2="176" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-iso-pulse">
              <circle cx="204" cy="128" r="12" fill="currentColor"/>
              <line x1="190" y1="132" x2="108" y2="140" stroke="#22c55e" stroke-width="15" stroke-linecap="round"/>
              <line x1="108" y1="140" x2="44" y2="168" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
              <path d="M184 136 L184 170 L206 170" stroke="currentColor" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <text x="108" y="102" fill="#22c55e" font-size="13" font-weight="700">КОР НАПРЯЖЁН</text>
          </svg>`;

      case 'superman':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="124" r="74" fill="rgba(245,158,11,0.08)"/>
            <line x1="24" y1="172" x2="236" y2="172" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-superman-body">
              <path d="M44 136 Q130 182 214 128" stroke="#f59e0b" stroke-width="14" fill="none" stroke-linecap="round"/>
              <circle cx="192" cy="122" r="12" fill="currentColor"/>
              <line x1="198" y1="132" x2="228" y2="112" stroke="currentColor" stroke-width="8.5" stroke-linecap="round"/>
              <line x1="88" y1="158" x2="36" y2="132" stroke="currentColor" stroke-width="9.5" stroke-linecap="round"/>
            </g>
            <path d="M52 106 L52 84 M46 90 L52 84 L58 90" stroke="#f59e0b" stroke-width="3" fill="none" stroke-linecap="round"/>
            <path d="M210 98 L210 76 M204 82 L210 76 L216 82" stroke="#f59e0b" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'squat':
      case 'jump-squat': {
        const isJump = animType === 'jump-squat';
        const accent = isJump ? '#ef4444' : '#a855f7';
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="116" r="74" fill="rgba(168,85,247,0.08)"/>
            <line x1="42" y1="186" x2="218" y2="186" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="${isJump ? 'svg-jump-body' : 'svg-squat-body'}">
              <circle cx="132" cy="54" r="13" fill="currentColor"/>
              <line x1="132" y1="70" x2="118" y2="118" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
              <line x1="130" y1="82" x2="176" y2="94" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
              <path d="M118 118 L156 138 L130 182" stroke="${accent}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <path d="M62 126 L62 82 M56 90 L62 82 L68 90 M56 118 L62 126 L68 118" stroke="${accent}" stroke-width="3" fill="none" stroke-linecap="round"/>
            ${isJump ? `<text x="176" y="64" fill="#ef4444" font-size="13" font-weight="700">⚡ ПРЫЖОК</text>` : ''}
          </svg>`;
      }

      case 'lunge':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(168,85,247,0.08)"/>
            <line x1="32" y1="186" x2="228" y2="186" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-lunge-body">
              <circle cx="130" cy="52" r="13" fill="currentColor"/>
              <line x1="130" y1="68" x2="130" y2="118" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
              <!-- Передняя нога 90° -->
              <path d="M130 118 L174 126 L174 182" stroke="#a855f7" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <!-- Задняя нога -->
              <path d="M130 118 L106 164 L68 182" stroke="#c084fc" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <path d="M206 114 L206 154 M200 147 L206 154 L212 147" stroke="#a855f7" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'bulgarian':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(168,85,247,0.08)"/>
            <line x1="28" y1="186" x2="232" y2="186" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <!-- Опора сзади -->
            <rect x="34" y="128" width="48" height="56" rx="8" fill="#475569"/>
            <g class="svg-lunge-body">
              <circle cx="148" cy="52" r="13" fill="currentColor"/>
              <line x1="146" y1="68" x2="140" y2="116" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
              <path d="M140 116 L180 132 L176 182" stroke="#a855f7" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M140 116 L108 148 L70 128" stroke="#c084fc" stroke-width="9.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
          </svg>`;

      case 'bridge':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="126" r="74" fill="rgba(168,85,247,0.08)"/>
            <line x1="24" y1="176" x2="236" y2="176" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <circle cx="52" cy="162" r="12" fill="currentColor"/>
            <g class="svg-bridge-body">
              <path d="M68 168 L138 116 L186 116 L196 172" stroke="#a855f7" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <path d="M138 96 L138 66 M131 74 L138 66 L145 74" stroke="#a855f7" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'wallsit':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(168,85,247,0.08)"/>
            <!-- Стена и пол -->
            <line x1="78" y1="26" x2="78" y2="186" stroke="#64748b" stroke-width="8" stroke-linecap="round"/>
            <line x1="68" y1="186" x2="220" y2="186" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <g class="svg-iso-pulse">
              <circle cx="102" cy="66" r="13" fill="currentColor"/>
              <line x1="98" y1="84" x2="98" y2="132" stroke="currentColor" stroke-width="14" stroke-linecap="round"/>
              <path d="M98 132 L156 132 L156 182" stroke="#a855f7" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <text x="172" y="138" fill="#a855f7" font-size="14" font-weight="800">90°</text>
          </svg>`;

      case 'calf-raise':
      case 'single-calf': {
        const single = animType === 'single-calf';
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="118" r="74" fill="rgba(20,184,166,0.09)"/>
            <line x1="36" y1="182" x2="224" y2="182" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <!-- Крупный план голени и стопы -->
            <g class="svg-calf-raise">
              <path d="M106 42 L106 116 Q102 140 112 156" stroke="#14b8a6" stroke-width="18" fill="none" stroke-linecap="round"/>
              <!-- Стопа -->
              <path d="M96 158 Q132 162 178 172 Q186 176 172 179 L96 178 Q84 176 86 164 Z" fill="currentColor"/>
              <path d="M116 176 Q136 166 156 176" stroke="#14b8a6" stroke-width="4" fill="none" stroke-linecap="round"/>
            </g>
            <path d="M58 148 L58 92 M51 100 L58 92 L65 100" stroke="#14b8a6" stroke-width="3.5" fill="none" stroke-linecap="round"/>
            <text x="164" y="72" fill="#14b8a6" font-size="13" font-weight="800">${single ? '1 НОГА' : 'НА НОСКИ'}</text>
          </svg>`;
      }

      case 'toe-scrunch':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="124" r="72" fill="rgba(20,184,166,0.09)"/>
            <!-- Полотенце -->
            <path class="svg-towel-wave" d="M52 178 Q106 178 134 178 Q154 166 170 178 Q192 166 214 178" stroke="#38bdf8" stroke-width="7" fill="none" stroke-linecap="round"/>
            <!-- Голень и стопа, сжимающая пальцы -->
            <line x1="94" y1="54" x2="94" y2="144" stroke="currentColor" stroke-width="16" stroke-linecap="round"/>
            <path d="M78 146 Q120 144 156 156 L156 172 L82 172 Q72 166 78 146 Z" fill="currentColor"/>
            <g class="svg-toe-curl">
              <path d="M154 156 Q178 158 186 170 L154 172 Z" fill="#14b8a6"/>
            </g>
            <path d="M188 142 L152 142 M160 136 L152 142 L160 148" stroke="#14b8a6" stroke-width="3" fill="none" stroke-linecap="round"/>
          </svg>`;

      case 'short-foot':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="122" r="74" fill="rgba(20,184,166,0.09)"/>
            <line x1="34" y1="176" x2="226" y2="176" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <!-- Стопа крупным планом с подъёмом свода -->
            <line x1="92" y1="48" x2="92" y2="136" stroke="currentColor" stroke-width="16" stroke-linecap="round"/>
            <path d="M74 138 Q128 128 194 158 Q202 168 188 172 L164 172 Q132 150 100 172 L78 172 Q68 164 74 138 Z" fill="currentColor"/>
            <path class="svg-arch-lift" d="M102 172 Q132 144 164 172" stroke="#14b8a6" stroke-width="6" fill="none" stroke-linecap="round"/>
            <path d="M132 172 L132 148 M126 155 L132 148 L138 155" stroke="#14b8a6" stroke-width="3" fill="none" stroke-linecap="round"/>
            <text x="150" y="96" fill="#14b8a6" font-size="13" font-weight="800">СВОД ↑</text>
          </svg>`;

      case 'heel-raise':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="120" r="74" fill="rgba(20,184,166,0.09)"/>
            <line x1="34" y1="180" x2="226" y2="180" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round"/>
            <line x1="96" y1="46" x2="96" y2="148" stroke="#14b8a6" stroke-width="16" stroke-linecap="round"/>
            <g class="svg-heel-rock">
              <path d="M80 154 Q134 152 186 162 Q194 170 182 176 L84 176 Q74 170 80 154 Z" fill="currentColor"/>
            </g>
            <path d="M196 156 Q204 126 184 110 M182 118 L184 110 L192 113" stroke="#14b8a6" stroke-width="3" fill="none" stroke-linecap="round"/>
            <text x="148" y="84" fill="#14b8a6" font-size="13" font-weight="800">НОСКИ ↑</text>
          </svg>`;

      case 'balance':
        return `
          <svg viewBox="0 0 260 210" class="ex-svg" aria-hidden="true">
            <circle cx="130" cy="116" r="74" fill="rgba(20,184,166,0.09)"/>
            <ellipse cx="130" cy="184" rx="54" ry="8" fill="none" stroke="#14b8a6" stroke-width="2.5" stroke-dasharray="6 4"/>
            <g class="svg-gentle-sway">
              <circle cx="130" cy="46" r="13" fill="currentColor"/>
              <line x1="130" y1="62" x2="130" y2="118" stroke="currentColor" stroke-width="13" stroke-linecap="round"/>
              <line x1="86" y1="84" x2="174" y2="84" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
              <!-- Опорная нога -->
              <line x1="130" y1="118" x2="130" y2="180" stroke="#14b8a6" stroke-width="10" stroke-linecap="round"/>
              <!-- Поднятая нога -->
              <path d="M130 118 L162 128 L154 156" stroke="currentColor" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
          </svg>`;

      default:
        return render('pullup');
    }
  }

  return { render };
})();
