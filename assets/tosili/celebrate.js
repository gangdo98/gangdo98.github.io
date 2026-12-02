/* 토실이 축하 파티 — 게임 공통 (1인 플레이 한 라운드 끝날 때)
   쓰는 법:
     TosiliParty.celebrate(3, { unit:'라운드', note:'토실이가 같이 기뻐해요!', onNext:function(){} });
     TosiliParty.poseIn(document.querySelector('#winPose'));   // 이미 있는 그림을 랜덤 포즈로
   그림은 공식 크레용/3D 토실이 100포즈(../assets/tosili/poses-100)에서 고른다. */
(function () {
  'use strict';

  var script = document.currentScript;
  var base = '../assets/tosili/';
  try {
    if (script && script.src) base = script.src.replace(/celebrate\.js.*$/, '');
  } catch (e) {}
  var last = 0, cssDone = false;

  function num(n) {
    n = Math.floor(Number(n) || 0);
    return String(n).padStart(3, '0').replace(/^0+(?=\d{3}$)/, '');
  }
  function poseUrl(n) {
    if (!n) {
      n = 1 + Math.floor(Math.random() * 100);
      if (n === last) n = (n % 100) + 1;
      last = n;
    }
    return base + 'poses-100/' + ('00' + n).slice(-3) + '.png';
  }
  function poseIn(img) {
    if (!img) return null;
    var url = poseUrl();
    img.src = url;
    img.alt = img.alt || '토실이';
    return url;
  }

  function injectCss() {
    if (cssDone || document.getElementById('tp-css')) return;
    cssDone = true;
    var st = document.createElement('style');
    st.id = 'tp-css';
    st.textContent = [
      '.tp{position:fixed;inset:0;z-index:9990;display:flex;align-items:center;justify-content:center;padding:22px;',
      'background:rgba(58,44,72,.34);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);animation:tpIn .22s ease both}',
      '.tp__card{position:relative;width:min(352px,100%);max-height:88dvh;overflow:hidden;text-align:center;',
      'padding:20px 18px 16px;border-radius:26px;border:2px solid #FFE3BC;',
      'background:radial-gradient(120% 80% at 50% 0%,#FFF9EC 0%,#FFF4E2 58%,#FFEEDD 100%);',
      'box-shadow:0 30px 70px -26px rgba(70,40,90,.6),inset 0 1px 0 #fff;animation:tpPop .34s cubic-bezier(.2,.9,.3,1.2) both}',
      '.tp__art{display:block;width:150px;height:150px;margin:2px auto 2px;object-fit:contain;mix-blend-mode:multiply;',
      'filter:drop-shadow(0 10px 14px rgba(150,110,70,.18))}',
      '.tp__kicker{margin:0;font-size:11px;font-weight:800;letter-spacing:.14em;color:#B07A2E}',
      '.tp__title{margin:5px 0 0;font-size:25px;line-height:1.2;font-weight:900;letter-spacing:-.03em;color:#5B3FA0}',
      '.tp__note{margin:8px 0 0;font-size:12.5px;line-height:1.55;color:#7A6B58;word-break:keep-all}',
      '.tp__btn{margin-top:14px;width:100%;height:46px;border:0;border-radius:15px;cursor:pointer;',
      'background:linear-gradient(160deg,#9A6BF5,#6D28D9);color:#FFFDF8;font-size:15px;font-weight:900;letter-spacing:-.02em;',
      'box-shadow:0 12px 22px -12px rgba(109,40,217,.75)}',
      '.tp__btn:active{transform:scale(.98)}',
      '.tp__sp{position:absolute;width:9px;height:9px;border-radius:3px;opacity:.9;animation:tpFall 2.4s linear infinite}',
      '.tp__sp:nth-child(1){left:9%;top:-12px;background:#FFC7D9;animation-delay:0s}',
      '.tp__sp:nth-child(2){left:24%;top:-18px;background:#FFE08A;animation-delay:.5s}',
      '.tp__sp:nth-child(3){left:42%;top:-10px;background:#B9F0DA;animation-delay:1s}',
      '.tp__sp:nth-child(4){left:61%;top:-16px;background:#C9D8FF;animation-delay:.3s}',
      '.tp__sp:nth-child(5){left:78%;top:-9px;background:#E3CDFF;animation-delay:.9s}',
      '.tp__sp:nth-child(6){left:91%;top:-14px;background:#FFD3B0;animation-delay:1.4s}',
      '@keyframes tpIn{from{opacity:0}to{opacity:1}}',
      '@keyframes tpPop{from{transform:translateY(16px) scale(.94);opacity:0}to{transform:none;opacity:1}}',
      '@keyframes tpFall{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(380px) rotate(300deg);opacity:0}}',
      '@media (prefers-reduced-motion:reduce){.tp,.tp__card{animation:none}.tp__sp{display:none}}'
    ].join('');
    document.head.appendChild(st);
  }

  var open = null;

  function close() {
    if (!open) return;
    var el = open;
    open = null;
    el.style.opacity = '0';
    setTimeout(function () { el.remove(); }, 180);
  }

  function celebrate(n, opts) {
    opts = opts || {};
    injectCss();
    close();
    var unit = opts.unit || '라운드';
    var nText = n == null ? '' : (String(n) + unit);
    var title = opts.title || (n == null ? '축하합니다!' : nText + (unit === '단계' ? ' 달성!' : unit === '판' ? ' 성공!' : ' 돌파!'));
    var note = opts.note || '토실이가 같이 기뻐해요! 다음 라운드도 화이팅!';
    var label = opts.nextLabel || (unit === '단계' ? '다음 단계' : unit === '판' ? '다음 판' : '다음 라운드');

    var el = document.createElement('div');
    el.className = 'tp';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', title);
    el.innerHTML =
      '<div class="tp__card">' +
        '<i class="tp__sp"></i><i class="tp__sp"></i><i class="tp__sp"></i>' +
        '<i class="tp__sp"></i><i class="tp__sp"></i><i class="tp__sp"></i>' +
        '<p class="tp__kicker">토실이 축하 파티</p>' +
        '<img class="tp__art" alt="토실이" src="' + poseUrl() + '">' +
        '<h2 class="tp__title"></h2>' +
        '<p class="tp__note"></p>' +
        '<button class="tp__btn" type="button"></button>' +
      '</div>';
    el.querySelector('.tp__title').textContent = title;
    el.querySelector('.tp__note').textContent = note;
    var btn = el.querySelector('.tp__btn');
    btn.textContent = label;
    el.querySelector('.tp__art').addEventListener('error', function () { this.style.visibility = 'hidden'; });
    btn.addEventListener('click', function () {
      close();
      if (typeof opts.onNext === 'function') { try { opts.onNext(); } catch (e) {} }
    });
    document.body.appendChild(el);
    open = el;
    try { btn.focus({ preventScroll: true }); } catch (e) {}
    return el;
  }

  window.TosiliParty = { celebrate: celebrate, poseUrl: poseUrl, poseIn: poseIn, close: close };
})();
