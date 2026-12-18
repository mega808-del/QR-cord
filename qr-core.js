/*!
 * 연락처QR 공용 코어 — index.html / share.html 에서 함께 사용
 * - UTF-8 vCard 3.0 생성 (아이폰·갤럭시 카메라 저장용)
 * - 공유 링크 payload: v2(JSON) + 기존 v1(짧은 링크 / 구형 긴 링크) 100% 하위 호환
 * - .vcf 저장, 명함 PNG 렌더, 복사·토스트 유틸
 */
(function (global) {
  'use strict';

  var FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", ' +
             '"Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

  /* =====================================================================
   * 1. UTF-8 <-> base64url
   * =================================================================== */
  function b64uEncode(str) {
    var bytes = new TextEncoder().encode(String(str));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64uDecode(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  /* =====================================================================
   * 2. 전화번호 — 입력 중 하이픈 자동 표시, 저장·표시는 010-1234-5678 형식
   * =================================================================== */
  var MOBILE_PREFIXES = { '010': 1, '011': 1, '016': 1, '017': 1, '018': 1, '019': 1, '070': 1 };
  var MAX_PHONE_DIGITS = 11;

  /* 숫자만 남기고 +82 국가번호를 0으로 바꿉니다. 비어 있으면 빈 문자열. */
  function phoneDigits(raw) {
    var trimmed = String(raw == null ? '' : raw).trim();
    if (!trimmed) return '';
    var d = trimmed.replace(/\D/g, '');
    if (!d) return '';
    if (trimmed.charAt(0) === '+' && d.slice(0, 2) === '82') {
      var rest = d.slice(2);
      d = rest.charAt(0) === '0' ? rest : '0' + rest;      // +82 10 1234 5678 → 01012345678
    }
    return d;
  }

  function normalizePhone(input) {
    var raw = String(input == null ? '' : input).trim();
    if (!raw) return { error: '휴대폰 번호를 입력해 주세요.' };
    var d = phoneDigits(raw);
    // 010·02·031 등 국내 번호(9~11자리) 또는 1588-1234 같은 대표번호(8자리)
    if (!/^0\d{8,10}$/.test(d) && !/^1\d{7}$/.test(d)) {
      return { error: '휴대폰 번호 형식이 올바르지 않습니다. 예: 010-2345-6789' };
    }
    return { value: d, formatted: formatPhone(d) };
  }

  /* 보기 좋게 하이픈을 넣습니다. (010-1234-5678, 02-1234-5678, 031-123-4567, 1588-1234 …) */
  function formatPhone(p) {
    var d = String(p == null ? '' : p).replace(/\D/g, '');
    if (!d) return '';
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10 && d.slice(0, 2) === '02') return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    if (d.length === 9 && d.slice(0, 2) === '02') return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5);
    if (d.length === 9) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4);
    return d;
  }

  /* 입력 중인 번호에 단계별로 하이픈을 넣습니다.
     010 → 010 / 0101 → 010-1 / 0101234 → 010-1234 / 01012345678 → 010-1234-5678
     02 → 02 / 0212345678 → 02-1234-5678 · 0311234567 → 031-123-4567 · 15881234 → 1588-1234 */
  function formatPhoneLive(raw) {
    var s = String(raw == null ? '' : raw);
    var plus = /^\s*\+/.test(s);
    if (plus) {
      // 국가번호(+82)를 치는 도중에는 그대로 두어야 +가 사라지지 않습니다.
      var pd = s.replace(/\D/g, '');
      if (!pd) return '+';
      if (pd === '8' || pd === '82') return '+' + pd;
    }
    var normalized = plus ? phoneDigits(s) : s.replace(/\D/g, '');
    var d = normalized.slice(0, MAX_PHONE_DIGITS);
    if (!d) return s.trim() === '+' ? '+' : '';
    // 1588-1234 같은 대표번호 → 4-4
    if (d.charAt(0) !== '0') {
      return d.length <= 4 ? d : d.slice(0, 4) + '-' + d.slice(4);
    }
    // 서울 02 → 2-4-4
    if (d.slice(0, 2) === '02') {
      if (d.length <= 2) return d;
      if (d.length <= 6) return d.slice(0, 2) + '-' + d.slice(2);
      return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6);
    }
    // 휴대폰·070 또는 11자리 → 3-4-4
    var mobile = d.length >= 3 && !!MOBILE_PREFIXES[d.slice(0, 3)];
    if (mobile || d.length === 11) {
      if (d.length <= 3) return d;
      if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
      return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    }
    // 031·051 같은 지역번호 → 3-3-4
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  }

  /* =====================================================================
   * 3. vCard 3.0 (UTF-8, CRLF)
   *    FN/N/ORG/TITLE/TEL/NOTE — 아이폰·갤럭시 기본 카메라에서 그대로 저장됨
   * =================================================================== */
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function buildVCard(d) {
    d = d || {};
    var name = String(d.n || '').replace(/[\r\n]+/g, ' ').trim();
    var phone = formatPhone(String(d.t || '').replace(/[\r\n]+/g, '').trim());
    var out = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:' + esc(name) + ';;;;',
      'FN:' + esc(name)
    ];
    if (d.o) out.push('ORG:' + esc(d.o));
    if (d.ti) out.push('TITLE:' + esc(d.ti));
    out.push('TEL;TYPE=CELL:' + esc(phone));

    /* NOTE: 메모와 계좌번호를 함께 담는다(둘 중 하나만 있어도 동작).
       QR만 스캔해 연락처에 저장해도 계좌가 남도록 '계좌: ...' 한 줄을 덧붙임 */
    var noteLines = [];
    var memoText = String(d.m == null ? '' : d.m).trim();
    var acctText = String(d.a == null ? '' : d.a).trim();
    if (memoText) noteLines.push(memoText);
    if (acctText) noteLines.push('계좌: ' + acctText);
    if (noteLines.length) out.push('NOTE:' + esc(noteLines.join('\n')));

    out.push('END:VCARD');
    return out.join('\r\n') + '\r\n';
  }

  /* =====================================================================
   * 4. 공유 링크 payload
   *    v2 : "2.<base64url(UTF-8 JSON)>"                 (신규, 선택 정보 포함)
   *    v1 : "1.<이름 b64u>.<번호>"                       (기존 짧은 링크)
   *    v1 : "1.<vCard b64u>.<이름 b64u>.<번호 b64u>"      (구형 긴 링크)
   * =================================================================== */
  function encodePayload(d) {
    // 기존 웹(share.html)·구버전 캐시와도 호환되도록 공유 링크에는 숫자만 담습니다.
    var o = { v: 2, n: String(d.n || ''), t: phoneDigits(d.t) };
    if (d.o) o.o = String(d.o);
    if (d.ti) o.ti = String(d.ti);
    if (d.m) o.m = String(d.m);
    if (d.a) o.a = String(d.a);
    return '2.' + b64uEncode(JSON.stringify(o));
  }

  function decodePayload(raw) {
    if (!raw) return null;
    var parts = String(raw).split('.');
    try {
      if (parts[0] === '2' && parts.length === 2) {
        var o = JSON.parse(b64uDecode(parts[1]));
        if (!o || !o.n || !o.t) return null;
        return {
          v: 2,
          n: String(o.n || ''), t: String(o.t || ''),
          o: String(o.o || ''), ti: String(o.ti || ''),
          m: String(o.m || ''), a: String(o.a || ''),
          legacy: false
        };
      }
      if (parts[0] === '1' && parts.length === 3) {          // 기존 짧은 링크
        var n1 = b64uDecode(parts[1]);
        if (!n1 || !parts[2]) return null;
        return { v: 1, n: n1, t: parts[2], o: '', ti: '', m: '', a: '', legacy: true };
      }
      if (parts[0] === '1' && parts.length === 4) {          //구형 긴 링크
        var vc = b64uDecode(parts[1]);
        var n2 = b64uDecode(parts[2]);
        var t2 = b64uDecode(parts[3]);
        if (!n2 || !t2) return null;
        return { v: 1, n: n2, t: t2, o: '', ti: '', m: '', a: '',
                 vcard: vc, legacy: true };
      }
    } catch (e) { return null; }
    return null;
  }

  /* =====================================================================
   * 5. 파일 저장 (.vcf / .png)
   * =================================================================== */
  function safeFileName(n) {
    return String(n || 'contact').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 40) || 'contact';
  }

  function vcfBlob(d) {
    return new Blob([buildVCard(d)], { type: 'text/vcard;charset=utf-8' });
  }

  function downloadBlob(filename, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function downloadVcf(d) {
    downloadBlob(safeFileName(d.n) + '.vcf', vcfBlob(d));
  }

  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl).split(',');
    var mime = (parts[0].match(/:(.*?);/) || [null, 'image/png'])[1];
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  /* =====================================================================
   * 6. 명함 PNG (1080 x 640)
   * =================================================================== */
  function setFont(ctx, weight, size) { ctx.font = weight + ' ' + size + 'px ' + FONT; }

  function roundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function ellipsis(ctx, text, maxW) {
    var s = String(text);
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  /* 현재 폰트 기준으로 maxW 폭에 맞춰 줄바꿈 (한글은 글자 단위) */
  function wrapText(ctx, text, maxW, maxLines) {
    var chars = Array.from(String(text == null ? '' : text));
    var lines = [], cur = '';
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      if (cur && ctx.measureText(cur + ch).width > maxW) {
        lines.push(cur);
        cur = (ch === ' ') ? '' : ch;
      } else {
        cur += ch;
      }
    }
    if (cur || !lines.length) lines.push(cur);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = ellipsis(ctx, lines[maxLines - 1], maxW);
    }
    return lines;
  }

  function qrModules(text) {
    try {
      if (global.QRCode && typeof global.QRCode.create === 'function') {
        var q = global.QRCode.create(text, { errorCorrectionLevel: 'M' });
        if (q && q.modules && q.modules.size && q.modules.data) return q.modules;
      }
    } catch (e) {}
    return null;
  }

  /* 모듈을 1px 정수 배로 직접 그려 흐려짐 없이 선명하게 */
  function drawModules(ctx, mods, x, y, size) {
    var n = mods.size, data = mods.data, quiet = 4;
    var total = n + quiet * 2;
    var cell = Math.floor(size / total);
    if (cell < 1) return false;
    var box = cell * total;
    var ox = x + Math.round((size - box) / 2);
    var oy = y + Math.round((size - box) / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox, oy, box, box);
    ctx.fillStyle = '#111827';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (data[r * n + c]) {
          ctx.fillRect(ox + (c + quiet) * cell, oy + (r + quiet) * cell, cell, cell);
        }
      }
    }
    return true;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = reject;
      im.src = src;
    });
  }

  function canvasToBlob(cv) {
    return new Promise(function (resolve) {
      if (cv.toBlob) {
        cv.toBlob(function (b) { resolve(b || dataUrlToBlob(cv.toDataURL('image/png'))); }, 'image/png');
      } else {
        resolve(dataUrlToBlob(cv.toDataURL('image/png')));
      }
    });
  }

  function drawCardText(ctx, d, qx, W, H, PAD) {
    var x = PAD + 22;
    var maxW = qx - 40 - 48 - x;

    /* 이름: 폭에 맞게 자동 축소 */
    var nameSize = 64;
    setFont(ctx, '800', nameSize);
    while (nameSize > 34 && ctx.measureText(String(d.n || '')).width > maxW) {
      nameSize -= 2;
      setFont(ctx, '800', nameSize);
    }
    var nameLines = wrapText(ctx, d.n, maxW, 2);
    setFont(ctx, '800', nameSize);

    var blocks = [{ lines: nameLines, size: nameSize, lh: 1.16, color: '#14192b', weight: '800', gap: 10 }];

    var sub = [d.o, d.ti].filter(Boolean).join(' · ');
    if (sub) {
      setFont(ctx, '600', 32);
      blocks.push({ lines: wrapText(ctx, sub, maxW, 1), size: 32, lh: 1.4, color: '#5b6478', weight: '600', gap: 26 });
    }

    setFont(ctx, '700', 40);
    blocks.push({ lines: [formatPhone(d.t)], size: 40, lh: 1.35, color: '#1c2333', weight: '700', gap: 20 });

    if (d.m) {
      setFont(ctx, '400', 28);
      blocks.push({ lines: wrapText(ctx, d.m, maxW, 2), size: 28, lh: 1.5, color: '#66708a', weight: '400', gap: 16 });
    }

    if (d.a) {
      setFont(ctx, '600', 28);
      blocks.push({ lines: wrapText(ctx, '계좌 ' + d.a, maxW, 1), size: 28, lh: 1.5, color: '#2f55c9', weight: '600', gap: 0 });
    }

    var total = 0;
    for (var i = 0; i < blocks.length; i++) {
      total += blocks[i].size * blocks[i].lh * blocks[i].lines.length;
      if (i < blocks.length - 1) total += blocks[i].gap;
    }

    var y = Math.max(PAD - 10, Math.round((H - total) / 2));
    ctx.textBaseline = 'top';
    for (var b = 0; b < blocks.length; b++) {
      var blk = blocks[b];
      ctx.fillStyle = blk.color;
      setFont(ctx, blk.weight, blk.size);
      for (var ln = 0; ln < blk.lines.length; ln++) {
        ctx.fillText(blk.lines[ln], x, y);
        y += blk.size * blk.lh;
      }
      if (b < blocks.length - 1) y += blk.gap;
    }
  }

  function renderCard(d) {
    return new Promise(function (resolve, reject) {
      try {
        var W = 1080, H = 640, PAD = 76;
        var Q = 320;
        var QX = W - PAD - Q, QY = Math.round((H - Q) / 2);
        var cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        var ctx = cv.getContext('2d');

        /* 배경 */
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#eef3ff');
        g.addColorStop(0.55, '#ffffff');
        g.addColorStop(1, '#f9fbff');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#3b6cf6';
        ctx.fillRect(0, 0, 16, H);

        /* QR 패널 */
        roundRect(ctx, QX - 24, QY - 24, Q + 48, Q + 48, 30);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#dfe4f0';
        ctx.lineWidth = 2;
        ctx.stroke();

        var text = buildVCard(d);
        var inner = Q - 24;
        var ix = QX + 12, iy = QY + 12;

        /* 스캔 안내 */
        ctx.fillStyle = '#8b93a7';
        setFont(ctx, '500', 23);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('카메라로 스캔하면 연락처로 저장됩니다', QX + Q / 2, QY + Q + 44);
        ctx.textAlign = 'left';

        var mods = qrModules(text);
        if (mods && drawModules(ctx, mods, ix, iy, inner)) {
          drawCardText(ctx, d, QX, W, H, PAD);
          canvasToBlob(cv).then(resolve, reject);
          return;
        }

        /* 폴백: QR 이미지를 받아 그리기 */
        global.QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 640 })
          .then(function (url) { return loadImage(url); })
          .then(function (im) {
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(im, ix, iy, inner, inner);
            drawCardText(ctx, d, QX, W, H, PAD);
            return canvasToBlob(cv);
          })
          .then(resolve)
          .catch(reject);
      } catch (err) { reject(err); }
    });
  }

  /* =====================================================================
   * 7. 복사 / 토스트
   * =================================================================== */
  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(t);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      try {
        document.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
      } catch (e) { reject(e); }
      finally { ta.remove(); }
    });
  }

  function toast(msg, ms) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, ms || 1800);
  }

  /* =====================================================================
   * 8. 인앱 브라우저 감지 · 크롬으로 열기 · 단계별 설치 안내
   *    - 카톡·네이버·인스타·라인 같은 인앱 웹뷰에서는 PWA 설치 팝업이 뜨지 않는다.
   *    - 안드로이드: intent:// 로 같은 주소를 크롬에서 바로 열어 설치 동선을 만든다.
   *    - 아이폰: [⋯] → Safari로 열기 → 공유 → 홈 화면에 추가 를 단계로 안내한다.
   * =================================================================== */
  var INAPP_APPS = [
    { re: /KAKAOTALK/i, name: '카카오톡' },
    { re: /KAKAOSTORY/i, name: '카카오스토리' },
    { re: /NAVER\(inapp/i, name: '네이버' },
    { re: /Instagram/i, name: '인스타그램' },
    { re: /Line\//i, name: '라인' },
    { re: /FBAN|FBAV|FB_IAB|FB4A/i, name: '페이스북' },
    { re: /DaumApps/i, name: '다음' },
    { re: /Snapchat/i, name: '스냅챗' },
    { re: /TikTok|musical_ly/i, name: '틱톡' },
    { re: /everytimeApp/i, name: '에브리타임' }
  ];

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return window.navigator.standalone === true;
  }

  function env() {
    var ua = String((navigator && navigator.userAgent) || '');
    var ios = /iPhone|iPad|iPod/i.test(ua) ||
              (/Macintosh/i.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
    var android = /Android/i.test(ua);
    var hit = null;
    for (var i = 0; i < INAPP_APPS.length; i++) {
      if (INAPP_APPS[i].re.test(ua)) { hit = INAPP_APPS[i]; break; }
    }
    return {
      ua: ua, ios: ios, android: android, mobile: ios || android,
      standalone: isStandalone(),
      inapp: !!hit, inappName: hit ? hit.name : ''
    };
  }

  /* 지금 보고 있는 주소 — ?p=... 쿼리를 그대로 유지한다.
     예전 '#' 해시 링크는 ?p= 로 옮겨 크롬에서도 명함이 살아 있게 한다. */
  function currentTarget() {
    var target = location.host + location.pathname + location.search;
    var h = (location.hash && location.hash.length > 1) ? location.hash.slice(1) : '';
    if (h && !/[?&]p=/.test(location.search)) {
      target += (location.search ? '&' : '?') + 'p=' + h;
    }
    return target;
  }

  /* 안드로이드: 카톡을 빠져나와 크롬으로 같은 주소를 연다 */
  function chromeIntent() {
    return 'intent://' + currentTarget() + '#Intent;scheme=https;package=com.android.chrome;end';
  }

  /* 설치 안내 단계 — 기기·인앱 여부에 맞춰 문구를 바꾼다 */
  function installSteps(e) {
    e = e || env();
    var foot = '설치하면 주소창 없는 앱 화면으로 열리고, 인터넷이 없어도 QR을 만들 수 있어요.';
    if (e.ios) {
      if (e.inapp) {
        return {
          title: '📱 아이폰에 앱으로 설치하기', foot: foot,
          steps: [
            '화면 오른쪽 위 <b>점 3개 메뉴</b> → <b>[Safari로 열기]</b> 를 선택하세요.',
            'Safari 화면 아래 <b>[공유 ⬆]</b> 버튼을 누르세요.',
            '목록에서 <b>[홈 화면에 추가]</b> 를 누르면 앱처럼 설치됩니다.'
          ]
        };
      }
      return {
        title: '📱 아이폰에 앱으로 설치하기', foot: foot,
        steps: [
          '화면 아래 <b>[공유 ⬆]</b> 버튼을 누르세요.',
          '목록에서 <b>[홈 화면에 추가]</b> 를 누르면 앱처럼 설치됩니다.'
        ]
      };
    }
    if (e.inapp && e.android) {
      return {
        title: '📱 안드로이드에 앱으로 설치하기', foot: foot,
        steps: [
          '위 <b>[🚀 크롬으로 열어서 앱 설치하기]</b> 를 누르세요.',
          '크롬에서 오른쪽 위 <b>점 3개 메뉴</b> → <b>[앱 설치]</b> 를 누르면 설치됩니다.'
        ]
      };
    }
    return {
      title: '📱 안드로이드에 앱으로 설치하기', foot: foot,
      steps: [
        '오른쪽 위 <b>점 3개 메뉴</b>를 누르세요. (삼성인터넷은 <b>≡</b>)',
        '<b>[앱 설치]</b> 또는 <b>[홈 화면에 추가]</b> 를 누르면 설치됩니다.'
      ]
    };
  }

  /* 화면 연결 — #inappBanner / #openChromeBtn / #inappIosSteps / #installBtn / #installGuide */
  function installUI(opts) {
    opts = opts || {};
    var e = env();
    var byId = function (id) { return document.getElementById(id); };
    var banner = byId('inappBanner'), guide = byId('installGuide'), btn = byId('installBtn');
    var chromeA = byId('openChromeBtn'), iosNote = byId('inappIosSteps');
    var deferred = null;

    function say(msg) { if (typeof opts.onStatus === 'function') opts.onStatus(msg || ''); }
    function show(el, on) { if (el) el.hidden = !on; }

    /* ---- 카톡·인앱 브라우저 안내 배너 ---- */
    if (banner && e.inapp && !e.standalone) {
      show(banner, true);
      var t = byId('inappTitle'), d = byId('inappDesc');
      if (t) t.textContent = e.inappName + ' 안에서 열렸어요';
      if (e.android) {
        if (d) d.textContent = '한 번만 누르면 크롬으로 열려서 홈 화면에 앱으로 설치할 수 있어요.';
        if (chromeA) { chromeA.setAttribute('href', chromeIntent()); show(chromeA, true); }
        show(iosNote, false);
      } else if (e.ios) {
        if (d) d.textContent = 'Safari로 열면 홈 화면에 앱처럼 설치할 수 있어요.';
        show(chromeA, false);
        show(iosNote, true);
      } else {
        show(chromeA, false);
        show(iosNote, false);
      }
    } else {
      show(banner, false);
    }

    /* ---- 설치 안내 박스 내용 ---- */
    function fillGuide() {
      if (!guide) return;
      var g = installSteps(e);
      var gt = byId('guideTitle'), ol = byId('guideSteps'), gf = byId('guideFoot');
      if (gt) gt.textContent = g.title;
      if (gf) gf.textContent = g.foot;
      if (ol) {
        ol.textContent = '';
        g.steps.forEach(function (html) {
          var li = document.createElement('li');
          var sp = document.createElement('span');
          sp.className = 'stepText';
          sp.innerHTML = html;
          li.appendChild(sp);
          ol.appendChild(li);
        });
      }
    }

    function setGuide(on) {
      if (!guide) return;
      if (on) fillGuide();
      guide.hidden = !on;
      if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) {
        try { guide.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
      }
    }

    if (e.standalone) {
      if (btn) btn.style.display = 'none';
      show(guide, false);
    }

    /* ---- 설치 버튼 ---- */
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (e.inapp && e.android) btn.setAttribute('data-chrome-intent', chromeIntent());
      btn.addEventListener('click', function () {
        if (e.standalone) return;

        /* 카톡 안 + 안드로이드 → 크롬으로 바로 이동 */
        if (e.inapp && e.android) {
          say('크롬으로 여는 중...');
          location.href = chromeIntent();
          return;
        }

        /* 크롬이 설치 팝업을 준비해 뒀으면 그대로 띄운다 */
        if (deferred) {
          try {
            deferred.prompt();
            deferred.userChoice.then(function (choice) {
              if (choice && choice.outcome === 'accepted') {
                btn.style.display = 'none';
                setGuide(false);
                deferred = null;
                return;
              }
              deferred = null;
              say('설치를 취소했습니다. 다시 설치하려면 새로고침해 주세요.');
            }).catch(function () { deferred = null; });
          } catch (_) { deferred = null; }
          return;
        }

        /* 그 밖(iOS Safari·설치 팝업 없음) → 단계별 설치 안내를 펼친다 */
        setGuide(!!(guide && guide.hidden));
      });
    }

    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();
      deferred = ev;
      if (e.standalone && btn) btn.style.display = 'none';
    });
    window.addEventListener('appinstalled', function () {
      deferred = null;
      if (btn) btn.style.display = 'none';
      setGuide(false);
      show(banner, false);
      say('✅ 홈 화면에 "연락처QR" 앱이 설치되었습니다.');
    });

    return e;
  }

  global.Core = {
    b64uEncode: b64uEncode,
    b64uDecode: b64uDecode,
    phoneDigits: phoneDigits,
    normalizePhone: normalizePhone,
    formatPhone: formatPhone,
    formatPhoneLive: formatPhoneLive,
    buildVCard: buildVCard,
    encodePayload: encodePayload,
    decodePayload: decodePayload,
    safeFileName: safeFileName,
    vcfBlob: vcfBlob,
    downloadBlob: downloadBlob,
    downloadVcf: downloadVcf,
    dataUrlToBlob: dataUrlToBlob,
    renderCard: renderCard,
    copyText: copyText,
    toast: toast,
    isStandalone: isStandalone,
    env: env,
    currentTarget: currentTarget,
    chromeIntent: chromeIntent,
    installSteps: installSteps,
    installUI: installUI
  };
})(window);
