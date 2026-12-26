(function(){
  var PRICING = (window.BILDABAR_BOOKING || {}).pricing ||
    { base:1250, includedGuests:25, perExtraGuest:45, secondBartenderAfter:50, secondBartender:250, maxQuotedGuests:100 };
  var ADDON_PRICE = 250;
  var DEPOSIT_RATE = 0.5;

  var today = new Date();
  today.setHours(0,0,0,0);
  function iso(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  // Booked dates and the form address live in booking-config.js.
  var CONFIG = window.BILDABAR_BOOKING || {};
  var bookedDates = new Set(CONFIG.bookedDates || []);
  var openDays = CONFIG.openDays || [0,1,2,3,4,5,6];
  var formEndpoint = CONFIG.formEndpoint || '';

  // Each category's base pour is what ships in every package at no charge.
  // The other two are top-shelf swaps, placeholders until the real menu
  // is locked, that trigger the flat Premium Spirits upgrade.
  var SPIRITS = [
    { key:'vodka', label:'Vodka', icon:'icon-vodka', options:[
        { name:"Tito's Handmade Vodka", tier:'included' },
        { name:'Grey Goose', tier:'premium' },
        { name:'Ketel One', tier:'premium' }
    ]},
    { key:'tequila', label:'Tequila', icon:'icon-tequila', options:[
        { name:'Batanga Tequila', tier:'included' },
        { name:'Espolòn Blanco', tier:'premium' },
        { name:'Casamigos Blanco', tier:'premium' }
    ]},
    { key:'gin', label:'Gin', icon:'icon-gin', options:[
        { name:'Bombay Sapphire', tier:'included' },
        { name:"Hendrick's", tier:'premium' },
        { name:'Aviation American Gin', tier:'premium' }
    ]},
    { key:'bourbon', label:'Bourbon', icon:'icon-bourbon', options:[
        { name:'Old Grand-Dad', tier:'included' },
        { name:'Buffalo Trace', tier:'premium' },
        { name:'Woodford Reserve', tier:'premium' }
    ]},
    { key:'rum', label:'Rum', icon:'icon-rum', options:[
        { name:'Bacardi Superior', tier:'included' },
        { name:'Mount Gay Eclipse', tier:'premium' },
        { name:'Plantation 3 Stars', tier:'premium' }
    ]}
  ];

  var state = {
    guests: PRICING.includedGuests,
    spirits: {}, // key -> { included: bool, choice: index }
    custom: false,
    customNote: '',
    selectedDate: null,
    calMonth: new Date(today.getFullYear(), today.getMonth(), 1)
  };
  SPIRITS.forEach(function(s){ state.spirits[s.key] = { included: true, choice: 0 }; });

  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var DOWS = ['S','M','T','W','T','F','S'];

  function money(n){ return '$' + n.toLocaleString('en-US'); }

  function isPremium(){
    return SPIRITS.some(function(s){
      var sel = state.spirits[s.key];
      return sel.included && s.options[sel.choice].tier === 'premium';
    });
  }

  // ---- spirits panel ----
  var spiritListEl = document.getElementById('spiritList');

  function renderSpirits(){
    spiritListEl.innerHTML = SPIRITS.map(function(s){
      var sel = state.spirits[s.key];
      var optsHtml = s.options.map(function(opt, i){
        var chosen = sel.choice === i;
        return '<label class="spirit-opt'+(chosen?' is-selected':'')+'" data-spirit="'+s.key+'" data-idx="'+i+'">' +
          '<input type="radio" name="'+s.key+'-opt"'+(chosen?' checked':'')+'>' +
          '<span class="dot"></span>' +
          '<span class="opt-name">'+opt.name+'<em>'+(opt.tier==='included'?'Included':'Premium')+'</em></span>' +
        '</label>';
      }).join('');
      return '<div class="spirit-card'+(sel.included?'':' is-off')+'" data-spirit="'+s.key+'">' +
        '<div class="spirit-head'+(sel.included?' is-on':'')+'" data-spirit="'+s.key+'" role="checkbox" aria-checked="'+sel.included+'" aria-label="'+s.label+', on your bar" tabindex="0">' +
          '<div class="spirit-toggle"><svg width="14" height="14"><use href="assets/icons/sprite.svg#icon-check"/></svg></div>' +
          '<div class="spirit-icon"><svg><use href="assets/icons/sprite.svg#'+s.icon+'"/></svg></div>' +
          '<div class="spirit-name">'+s.label+'</div>' +
          '<div class="spirit-picked">'+(sel.included ? s.options[sel.choice].name : 'Not on your bar')+'</div>' +
        '</div>' +
        '<div class="spirit-options">'+optsHtml+'</div>' +
      '</div>';
    }).join('');

    spiritListEl.querySelectorAll('.spirit-head').forEach(function(head){
      function toggle(){
        var key = head.getAttribute('data-spirit');
        state.spirits[key].included = !state.spirits[key].included;
        renderSpirits();
        updateQuote();
        // Same re-render-destroys-focus issue as the radio options below.
        var again = spiritListEl.querySelector('.spirit-head[data-spirit="'+key+'"]');
        if (again) again.focus();
      }
      head.addEventListener('click', toggle);
      head.addEventListener('keydown', function(e){
        if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggle(); }
      });
    });
    spiritListEl.querySelectorAll('.spirit-opt input').forEach(function(inp){
      // Listen for 'change', not 'click': arrow-key cycling through a native
      // radio group fires change without a click, so a click-only listener
      // misses keyboard selection entirely.
      inp.addEventListener('change', function(){
        var opt = inp.closest('.spirit-opt');
        var key = opt.getAttribute('data-spirit');
        var idx = Number(opt.getAttribute('data-idx'));
        state.spirits[key].choice = idx;
        renderSpirits();
        updateQuote();
        // Re-rendering replaces the DOM node the browser just moved focus
        // to (e.g. via arrow-key cycling), so restore focus to its
        // replacement or keyboard users lose their place entirely.
        var again = spiritListEl.querySelector('.spirit-opt[data-spirit="'+key+'"][data-idx="'+idx+'"] input');
        if (again) again.focus();
      });
    });
  }

  // The one place prices are worked out: the estimate, the deposit and the
  // request that gets sent all read from here.
  function priceLines(){
    var lines = [{ label:'Base Package', amt: PRICING.base }];
    var extra = Math.max(0, state.guests - PRICING.includedGuests);
    if (extra) lines.push({ label: extra + ' Extra Guests', amt: extra * PRICING.perExtraGuest });
    if (state.guests > PRICING.secondBartenderAfter) lines.push({ label:'Second Bartender', amt: PRICING.secondBartender });
    if (isPremium()) lines.push({ label:'Premium Spirits', amt: ADDON_PRICE });
    if (state.custom) lines.push({ label:'Custom Cocktail', amt: ADDON_PRICE });
    return lines;
  }
  function totalOf(lines){ return lines.reduce(function(t,l){ return t + l.amt; }, 0); }

  // Phones and small screens: keeps the price and reserve button in reach
  // until the full estimate card itself scrolls into view.
  var priceBar = document.getElementById('priceBar');
  if ('IntersectionObserver' in window){
    new IntersectionObserver(function(entries){
      var e = entries[entries.length - 1];
      var below = !e.isIntersecting && e.boundingClientRect.top > 0;
      priceBar.classList.toggle('is-shown', below);
    }, { rootMargin:'0px 0px -120px 0px' }).observe(document.getElementById('quoteCard'));
  }

  function isTooBig(){ return state.guests > PRICING.maxQuotedGuests; }
  function showGuests(){
    var label = isTooBig() ? PRICING.maxQuotedGuests + '+' : String(state.guests);
    guestNumEl.textContent = label;
    guestSlide.value = state.guests;
    guestSlide.setAttribute('aria-valuetext', label + ' guests');
    // Fills the track up to the handle.
    guestSlide.style.setProperty('--fill', (state.guests - guestSlide.min) / (guestSlide.max - guestSlide.min) * 100 + '%');
  }

  function updateQuote(){
    // Big events get no price or online request, just the hotline.
    var big = isTooBig();
    document.getElementById('quoteCard').classList.toggle('is-call', big);
    priceBar.classList.toggle('is-call', big);
    var premium = isPremium();
    var lines = priceLines();
    var total = totalOf(lines);

    var shown = big ? 'Call us' : money(total);
    document.getElementById('quoteTotal').textContent = shown;
    document.getElementById('barTotal').textContent = shown;
    var ul = document.getElementById('quoteLines');
    ul.innerHTML = lines.map(function(l){
      return '<li><b>'+l.label+'</b><span>'+money(l.amt)+'</span></li>';
    }).join('');

    var depositEl = document.getElementById('depositAmt');
    if (depositEl) depositEl.textContent = money(Math.round(total * DEPOSIT_RATE));

    var noteAmt = document.getElementById('spiritsNoteAmt');
    if (noteAmt) noteAmt.textContent = premium ? '+ $250' : '+ $0';

    var dd = document.getElementById('quoteDateDisplay');
    dd.textContent = state.selectedDate
      ? 'Requested date: ' + formatDate(state.selectedDate)
      : 'No date selected yet';

    var note = document.getElementById('guestNote');
    if (big){
      note.textContent = 'For more than ' + PRICING.maxQuotedGuests + ' guests, call the hotline and we\u2019ll put a quote together with you.';
    } else if (state.guests > PRICING.secondBartenderAfter){
      note.textContent = 'A second bartender is included in your estimate for a group this size.';
    } else if (state.guests <= PRICING.includedGuests){
      note.textContent = 'Nice and intimate. Comfortably covered by one bartender.';
    } else {
      note.textContent = 'A solid single-bartender crowd.';
    }
  }

  function formatDate(ds){
    var parts = ds.split('-').map(Number);
    var d = new Date(parts[0], parts[1]-1, parts[2]);
    return d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', year:'numeric' });
  }

  function formatTime(t){
    if (!t) return 'Not given';
    var p = t.split(':').map(Number);
    return (p[0] % 12 || 12) + ':' + String(p[1]).padStart(2,'0') + (p[0] < 12 ? ' AM' : ' PM');
  }

  // ---- guest count ----
  var guestNumEl = document.getElementById('guestNum');
  var guestSlide = document.getElementById('guestSlide');
  // One step past the limit is the "call us" stop at the end of the slider.
  guestSlide.max = PRICING.maxQuotedGuests + 5;
  document.getElementById('guestMax').textContent = PRICING.maxQuotedGuests + '+';
  guestSlide.addEventListener('input', function(){
    state.guests = Number(guestSlide.value);
    showGuests();
    updateQuote();
  });
  document.getElementById('guestMinus').addEventListener('click', function(){
    state.guests = Math.max(10, state.guests - 5);
    showGuests();
    updateQuote();
  });
  document.getElementById('guestPlus').addEventListener('click', function(){
    state.guests = Math.min(PRICING.maxQuotedGuests + 5, state.guests + 5);
    showGuests();
    updateQuote();
  });

  // ---- custom cocktail toggle ----
  var customToggle = document.getElementById('customToggle');
  function toggleCustom(){
    state.custom = !state.custom;
    customToggle.classList.toggle('is-on', state.custom);
    customToggle.setAttribute('aria-checked', state.custom ? 'true' : 'false');
    updateQuote();
  }
  customToggle.addEventListener('click', toggleCustom);
  customToggle.addEventListener('keydown', function(e){
    // Ignore keys typed in the note field, or a space there switches this off.
    if (e.target !== customToggle) return;
    if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggleCustom(); }
  });
  document.getElementById('customNote').addEventListener('click', function(e){ e.stopPropagation(); });
  document.getElementById('customNote').addEventListener('input', function(e){ state.customNote = e.target.value; });

  // ---- calendar ----
  var calGrid = document.getElementById('calGrid');
  var calTitle = document.getElementById('calTitle');

  function renderCalendar(){
    var y = state.calMonth.getFullYear(), m = state.calMonth.getMonth();
    calTitle.textContent = MONTHS[m] + ' ' + y;
    document.getElementById('calPrev').disabled = state.calMonth <= today;
    var firstDow = new Date(y, m, 1).getDay();
    var daysInMonth = new Date(y, m+1, 0).getDate();

    var html = DOWS.map(function(d){ return '<div class="cal-dow">'+d+'</div>'; }).join('');
    for (var i=0;i<firstDow;i++){ html += '<div class="cal-day is-empty"></div>'; }

    for (var day=1; day<=daysInMonth; day++){
      var d = new Date(y, m, day);
      var ds = iso(d);
      var cls = 'cal-day';
      var attrs = '';
      if (d < today){
        cls += ' is-past';
      } else if (bookedDates.has(ds)){
        cls += ' is-booked';
      } else if (openDays.indexOf(d.getDay()) === -1){
        cls += ' is-closed';
      } else {
        cls += ' is-open';
        attrs = ' data-date="'+ds+'" tabindex="0" role="button" aria-pressed="'+(state.selectedDate === ds)+'" aria-label="Select '+formatDate(ds)+'"';
      }
      if (state.selectedDate === ds){ cls += ' is-selected'; }
      html += '<div class="'+cls+'"'+attrs+'>'+day+'</div>';
    }
    calGrid.innerHTML = html;

    calGrid.querySelectorAll('.is-open').forEach(function(cell){
      cell.addEventListener('click', function(){
        state.selectedDate = cell.getAttribute('data-date');
        renderCalendar();
        updateQuote();
        document.getElementById('quoteDateDisplay').classList.remove('needs-date');
        document.getElementById('cal').classList.remove('needs-date');
        var again = calGrid.querySelector('.is-selected');
        if (again) again.focus();
      });
      cell.addEventListener('keydown', function(e){
        if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); cell.click(); }
      });
    });
  }

  document.getElementById('calPrev').addEventListener('click', function(){
    state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth()-1, 1);
    renderCalendar();
  });
  document.getElementById('calNext').addEventListener('click', function(){
    state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth()+1, 1);
    renderCalendar();
  });

  // ---- request modal ----
  var modal = document.getElementById('requestModal');
  var formFields = document.getElementById('formFields');
  var formSuccess = document.getElementById('formSuccess');

  function selectionSummary(){
    var lines = [];
    lines.push(state.guests + ' guests');
    SPIRITS.forEach(function(s){
      var sel = state.spirits[s.key];
      if (!sel.included){ lines.push(s.label + ': not on the bar'); return; }
      var opt = s.options[sel.choice];
      lines.push(s.label + ': ' + opt.name + (opt.tier === 'premium' ? ' (premium)' : ''));
    });
    if (state.custom && state.customNote) lines.push('Custom cocktail notes: ' + state.customNote);
    if (state.selectedDate) lines.push('Requested date: ' + formatDate(state.selectedDate));
    var prices = priceLines();
    var total = totalOf(prices);
    prices.forEach(function(l){ lines.push(l.label + ': ' + money(l.amt)); });
    lines.push('Estimated total: ' + money(total));
    lines.push('Deposit to reserve (50%): ' + money(Math.round(total * DEPOSIT_RATE)));
    return lines.join('\n');
  }

  var modalOpener = null;
  function focusableIn(container){
    return Array.prototype.slice.call(container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function(el){ return el.offsetParent !== null; });
  }

  document.getElementById('openRequest').addEventListener('click', startRequest);
  document.getElementById('barReserve').addEventListener('click', startRequest);
  function startRequest(e){
    // A reservation needs a date, so send them to the calendar first.
    if (!state.selectedDate){
      var cal = document.getElementById('cal');
      cal.classList.add('needs-date');
      document.getElementById('quoteDateDisplay').classList.add('needs-date');
      cal.scrollIntoView({ block:'center' });
      var open = calGrid.querySelector('.is-open') || document.getElementById('calNext');
      open.focus({ preventScroll:true });
      return;
    }
    modalOpener = e.currentTarget;
    formFields.classList.remove('is-hidden');
    formSuccess.classList.remove('is-shown');
    document.getElementById('formDate').value = state.selectedDate ? formatDate(state.selectedDate) : 'Not selected yet';
    document.getElementById('formSummary').value = selectionSummary();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    var first = focusableIn(modal)[0];
    if (first) first.focus();
  }
  function closeModal(){
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    if (modalOpener) modalOpener.focus({ preventScroll:true });
  }
  document.getElementById('closeModal').addEventListener('click', closeModal);
  modal.addEventListener('click', function(e){ if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function(e){
    if (!modal.classList.contains('is-open')) return;
    if (e.key === 'Escape'){ closeModal(); return; }
    if (e.key !== 'Tab') return;
    var items = focusableIn(modal);
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  });

  document.getElementById('quoteForm').addEventListener('submit', function(e){
    e.preventDefault();
    var name = document.getElementById('fName').value;
    var email = document.getElementById('fEmail').value;
    var phone = document.getElementById('fPhone').value;
    var type = document.getElementById('fType').value;
    var time = formatTime(document.getElementById('fTime').value);
    var place = document.getElementById('fLocation').value;
    var setting = document.getElementById('fSetting').value;
    var subject = encodeURIComponent('Bildabar date reservation, ' + name);
    var body = encodeURIComponent(
      'Name: ' + name + '\n' +
      'Email: ' + email + '\n' +
      'Phone: ' + phone + '\n' +
      'Event type: ' + type + '\n' +
      'Start time: ' + time + '\n' +
      'Location: ' + place + '\n' +
      'Setting: ' + setting + '\n\n' +
      selectionSummary()
    );
    function showSuccess(sent){
      if (sent){
        formSuccess.querySelector('h3').textContent = 'Request sent';
        formSuccess.querySelector('.fp-sub').textContent = 'We\u2019ll follow up with a deposit link to lock in your date. For anything urgent, call the hotline at (971) 373-7412.';
      }
      formFields.classList.add('is-hidden');
      formSuccess.classList.add('is-shown');
    }
    function openEmail(){
      window.location.href = 'mailto:hello@bildabar.com?subject=' + subject + '&body=' + body;
      showSuccess(false);
    }
    if (!formEndpoint){ openEmail(); return; }

    var submitBtn = e.target.querySelector('[type=submit]');
    submitBtn.disabled = true;
    fetch(formEndpoint, {
      method: 'POST',
      headers: { 'Content-Type':'application/json', 'Accept':'application/json' },
      body: JSON.stringify({
        _subject: 'Bildabar date reservation, ' + name,
        name: name, email: email, phone: phone,
        date: formatDate(state.selectedDate),
        event_type: type, start_time: time, location: place, setting: setting,
        selections: selectionSummary()
      })
    }).then(function(r){
      if (!r.ok) throw new Error('form ' + r.status);
      showSuccess(true);
    }).catch(openEmail).then(function(){ submitBtn.disabled = false; });
  });

  if (formEndpoint){
    formFields.querySelector('.fp-sub').textContent = 'We\u2019ll confirm availability and send a secure payment link for your deposit.';
  }

  showGuests();
  renderSpirits();
  renderCalendar();
  updateQuote();
})();
