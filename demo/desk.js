/* The same panel with sample templates, for the picture of it on our own pages. It sends nothing and asks no server. */
(function () {
  'use strict';
  var asked = new URLSearchParams(location.search), short = (asked.get('demo') || 'en').slice(0, 2), state = {}, last = 0;
  var SAMPLE = {
    en: { name: 'Mona', number: '+201001234567', found: 'In this conversation:', list: [['order_ready', 'Hi {{1}}, your order {{2}} is ready. You can pick it up until {{3}}.'], ['visit_reminder', 'Hi {{1}}, a reminder of your visit on {{2}}. Reply here if you need another time.']] },
    ar: { name: 'منى', number: '+201001234567', found: 'في هذه المحادثة:', list: [['order_ready', 'أهلًا {{1}}، طلبك رقم {{2}} جاهز. يمكنك استلامه حتى {{3}}.'], ['visit_reminder', 'أهلًا {{1}}، نذكرك بموعدك يوم {{2}}. رد هنا إذا أردت موعدًا آخر.']] },
    fr: { name: 'Mona', number: '+201001234567', found: 'Dans cette conversation :', list: [['order_ready', 'Bonjour {{1}}, votre commande {{2}} est prête. Vous pouvez la retirer jusqu’au {{3}}.'], ['visit_reminder', 'Bonjour {{1}}, un rappel de votre visite du {{2}}. Répondez ici pour changer l’heure.']] }
  };
  var lang = SAMPLE[short] ? short : 'en', mine = SAMPLE[lang];

  window.Desk = {
    name: 'missive',
    locale: lang,
    ready: function () {
      setTimeout(function () {
        var box = document.createElement('p'), b = document.createElement('button');
        box.className = 'numbers'; box.textContent = mine.found + ' '; b.type = 'button'; b.dir = 'ltr'; b.textContent = mine.number;
        b.addEventListener('click', function () { document.getElementById('phone').value = mine.number; });
        box.appendChild(b); document.getElementById('phone').closest('.field').insertAdjacentElement('afterend', box);
        window.Desk.fit();
      });
      return Promise.resolve({ strings: STRINGS[lang], ticket: { id: 'sample', phone: '', name: mine.name } });
    },
    call: function (method, path) {
      if (path === '/templates') {
        return Promise.resolve({ success: true, templates: mine.list.map(function (x) { return { name: x[0], language: lang, category: 'UTILITY', status: 'APPROVED', body: x[1], example: {} }; }) });
      }
      if (method === 'GET') { state[path] = (state[path] || 0) + 1; return Promise.resolve({ success: true, status: state[path] > 1 ? 'read' : 'delivered' }); }
      return new Promise(function (go) { setTimeout(go, 500, { success: true, id: ++last, status: 'accepted' }); });
    },
    sent: function (what) { parent.postMessage({ comment: STRINGS[lang].comment.replace('{number}', what.to) + '\n' + what.words }, location.origin); },
    fit: function () {
      requestAnimationFrame(function () { parent.postMessage({ height: Math.ceil(document.getElementById('app').getBoundingClientRect().height) }, location.origin); });
    }
  };
})();
