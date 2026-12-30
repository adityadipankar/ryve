// ryve.me shop: price, checkout and licence keys. Paddle's script loads on the buy page only, and only when the shop is open.
(function(){
  var shop = window.RYVE_SHOP || {}, $ = function(id){ return document.getElementById(id); };
  var TXN = /^txn_[0-9a-z]{26}$/;

  function ask(path, body){
    return fetch(shop.server + path, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
  }

  // ---- Buy page
  var buy = $('buy');
  if (buy) {
    if (shop.download) { $('download').href = shop.download; $('download').removeAttribute('aria-disabled'); }
    if (shop.token && shop.price && shop.server) {
      var paid = null, s = document.createElement('script');
      var fail = function(){ $('status').textContent = 'The checkout didn’t load. Check your connection or content blocker, then reload this page.'; buy.textContent = 'Checkout unavailable'; };
      buy.textContent = 'Loading…';
      s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
      s.onerror = fail;
      s.onload = function(){
        if (shop.env === 'sandbox') Paddle.Environment.set('sandbox');
        Paddle.Initialize({ token: shop.token, eventCallback: function(e){
          if (e.name === 'checkout.completed') paid = e.data && e.data.transaction_id;
          // The transaction goes after "#", which browsers never send to the web host.
          if (paid && (e.name === 'checkout.completed' || e.name === 'checkout.closed')) location.href = '/licence.html#' + paid;
        }});
        buy.disabled = false; buy.textContent = 'Buy Ryve';
        Paddle.PricePreview({ items: [{ priceId: shop.price, quantity: 1 }] }).then(function(r){
          var line = r.data.details.lineItems[0];
          // The big number is always what they'll pay, tax included where Paddle can tell.
          $('price').textContent = line.formattedUnitTotals.total;
          $('price-note').textContent = Number(line.unitTotals.tax) > 0 ? 'Includes ' + line.formattedUnitTotals.tax + ' tax where you are.' : 'Plus any sales tax where you live.';
        }).catch(function(){ $('price-note').textContent = 'You’ll see the exact price at checkout.'; });
      };
      document.head.appendChild(s);
      buy.addEventListener('click', function(){
        Paddle.Checkout.open({ items: [{ priceId: shop.price, quantity: 1 }], settings: { displayMode: 'overlay', variant: 'one-page', theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', allowLogout: false } });
      });
    }
  }

  // ---- Licence page: the key straight after buying
  var txn = location.hash.slice(1);
  if ($('thanks') && TXN.test(txn)) {
    $('thanks').hidden = false; $('find').hidden = true;
    var tries = 0, say = function(t){ $('thanks-text').textContent = t; };
    var giveUp = function(){ say('Your payment went through, but we can’t show your key right now. We’ll also email it to you. If it hasn’t arrived in 10 minutes, use the form below.'); $('find').hidden = false; };
    (function look(){
      if (!shop.server) return giveUp();
      ask('/api/licence', {txn: txn}).then(function(r){ return r.json(); }).then(function(d){
        if (d.state === 'ok') {
          say('Thank you for buying Ryve. Here’s your licence key. We’re emailing it to you too.');
          $('key').value = d.key; $('unlock').href = 'ryve://unlock?key=' + encodeURIComponent(d.key); $('key-box').hidden = false;
        } else if (d.state === 'refunded') { say('This purchase was refunded, so its licence is no longer available.'); }
        else if (d.state === 'unknown') { say('We couldn’t find that purchase. Enter your email below and we’ll look for it.'); $('find').hidden = false; }
        else if (++tries < 15) setTimeout(look, 2000); else giveUp();
      }).catch(function(){ if (++tries < 5) setTimeout(look, 2000); else giveUp(); });
    })();
    $('copy').addEventListener('click', function(){
      var done = function(){ $('copy').textContent = 'Copied'; setTimeout(function(){ $('copy').textContent = 'Copy key'; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText($('key').value).then(done, function(){ $('key').select(); }); else $('key').select();
    });
  }

  // ---- Licence page: find a lost key
  if ($('find-form')) $('find-form').addEventListener('submit', function(ev){
    ev.preventDefault();
    var out = $('find-status'), b = this.querySelector('button');
    if (!shop.server) { out.textContent = 'This isn’t open yet. Write to hello@ryve.me and we’ll help.'; return; }
    b.disabled = true; out.textContent = 'Sending…';
    ask('/api/resend', {email: $('email').value}).then(function(r){
      out.textContent = r.ok ? 'If that address has bought Ryve, the licence is on its way. Check your junk folder too.'
        : r.status === 429 ? 'That’s a lot of requests. Please wait an hour and try again.'
        : r.status === 400 ? 'That doesn’t look like an email address. Please check it.'
        : 'Something went wrong on our side. Please try again in a few minutes.';
    }).catch(function(){ out.textContent = 'We couldn’t connect. Check your internet connection and try again.'; }).then(function(){ b.disabled = false; });
  });
})();
