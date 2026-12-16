// ryve.me micro-interactions. No tracking, no storage.
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  // Reveal blocks as they scroll into view
  var items = document.querySelectorAll('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function(el){ el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
    }, {rootMargin:'0px 0px -12% 0px'});
    items.forEach(function(el){ io.observe(el); });
  }

  // Highlight the nav link for the section on screen
  var links = {};
  document.querySelectorAll('.bar nav a[href^="#"]').forEach(function(a){ links[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var nav = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        var a = links[e.target.id]; if (!a) return;
        if (e.isIntersecting) {
          Object.keys(links).forEach(function(k){ links[k].removeAttribute('aria-current'); });
          a.setAttribute('aria-current','true');
        }
      });
    }, {rootMargin:'-45% 0px -50% 0px'});
    Object.keys(links).forEach(function(id){ var s = document.getElementById(id); if (s) nav.observe(s); });
  }

  // Pick your shout colour, like the app
  var swatches = document.querySelectorAll('.shout-pick button');
  swatches.forEach(function(b){
    b.addEventListener('click', function(){
      document.documentElement.style.setProperty('--shout', b.dataset.c);
      swatches.forEach(function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    });
  });

  // Round each screenshot frame to match the macOS window corner inside it.
  // Every capture has a 35 px window corner at its own pixel size.
  var WIN_R = 35, shots = document.querySelectorAll('.shot:not(.flat) img');
  function fitCorner(img){
    if (!img.naturalWidth || !img.clientWidth) return;
    img.closest('.shot').style.setProperty('--r', (WIN_R * img.clientWidth / img.naturalWidth).toFixed(2) + 'px');
  }
  shots.forEach(function(img){
    if (img.complete) fitCorner(img);
    img.addEventListener('load', function(){ fitCorner(img); });
  });
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function(es){ es.forEach(function(e){ fitCorner(e.target); }); });
    shots.forEach(function(img){ ro.observe(img); });
  }

  // Count the three-year saving when the table comes into view
  var count = document.querySelector('[data-count]');
  if (count && !reduce && 'IntersectionObserver' in window) {
    var target = parseFloat(count.dataset.count), done = false;
    var co = new IntersectionObserver(function(es){
      if (!es[0].isIntersecting || done) return; done = true;
      var t0 = performance.now();
      (function tick(t){
        var p = Math.min(1, (t - t0) / 900), v = target * (1 - Math.pow(1 - p, 3));
        count.textContent = '$' + v.toFixed(2);
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    });
    co.observe(count);
  }
})();
