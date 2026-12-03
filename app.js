(function () {
  'use strict';

  /* ---------------- Constants ---------------- */
  var LEAD_TYPES = ['Buyer', 'Seller', 'Renter'];
  var LEAD_STATUSES = ['New', 'Contacted', 'Viewing Scheduled', 'Offer Made', 'Closed', 'Lost'];
  var PROPERTY_TYPES = ['Condo', 'House & Lot', 'Commercial', 'Lot'];
  var LISTING_TYPES = ['For Sale', 'For Rent'];
  var PROPERTY_STATUSES = ['Available', 'Reserved', 'Sold', 'Rented'];

  var LEAD_STATUS_STYLE = {
    'New': 'bg-sky-50 text-sky-800 ring-sky-200',
    'Contacted': 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    'Viewing Scheduled': 'bg-amber-50 text-amber-800 ring-amber-200',
    'Offer Made': 'bg-pink-100 text-pink-800 ring-pink-200',
    'Closed': 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    'Lost': 'bg-slate-100 text-slate-600 ring-slate-300'
  };
  var LEAD_DOT = {
    'New': 'bg-sky-500', 'Contacted': 'bg-indigo-500', 'Viewing Scheduled': 'bg-amber-500',
    'Offer Made': 'bg-pink-500', 'Closed': 'bg-emerald-500', 'Lost': 'bg-slate-400'
  };
  var PROP_STATUS_STYLE = {
    'Available': 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    'Reserved': 'bg-amber-50 text-amber-800 ring-amber-200',
    'Sold': 'bg-rose-50 text-rose-800 ring-rose-200',
    'Rented': 'bg-violet-50 text-violet-800 ring-violet-200'
  };
  var PROP_ICON = { 'Condo': 'building', 'House & Lot': 'house', 'Commercial': 'store', 'Lot': 'land-plot' };

  var LEAD_FIELDS = [
    { key: 'Full_Name', label: 'Full name', type: 'text', required: true, span: 2, placeholder: 'e.g. Maria Santos' },
    { key: 'Email', label: 'Email', type: 'email', placeholder: 'name@example.com' },
    { key: 'Phone', label: 'Phone', type: 'tel', placeholder: '0917 123 4567' },
    { key: 'Lead_Type', label: 'Lead type', type: 'select', options: LEAD_TYPES },
    { key: 'Status', label: 'Status', type: 'select', options: LEAD_STATUSES },
    { key: 'Budget', label: 'Budget', type: 'money', placeholder: '5500000' },
    { key: 'Preferred_Location', label: 'Preferred location', type: 'text', placeholder: 'e.g. Quezon City' },
    { key: 'Assigned_Agent', label: 'Assigned agent', type: 'text', span: 2 },
    { key: 'Notes', label: 'Notes', type: 'textarea', span: 2 }
  ];
  var PROPERTY_FIELDS = [
    { key: 'Title', label: 'Title', type: 'text', required: true, span: 2, placeholder: 'e.g. 2BR condo near Eastwood' },
    { key: 'Address', label: 'Address', type: 'text', span: 2, placeholder: 'Street, barangay, city' },
    { key: 'Property_Type', label: 'Property type', type: 'select', options: PROPERTY_TYPES },
    { key: 'Listing_Type', label: 'Listing type', type: 'select', options: LISTING_TYPES },
    { key: 'Price', label: 'Price', type: 'money', placeholder: '5500000' },
    { key: 'Status', label: 'Status', type: 'select', options: PROPERTY_STATUSES },
    { key: 'Bedrooms', label: 'Bedrooms', type: 'number', min: 0, step: 1 },
    { key: 'Bathrooms', label: 'Bathrooms', type: 'number', min: 0, step: 1 },
    { key: 'Floor_Area_Sqm', label: 'Floor area (sqm)', type: 'number', min: 0, step: 'any', span: 2 },
    { key: 'Notes', label: 'Notes', type: 'textarea', span: 2 }
  ];

  /* ---------------- State ---------------- */
  var state = {
    data: { leads: [], properties: [], kpis: {} },
    loaded: false,
    loadError: null,
    view: 'dashboard',
    leadLayout: 'table',
    leadSearch: '', leadStatus: '',
    propSearch: '', propType: '', propListing: '', propStatus: ''
  };
  var modal = null;           // { kind, id }
  var pendingDelete = null;   // { sheet, id, label, noun }
  var pending = 0;
  var lastFocus = null;
  var dragId = null;

  /* ---------------- Helpers ---------------- */
  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function peso(n) {
    if (n === '' || n == null) return '—';
    var v = Number(n);
    if (isNaN(v)) return '—';
    return '₱' + v.toLocaleString('en-PH', { maximumFractionDigits: 2 });
  }

  function num(n) {
    var v = Number(n);
    return isNaN(v) ? 0 : v;
  }

  function fmtDate(s) {
    if (!s) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) return String(s);
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function icons() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
  }

  function selectOptions(list, current, blankLabel) {
    var html = '';
    if (blankLabel !== undefined) html += '<option value="">' + esc(blankLabel) + '</option>';
    else if (!current) html += '<option value="" selected>—</option>';
    var found = false;
    list.forEach(function (o) {
      var sel = o === current;
      if (sel) found = true;
      html += '<option value="' + esc(o) + '"' + (sel ? ' selected' : '') + '>' + esc(o) + '</option>';
    });
    if (current && !found) html = '<option value="' + esc(current) + '" selected>' + esc(current) + '</option>' + html;
    return html;
  }

  function findById(listName, key, id) {
    var list = state.data[listName] || [];
    for (var i = 0; i < list.length; i++) if (String(list[i][key]) === String(id)) return list[i];
    return null;
  }

  function leadBadgeCls(s) { return LEAD_STATUS_STYLE[s] || 'bg-slate-100 text-slate-600 ring-slate-300'; }
  function propBadgeCls(s) { return PROP_STATUS_STYLE[s] || 'bg-slate-100 text-slate-600 ring-slate-300'; }

  function badge(text, cls) {
    return '<span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ' + cls + '">' + esc(text) + '</span>';
  }

  /* ---------------- Server calls ---------------- */
  function showLoading(on) {
    pending = Math.max(0, pending + (on ? 1 : -1));
    var el = $('loading');
    if (pending > 0) { el.classList.remove('hidden'); el.classList.add('flex'); }
    else { el.classList.add('hidden'); el.classList.remove('flex'); }
  }

  function errMsg(err) {
    var m = err && err.message ? err.message : String(err || 'Something went wrong.');
    return m.replace(/^(Error|Exception):\s*/i, '');
  }

  /* Allow the UI to run outside Google Apps Script during local development. */
  var localApi = (function () {
    var storageKey = 'real-estate-crm-data-v1';
    var sessionSnapshot = null;

    function read() {
      if (sessionSnapshot !== null) return JSON.parse(sessionSnapshot);
      try {
        var saved = JSON.parse(localStorage.getItem(storageKey));
        if (saved && Array.isArray(saved.leads) && Array.isArray(saved.properties)) {
          if (!Array.isArray(saved.workspace)) saved.workspace = [];
          return saved;
        }
      } catch (e) {}
      return { leads: [], properties: [], workspace: [] };
    }

    function write(data) {
      var snapshot = JSON.stringify(data);
      try {
        localStorage.setItem(storageKey, snapshot);
      } catch (err) {
        sessionSnapshot = snapshot;
      }
    }

    function result(data) {
      var activeLeads = 0, pipelineValue = 0, closedDeals = 0;
      data.leads.forEach(function (lead) {
        if (lead.Status === 'Closed') closedDeals++;
        else if (lead.Status !== 'Lost') {
          activeLeads++;
          pipelineValue += num(lead.Budget);
        }
      });
      return {
        leads: data.leads,
        messages: data.messages || [],
        examplesLoaded: data.examplesLoaded === true,
        workspace: data.workspace,
        properties: data.properties,
        kpis: {
          activeLeads: activeLeads,
          pipelineValue: pipelineValue,
          availableProperties: data.properties.filter(function (p) { return p.Status === 'Available'; }).length,
          closedDeals: closedDeals
        }
      };
    }

    function collection(data, sheet) { return data[sheet.toLowerCase()]; }
    function idField(sheet) { return { Leads: 'Lead_ID', Properties: 'Property_ID', Workspace: 'Record_ID' }[sheet]; }
    function prefix(sheet) { return { Leads: 'LD-', Properties: 'PR-', Workspace: 'WK-' }[sheet]; }
    function nextId(list, sheet) {
      var field = idField(sheet), max = 0;
      list.forEach(function (item) {
        var match = new RegExp('^' + prefix(sheet) + '(\\d+)$').exec(String(item[field] || ''));
        if (match) max = Math.max(max, Number(match[1]));
      });
      return prefix(sheet) + String(max + 1).padStart(4, '0');
    }
    function validateSheet(sheet) {
      if (['Leads', 'Properties', 'Workspace'].indexOf(sheet) < 0) throw new Error('Unknown sheet: ' + sheet);
    }

    return {
      loadExamples: function () {
        var data = read();
        if (data.examplesLoaded) return result(data);
        var today = new Date();
        var date = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
        var agent = 'Alex Rivera (Demo)';
        var sampleLeads = [
          ['Mika Santos', 'New', 3200000, 'Quezon City'],
          ['Noel Cruz', 'Contacted', 4700000, 'Pasig'],
          ['Jamie Flores', 'Viewing Scheduled', 6200000, 'Mandaluyong'],
          ['Robin Garcia', 'Offer Made', 5100000, 'Antipolo'],
          ['Dani Reyes', 'Closed', 3900000, 'Cavite'],
          ['Sam Mendoza', 'Lost', 2800000, 'Laguna']
        ];
        data.leads = data.leads.concat(sampleLeads.map(function (lead, i) {
          return {
            Lead_ID: 'DEMO-LD-' + (i + 1), Full_Name: lead[0] + ' (Demo)', Status: lead[1],
            Budget: lead[2], Preferred_Location: lead[3], Lead_Type: 'Buyer', Date_Added: date,
            Email: 'lead' + (i + 1) + '@example.com', Assigned_Agent: i === 0 ? '' : agent,
            Notes: 'Fictional record for the local CRM preview.'
          };
        }));
        var records = [
          { Kind: 'aftersales', Title: 'Dani Reyes (Demo)', Project: 'Maple Court', Model: 'Two-bedroom townhouse', Agent: agent, Status: 'Requirements', Notes: 'Review the turnover checklist.' },
          { Kind: 'calendar', Title: 'Unit viewing with Jamie (Demo)', Date: date, Contact: 'lead3@example.com', Status: 'Scheduled' },
          { Kind: 'posts', Title: 'Weekend open house (Demo)', Project: 'Inner SPARC demo page', Agent: agent, Date: date, Status: 'Draft', Notes: 'Join us for a guided tour of Maple Court.' },
          { Kind: 'emails', Title: 'Viewing confirmation (Demo)', Contact: 'lead3@example.com', Date: date, Status: 'Draft', Notes: 'Please confirm your preferred viewing time.' },
          { Kind: 'agents', Title: agent, Contact: 'agent@example.com', Status: 'Active' },
          { Kind: 'support', Title: 'Example support request (Demo)', Status: 'Open', Notes: 'Confirm the preferred format for calendar reminders.' }
        ];
        data.workspace = data.workspace.concat(records.map(function (record, i) {
          record.Record_ID = 'DEMO-WK-' + (i + 1);
          return record;
        }));
        data.messages = (data.messages || []).concat([
          { Sender: 'Mika Santos (Demo)', Channel: 'Facebook Messenger', Received_At: date, Message: 'Hi! Do you have any two-bedroom units available in Quezon City?' },
          { Sender: 'Jamie Flores (Demo)', Channel: 'Instagram', Received_At: date, Message: 'Can I book a viewing this Saturday?' }
        ]);
        data.examplesLoaded = true;
        write(data);
        return result(data);
      },
      getInitialData: function () { return this.loadExamples(); },
      addRecord: function (sheet, record) {
        validateSheet(sheet);
        var data = read(), list = collection(data, sheet), copy = Object.assign({}, record);
        copy[idField(sheet)] = nextId(list, sheet);
        if (sheet === 'Leads') {
          copy.Date_Added = new Date().toISOString().slice(0, 16).replace('T', ' ');
          if (!copy.Status) copy.Status = 'New';
        } else if (sheet === 'Properties' && !copy.Status) copy.Status = 'Available';
        list.unshift(copy);
        write(data);
        return result(data);
      },
      updateRecord: function (sheet, id, changes) {
        validateSheet(sheet);
        var data = read(), list = collection(data, sheet), field = idField(sheet);
        var item = list.find(function (entry) { return String(entry[field]) === String(id); });
        if (!item) throw new Error('Record ' + id + ' was not found.');
        Object.keys(changes || {}).forEach(function (key) { if (key !== field && key !== 'Date_Added') item[key] = changes[key]; });
        write(data);
        return result(data);
      },
      deleteRecord: function (sheet, id) {
        validateSheet(sheet);
        var data = read(), list = collection(data, sheet), field = idField(sheet);
        var index = list.findIndex(function (entry) { return String(entry[field]) === String(id); });
        if (index < 0) throw new Error('Record ' + id + ' was not found.');
        list.splice(index, 1);
        write(data);
        return result(data);
      }
    };
  })();

  function callServer(fn, args, onSuccess, successMsg, onError) {
    showLoading(true);
    if (!(window.google && google.script && google.script.run)) {
      setTimeout(function () {
        try {
          var res = localApi[fn].apply(localApi, args);
          showLoading(false);
          onSuccess(res);
          if (successMsg) toast(successMsg, 'success');
        } catch (err) {
          showLoading(false);
          toast(errMsg(err), 'error');
          if (onError) onError(err);
        }
      }, 0);
      return;
    }
    var finished = false;
    var timer = setTimeout(function () {
      fail(new Error('The request timed out. Refresh to check the current data before retrying.'));
    }, 45000);
    function finish() {
      if (finished) return false;
      finished = true;
      clearTimeout(timer);
      showLoading(false);
      return true;
    }
    function fail(err) {
      if (!finish()) return;
      toast(errMsg(err), 'error');
      if (onError) onError(err);
    }
    try {
      var runner = google.script.run
      .withSuccessHandler(function (res) {
        if (!finish()) return;
        try { onSuccess(res); } catch (e) { toast(errMsg(e), 'error'); }
        if (successMsg) toast(successMsg, 'success');
      })
      .withFailureHandler(fail);
      runner[fn].apply(runner, args);
    } catch (err) {
      fail(err);
    }
  }

  function applyData(d) {
    $('demo-badge').classList.toggle('hidden', !(d && d.examplesLoaded));
    state.data = d || { leads: [], properties: [], kpis: {} };
    state.loaded = true;
    state.loadError = null;
    renderAll();
  }

  function loadData() {
    callServer('getInitialData', [], applyData, null, function (err) {
      state.loadError = errMsg(err);
      renderAll();
    });
  }

  /* ---------------- Toasts ---------------- */
  function toast(msg, type) {
    var ok = type !== 'error';
    var el = document.createElement('div');
    el.setAttribute('role', ok ? 'status' : 'alert');
    el.className = 'pointer-events-auto flex items-start gap-2.5 rounded-lg px-4 py-3 text-sm font-medium shadow-lg ' +
      (ok ? 'bg-ink text-white' : 'bg-rose-600 text-white');
    el.innerHTML = '<i data-lucide="' + (ok ? 'circle-check' : 'circle-alert') + '" class="mt-0.5 h-4 w-4 shrink-0"></i><span>' + esc(msg) + '</span>';
    $('toasts').appendChild(el);
    icons();
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ok ? 3200 : 6500);
  }

  /* ---------------- Navigation ---------------- */
  var WORKSPACE = {
    aftersales: { title: 'Aftersales', description: 'Track buyers from paperwork through turnover.', fields: { Title: 'Buyer', Project: 'Project', Model: 'House model', Agent: 'Agent' }, statuses: ['Requirements', 'Housing loan application', 'Downpayment', 'Turnover', 'Completed'] },
    calendar: { title: 'Calendar', description: 'Appointments, follow-ups, and daily notes.', fields: { Title: 'Appointment or note', Date: 'Date', Contact: 'Contact' }, statuses: ['Scheduled', 'Completed', 'Cancelled'] },
    posts: { title: 'Posts', description: 'Prepare social posts and track publishing manually.', fields: { Title: 'Post title', Project: 'Social page', Agent: 'Publisher', Date: 'Publish date' }, statuses: ['Draft', 'Ready', 'Published manually'] },
    emails: { title: 'Emails', description: 'Shared drafts and manually tracked client replies.', fields: { Title: 'Subject', Contact: 'Recipient or sender', Date: 'Date' }, statuses: ['Draft', 'Sent manually', 'Client reply'] },
    agents: { title: 'Agents', description: 'Maintain a team directory.', fields: { Title: 'Agent name', Contact: 'Contact' }, statuses: ['Active', 'Inactive'] },
    tools: { title: 'Workspace tools', description: 'Review data availability and log support issues.', fields: { Title: 'Issue' }, statuses: ['Open', 'Resolved'] },
    reports: { title: 'Reports', description: 'Lead stages and outcomes by creation date.' }
  };
  var calendarMonth = new Date();

  function workspaceFields(view) {
    var config = WORKSPACE[view];
    return Object.keys(config.fields).map(function (key) {
      return { key: key, label: config.fields[key], type: key === 'Date' ? 'date' : 'text', required: key === 'Title' || (view === 'calendar' && key === 'Date') };
    }).concat([
      { key: 'Status', label: view === 'aftersales' ? 'Stage' : 'Status', type: 'select', options: config.statuses },
      { key: 'Notes', label: view === 'posts' || view === 'emails' ? 'Message' : 'Notes', type: 'textarea', span: 2 }
    ]);
  }

  function showView(v) {
    if (v !== state.view) {
      $('workspace-search').value = '';
      $('workspace-status').value = '';
    }
    state.view = v;
    ['dashboard', 'leads', 'properties', 'inbox'].forEach(function (name) {
      $('view-' + name).classList.toggle('hidden', name !== v);
    });
    $('view-workspace').classList.toggle('hidden', !WORKSPACE[v]);
    if (WORKSPACE[v]) renderWorkspace();
    var btns = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute('data-view') === v;
      btns[i].className = 'nav-btn desk-menu focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';
      if (active) btns[i].setAttribute('aria-current', 'page'); else btns[i].removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
  }

  function setLayout(l) {
    state.leadLayout = l;
    var btns = document.querySelectorAll('.layout-btn');
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute('data-layout') === l;
      btns[i].className = 'layout-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ' +
        (active ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100');
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    renderLeads();
    icons();
  }

  /* ---------------- Rendering: shared ---------------- */
  function renderAll() {
    renderDashboard();
    renderFunnel();
    renderInsights();
    renderInbox();
    if (WORKSPACE[state.view]) renderWorkspace();
    renderLeads();
    renderProperties();
    icons();
  }

  function workspaceTable(labels, rows) {
    if (!rows.length) return emptyState('No matching records', 'Records will appear here when available.', '');
    return '<div class="overflow-x-auto rounded-lg border border-slate-200"><table class="w-full text-left text-sm"><thead class="bg-slate-100"><tr>' +
      labels.map(function (label) { return '<th scope="col" class="px-3 py-2">' + esc(label) + '</th>'; }).join('') +
      '</tr></thead><tbody class="divide-y divide-slate-200">' + rows.map(function (row) {
        return '<tr>' + row.map(function (cell) { return '<td class="px-3 py-2">' + cell + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderWorkspace() {
    var view = state.view;
    var config = WORKSPACE[view];
    var isReport = view === 'reports';
    var content = $('workspace-content');
    $('workspace-title').textContent = config.title;
    $('workspace-description').textContent = config.description;
    $('workspace-add').classList.toggle('hidden', isReport);
    $('workspace-add').textContent = { aftersales: 'Add case', calendar: 'Add note', posts: 'Create post', emails: 'New email', agents: 'Add agent', tools: 'Report a problem' }[view] || '';
    ['report-from-label', 'report-to-label'].forEach(function (id) { $(id).classList.toggle('hidden', !isReport); });
    var select = $('workspace-status');
    var status = select.value;
    var statuses = isReport ? LEAD_STATUSES : config.statuses;
    if (statuses.indexOf(status) < 0) status = '';
    select.innerHTML = selectOptions(statuses, status, view === 'aftersales' ? 'All stages' : 'All statuses');
    if (!state.loaded || state.loadError) {
      content.textContent = state.loadError || 'Loading records…';
      return;
    }
    var query = $('workspace-search').value.trim().toLowerCase();
    if (isReport) {
      var from = $('report-from').value, to = $('report-to').value;
      var leads = state.data.leads.filter(function (lead) {
        var date = String(lead.Date_Added || '').slice(0, 10);
        return (!status || lead.Status === status) &&
          (!from && !to || /^\d{4}-\d{2}-\d{2}$/.test(date) && (!from || date >= from) && (!to || date <= to)) &&
          [lead.Full_Name, lead.Assigned_Agent, lead.Email].join(' ').toLowerCase().includes(query);
      });
      var won = leads.filter(function (lead) { return lead.Status === 'Closed'; }).length;
      var lost = leads.filter(function (lead) { return lead.Status === 'Lost'; }).length;
      content.innerHTML = '<div class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">' +
        [['Total leads', leads.length], ['Ongoing', leads.length - won - lost], ['Won', won], ['Lost', lost]].map(function (metric) {
          return '<div class="rounded-lg bg-slate-100 p-3"><p>' + metric[0] + '</p><strong class="text-xl">' + metric[1] + '</strong></div>';
        }).join('') + '</div>' + workspaceTable(['Lead', 'Agent', 'Stage', 'Budget', 'Created'], leads.map(function (lead) {
          return [lead.Full_Name, lead.Assigned_Agent || 'Unassigned', lead.Status, peso(lead.Budget), fmtDate(lead.Date_Added)].map(esc);
        }));
      return;
    }
    var kind = view === 'tools' ? 'support' : view;
    var records = (state.data.workspace || []).filter(function (item) {
      return item.Kind === kind && (!status || item.Status === status) &&
        Object.values(item).join(' ').toLowerCase().includes(query);
    });
    var fields = Object.keys(config.fields);
    var prefix = '';
    if (view === 'tools') {
      prefix = '<p class="mb-4 rounded-lg bg-slate-100 p-3">Loaded ' + state.data.leads.length + ' leads, ' +
        state.data.properties.length + ' properties, and ' + (state.data.messages || []).length +
        ' messages. Admin accounts are managed in the Google Apps Script deployment. Google Analytics is unconnected.</p>';
    }
    if (view === 'calendar') {
      var year = calendarMonth.getFullYear(), month = calendarMonth.getMonth();
      var first = new Date(year, month, 1).getDay();
      var days = new Date(year, month + 1, 0).getDate();
      var monthKey = year + '-' + String(month + 1).padStart(2, '0');
      records = records.filter(function (item) { return String(item.Date).startsWith(monthKey + '-'); });
      prefix = '<div class="mb-3 flex items-center gap-2"><button class="btn-ghost" data-action="calendar-prev" aria-label="Previous month">‹</button>' +
        '<strong>' + esc(calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })) +
        '</strong><button class="btn-ghost" data-action="calendar-next" aria-label="Next month">›</button></div>' +
        '<div class="mb-4 grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200">' +
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (day) {
          return '<span class="bg-slate-100 py-2 text-center text-xs">' + day + '</span>';
        }).join('') + Array.from({ length: Math.ceil((first + days) / 7) * 7 }, function (_, i) {
          var day = i - first + 1;
          if (day < 1 || day > days) return '<span class="bg-slate-50"></span>';
          var date = monthKey + '-' + String(day).padStart(2, '0');
          var count = records.filter(function (item) { return item.Date === date; }).length;
          return '<button class="min-h-12 bg-white p-1 text-sm hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand" data-action="calendar-day" data-date="' +
            date + '" aria-label="' + date + ', ' + count + ' records">' + day + (count ? '<span class="block text-xs text-brand">' + count + '</span>' : '') + '</button>';
        }).join('') + '</div>';
    }
    content.innerHTML = prefix + workspaceTable(fields.map(function (key) { return config.fields[key]; }).concat([view === 'aftersales' ? 'Stage' : 'Status', 'Actions']),
      records.map(function (item) {
        return fields.map(function (key) { return esc(item[key] || '—'); }).concat([
          esc(item.Status || '—'),
          '<button class="btn-ghost" data-action="workspace-edit" data-id="' + esc(item.Record_ID) + '">View / update</button> ' +
          '<button class="btn-ghost" data-action="workspace-delete" data-id="' + esc(item.Record_ID) + '">Delete</button>'
        ]);
      }));
  }

  function renderInsights() {
    var panel = $('dashboard-insights');
    if (!state.loaded || state.loadError) { panel.innerHTML = ''; return; }
    var leads = state.data.leads;
    var colors = ['#F75831', '#313131', '#878992', '#A74A34', '#1B1B1B', '#C6C6C8'];
    var counts = new Map();
    leads.forEach(function (lead) {
      var status = LEAD_STATUSES.indexOf(lead.Status) >= 0 ? lead.Status : 'Other';
      counts.set(status, (counts.get(status) || 0) + 1);
    });
    var cursor = 0;
    var segments = [];
    var legend = LEAD_STATUSES.concat('Other').map(function (status, index) {
      var count = counts.get(status) || 0;
      var color = colors[index] || '#94A3B8';
      if (count) {
        var end = cursor + count / leads.length * 100;
        segments.push(color + ' ' + cursor + '% ' + end + '%');
        cursor = end;
      }
      return '<li class="flex items-center gap-2"><span aria-hidden="true" class="h-2.5 w-2.5 rounded-full" style="background:' +
        color + '"></span><span class="flex-1">' + esc(status) + '</span><span class="font-semibold">' + count.toLocaleString() + '</span></li>';
    }).join('');
    var fill = segments.length ? 'conic-gradient(' + segments.join(',') + ')' : '#e2e8f0';
    var messages = state.data.messages || [];
    panel.innerHTML = '<section class="rounded-lg border border-slate-200 p-5 lg:col-span-2">' +
      '<h2 class="mb-4 font-semibold">Lead mix</h2><div class="flex flex-wrap items-center gap-5">' +
      '<div class="grid h-28 w-28 shrink-0 place-items-center rounded-full" style="background:' + fill + '">' +
      '<div class="grid h-20 w-20 place-content-center rounded-full bg-white text-center"><strong>' +
      leads.length.toLocaleString() + '</strong><span class="text-xs text-slate-600">Total leads</span></div></div>' +
      '<ul class="min-w-[9rem] flex-1 space-y-1.5 text-sm">' + legend + '</ul></div></section>' +
      '<section class="rounded-lg border border-slate-200 p-5 lg:col-span-3">' +
      '<h2 class="mb-3 font-semibold">Latest social messages</h2>' +
      (messages.length ? '<ul class="divide-y divide-slate-100">' + messages.slice(0, 3).map(function (message) {
        return '<li class="py-2"><div class="flex flex-wrap justify-between gap-2 text-sm"><strong>' +
          esc(message.Sender || 'Unknown sender') + '</strong><span class="text-brand">' + esc(message.Channel || 'Social') +
          '</span></div><p class="truncate text-sm text-slate-600">' + esc(message.Message) + '</p></li>';
      }).join('') + '</ul>' : '<p class="text-sm text-slate-500">No messages received yet.</p>') + '</section>';
  }

  function renderFunnel() {
    if (!state.loaded || state.loadError) {
      $('sales-funnel').innerHTML = '';
      return;
    }
    var leads = state.data.leads;
    var stages = [
      ['New', 'New inquiries', '#F75831'],
      ['Contacted', 'Contacted', '#878992'],
      ['Viewing Scheduled', 'Viewing scheduled', '#A74A34'],
      ['Offer Made', 'Offers made', '#313131'],
      ['Closed', 'Closed deals', '#1B1B1B']
    ];
    var counts = {};
    var unassigned = 0;
    leads.forEach(function (lead) {
      counts[lead.Status] = (counts[lead.Status] || 0) + 1;
      if (!String(lead.Assigned_Agent || '').trim() && lead.Status !== 'Closed' && lead.Status !== 'Lost') unassigned++;
    });
    var largestStage = Math.max(1, ...stages.map(function (stage) { return counts[stage[0]] || 0; }));
    $('sales-funnel').innerHTML = '<section class="h-full rounded-lg border border-slate-200 bg-white p-4 sm:p-6">' +
      '<div class="mb-5 flex flex-wrap items-center justify-between gap-2"><div><h2 class="text-lg font-semibold">Sales funnel</h2>' +
      '<p class="text-sm text-slate-500">Current leads by stage</p></div>' +
      '<span class="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">' + unassigned + ' active unassigned</span></div>' +
      '<ol class="grid gap-2">' + stages.map(function (stage) {
        return '<li class="rounded-lg bg-slate-50 px-4 py-2">' +
          '<div class="mb-1 flex items-center justify-between gap-2 text-sm font-semibold"><span>' + stage[1] +
          '</span><span>' + (counts[stage[0]] || 0).toLocaleString() + '</span></div>' +
          '<div aria-hidden="true" class="h-2 rounded-full bg-slate-200"><div class="h-full rounded-full" style="background:' +
          stage[2] + ';width:' + ((counts[stage[0]] || 0) / largestStage * 100) + '%"></div></div></li>';
      }).join('') + '</ol><p class="mt-3 text-sm text-slate-500">' + (counts.Lost || 0) + ' lost leads</p></section>';
  }

  function renderInbox() {
    var container = $('inbox-messages');
    if (state.loadError || !state.loaded) {
      container.textContent = state.loadError || 'Loading messages…';
      return;
    }
    var messages = state.data.messages || [];
    var filter = $('inbox-channel');
    var channel = filter.value;
    var channels = Array.from(new Set(messages.map(function (m) { return m.Channel; }).filter(Boolean))).sort();
    if (channels.indexOf(channel) < 0) channel = '';
    filter.innerHTML = selectOptions(channels, channel, 'All channels');
    var query = $('inbox-search').value.trim().toLowerCase();
    var visible = messages.filter(function (m) {
      return (!channel || m.Channel === channel) &&
        [m.Sender, m.Message].join(' ').toLowerCase().indexOf(query) !== -1;
    });
    container.innerHTML = visible.length ? visible.map(function (m) {
      return '<article class="rounded-xl border border-slate-200 bg-white p-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2"><h2 class="font-semibold">' +
        esc(m.Sender || 'Unknown sender') + '</h2><span class="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-brand">' +
        esc(m.Channel || 'Social') + '</span></div><p class="mt-1 text-xs text-slate-500">' + esc(m.Received_At) +
        '</p><p class="mt-3 whitespace-pre-wrap break-words text-sm">' + esc(m.Message) + '</p></article>';
    }).join('') : emptyState(messages.length ? 'No matching messages' : 'No messages yet',
      messages.length ? 'Try another search or channel.' : 'Messages will appear here when they are added to the Messages sheet.', '');
  }

  function emptyState(title, text, actionHtml) {
    return '<div class="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">' +
      '<p class="font-medium">' + esc(title) + '</p>' +
      '<p class="mx-auto mt-1 max-w-sm text-sm text-slate-500">' + esc(text) + '</p>' +
      (actionHtml ? '<div class="mt-4">' + actionHtml + '</div>' : '') + '</div>';
  }

  function iconButtons(editAction, deleteAction, id, label) {
    return '<div class="flex items-center justify-end gap-0.5">' +
      '<button data-action="' + editAction + '" data-id="' + esc(id) + '" class="icon-btn" aria-label="Edit ' + esc(label) + '"><i data-lucide="pencil" class="h-4 w-4"></i></button>' +
      '<button data-action="' + deleteAction + '" data-id="' + esc(id) + '" class="icon-btn-danger" aria-label="Delete ' + esc(label) + '"><i data-lucide="trash-2" class="h-4 w-4"></i></button>' +
      '</div>';
  }

  /* ---------------- Rendering: dashboard ---------------- */
  function renderDashboard() {
    if (state.loadError) {
      $('kpis').innerHTML = '<div class="sm:col-span-2 lg:col-span-4 rounded-xl border border-rose-200 bg-rose-50 p-5">' +
        '<p class="font-semibold text-rose-800">Couldn’t load your data</p>' +
        '<p class="mt-1 text-sm text-rose-700">' + esc(state.loadError) + '</p>' +
        '<button data-action="retry" class="btn-primary mt-3">Try again</button></div>';
      $('recent-leads').innerHTML = '';
      return;
    }
    if (!state.loaded) { $('kpis').innerHTML = ''; return; }

    var k = state.data.kpis || {};
    var projected = state.data.leads.reduce(function (sum, lead) {
      return lead.Status === 'Lost' ? sum : sum + num(lead.Budget);
    }, 0);
    var cards = [
      { label: 'Total leads', value: state.data.leads.length.toLocaleString(), icon: 'users', accent: 'bg-brand-soft text-brand', hint: 'All recorded leads' },
      { label: 'Projected sales', value: peso(projected), icon: 'banknote', accent: 'bg-brand-soft text-brand', hint: 'Budgets excluding lost leads' },
      { label: 'Projected commission', value: peso(projected * 0.03), icon: 'percent', accent: 'bg-brand-soft text-brand', hint: '3% of projected sales' },
      { label: 'Active leads', value: String(k.activeLeads || 0), icon: 'users', accent: 'bg-sky-100 text-sky-700', hint: 'Not yet closed or lost' },
      { label: 'Pipeline value', value: peso(k.pipelineValue || 0), icon: 'banknote', accent: 'bg-brand-soft text-brand', hint: 'Combined budget of active leads' },
      { label: 'Closed deals', value: String(k.closedDeals || 0), icon: 'handshake', accent: 'bg-teal-100 text-teal-800', hint: 'Leads marked Closed' }
    ];
    $('kpis').innerHTML = cards.map(function (c) {
      return '<div class="desk-metric">' +
        '<div class="flex items-center justify-between">' +
        '<p class="text-sm font-medium text-slate-600">' + esc(c.label) + '</p>' +
        '<span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg ' + c.accent + '"><i data-lucide="' + c.icon + '" class="h-5 w-5"></i></span></div>' +
        '<p class="mt-3 break-words text-2xl font-semibold tracking-tight sm:text-3xl">' + esc(c.value) + '</p>' +
        '<p class="mt-1 text-xs text-slate-500">' + esc(c.hint) + '</p></div>';
    }).join('');

    // Recent leads
    var recent = state.data.leads.slice(0, 6);
    if (!recent.length) {
      $('recent-leads').innerHTML = emptyState('No leads yet', 'Add your first lead to start tracking your pipeline.',
        '<button data-action="open-add-lead" class="btn-primary"><i data-lucide="plus" class="h-4 w-4"></i>Add lead</button>');
    } else {
      $('recent-leads').innerHTML = '<div class="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table class="w-full min-w-[32rem] text-left text-sm">' +
        '<thead><tr class="text-xs text-slate-500"><th scope="col" class="px-4 py-3 font-medium">Name</th><th scope="col" class="px-4 py-3 font-medium">Type</th><th scope="col" class="px-4 py-3 font-medium">Status</th><th scope="col" class="px-4 py-3 text-right font-medium">Budget</th></tr></thead><tbody>' +
        recent.map(function (l) {
          return '<tr class="border-t border-slate-100"><td class="px-4 py-3"><div class="font-medium">' + esc(l.Full_Name) + '</div><div class="text-xs text-slate-500">Added ' + esc(fmtDate(l.Date_Added)) + '</div></td>' +
            '<td class="px-4 py-3">' + esc(l.Lead_Type) + '</td>' +
            '<td class="px-4 py-3">' + badge(l.Status || '—', leadBadgeCls(l.Status)) + '</td>' +
            '<td class="px-4 py-3 text-right">' + esc(peso(l.Budget)) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }

  }

  /* ---------------- Rendering: leads ---------------- */
  function filteredLeads() {
    var q = state.leadSearch.trim().toLowerCase();
    var qDigits = q.replace(/\D/g, '');
    return state.data.leads.filter(function (l) {
      if (state.leadStatus && l.Status !== state.leadStatus) return false;
      if (!q) return true;
      if (String(l.Full_Name || '').toLowerCase().indexOf(q) > -1) return true;
      if (String(l.Preferred_Location || '').toLowerCase().indexOf(q) > -1) return true;
      var phone = String(l.Phone || '');
      if (phone.toLowerCase().indexOf(q) > -1) return true;
      if (qDigits.length >= 3 && phone.replace(/\D/g, '').indexOf(qDigits) > -1) return true;
      return false;
    });
  }

  function leadStatusSelect(l) {
    return '<select data-action="lead-status" data-id="' + esc(l.Lead_ID) + '" aria-label="Status for ' + esc(l.Full_Name) + '" ' +
      'class="rounded-full py-1 pl-2.5 pr-7 text-xs font-medium ring-1 ring-inset focus:outline-none focus:ring-2 ' + leadBadgeCls(l.Status) + '">' +
      selectOptions(LEAD_STATUSES, l.Status) + '</select>';
  }

  function renderLeads() {
    var all = state.data.leads;
    var list = filteredLeads();
    var el = $('leads-results');
    var filtering = !!(state.leadSearch.trim() || state.leadStatus);

    $('leads-count').textContent = !state.loaded ? '' :
      (filtering ? 'Showing ' + list.length + ' of ' + all.length + ' leads' : all.length + (all.length === 1 ? ' lead' : ' leads'));

    if (!state.loaded) { el.innerHTML = ''; return; }

    if (!list.length) {
      el.innerHTML = filtering
        ? emptyState('No leads match', 'Try a different name, number, or status.', '<button data-action="clear-lead-filters" class="btn-ghost">Clear filters</button>')
        : emptyState('No leads yet', 'Add a lead to see it here.', '<button data-action="open-add-lead" class="btn-primary"><i data-lucide="plus" class="h-4 w-4"></i>Add lead</button>');
      icons();
      return;
    }

    el.innerHTML = state.leadLayout === 'kanban' ? leadsKanban(list) : leadsTable(list);
    icons();
  }

  function leadsTable(list) {
    return '<div class="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table class="w-full min-w-[60rem] text-left text-sm">' +
      '<thead><tr class="text-xs text-slate-500">' +
      '<th scope="col" class="px-4 py-3 font-medium">Name</th><th scope="col" class="px-4 py-3 font-medium">Type</th>' +
      '<th scope="col" class="px-4 py-3 font-medium">Status</th><th scope="col" class="px-4 py-3 text-right font-medium">Budget</th>' +
      '<th scope="col" class="px-4 py-3 font-medium">Preferred location</th><th scope="col" class="px-4 py-3 font-medium">Agent</th>' +
      '<th scope="col" class="px-4 py-3 font-medium">Added</th><th scope="col" class="px-4 py-3 text-right font-medium"><span class="sr-only">Actions</span></th></tr></thead><tbody>' +
      list.map(function (l) {
        var contact = [];
        if (l.Phone) contact.push(esc(l.Phone));
        if (l.Email) contact.push(esc(l.Email));
        return '<tr class="border-t border-slate-100 align-top hover:bg-slate-50/70">' +
          '<td class="px-4 py-3"><div class="font-medium">' + esc(l.Full_Name) + '</div><div class="text-xs text-slate-500">' + (contact.join('<br>') || '—') + '</div></td>' +
          '<td class="px-4 py-3">' + esc(l.Lead_Type || '—') + '</td>' +
          '<td class="px-4 py-3">' + leadStatusSelect(l) + '</td>' +
          '<td class="px-4 py-3 text-right">' + esc(peso(l.Budget)) + '</td>' +
          '<td class="px-4 py-3">' + esc(l.Preferred_Location || '—') + '</td>' +
          '<td class="px-4 py-3">' + esc(l.Assigned_Agent || '—') + '</td>' +
          '<td class="whitespace-nowrap px-4 py-3 text-slate-500">' + esc(fmtDate(l.Date_Added)) + '</td>' +
          '<td class="px-4 py-3">' + iconButtons('edit-lead', 'delete-lead', l.Lead_ID, l.Full_Name) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function leadsKanban(list) {
    return '<div class="flex gap-4 overflow-x-auto pb-4">' + LEAD_STATUSES.map(function (s) {
      var items = list.filter(function (l) {
        var st = LEAD_STATUSES.indexOf(l.Status) < 0 ? 'New' : l.Status;
        return st === s;
      });
      var total = items.reduce(function (a, l) { return a + num(l.Budget); }, 0);
      return '<section class="kanban-col w-72 shrink-0 rounded-xl bg-slate-200/60 p-2" data-status="' + esc(s) + '" aria-label="' + esc(s) + '">' +
        '<div class="flex items-center justify-between px-2 pb-2 pt-1">' +
        '<h3 class="flex items-center gap-2 text-sm font-semibold"><span class="h-2.5 w-2.5 rounded-full ' + (LEAD_DOT[s] || 'bg-slate-400') + '"></span>' + esc(s) +
        ' <span class="rounded-full bg-white px-2 text-xs font-medium text-slate-600">' + items.length + '</span></h3>' +
        '<span class="text-xs text-slate-500">' + esc(peso(total)) + '</span></div>' +
        '<div class="flex min-h-[4rem] flex-col gap-2">' +
        (items.length ? items.map(kanbanCard).join('') : '<p class="px-2 py-3 text-center text-xs text-slate-500">Nothing here</p>') +
        '</div></section>';
    }).join('') + '</div>';
  }

  function kanbanCard(l) {
    return '<article class="kanban-card rounded-lg border border-slate-200 bg-white p-3 shadow-sm" draggable="true" data-lead-id="' + esc(l.Lead_ID) + '">' +
      '<div class="flex items-start justify-between gap-2">' +
      '<div class="min-w-0"><p class="truncate text-sm font-semibold">' + esc(l.Full_Name) + '</p>' +
      '<p class="text-xs text-slate-500">' + esc(l.Lead_Type || '—') + ' · ' + esc(peso(l.Budget)) + '</p></div>' +
      iconButtons('edit-lead', 'delete-lead', l.Lead_ID, l.Full_Name) + '</div>' +
      (l.Preferred_Location ? '<p class="mt-2 flex items-center gap-1.5 text-xs text-slate-600"><i data-lucide="map-pin" class="h-3.5 w-3.5 shrink-0"></i>' + esc(l.Preferred_Location) + '</p>' : '') +
      (l.Assigned_Agent ? '<p class="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><i data-lucide="user-round" class="h-3.5 w-3.5 shrink-0"></i>' + esc(l.Assigned_Agent) + '</p>' : '') +
      '<div class="mt-3">' + leadStatusSelect(l) + '</div></article>';
  }

  /* ---------------- Rendering: properties ---------------- */
  function filteredProperties() {
    var q = state.propSearch.trim().toLowerCase();
    return state.data.properties.filter(function (p) {
      if (state.propType && p.Property_Type !== state.propType) return false;
      if (state.propListing && p.Listing_Type !== state.propListing) return false;
      if (state.propStatus && p.Status !== state.propStatus) return false;
      if (!q) return true;
      return String(p.Title || '').toLowerCase().indexOf(q) > -1 ||
             String(p.Address || '').toLowerCase().indexOf(q) > -1;
    });
  }

  function renderProperties() {
    var all = state.data.properties;
    var list = filteredProperties();
    var el = $('props-results');
    var filtering = !!(state.propSearch.trim() || state.propType || state.propListing || state.propStatus);

    $('props-count').textContent = !state.loaded ? '' :
      (filtering ? 'Showing ' + list.length + ' of ' + all.length + ' properties' : all.length + (all.length === 1 ? ' property' : ' properties'));

    if (!state.loaded) { el.innerHTML = ''; return; }

    if (!list.length) {
      el.innerHTML = filtering
        ? emptyState('No properties match', 'Try a different search or loosen the filters.', '<button data-action="clear-prop-filters" class="btn-ghost">Clear filters</button>')
        : emptyState('No properties yet', 'Add a listing to see it here.', '<button data-action="open-add-prop" class="btn-primary"><i data-lucide="plus" class="h-4 w-4"></i>Add property</button>');
      icons();
      return;
    }

    el.innerHTML = '<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">' + list.map(propertyCard).join('') + '</div>';
    icons();
  }

  function spec(icon, text) {
    return '<span class="inline-flex items-center gap-1.5"><i data-lucide="' + icon + '" class="h-4 w-4 text-slate-400"></i>' + esc(text) + '</span>';
  }

  function propertyCard(p) {
    var rent = p.Listing_Type === 'For Rent';
    var noRooms = (p.Property_Type === 'Lot' || p.Property_Type === 'Commercial');
    var specs = [];

    var beds = p.Bedrooms;
    if (beds !== '' && beds != null) {
      if (Number(beds) === 0) {
        if (p.Property_Type === 'Condo') specs.push(spec('bed-double', 'Studio'));
        else if (!noRooms) specs.push(spec('bed-double', '0 beds'));
      } else {
        specs.push(spec('bed-double', beds + (Number(beds) === 1 ? ' bed' : ' beds')));
      }
    }
    var baths = p.Bathrooms;
    if (baths !== '' && baths != null && !(noRooms && Number(baths) === 0)) {
      specs.push(spec('bath', baths + (Number(baths) === 1 ? ' bath' : ' baths')));
    }
    if (p.Floor_Area_Sqm !== '' && p.Floor_Area_Sqm != null) {
      specs.push(spec('ruler', Number(p.Floor_Area_Sqm).toLocaleString('en-PH') + ' sqm'));
    }

    return '<article class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">' +
      '<div class="flex items-center justify-between bg-brand-soft px-4 py-3">' +
      '<span class="inline-flex items-center gap-2 text-sm font-medium text-brand"><i data-lucide="' + (PROP_ICON[p.Property_Type] || 'building') + '" class="h-4 w-4"></i>' + esc(p.Property_Type || 'Property') + '</span>' +
      badge(p.Status || '—', propBadgeCls(p.Status)) + '</div>' +
      '<div class="flex flex-1 flex-col p-4">' +
      '<h3 class="font-semibold leading-snug">' + esc(p.Title) + '</h3>' +
      '<p class="mt-1 flex items-start gap-1.5 text-sm text-slate-600"><i data-lucide="map-pin" class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"></i><span>' + esc(p.Address || 'No address yet') + '</span></p>' +
      '<p class="mt-3 text-xl font-semibold text-brand">' + esc(peso(p.Price)) +
      (rent ? ' <span class="text-sm font-medium text-slate-500">/ month</span>' : '') + '</p>' +
      '<p class="text-xs text-slate-500">' + esc(p.Listing_Type || '') + '</p>' +
      (specs.length ? '<div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">' + specs.join('') + '</div>' : '') +
      '<div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">' +
      '<span class="text-xs text-slate-400">' + esc(p.Property_ID) + '</span>' +
      iconButtons('edit-prop', 'delete-prop', p.Property_ID, p.Title) + '</div></div></article>';
  }

  /* ---------------- Modal: add / edit ---------------- */
  function fieldHtml(f, val) {
    var id = 'f_' + f.key;
    var v = val == null ? '' : val;
    var label = '<label for="' + id + '" class="mb-1 block text-sm font-medium">' + esc(f.label) +
      (f.required ? ' <span class="text-rose-600" aria-hidden="true">*</span>' : '') + '</label>';
    var ctl;
    if (f.type === 'select') {
      ctl = '<select id="' + id + '" name="' + f.key + '" class="input">' + selectOptions(f.options, v === '' ? f.options[0] : v) + '</select>';
    } else if (f.type === 'textarea') {
      ctl = '<textarea id="' + id + '" name="' + f.key + '" rows="3" class="input">' + esc(v) + '</textarea>';
    } else if (f.type === 'money') {
      ctl = '<div class="relative"><span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">₱</span>' +
        '<input id="' + id + '" name="' + f.key + '" type="number" min="0" step="any" inputmode="decimal" class="input pl-7" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '"></div>';
    } else if (f.type === 'number') {
      ctl = '<input id="' + id + '" name="' + f.key + '" type="number" min="' + (f.min == null ? 0 : f.min) + '" step="' + (f.step || 'any') + '" inputmode="decimal" class="input" value="' + esc(v) + '">';
    } else {
      ctl = '<input id="' + id + '" name="' + f.key + '" type="' + f.type + '" class="input" value="' + esc(v) + '"' +
        (f.required ? ' required' : '') + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>';
    }
    return '<div class="' + (f.span === 2 ? 'sm:col-span-2' : '') + '">' + label + ctl + '</div>';
  }

  function openModal(kind, rec) {
    var isLead = kind === 'lead';
    var extra = WORKSPACE[kind];
    var fields = extra ? workspaceFields(kind) : isLead ? LEAD_FIELDS : PROPERTY_FIELDS;
    var noun = extra ? 'record' : isLead ? 'lead' : 'property';
    modal = { kind: kind, id: rec ? rec[extra ? 'Record_ID' : isLead ? 'Lead_ID' : 'Property_ID'] : null };
    lastFocus = document.activeElement;

    $('modal-title').textContent = (rec && modal.id ? 'Edit ' : 'Add ') + noun;
    $('record-submit').textContent = modal.id ? 'Save changes' : 'Add ' + noun;
    $('record-fields').innerHTML = fields.map(function (f) { return fieldHtml(f, rec ? rec[f.key] : ''); }).join('');
    $('modal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    icons();
    var first = $('record-fields').querySelector('input, select, textarea');
    if (first) first.focus();
  }

  function closeModal() {
    if (!modal) return;
    modal = null;
    $('modal').classList.add('hidden');
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus && document.body.contains(lastFocus)) lastFocus.focus();
  }

  function collectForm(fields, form) {
    var o = {};
    fields.forEach(function (f) {
      var el = form.elements[f.key];
      var v = el ? el.value : '';
      if (f.type === 'money' || f.type === 'number') o[f.key] = v === '' ? '' : Number(v);
      else o[f.key] = String(v).trim();
    });
    return o;
  }

  function submitForm(e) {
    e.preventDefault();
    if (!modal) return;
    var isLead = modal.kind === 'lead';
    var extra = WORKSPACE[modal.kind];
    var sheet = extra ? 'Workspace' : isLead ? 'Leads' : 'Properties';
    var fields = extra ? workspaceFields(modal.kind) : isLead ? LEAD_FIELDS : PROPERTY_FIELDS;
    var data = collectForm(fields, $('record-form'));
    if (extra) data.Kind = modal.kind === 'tools' ? 'support' : modal.kind;
    var editing = modal.id;
    var noun = extra ? 'Record' : isLead ? 'Lead' : 'Property';

    if (editing) {
      callServer('updateRecord', [sheet, editing, data], function (d) { closeModal(); applyData(d); }, noun + ' updated');
    } else {
      callServer('addRecord', [sheet, data], function (d) { closeModal(); applyData(d); }, noun + ' added');
    }
  }

  /* ---------------- Delete flow ---------------- */
  function askDelete(sheet, id, label, noun) {
    pendingDelete = { sheet: sheet, id: id, label: label, noun: noun };
    lastFocus = document.activeElement;
    $('confirm-title').textContent = 'Delete ' + noun + '?';
    $('confirm-text').textContent = '“' + label + '” will be removed from your sheet. This can’t be undone.';
    $('confirm-ok').textContent = 'Delete ' + noun;
    $('confirm').classList.remove('hidden');
    $('confirm-cancel').focus();
  }

  function closeConfirm() {
    pendingDelete = null;
    $('confirm').classList.add('hidden');
    if (lastFocus && lastFocus.focus && document.body.contains(lastFocus)) lastFocus.focus();
  }

  function doDelete() {
    if (!pendingDelete) return;
    var p = pendingDelete;
    $('confirm').classList.add('hidden');
    pendingDelete = null;
    callServer('deleteRecord', [p.sheet, p.id], applyData, p.noun.charAt(0).toUpperCase() + p.noun.slice(1) + ' deleted');
  }

  /* ---------------- Inline status change ---------------- */
  function changeLeadStatus(id, status) {
    var lead = findById('leads', 'Lead_ID', id);
    if (!lead || lead.Status === status || !status) { renderLeads(); return; }
    callServer('updateRecord', ['Leads', id, { Status: status }], applyData,
      lead.Full_Name + ' moved to ' + status, function () { renderAll(); });
  }

  /* ---------------- Events ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t || t.tagName === 'SELECT') return;
    var a = t.getAttribute('data-action');
    var id = t.getAttribute('data-id');
    var rec;

    switch (a) {
      case 'nav': showView(t.getAttribute('data-view')); break;
      case 'set-layout': setLayout(t.getAttribute('data-layout')); break;
      case 'retry': state.loadError = null; loadData(); break;
      case 'workspace-add': openModal(state.view); break;
      case 'workspace-edit':
      case 'workspace-delete':
        var item = findById('workspace', 'Record_ID', t.getAttribute('data-id'));
        if (item && a === 'workspace-edit') openModal(state.view, item);
        if (item && a === 'workspace-delete') askDelete('Workspace', item.Record_ID, item.Title, 'record');
        break;
      case 'calendar-day': openModal('calendar', { Date: t.getAttribute('data-date') }); break;
      case 'calendar-prev':
      case 'calendar-next':
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + (a === 'calendar-next' ? 1 : -1), 1);
        renderWorkspace();
        break;
      case 'open-add-lead': openModal('lead'); break;
      case 'open-add-prop': openModal('property'); break;
      case 'edit-lead':
        rec = findById('leads', 'Lead_ID', id);
        if (rec) openModal('lead', rec);
        break;
      case 'edit-prop':
        rec = findById('properties', 'Property_ID', id);
        if (rec) openModal('property', rec);
        break;
      case 'delete-lead':
        rec = findById('leads', 'Lead_ID', id);
        if (rec) askDelete('Leads', id, rec.Full_Name, 'lead');
        break;
      case 'delete-prop':
        rec = findById('properties', 'Property_ID', id);
        if (rec) askDelete('Properties', id, rec.Title, 'property');
        break;
      case 'close-modal': closeModal(); break;
      case 'cancel-delete': closeConfirm(); break;
      case 'confirm-delete': doDelete(); break;
      case 'clear-lead-filters':
        state.leadSearch = ''; state.leadStatus = '';
        $('lead-search').value = ''; $('lead-status-filter').value = '';
        renderLeads();
        break;
      case 'clear-prop-filters':
        state.propSearch = ''; state.propType = ''; state.propListing = ''; state.propStatus = '';
        $('prop-search').value = ''; $('prop-type-filter').value = '';
        $('prop-listing-filter').value = ''; $('prop-status-filter').value = '';
        renderProperties();
        break;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-action') === 'lead-status') {
      changeLeadStatus(t.getAttribute('data-id'), t.value);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (pendingDelete) closeConfirm();
    else if (modal) closeModal();
  });

  // Drag a lead card to another Kanban column to change its status.
  document.addEventListener('dragstart', function (e) {
    var card = e.target.closest ? e.target.closest('.kanban-card') : null;
    if (!card) return;
    dragId = card.getAttribute('data-lead-id');
    card.classList.add('dragging');
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); }
  });
  document.addEventListener('dragend', function (e) {
    dragId = null;
    var cards = document.querySelectorAll('.kanban-card.dragging');
    for (var i = 0; i < cards.length; i++) cards[i].classList.remove('dragging');
    var cols = document.querySelectorAll('.kanban-col.drag-over');
    for (var j = 0; j < cols.length; j++) cols[j].classList.remove('drag-over');
  });
  document.addEventListener('dragover', function (e) {
    var col = e.target.closest ? e.target.closest('.kanban-col') : null;
    if (!col || !dragId) return;
    e.preventDefault();
    col.classList.add('drag-over');
  });
  document.addEventListener('dragleave', function (e) {
    var col = e.target.closest ? e.target.closest('.kanban-col') : null;
    if (col && !col.contains(e.relatedTarget)) col.classList.remove('drag-over');
  });
  document.addEventListener('drop', function (e) {
    var col = e.target.closest ? e.target.closest('.kanban-col') : null;
    if (!col || !dragId) return;
    e.preventDefault();
    col.classList.remove('drag-over');
    var id = dragId;
    dragId = null;
    changeLeadStatus(id, col.getAttribute('data-status'));
  });

  /* ---------------- Init ---------------- */
  function init() {
    $('workspace-search').addEventListener('input', renderWorkspace);
    ['workspace-status', 'report-from', 'report-to'].forEach(function (id) {
      $(id).addEventListener('change', renderWorkspace);
    });
    $('inbox-search').addEventListener('input', renderInbox);
    $('inbox-channel').addEventListener('change', renderInbox);
    $('lead-status-filter').innerHTML = selectOptions(LEAD_STATUSES, '', 'All statuses');
    $('prop-type-filter').innerHTML = selectOptions(PROPERTY_TYPES, '', 'All types');
    $('prop-listing-filter').innerHTML = selectOptions(LISTING_TYPES, '', 'Sale and rent');
    $('prop-status-filter').innerHTML = selectOptions(PROPERTY_STATUSES, '', 'All statuses');

    $('lead-search').addEventListener('input', function (e) { state.leadSearch = e.target.value; renderLeads(); });
    $('lead-status-filter').addEventListener('change', function (e) { state.leadStatus = e.target.value; renderLeads(); });
    $('prop-search').addEventListener('input', function (e) { state.propSearch = e.target.value; renderProperties(); });
    $('prop-type-filter').addEventListener('change', function (e) { state.propType = e.target.value; renderProperties(); });
    $('prop-listing-filter').addEventListener('change', function (e) { state.propListing = e.target.value; renderProperties(); });
    $('prop-status-filter').addEventListener('change', function (e) { state.propStatus = e.target.value; renderProperties(); });
    $('record-form').addEventListener('submit', submitForm);

    showView('dashboard');
    setLayout('table');
    icons();
    if (window.google && google.script && google.script.run) {
      loadData();
    } else {
      $('crm-preview').hidden = true;
      $('crm-preview').style.display = 'none';
      $('agent-entry').classList.replace('hidden', 'grid');
      $('agent-logout').classList.remove('hidden');
      $('agent-logout').addEventListener('click', function () {
        $('crm-preview').hidden = true;
        $('crm-preview').style.display = 'none';
        $('agent-entry').classList.replace('hidden', 'grid');
        window.scrollTo(0, 0);
        $('agent-preview').focus();
      });
      $('agent-preview').addEventListener('click', function () {
        $('agent-entry').classList.replace('grid', 'hidden');
        $('crm-preview').hidden = false;
        $('crm-preview').style.display = '';
        showView('dashboard');
        loadData();
        $('dash-title').setAttribute('tabindex', '-1');
        $('dash-title').focus();
      });
    }
  }

  init();
})();
