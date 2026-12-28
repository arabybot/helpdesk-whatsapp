/*
 * The panel inside Missive. Missive has no server of its own for our calls, so a small relay on arabybot.com makes them.
 * The relay locks the send key on the first visit and hands back a pass that only it can open; Missive keeps the pass for
 * this person, and the key itself is stored nowhere in the browser.
 */
(function () {
  'use strict';
  var RELAY = 'relay', asked = new URLSearchParams(location.search).get('lang') || navigator.language || 'en', short = asked.slice(0, 2).toLowerCase();
  var pass = '', people = {}, own = [], turn = 0, now = nobody(); // people: address => the number we last wrote to; own: the team's addresses and domains

  function nobody() { return { id: '', phone: '', name: '', address: '', numbers: [] }; }
  function late(ms, value) { return new Promise(function (go) { setTimeout(go, ms, value); }); }
  function ours(address) { address = String(address || '').toLowerCase(); return own.indexOf(address) >= 0 || own.indexOf(part(address)) >= 0; }
  function part(address) { return String(address || '').toLowerCase().split('@')[1] || ''; }
  function say(key) { return STRINGS[window.Desk.locale][key]; }

  function ask(what) {
    return fetch(RELAY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(what), credentials: 'omit' }).then(function (answer) { return answer.json(); });
  }

  // numbers written with their country code: +20 100 123 4567 or 0020 100 123 4567. A local number has no country, so it is left out.
  function numbers(text) {
    var found = [], rule = /(?:\+|\b00)[1-9](?:[\s().\-\u00a0\u202f]*\d){7,14}(?!\d)/g, hit;
    while ((hit = rule.exec(text))) { found.push('+' + hit[0].replace(/^00/, '').replace(/\D/g, '')); }
    return found;
  }

  function words(html) {
    return new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/div|\/li|\/td)\b[^>]*>/gi, ' $&'), 'text/html').body.textContent;
  }

  /** The person outside the team, and the numbers that stand in the conversation. */
  function read(talk) {
    var all = (talk.messages || []).slice(), person = {}, found = [];
    if (talk.latest_message && !all.some(function (m) { return m.id === talk.latest_message.id; })) { all.push(talk.latest_message); }
    all.sort(function (a, b) { return (a.delivered_at || Infinity) - (b.delivered_at || Infinity) || 0; });
    // who wrote first is nearly always the customer; in a conversation that we began it is the person we wrote to
    all.forEach(function (m) {
      [m.from_field].concat(m.to_fields || []).forEach(function (f) {
        if (!person.address && f && f.address && !ours(f.address)) { person = f; }
      });
    });
    var address = String(person.address || '').toLowerCase(), known = address && people[address];
    if (known) { found.push(known); }
    Missive.getPhoneNumbers([talk]).forEach(function (p) { found = found.concat(numbers(p.phoneNumber)); });
    // the newest first, and what the customer wrote before what we wrote: our own letters carry our own number
    [false, true].forEach(function (mine) {
      all.slice(-20).reverse().forEach(function (m) {
        if (ours((m.from_field || {}).address) === mine) { found = found.concat(numbers((words(m.body) || m.preview || '').slice(0, 6000))); }
      });
    });
    return {
      id: String(talk.id || ''), phone: '', name: String(person.name || '').indexOf('@') < 0 ? String(person.name || '') : '', address: address,
      numbers: found.filter(function (n, i) { return found.indexOf(n) === i; }).slice(0, 4)
    };
  }

  // the numbers are offered, never filled in: one of them may stand in our own signature
  function offer() {
    var box = document.getElementById('numbers');
    if (!box) {
      box = document.createElement('p'); box.id = 'numbers'; box.className = 'numbers';
      document.getElementById('phone').closest('.field').insertAdjacentElement('afterend', box);
    }
    box.textContent = now.numbers.length ? say('numbers') + ' ' : '';
    now.numbers.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button'; b.dir = 'ltr'; b.textContent = n;
      b.addEventListener('click', function () {
        var phone = document.getElementById('phone');
        phone.value = n; phone.dispatchEvent(new Event('input', { bubbles: true })); phone.focus();
      });
      box.appendChild(b);
    });
    box.hidden = !now.numbers.length;
  }

  // who belongs to the team, whom we wrote to before, and the pass: needed before the first conversation is read
  function begin() {
    var own_ = Missive.fetchUsers().then(function (users) {
      (users || []).forEach(function (u) {
        var address = String(u.email || '').toLowerCase();
        own.push(address);
        if (!/^(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton|protonmail)\./.test(part(address))) { own.push(part(address)); }
      });
    });
    var pass_ = Missive.storeGet('pass').then(function (kept) { pass = typeof kept === 'string' ? kept : ''; });
    var people_ = Missive.storeGet('people').then(function (kept) { people = kept && typeof kept === 'object' ? kept : {}; });
    return Promise.race([late(5000), Promise.all([own_, pass_, people_].map(function (p) { return p.catch(function () {}); }))]);
  }

  function chosen(ids) {
    var mine = ++turn;
    if (!ids || ids.length !== 1) { return Promise.resolve(nobody()); }
    return Missive.fetchConversations(ids).then(function (list) { return mine !== turn ? null : list && list[0] ? read(list[0]) : nobody(); }, function () { return mine === turn ? nobody() : null; });
  }

  window.Desk = {
    name: 'missive',
    locale: ['ar', 'fr'].indexOf(short) >= 0 ? short : 'en',
    ready: function () {
      return begin().then(function () {
        return new Promise(function (go) {
          var begun = false;
          function start() { if (begun) { return false; } begun = true; go({ strings: STRINGS[window.Desk.locale], ticket: now }); setTimeout(offer); return true; }
          setTimeout(start, 1500); // no conversation is open: a number can still be typed
          Missive.on('change:conversations', function (ids) {
            chosen(ids).then(function (next) {
              if (!next || (next.id && next.id === now.id)) { return; } // gone on to another one, or still the same
              now = next;
              if (!start()) { window.Desk.onTicket(now); offer(); }
            });
          }, { retroactive: true });
        });
      });
    },
    call: function (method, path, message) {
      if (!pass) { return Promise.resolve({ success: false, error_code: 'NO_KEY' }); }
      return ask({ do: 'call', pass: pass, method: method, path: path, message: message || null });
    },
    /** Draws the box for the send key into the setup page, and calls `done` when the key works. */
    connect: function (box, done) {
      if (document.getElementById('key-form')) { return; }
      var form = document.createElement('form'), label = document.createElement('label'), caption = document.createElement('span'), key = document.createElement('input'), go = document.createElement('button'), wrong = document.createElement('p');
      form.id = 'key-form'; form.noValidate = true; label.className = 'field'; caption.textContent = say('setup.key');
      key.type = 'password'; key.autocomplete = 'off'; key.dir = 'ltr'; key.id = 'key'; wrong.className = 'note bad'; wrong.hidden = true; wrong.setAttribute('role', 'alert');
      go.type = 'submit'; go.textContent = say('setup.go');
      label.appendChild(caption); label.appendChild(key); form.appendChild(label); form.appendChild(wrong); form.appendChild(go);
      box.insertBefore(form, document.getElementById('setup-help'));
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var typed = key.value.trim();
        if (!typed) { key.focus(); return; }
        go.disabled = true; wrong.hidden = true;
        ask({ do: 'connect', key: typed }).then(function (answer) {
          go.disabled = false;
          if (!answer.success) { throw answer; }
          pass = answer.pass; key.value = '';
          Missive.storeSet('pass', pass);
          form.remove(); box.hidden = true; done();
        }).catch(function (answer) {
          go.disabled = false; wrong.hidden = false;
          wrong.textContent = (window.Desk.locale === 'ar' ? answer.message : answer.message_en) || say('error.unreachable');
        });
      });
    },
    /** After a message has left: the number is remembered for this address, and the team sees a comment. */
    sent: function (what) {
      if (now.address) {
        var list = Object.keys(people);
        if (list.length > 400 && !people[now.address]) { delete people[list[0]]; }
        people[now.address] = what.to; Missive.storeSet('people', people);
      }
      if (now.id) { Missive.comment(say('comment').replace('{number}', what.to) + '\n' + what.words); }
    },
    fit: function () { /* Missive's sidebar scrolls by itself */ }
  };
})();
