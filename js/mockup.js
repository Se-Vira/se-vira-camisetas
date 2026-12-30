/* ==========================================================================
   Se Vira — Mockup vetorial da camiseta (usado na prévia, na exportação PNG
   e na geração dos arquivos estáticos da home)
   ========================================================================== */

(function (root) {
  'use strict';

  var PRINT = { x: 330, y: 350, width: 340, height: 430, cx: 500, cy: 565 };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(value) {
    return Number(value.toFixed(2));
  }

  function theme(color) {
    var dark = !!(color && (color.dark || color.id === 'preto'));
    if (dark) {
      return {
        bg: ['#f2f0ec', '#dfdbd3'],
        body: '#161616',
        collar: '#222222',
        neck: '#050505',
        stroke: '#303030',
        stitch: 'rgba(255,255,255,0.16)',
        fold: '#000000',
        foldOpacity: 0.32,
        light: 'rgba(255,255,255,0.13)',
        shade: 'rgba(0,0,0,0.45)',
        guide: 'rgba(255,255,255,0.55)',
        guideText: '#8d8d8d'
      };
    }
    return {
      bg: ['#f8f6f2', '#e8e3db'],
      body: '#f7f5f1',
      collar: '#ebe7df',
      neck: '#d5cfc5',
      stroke: '#d4cec4',
      stitch: 'rgba(9,9,9,0.14)',
      fold: '#8e887f',
      foldOpacity: 0.2,
      light: 'rgba(255,255,255,0.65)',
      shade: 'rgba(0,0,0,0.12)',
      guide: 'rgba(9,9,9,0.42)',
      guideText: '#8b857c'
    };
  }

  function calculatePhoto(photo, view) {
    var v = view || {};
    var scale = Number(v.scale) || 1;
    var rotation = Number(v.rotation) || 0;
    var fit = Math.min(PRINT.width / photo.width, PRINT.height / photo.height);
    var w = photo.width * fit * scale;
    var h = photo.height * fit * scale;
    var cx = PRINT.cx + (Number(v.offsetX) || 0);
    var cy = PRINT.cy + (Number(v.offsetY) || 0);
    return {
      x: num(cx - w / 2),
      y: num(cy - h / 2),
      width: num(w),
      height: num(h),
      cx: num(cx),
      cy: num(cy),
      rotation: num(rotation),
      baseWidth: photo.width * fit,
      baseHeight: photo.height * fit
    };
  }

  function buildShirtSvg(options) {
    var opts = options || {};
    var color = opts.color || { id: 'branco', nome: 'Branco', hex: '#f4f2ee', dark: false };
    var t = theme(color);
    var photo = opts.photo && opts.photo.href ? opts.photo : null;
    var guides = !!opts.guides;
    var view = opts.view || { offsetX: 0, offsetY: 0, scale: 1, rotation: 0 };
    var p = photo ? calculatePhoto(photo, view) : null;

    var photoMarkup = p
      ? '<g clip-path="url(#svPrintClip)">' +
        '<image href="' +
        esc(photo.href) +
        '" x="' +
        p.x +
        '" y="' +
        p.y +
        '" width="' +
        p.width +
        '" height="' +
        p.height +
        '" preserveAspectRatio="xMidYMid meet" transform="rotate(' +
        p.rotation +
        ' ' +
        p.cx +
        ' ' +
        p.cy +
        ')"/>' +
        '</g>'
      : '';

    var guideMarkup = guides
      ? '<g class="editor-only" clip-path="url(#svPrintClip)">' +
        '<rect x="' +
        PRINT.x +
        '" y="' +
        PRINT.y +
        '" width="' +
        PRINT.width +
        '" height="' +
        PRINT.height +
        '" rx="10" fill="none" stroke="' +
        t.guide +
        '" stroke-width="3" stroke-dasharray="12 10"/>' +
        (!photo
          ? '<g fill="none" stroke="' +
            t.guideText +
            '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">' +
            '<rect x="446" y="512" width="108" height="86" rx="12"/>' +
            '<circle cx="474" cy="542" r="10"/>' +
            '<path d="m454 584 30-30 22 22 16-16 28 28"/>' +
            '</g>' +
            '<text x="500" y="646" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="27" font-weight="700" fill="' +
            t.guideText +
            '">Sua foto aqui</text>'
          : '') +
        '</g>'
      : '';

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1250" width="1000" height="1250" role="img">' +
      '<defs>' +
      '<radialGradient id="svBg" cx="50%" cy="36%" r="78%">' +
      '<stop offset="0" stop-color="' +
      t.bg[0] +
      '"/><stop offset="1" stop-color="' +
      t.bg[1] +
      '"/>' +
      '</radialGradient>' +
      '<radialGradient id="svShadow" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0" stop-color="#000000" stop-opacity="0.26"/>' +
      '<stop offset="0.65" stop-color="#000000" stop-opacity="0.08"/>' +
      '<stop offset="1" stop-color="#000000" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<linearGradient id="svFabric" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' +
      t.light +
      '"/><stop offset="0.42" stop-color="#ffffff" stop-opacity="0"/>' +
      '<stop offset="0.78" stop-color="' +
      t.shade +
      '"/><stop offset="1" stop-color="' +
      t.light +
      '"/>' +
      '</linearGradient>' +
      '<linearGradient id="svSleeveL" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' +
      t.light +
      '"/><stop offset="1" stop-color="' +
      t.shade +
      '"/>' +
      '</linearGradient>' +
      '<linearGradient id="svSleeveR" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' +
      t.light +
      '"/><stop offset="1" stop-color="' +
      t.shade +
      '"/>' +
      '</linearGradient>' +
      '<clipPath id="svPrintClip"><rect x="' +
      PRINT.x +
      '" y="' +
      PRINT.y +
      '" width="' +
      PRINT.width +
      '" height="' +
      PRINT.height +
      '" rx="10"/></clipPath>' +
      '</defs>' +
      '<rect width="1000" height="1250" fill="url(#svBg)"/>' +
      '<ellipse cx="500" cy="1186" rx="330" ry="36" fill="url(#svShadow)"/>' +
      '<path d="M384 94 C394 158 440 190 500 190 C560 190 606 158 616 94 L762 138 L936 356 L806 444 L748 392 L742 1136 C648 1148 352 1148 258 1136 L252 392 L194 444 L64 356 L238 138 Z" fill="' +
      t.body +
      '" stroke="' +
      t.stroke +
      '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M384 94 C394 158 440 190 500 190 C560 190 606 158 616 94 L762 138 L936 356 L806 444 L748 392 L742 1136 C648 1148 352 1148 258 1136 L252 392 L194 444 L64 356 L238 138 Z" fill="url(#svFabric)"/>' +
      '<path d="M238 138 L384 94 C394 158 440 190 500 190 C560 190 606 158 616 94 L762 138 L748 392 L252 392 Z" fill="url(#svFabric)" opacity="0.55"/>' +
      '<path d="M238 138 L64 356 L194 444 L252 392 Z" fill="url(#svSleeveL)" opacity="0.55"/>' +
      '<path d="M762 138 L936 356 L806 444 L748 392 Z" fill="url(#svSleeveR)" opacity="0.55"/>' +
      '<path d="M408 94 C422 146 456 170 500 170 C544 170 578 146 592 94 Z" fill="' +
      t.neck +
      '"/>' +
      '<path d="M408 94 C422 146 456 170 500 170 C544 170 578 146 592 94" fill="none" stroke="' +
      t.stitch +
      '" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M216 182 C174 244 124 322 92 360" fill="none" stroke="' +
      t.stitch +
      '" stroke-width="4" stroke-linecap="round" opacity="0.75"/>' +
      '<path d="M784 182 C826 244 876 322 908 360" fill="none" stroke="' +
      t.stitch +
      '" stroke-width="4" stroke-linecap="round" opacity="0.75"/>' +
      '<path d="M286 410 C304 620 298 880 286 1096" fill="none" stroke="' +
      t.fold +
      '" stroke-width="14" stroke-linecap="round" opacity="' +
      t.foldOpacity +
      '"/>' +
      '<path d="M714 410 C696 620 702 880 714 1096" fill="none" stroke="' +
      t.fold +
      '" stroke-width="14" stroke-linecap="round" opacity="' +
      t.foldOpacity +
      '"/>' +
      '<path d="M292 1104 C372 1114 628 1114 708 1104" fill="none" stroke="' +
      t.stitch +
      '" stroke-width="5" stroke-linecap="round"/>' +
      photoMarkup +
      guideMarkup +
      '</svg>'
    );
  }

  var api = {
    PRINT: PRINT,
    theme: theme,
    calculatePhoto: calculatePhoto,
    buildShirtSvg: buildShirtSvg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.SV = root.SV || {};
    root.SV.mockup = api;
  }
})(typeof window !== 'undefined' ? window : this);
