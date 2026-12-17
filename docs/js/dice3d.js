/* Dado D6 3D (three.js) — carregado só quando a seção aparece. Se falhar, fica o dado em CSS. */
(function () {
  var btn = document.getElementById('d6'); if (!btn) return;
  var started = false;
  function start() {
    if (started) return; started = true;
    var T = 'https://unpkg.com/three@0.160.0/';
    Promise.all([import('three'), import(T + 'examples/jsm/geometries/RoundedBoxGeometry.js'), import(T + 'examples/jsm/environments/RoomEnvironment.js')])
      .then(function (m) { init(m[0], m[1].RoundedBoxGeometry, m[2].RoomEnvironment); })
      .catch(function () { /* mantém o dado em CSS */ });
  }
  function init(THREE, RoundedBoxGeometry, RoomEnvironment) {
    var cv = document.createElement('canvas'); cv.className = 'd6-gl'; cv.setAttribute('aria-hidden', 'true');
    var r;
    try { r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return; }
    var S = btn.clientWidth || 160, dpr = Math.min(2, window.devicePixelRatio || 1);
    r.setPixelRatio(dpr); r.setSize(S, S, false); r.toneMapping = THREE.ACESFilmicToneMapping;
    var sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
    sc.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    var cam = new THREE.PerspectiveCamera(32, 1, .1, 50); cam.position.set(3.4, 3.2, 4.6); cam.lookAt(0, 0, 0);
    var PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]], 6: [[.27, .27], [.73, .27], [.27, .5], [.73, .5], [.27, .73], [.73, .73]] };
    function face(n) {
      var s = 512, c = document.createElement('canvas'); c.width = c.height = s; var x = c.getContext('2d');
      x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, s, s);
      PIPS[n].forEach(function (p) {
        var px = p[0] * s, py = p[1] * s, rr = s * .085, g = x.createRadialGradient(px - rr * .3, py - rr * .3, rr * .1, px, py, rr * 1.15);
        g.addColorStop(0, '#2b2b30'); g.addColorStop(1, '#000');
        x.beginPath(); x.arc(px, py, rr, 0, 7); x.fillStyle = g; x.fill(); x.lineWidth = 5; x.strokeStyle = '#00000055'; x.stroke();
      });
      var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    }
    var order = [2, 5, 3, 4, 1, 6]; // +x,-x,+y,-y,+z,-z
    var N = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 1, 0], 4: [0, -1, 0] };
    var mats = order.map(function (n) { return new THREE.MeshPhysicalMaterial({ map: face(n), roughness: .35, clearcoat: .6, clearcoatRoughness: .08, envMapIntensity: 1.1 }); });
    var die = new THREE.Mesh(new RoundedBoxGeometry(1.7, 1.7, 1.7, 6, .26), mats); die.rotation.set(.35, .6, .1); sc.add(die);
    var sh = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = -1.15; sc.add(sh);
    var dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(3, 6, 4); sc.add(dl);
    var view = cam.position.clone().normalize(), rolling = null, idleQ = die.quaternion.clone(), visible = true, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function ease(t) { return 1 - Math.pow(1 - t, 3); }
    window.D6 = {
      ready: true,
      roll: function (n, done) {
        var q0 = die.quaternion.clone(), nv = new THREE.Vector3().fromArray(N[n]);
        var q1 = new THREE.Quaternion().setFromUnitVectors(nv, view);
        q1.premultiply(new THREE.Quaternion().setFromAxisAngle(view, Math.floor(Math.random() * 4) * Math.PI / 2 + (Math.random() - .5) * .5));
        var ax = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
        rolling = { t0: performance.now(), dur: reduce ? 1 : 1600, q0: q0, q1: q1, ax: ax, spin: Math.PI * 2 * (3 + Math.floor(Math.random() * 2)), done: done };
      }
    };
    btn.classList.add('d6-3d'); btn.insertBefore(cv, btn.firstChild);
    function frame(now) {
      requestAnimationFrame(frame); if (!visible) return;
      if (rolling) {
        var t = Math.min(1, (now - rolling.t0) / rolling.dur), e = ease(t);
        var base = rolling.q0.clone().slerp(rolling.q1, e), spin = new THREE.Quaternion().setFromAxisAngle(rolling.ax, (1 - e) * rolling.spin);
        die.quaternion.copy(spin.multiply(base)); die.position.y = Math.sin(Math.PI * t) * .7; sh.scale.setScalar(1 - Math.sin(Math.PI * t) * .25);
        if (t >= 1) { die.quaternion.copy(rolling.q1); die.position.y = 0; sh.scale.setScalar(1); var d = rolling.done; idleQ = die.quaternion.clone(); rolling = null; if (d) d(); }
      } else if (!reduce) { die.position.y = Math.sin(now / 900) * .06; }
      r.render(sc, cam);
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(btn);
    requestAnimationFrame(frame);
  }
  if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { start(); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(btn); } else start();
})();
