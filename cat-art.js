/* ==========================================================================
   CAT ART & PAW FRAME SVG LIBRARY — ENGLISH WITH MISS NGUYET (v3 Refined)
   Clean, boutique-grade cute cat mascots, sleek paw frames, and 24 cat badges
   ========================================================================== */

window.CAT_ART = (function () {
  // Crisp cute cat paw print icon
  function pawSVG(size, fill, padFill) {
    var s = size || 20;
    var f = fill || 'currentColor';
    var p = padFill || f;
    return (
      '<svg class="paw-svg" width="' + s + '" height="' + s + '" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
        '<ellipse cx="16" cy="24" rx="5.8" ry="7.6" transform="rotate(-18 16 24)" fill="' + p + '"/>' +
        '<ellipse cx="27.5" cy="15.5" rx="5.8" ry="8" transform="rotate(-6 27.5 15.5)" fill="' + p + '"/>' +
        '<ellipse cx="39.5" cy="16" rx="5.8" ry="8" transform="rotate(8 39.5 16)" fill="' + p + '"/>' +
        '<ellipse cx="50" cy="25" rx="5.6" ry="7.4" transform="rotate(20 50 25)" fill="' + p + '"/>' +
        '<path d="M32 28.5C23.8 28.5 16.5 35.6 17 43C17.4 49 22 52.5 26.9 51.3C29.4 50.7 30.8 49.8 32 49.8C33.2 49.8 34.6 50.7 37.1 51.3C42 52.5 46.6 49 47 43C47.5 35.6 40.2 28.5 32 28.5Z" fill="' + f + '"/>' +
      '</svg>'
    );
  }

  // Refined cat ears header silhouette for signature cat-paw frames
  function catEarsSVG() {
    return (
      '<svg class="cat-ears-svg" viewBox="0 0 140 24" fill="none" aria-hidden="true">' +
        '<path d="M12 24C13 12 20 3 28 3C35 3 43 12 49 24Z" class="ear-outer"/>' +
        '<path d="M19 24C20 15 24 9 28.5 9C33 9 38 15 41 24Z" class="ear-inner"/>' +
        '<path d="M128 24C127 12 120 3 112 3C105 3 97 12 91 24Z" class="ear-outer"/>' +
        '<path d="M121 24C120 15 116 9 111.5 9C107 9 102 15 99 24Z" class="ear-inner"/>' +
      '</svg>'
    );
  }

  // Refined cute cat mascot with sharp slate-ink strokes & soft pastel blush
  // Moods: 'welcome' | 'study' | 'thinking' | 'happy' | 'retry'
  function mascotSVG(mood, size) {
    var s = size || 72;
    var m = mood || 'study';
    var ink = '#2B2D42';

    var eyes = '';
    var mouth = '';
    var extra = '';
    var blush = '<ellipse cx="28" cy="59" rx="5.2" ry="2.8" fill="#FDA4AF" opacity="0.72"/>' +
                '<ellipse cx="72" cy="59" rx="5.2" ry="2.8" fill="#FDA4AF" opacity="0.72"/>';

    if (m === 'happy' || m === 'welcome') {
      eyes = '<path d="M32 51C34 46.5 39 46.5 41 51" stroke="' + ink + '" stroke-width="3.1" stroke-linecap="round"/>' +
             '<path d="M59 51C61 46.5 66 46.5 68 51" stroke="' + ink + '" stroke-width="3.1" stroke-linecap="round"/>';
      mouth = '<path d="M44.5 58C46.5 61.5 49.5 60.8 50 58.2C50.5 60.8 53.5 61.5 55.5 58" stroke="' + ink + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M47.5 60.5C49 64.5 51 64.5 52.5 60.5Z" fill="#FB7185"/>';
      extra = '<path d="M84 22L85.8 16.5L87.6 22L93 23.8L87.6 25.6L85.8 31L84 25.6L78.6 23.8Z" fill="#F59E0B"/>';
    } else if (m === 'thinking') {
      eyes = '<circle cx="36.5" cy="50" r="4" fill="' + ink + '"/><circle cx="38" cy="48.5" r="1.3" fill="#FFF"/>' +
             '<circle cx="63.5" cy="50" r="4" fill="' + ink + '"/><circle cx="65" cy="48.5" r="1.3" fill="#FFF"/>';
      mouth = '<path d="M46 59.5Q50 57 54 59.5" stroke="' + ink + '" stroke-width="2.5" stroke-linecap="round"/>';
      extra = '<circle cx="84" cy="24" r="5.5" fill="#FFF1F3" stroke="#E85D75" stroke-width="1.8"/>' +
              '<text x="81.6" y="27.4" font-size="8.5" font-weight="800" fill="#E85D75">?</text>';
    } else if (m === 'retry') {
      eyes = '<circle cx="36.5" cy="51" r="4.1" fill="' + ink + '"/><circle cx="35" cy="49.5" r="1.4" fill="#FFF"/>' +
             '<circle cx="63.5" cy="51" r="4.1" fill="' + ink + '"/><circle cx="62" cy="49.5" r="1.4" fill="#FFF"/>';
      mouth = '<path d="M45.5 60.5C47.5 58.8 52.5 58.8 54.5 60.5" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>';
      extra = '<path d="M78 34C78 30.5 83.5 30.5 83.5 34C83.5 37 80.7 39.8 80.7 39.8C80.7 39.8 78 37 78 34Z" fill="#60A5FA"/>';
    } else {
      eyes = '<circle cx="36.5" cy="50" r="4.2" fill="' + ink + '"/><circle cx="35" cy="48.5" r="1.5" fill="#FFF"/>' +
             '<circle cx="63.5" cy="50" r="4.2" fill="' + ink + '"/><circle cx="62" cy="48.5" r="1.5" fill="#FFF"/>';
      mouth = '<path d="M44.5 58C46.5 61 49.5 60.6 50 58.2C50.5 60.6 53.5 61 55.5 58" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
      extra = '<path d="M77 67L88.5 55.5L92.5 59.5L81 71L75.5 72.5Z" fill="#F59E0B" stroke="' + ink + '" stroke-width="1.8" stroke-linejoin="round"/>';
    }

    return (
      '<svg class="cat-mascot-svg mood-' + m + '" width="' + s + '" height="' + s + '" viewBox="0 0 100 94" fill="none" aria-hidden="true">' +
        '<path d="M23 44L18 19C17.6 15.8 21.2 13.8 23.8 15.6L41 27.5Z" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M25 38L22.5 23L35 31.5Z" fill="#FECDD3"/>' +
        '<path d="M77 44L82 19C82.4 15.8 78.8 13.8 76.2 15.6L59 27.5Z" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M75 38L77.5 23L65 31.5Z" fill="#FECDD3"/>' +
        '<ellipse cx="50" cy="54" rx="33" ry="28" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6"/>' +
        '<path d="M50 27V33M43.5 28.5L45 33M56.5 28.5L55 33" stroke="#FDA4AF" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M13 53L24 55M12 60L24 59.5M87 53L76 55M88 60L76 59.5" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>' +
        '<polygon points="47.2,55 52.8,55 50,58.2" fill="#E85D75"/>' +
        blush + eyes + mouth +
        '<ellipse cx="32" cy="81" rx="9.5" ry="6.8" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<circle cx="29" cy="80.5" r="1.6" fill="#FDA4AF"/><circle cx="32" cy="79" r="1.6" fill="#FDA4AF"/><circle cx="35" cy="80.5" r="1.6" fill="#FDA4AF"/>' +
        '<ellipse cx="68" cy="81" rx="9.5" ry="6.8" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<circle cx="65" cy="80.5" r="1.6" fill="#FDA4AF"/><circle cx="68" cy="79" r="1.6" fill="#FDA4AF"/><circle cx="71" cy="80.5" r="1.6" fill="#FDA4AF"/>' +
        extra +
      '</svg>'
    );
  }

  var coatPalettes = [
    { fur: '#FFFFFF', stripe: '#FDA4AF', acc: 'bow' },
    { fur: '#FFF7ED', stripe: '#FB923C', acc: 'star' },
    { fur: '#F5F3FF', stripe: '#A78BFA', acc: 'crown' },
    { fur: '#FFF1F2', stripe: '#FB7185', acc: 'glasses' },
    { fur: '#ECFDF5', stripe: '#34D399', acc: 'leaf' },
    { fur: '#FEFCE8', stripe: '#F59E0B', acc: 'heart' },
    { fur: '#F8FAFC', stripe: '#94A3B8', acc: 'beret' },
    { fur: '#FDF2F8', stripe: '#EC4899', acc: 'ribbon' }
  ];

  function badgeCatSVG(index, accentColor, unlocked) {
    var pal = coatPalettes[index % coatPalettes.length];
    var bg = unlocked ? (accentColor || '#E85D75') : '#CBD5E1';
    var fur = unlocked ? pal.fur : '#F1F5F9';
    var ear = unlocked ? '#FECDD3' : '#E2E8F0';
    var ink = unlocked ? '#2B2D42' : '#94A3B8';
    var accSVG = '';

    if (unlocked) {
      if (pal.acc === 'crown') {
        accSVG = '<path d="M36 22L40 12L46 18L50 10L54 18L60 12L64 22Z" fill="#F59E0B" stroke="' + ink + '" stroke-width="1.8" stroke-linejoin="round"/>';
      } else if (pal.acc === 'bow') {
        accSVG = '<circle cx="67" cy="28" r="3.8" fill="#E85D75"/><ellipse cx="61.5" cy="26" rx="4.6" ry="3" transform="rotate(-20 61.5 26)" fill="#FB7185"/><ellipse cx="72.5" cy="30" rx="4.6" ry="3" transform="rotate(-20 72.5 30)" fill="#FB7185"/>';
      } else if (pal.acc === 'glasses') {
        accSVG = '<circle cx="38" cy="52" r="7.5" stroke="' + ink + '" stroke-width="2.2" fill="rgba(255,255,255,0.35)"/><circle cx="62" cy="52" r="7.5" stroke="' + ink + '" stroke-width="2.2" fill="rgba(255,255,255,0.35)"/><line x1="45.5" y1="52" x2="54.5" y2="52" stroke="' + ink + '" stroke-width="2.2"/>';
      } else if (pal.acc === 'star') {
        accSVG = '<path d="M72 16L74.3 21.2L80 21.7L75.7 25.5L77 31.2L72 28.2L67 31.2L68.3 25.5L64 21.7L69.7 21.2Z" fill="#F59E0B" stroke="' + ink + '" stroke-width="1.5"/>';
      } else if (pal.acc === 'heart') {
        accSVG = '<path d="M73 20C73 17 77 16 78.5 19C80 16 84 17 84 20C84 23.5 78.5 27 78.5 27C78.5 27 73 23.5 73 20Z" fill="#E11D48"/>';
      } else if (pal.acc === 'leaf') {
        accSVG = '<path d="M50 24C50 15 61 12 64 14C62 22 55 25 50 24Z" fill="#10B981" stroke="' + ink + '" stroke-width="1.6"/>';
      } else if (pal.acc === 'beret') {
        accSVG = '<ellipse cx="50" cy="23" rx="17" ry="6.5" fill="#E85D75" stroke="' + ink + '" stroke-width="1.8"/><line x1="50" y1="16.5" x2="52" y2="12.5" stroke="' + ink + '" stroke-width="2" stroke-linecap="round"/>';
      } else {
        accSVG = '<circle cx="50" cy="79" r="3.6" fill="#E85D75"/><path d="M46.5 79L41 82.5L42.5 76Z" fill="#FB7185"/><path d="M53.5 79L59 82.5L57.5 76Z" fill="#FB7185"/>';
      }
    }

    return (
      '<svg class="badge-cat-svg" width="60" height="60" viewBox="0 0 100 100" fill="none" aria-hidden="true">' +
        '<circle cx="50" cy="50" r="45" fill="' + bg + '" opacity="' + (unlocked ? '0.16' : '0.12') + '"/>' +
        '<circle cx="50" cy="50" r="43" stroke="' + bg + '" stroke-width="2.5" stroke-dasharray="' + (unlocked ? '0' : '5 5') + '"/>' +
        '<path d="M27 45L23 23.5C22.6 21 25.8 19.3 28 20.9L42 30Z" fill="' + fur + '" stroke="' + ink + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M29 40L27 27L38 34Z" fill="' + ear + '"/>' +
        '<path d="M73 45L77 23.5C77.4 21 74.2 19.3 72 20.9L58 30Z" fill="' + fur + '" stroke="' + ink + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M71 40L73 27L62 34Z" fill="' + ear + '"/>' +
        '<ellipse cx="50" cy="54" rx="27" ry="23.5" fill="' + fur + '" stroke="' + ink + '" stroke-width="2.4"/>' +
        '<path d="M50 31.5V36M44.5 32.5L45.5 36M55.5 32.5L54.5 36" stroke="' + (unlocked ? pal.stripe : '#CBD5E1') + '" stroke-width="2.4" stroke-linecap="round"/>' +
        (unlocked
          ? '<circle cx="38.5" cy="52" r="3.4" fill="' + ink + '"/><circle cx="37.5" cy="50.8" r="1.1" fill="#FFF"/>' +
            '<circle cx="61.5" cy="52" r="3.4" fill="' + ink + '"/><circle cx="60.5" cy="50.8" r="1.1" fill="#FFF"/>' +
            '<ellipse cx="30.5" cy="58.5" rx="4.2" ry="2.4" fill="#FDA4AF" opacity="0.72"/>' +
            '<ellipse cx="69.5" cy="58.5" rx="4.2" ry="2.4" fill="#FDA4AF" opacity="0.72"/>' +
            '<polygon points="47.5,56 52.5,56 50,58.8" fill="#E85D75"/>' +
            '<path d="M45.5 60C47.2 62.5 49.5 62.2 50 60C50.5 62.2 52.8 62.5 54.5 60" stroke="' + ink + '" stroke-width="2" stroke-linecap="round"/>'
          : '<path d="M35.5 52H42M58 52H64.5" stroke="#94A3B8" stroke-width="2.4" stroke-linecap="round"/>' +
            '<path d="M46 60.5H54" stroke="#94A3B8" stroke-width="2.2" stroke-linecap="round"/>') +
        accSVG +
      '</svg>'
    );
  }

  // Animated Cheering Cat with both paws raised up high + sparkles & heart
  function cheeringCatSVG(size) {
    var s = size || 88;
    var ink = '#2B2D42';
    return (
      '<svg class="cat-cheer-svg" width="' + s + '" height="' + s + '" viewBox="0 0 120 108" fill="none" aria-hidden="true">' +
        // Floating sparkles & heart
        '<path class="cheer-sparkle sp-1" d="M16 20L18.2 14L20.4 20L26.4 22.2L20.4 24.4L18.2 30.4L16 24.4L10 22.2Z" fill="#F59E0B"/>' +
        '<path class="cheer-sparkle sp-2" d="M100 18L102 12.5L104 18L109.5 20L104 22L102 27.5L100 22L94.5 20Z" fill="#F59E0B"/>' +
        '<path class="cheer-sparkle sp-3" d="M56 12C56 8.5 60 7.5 61.5 10.5C63 7.5 67 8.5 67 12C67 15.8 61.5 19.5 61.5 19.5C61.5 19.5 56 15.8 56 12Z" fill="#FB7185"/>' +
        // Left raised cheering paw
        '<g class="cheer-paw-l">' +
          '<ellipse cx="20" cy="54" rx="10.5" ry="13.5" transform="rotate(-24 20 54)" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.5"/>' +
          '<circle cx="15.5" cy="48.5" r="2" fill="#FDA4AF"/>' +
          '<circle cx="19.5" cy="46.5" r="2" fill="#FDA4AF"/>' +
          '<circle cx="23.5" cy="48.5" r="2" fill="#FDA4AF"/>' +
          '<ellipse cx="20" cy="54.5" rx="4.2" ry="3.3" fill="#FDA4AF"/>' +
        '</g>' +
        // Right raised cheering paw
        '<g class="cheer-paw-r">' +
          '<ellipse cx="100" cy="54" rx="10.5" ry="13.5" transform="rotate(24 100 54)" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.5"/>' +
          '<circle cx="96.5" cy="48.5" r="2" fill="#FDA4AF"/>' +
          '<circle cx="100.5" cy="46.5" r="2" fill="#FDA4AF"/>' +
          '<circle cx="104.5" cy="48.5" r="2" fill="#FDA4AF"/>' +
          '<ellipse cx="100" cy="54.5" rx="4.2" ry="3.3" fill="#FDA4AF"/>' +
        '</g>' +
        // Cute round body & ears
        '<ellipse cx="60" cy="86" rx="22" ry="14" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.5"/>' +
        '<path d="M34 52L29 27C28.6 23.8 32.2 21.8 34.8 23.6L51 35.5Z" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M36 46L33.5 31L46 39.5Z" fill="#FECDD3"/>' +
        '<path d="M86 52L91 27C91.4 23.8 87.8 21.8 85.2 23.6L69 35.5Z" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M84 46L86.5 31L74 39.5Z" fill="#FECDD3"/>' +
        '<ellipse cx="60" cy="61" rx="32" ry="26.5" fill="#FFFFFF" stroke="' + ink + '" stroke-width="2.6"/>' +
        // Forehead stripes
        '<path d="M60 35.5V41M53.5 37L55 41M66.5 37L65 41" stroke="#FDA4AF" stroke-width="2.6" stroke-linecap="round"/>' +
        // Whiskers
        '<path d="M25 60L35 61.5M24 66.5L35 66M95 60L85 61.5M96 66.5L85 66" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>' +
        // Rosy blush
        '<ellipse cx="38" cy="66" rx="5.8" ry="3.1" fill="#FDA4AF" opacity="0.82"/>' +
        '<ellipse cx="82" cy="66" rx="5.8" ry="3.1" fill="#FDA4AF" opacity="0.82"/>' +
        // Happy curved cheering eyes
        '<path d="M42 58.5C44.5 52.5 50 52.5 52.5 58.5" stroke="' + ink + '" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M67.5 58.5C70 52.5 75.5 52.5 78 58.5" stroke="' + ink + '" stroke-width="3.2" stroke-linecap="round"/>' +
        // Nose & wide happy mouth
        '<polygon points="57.2,61.5 62.8,61.5 60,64.8" fill="#E85D75"/>' +
        '<path d="M53.5 65C55.8 69 59.2 68.4 60 65.2C60.8 68.4 64.2 69 66.5 65" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M56.8 68C58.5 74 61.5 74 63.2 68Z" fill="#FB7185"/>' +
      '</svg>'
    );
  }

  return {
    pawSVG: pawSVG,
    catEarsSVG: catEarsSVG,
    mascotSVG: mascotSVG,
    cheeringCatSVG: cheeringCatSVG,
    badgeCatSVG: badgeCatSVG
  };
})();
