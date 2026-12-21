/* ==========================================================================
   Personal Paws Rehoming — Full-Stack Dachshund Adoption Application Logic
   Works seamlessly with Node.js Express API (/api/orders) OR static localStorage
   ========================================================================== */

(function () {
  'use strict';

  const CONFIG = window.LONGTAIL_CONFIG;
  const LOCAL_STORAGE_KEY = 'personal_paws_rehoming_orders_v1';

  // Sample inline receipt SVG for localStorage fallback seed
  const SAMPLE_RECEIPT_SVG =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">' +
        '<rect width="520" height="320" rx="16" fill="#F8FAFC"/>' +
        '<rect x="20" y="20" width="480" height="280" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>' +
        '<rect x="20" y="20" width="480" height="64" rx="12" fill="#6D1ED4"/>' +
        '<text x="42" y="59" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="20" font-weight="700">Zelle Transfer Confirmation</text>' +
        '<text x="42" y="118" fill="#64748B" font-family="system-ui, sans-serif" font-size="12" font-weight="600">AMOUNT SENT</text>' +
        '<text x="42" y="152" fill="#0F172A" font-family="system-ui, sans-serif" font-size="34" font-weight="800">$150.00</text>' +
        '<text x="42" y="192" fill="#475569" font-family="system-ui, sans-serif" font-size="13">Sender: Hannah Morales</text>' +
        '<text x="42" y="216" fill="#475569" font-family="system-ui, sans-serif" font-size="13">Memo: Personal Paws Rehoming - Willow (LTH-2026-1042)</text>' +
        '<text x="42" y="240" fill="#475569" font-family="system-ui, sans-serif" font-size="13">Confirmation ID: ZEL-99481204</text>' +
        '<rect x="348" y="116" width="126" height="30" rx="15" fill="#DCFCE7"/>' +
        '<text x="370" y="136" fill="#166534" font-family="system-ui, sans-serif" font-size="12" font-weight="700">SENT / COMPLETED</text>' +
        '<text x="42" y="278" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11">Sample payment receipt attached for admin verification preview</text>' +
      '</svg>'
    );

  const SEED_ORDERS = [
    {
      trackingId: 'LTH-2026-1042',
      createdAt: '2026-12-20T16:40:00.000Z',
      updatedAt: '2026-12-20T16:40:00.000Z',
      applicationStatus: 'pending',
      paymentStatus: 'pending',
      puppies: [
        {
          id: 'willow',
          name: 'Willow',
          gender: 'Female',
          coat: 'Silver & Tan Long-Haired Dapple',
          fee: 150,
          photo: 'assets/images/puppy-02.jpg'
        }
      ],
      totalFee: 150,
      location: { zip: '70501', city: 'Lafayette', state: 'LA' },
      applicant: {
        fullName: 'Hannah Morales',
        email: 'hannah.morales@example.com',
        phone: '(337) 555-0194',
        streetAddress: '418 Camellia Blvd',
        city: 'Lafayette',
        state: 'LA',
        zip: '70501',
        yearsAtAddress: '4',
        housingType: 'Own Home',
        landlordApproval: 'N/A (Homeowner)',
        householdDetails: '2 adults, fenced backyard, work-from-home schedule',
        currentPets: 'None currently; previously owned a senior Miniature Dachshund for 14 years',
        careFrequency: 'Full-time home presence — 3 scheduled feedings daily, potty breaks every 2 hours, ramp access to furniture',
        vetReadiness: 'Established client at Acadiana Animal Clinic; ready for 12-week DHPP booster',
        carePledgeAccepted: true
      },
      payment: {
        method: 'zelle',
        methodLabel: 'Zelle',
        referenceNote: 'ZEL-99481204',
        receiptName: 'zelle-receipt-LTH-2026-1042.svg',
        receiptType: 'image/svg+xml',
        receiptDataUrl: SAMPLE_RECEIPT_SVG,
        submittedAt: '2026-12-20T16:40:00.000Z'
      },
      adminDecision: {
        applicationNote: '',
        pickupName: '',
        pickupAddress: '',
        pickupPhone: '',
        pickupNotes: '',
        paymentDeclineReason: '',
        decidedAt: ''
      }
    }
  ];

  // Application State
  let knownApplicationIds = null;
  const state = {
    activeView: 'adopt',
    step: 1,
    browseMode: 'swipe',
    deckIndex: 0,
    photoIndices: {},
    history: [],
    cartIds: [],
    location: { zip: '', city: '', state: '', confirmed: false },
    applicantDraft: null,
    selectedPayMethod: 'paypal',
    selectedCrypto: 'BTC',
    uploadedReceipt: null,
    lastTrackingId: '',
    orders: [],
    useApi: false,
    adminFilter: 'all',
    adminSearch: '',
    activeModalOrderId: '',
    activeDeclineMode: 'payment_declined',
    trackedOrderId: ''
  };

  // Utilities
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(num) {
    return '$' + Number(num || 0).toFixed(2);
  }

  function formatDate(iso) {
    if (!iso) return 'Just now';
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast((label || 'Copied') + ' copied to clipboard'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast((label || 'Copied') + ' copied to clipboard');
    }
  }

  // Exact 5-Second Countdown Loading Spinner Overlay
  function runFiveSecondSpinner(title, desc, onComplete) {
    const overlay = $('spinnerOverlay');
    const titleEl = $('spinnerTitle');
    const descEl = $('spinnerDesc');
    const countEl = $('spinnerCountdown');
    const ringEl = $('spinnerRing');
    const circumference = 264;

    titleEl.textContent = title;
    descEl.textContent = desc;
    overlay.classList.remove('hidden');

    const totalMs = 5000;
    const start = performance.now();

    function tick(now) {
      const elapsed = now - start;
      const ratio = Math.min(elapsed / totalMs, 1);
      const remainingSec = Math.max(1, Math.ceil((totalMs - elapsed) / 1000));
      countEl.textContent = remainingSec + 's';
      ringEl.style.strokeDashoffset = String(circumference * ratio);

      if (elapsed < totalMs) {
        requestAnimationFrame(tick);
      } else {
        overlay.classList.add('hidden');
        ringEl.style.strokeDashoffset = '0';
        if (typeof onComplete === 'function') onComplete();
      }
    }

    requestAnimationFrame(tick);
  }

  // Compress receipt images smoothly so uploads work reliably in API & localStorage
  function processReceiptFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected.'));
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.onload = () => {
        if (isPdf || !file.type.startsWith('image/')) {
          return resolve({
            name: file.name,
            type: file.type || 'application/pdf',
            dataUrl: reader.result
          });
        }

        const img = new Image();
        img.onerror = () =>
          resolve({ name: file.name, type: file.type, dataUrl: reader.result });
        img.onload = () => {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            const scale = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          resolve({
            name: file.name,
            type: 'image/jpeg',
            dataUrl: compressed
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // Dual Storage Adapter (REST API when served via Node.js, localStorage fallback)
  // =========================================================================
  function loadLocalOrders() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(SEED_ORDERS));
    return JSON.parse(JSON.stringify(SEED_ORDERS));
  }

  function saveLocalOrders(list) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('LocalStorage quota notice:', e);
    }
  }

  async function detectBackend() {
    if (window.location.protocol === 'file:') {
      state.useApi = false;
      updateStorageBadge();
      return;
    }
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        state.useApi = Boolean(data && data.ok);
      }
    } catch {
      state.useApi = false;
    }
    updateStorageBadge();
  }

  function updateStorageBadge() {
    const badge = $('storageModeBadge');
    if (!badge) return;
    badge.textContent = state.useApi ? 'Live Server API Connected' : 'Local Browser Storage';
  }

  const IS_STAFF = document.body.dataset.staff === '1';
  async function fetchAllOrders() {
    if (state.useApi && IS_STAFF) {
      try {
        const res = await fetch('/api/orders', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          state.orders = Array.isArray(data.orders) ? data.orders : [];
          const currentIds = new Set(state.orders.map(o => String(o.trackingId || '')).filter(Boolean));
          if (knownApplicationIds && state.activeView === 'admin') {
            const arrivals = state.orders.filter(o => currentIds.has(String(o.trackingId || '')) && !knownApplicationIds.has(String(o.trackingId || '')));
            if (arrivals.length) {
              showToast(arrivals.length + (arrivals.length === 1 ? ' new application received.' : ' new applications received.'));
              if ('Notification' in window && Notification.permission === 'granted') {
                new Notification('Personal Paws Rehoming', { body: arrivals.length + ' new adoption application(s) need review.' });
              }
            }
          }
          knownApplicationIds = currentIds;
          updateAdminBadge();
          return state.orders;
        }
      } catch {}
    }
    state.orders = loadLocalOrders();
    updateAdminBadge();
    return state.orders;
  }

  async function fetchOrderById(trackingId) {
    const clean = (trackingId || '').trim().toUpperCase();
    if (!clean) return null;
    if (state.useApi) {
      try {
        const res = await fetch('/api/orders/' + encodeURIComponent(clean), { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          return data.order || null;
        }
        if (res.status === 404) return null;
      } catch {}
    }
    const list = loadLocalOrders();
    return list.find((o) => (o.trackingId || '').toUpperCase() === clean) || null;
  }

  async function saveNewOrder(order) {
    // Over http(s) an application must reach the server; never report a browser-only copy as sent.
    if (location.protocol !== 'file:') {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(order)
        });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Submission failed');
      const data = await res.json();
      return data.order;
    }
    const list = loadLocalOrders();
    list.unshift(order);
    saveLocalOrders(list);
    state.orders = list;
    updateAdminBadge();
    return order;
  }

  async function submitAdminDecision(trackingId, payload) {
    const clean = trackingId.trim().toUpperCase();
    if (state.useApi) {
      try {
        const res = await fetch('/api/orders/' + encodeURIComponent(clean) + '/decision', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          await fetchAllOrders();
          return data.order;
        }
      } catch {}
    }
    const list = loadLocalOrders();
    const idx = list.findIndex((o) => (o.trackingId || '').toUpperCase() === clean);
    if (idx === -1) return null;

    const order = list[idx];
    const now = new Date().toISOString();
    order.adminDecision = order.adminDecision || {};

    if (payload.action === 'approve_application') {
      order.applicationStatus = 'approved';
      order.adminDecision.applicationNote = payload.reason || 'Application reviewed and approved.';
    } else if (payload.action === 'decline_application') {
      order.applicationStatus = 'declined';
      order.adminDecision.applicationNote = payload.reason || '';
    } else if (payload.action === 'payment_received') {
      order.paymentStatus = 'received';
      if (order.applicationStatus === 'pending') order.applicationStatus = 'approved';
      order.adminDecision.pickupName = payload.pickupName;
      order.adminDecision.pickupAddress = payload.pickupAddress;
      order.adminDecision.pickupPhone = payload.pickupPhone;
      order.adminDecision.pickupNotes = payload.pickupNotes || '';
      order.adminDecision.paymentDeclineReason = '';
    } else if (payload.action === 'payment_declined') {
      order.paymentStatus = 'declined';
      order.adminDecision.paymentDeclineReason = payload.reason;
      order.adminDecision.pickupName = '';
      order.adminDecision.pickupAddress = '';
      order.adminDecision.pickupPhone = '';
      order.adminDecision.pickupNotes = '';
    }

    order.adminDecision.decidedAt = now;
    order.updatedAt = now;
    list[idx] = order;
    saveLocalOrders(list);
    state.orders = list;
    updateAdminBadge();
    return order;
  }

  async function resubmitOrderReceipt(trackingId, receiptPayload) {
    const clean = trackingId.trim().toUpperCase();
    if (state.useApi) {
      try {
        const res = await fetch('/api/orders/' + encodeURIComponent(clean) + '/receipt', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(receiptPayload)
        });
        if (res.ok) {
          const data = await res.json();
          await fetchAllOrders();
          return data.order;
        }
      } catch {}
    }
    const list = loadLocalOrders();
    const idx = list.findIndex((o) => (o.trackingId || '').toUpperCase() === clean);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    list[idx].payment = {
      ...(list[idx].payment || {}),
      receiptName: receiptPayload.receiptName,
      receiptType: receiptPayload.receiptType,
      receiptDataUrl: receiptPayload.receiptDataUrl,
      referenceNote: receiptPayload.referenceNote || list[idx].payment?.referenceNote || '',
      submittedAt: now
    };
    list[idx].paymentStatus = 'pending';
    list[idx].updatedAt = now;
    saveLocalOrders(list);
    state.orders = list;
    updateAdminBadge();
    return list[idx];
  }

  function updateAdminBadge() {
    const pendingCount = state.orders.filter(
      (o) => o.paymentStatus === 'pending' || o.applicationStatus === 'pending'
    ).length;
    const badge = $('adminPendingBadge');
    if (badge) {
      badge.textContent = String(pendingCount);
      badge.classList.toggle('hidden', pendingCount === 0);
    }
  }

  // =========================================================================
  // Navigation & Step Switching
  // =========================================================================
  function switchView(viewName) {
    state.activeView = viewName;
    $('viewAdopt').classList.toggle('hidden', viewName !== 'adopt');
    $('viewTrack').classList.toggle('hidden', viewName !== 'track');
    $('viewAdmin')?.classList.toggle('hidden', viewName !== 'admin');

    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.view === viewName);
    });

    if (viewName === 'admin') {
      fetchAllOrders().then(renderAdminPanel);
      loadAdminDogs();
    } else if (viewName === 'track' && state.trackedOrderId) {
      $('trackInput').value = state.trackedOrderId;
      handleTrackLookup(state.trackedOrderId);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setStep(stepNum) {
    state.step = stepNum;
    for (let s = 1; s <= 5; s++) {
      $('step' + s + 'Panel').classList.toggle('hidden', s !== stepNum);
    }
    document.querySelectorAll('#flowStepper .step-node').forEach((node) => {
      const n = Number(node.dataset.step);
      node.classList.toggle('active', n === stepNum);
      node.classList.toggle('completed', n < stepNum);
    });
    if (stepNum === 3) renderSidebarCopy('step3Summary', false);
    if (stepNum === 4) {
      renderSidebarCopy('step4Summary', false);
      renderPaymentMethods();
      renderPaymentDetails();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // =========================================================================
  // Cart Helpers
  // =========================================================================
  function getCartPuppies() {
    return CONFIG.puppies.filter((p) => state.cartIds.includes(p.id));
  }

  function getCartTotal() {
    return getCartPuppies().reduce((sum, p) => sum + p.fee, 0);
  }

  function addToCart(puppyId) {
    if (!state.cartIds.includes(puppyId)) {
      state.cartIds.push(puppyId);
      const pup = CONFIG.puppies.find((p) => p.id === puppyId);
      if (pup) showToast(pup.name + ' added to Adoption Cart (+$' + pup.fee + ')');
    }
    syncCartUI();
  }

  function removeFromCart(puppyId) {
    state.cartIds = state.cartIds.filter((id) => id !== puppyId);
    syncCartUI();
  }

  function buildCartRowsHtml(showRemove) {
    const pups = getCartPuppies();
    if (pups.length === 0) {
      return '<div style="padding: 18px; text-align: center; border: 1.5px dashed var(--border-strong); border-radius: 12px; color: var(--ink-subtle); font-size: 0.86rem;">No puppies selected yet. Swipe right or choose from Grid View to add a puppy.</div>';
    }
    return pups
      .map(
        (p) =>
          '<div class="cart-row">' +
            '<img class="cart-thumb" src="' + escapeHtml(p.photos[0]) + '" alt="' + escapeHtml(p.name) + '" />' +
            '<div class="cart-row-info">' +
              '<div class="cart-row-name">' + escapeHtml(p.name) + ' (' + escapeHtml(p.gender) + ')</div>' +
              '<div class="cart-row-meta">' + escapeHtml(p.coat) + '</div>' +
            '</div>' +
            '<span class="cart-row-fee">$' + p.fee + '</span>' +
            (showRemove
              ? '<button type="button" class="icon-remove-btn" data-remove-pup="' + escapeHtml(p.id) + '" aria-label="Remove ' + escapeHtml(p.name) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;"><path d="M18 6L6 18M6 6l12 12"/></svg></button>'
              : '') +
          '</div>'
      )
      .join('');
  }

  function renderSidebarCopy(targetId, showRemove) {
    const container = $(targetId);
    if (!container) return;
    const total = getCartTotal();
    const locLine = state.location.confirmed
      ? '<div class="total-line"><span>Verified Location</span><strong>' + escapeHtml(state.location.city + ', ' + state.location.state + ' ' + state.location.zip) + '</strong></div>'
      : '';
    container.innerHTML =
      '<div class="summary-header"><div><h3 style="font-size:1.25rem;">Adoption Summary</h3><span class="field-hint">' + getCartPuppies().length + ' puppy selected</span></div></div>' +
      '<div class="summary-list">' + buildCartRowsHtml(showRemove) + '</div>' +
      '<div class="bundle-box"><div class="bundle-title"><span>Starter Bundle</span><span>$0.00</span></div><p class="bundle-desc">' + escapeHtml(CONFIG.starterBundleItems) + '.</p></div>' +
      '<div class="totals-block">' +
        locLine +
        '<div class="total-line"><span>Rehoming Fee</span><strong>' + formatMoney(total) + '</strong></div>' +
        '<div class="total-line grand"><span>Total Due</span><span>' + formatMoney(total) + '</span></div>' +
      '</div>';
  }

  function syncCartUI() {
    const pups = getCartPuppies();
    const total = getCartTotal();
    $('headerCartCount').textContent = String(pups.length);
    $('headerCartTotal').textContent = '$' + total;
    $('sidebarCartSub').textContent =
      pups.length === 0
        ? 'Select at least one puppy to continue'
        : pups.length + (pups.length === 1 ? ' puppy' : ' puppies') + ' reserved in cart';
    $('sidebarCartList').innerHTML = buildCartRowsHtml(true);
    $('drawerCartList').innerHTML = buildCartRowsHtml(true);
    $('sidebarSubtotal').textContent = formatMoney(total);
    $('sidebarGrandTotal').textContent = formatMoney(total);
    $('drawerGrandTotal').textContent = formatMoney(total);

    const hasItems = pups.length > 0;
    $('btnContinueToZip').disabled = !hasItems;
    $('drawerContinueBtn').disabled = !hasItems;

    document.querySelectorAll('[data-remove-pup]').forEach((btn) => {
      btn.addEventListener('click', () => removeFromCart(btn.dataset.removePup));
    });

    if (state.browseMode === 'grid') renderGridView();
  }

  // =========================================================================
  // Step 1 — Swipe Deck, Grid View, 10-Photo Litter Gallery
  // =========================================================================
  // "3 photos · 1 video" badge with a button that opens the profile at the video.
  function mediaPillHtml(pup) {
    const nv = (pup.videos || []).length, np = (pup.photos || []).length;
    if (!nv && np < 2) return '';
    return '<div class="media-pill-row">' + (np > 1 ? '<span class="media-pill">' + np + ' photos</span>' : '') + (nv ? '<button type="button" class="media-pill video" data-open-video="' + escapeHtml(pup.id) + '">&#9654; ' + (nv > 1 ? nv + ' videos' : 'Watch video') + '</button>' : '') + '</div>';
  }
  // Counts and intro text come from the live listings, never from fixed numbers.
  function updateCatalogLabels() {
    const n = CONFIG.puppies.length, f = CONFIG.puppies.filter((p) => /^f/i.test(p.gender)).length, m = CONFIG.puppies.filter((p) => /^m/i.test(p.gender)).length;
    const grid = $('gridCountLabel'); if (grid) grid.textContent = 'View Grid (' + n + ')';
    const intro = $('heroIntroText');
    if (intro) intro.textContent = n === 0
      ? 'New dogs are listed regularly. Please check back soon.'
      : n + ' home-raised ' + (n === 1 ? 'dog' : 'dogs') + (f + m === n ? ' (' + f + (f === 1 ? ' female, ' : ' females, ') + m + (m === 1 ? ' male' : ' males') + ')' : '') + ' seeking responsible forever families. Review each dog\u2019s profile for current details, listed rehoming fee, available photos, videos, and care information.';
  }

  function getRemainingDeck() {
    return CONFIG.puppies.slice(state.deckIndex);
  }

  function renderSwipeDeck() {
    const stack = $('swipeStack');
    const remaining = getRemainingDeck();
    const total = CONFIG.puppies.length;

    if (total === 0) {
      $('deckCounter').textContent = 'No dogs listed right now';
      stack.innerHTML = '<div class="deck-empty"><h3 style="font-size: 1.45rem; margin-bottom: 8px;">No dogs are listed right now</h3><p class="field-hint" style="max-width: 34ch; margin: 0;">New Dachshunds become available for rehoming every week. Please check back soon.</p></div>';
      return;
    }
    if (remaining.length === 0) {
      $('deckCounter').textContent = 'All ' + total + (total === 1 ? ' dog' : ' dogs') + ' viewed';
      stack.innerHTML =
        '<div class="deck-empty">' +
          '<h3 style="font-size: 1.45rem; margin-bottom: 8px;">You have viewed every listed dog</h3>' +
          '<p class="field-hint" style="max-width: 34ch; margin: 0 0 18px;">' +
            (state.cartIds.length > 0
              ? 'You have ' + state.cartIds.length + ' puppy in your Adoption Cart. Continue to ZIP Verification or replay the deck.'
              : 'Replay the deck or switch to Grid View to choose your Dachshund puppy.') +
          '</p>' +
          '<div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">' +
            '<button type="button" class="btn btn-secondary" id="btnReplayDeck">Replay all ' + total + (total === 1 ? ' dog' : ' dogs') + '</button>' +
            (state.cartIds.length > 0
              ? '<button type="button" class="btn btn-primary" id="btnDeckProceed">Continue to ZIP Verification</button>'
              : '') +
          '</div>' +
        '</div>';
      const replay = $('btnReplayDeck');
      if (replay) {
        replay.addEventListener('click', () => {
          state.deckIndex = 0;
          state.history = [];
          renderSwipeDeck();
        });
      }
      const proc = $('btnDeckProceed');
      if (proc) proc.addEventListener('click', proceedStep1ToStep2);
      return;
    }

    $('deckCounter').textContent = 'Dog ' + (state.deckIndex + 1) + ' of ' + total;
    const visible = remaining.slice(0, 3).reverse();
    stack.innerHTML = '';

    visible.forEach((pup, idxFromBack) => {
      const depth = visible.length - 1 - idxFromBack;
      const photoIdx = Math.min(state.photoIndices[pup.id] || 0, pup.photos.length - 1);
      const card = document.createElement('div');
      card.className = 'swipe-card' + (depth === 1 ? ' behind-1' : depth === 2 ? ' behind-2' : '');
      card.dataset.puppyId = pup.id;

      const barsHtml = pup.photos
        .map(
          (_, i) =>
            '<button type="button" class="photo-bar ' + (i === photoIdx ? 'active' : '') + '" data-photo-dot="' + i + '" aria-label="Photo ' + (i + 1) + '"></button>'
        )
        .join('');

      const navBtns =
        pup.photos.length > 1
          ? '<button type="button" class="photo-nav-btn prev" data-photo-step="-1" aria-label="Previous photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>' +
            '<button type="button" class="photo-nav-btn next" data-photo-step="1" aria-label="Next photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>'
          : '';

      card.innerHTML =
        '<div class="swipe-photo-wrap">' +
          '<div class="photo-bars">' + barsHtml + '</div>' +
          navBtns +
          mediaPillHtml(pup) +
          '<span class="swipe-stamp adopt">ADOPT +$' + pup.fee + '</span>' +
          '<span class="swipe-stamp pass">PASS</span>' +
          '<img src="' + escapeHtml(pup.photos[photoIdx]) + '" alt="' + escapeHtml(pup.name) + '" />' +
          '<span class="gender-float-pill">' + escapeHtml(pup.gender) + ' &bull; ' + escapeHtml(pup.weight) + '</span>' +
          '<span class="fee-float-pill">$' + pup.fee + ' Fee</span>' +
        '</div>' +
        '<div class="swipe-card-body">' +
          '<div>' +
            '<div class="puppy-title-row"><span class="puppy-name">' + escapeHtml(pup.name) + '</span><span class="puppy-age">' + escapeHtml(pup.age) + '</span></div>' +
            '<div class="puppy-coat">' + escapeHtml(pup.coat) + '</div>' +
            '<p class="puppy-blurb">' + escapeHtml(pup.blurb) + '</p>' +
          '</div>' +
          '<div class="trait-pills">' +
            pup.traits.slice(0, 3).map((t) => '<span class="trait-pill">' + escapeHtml(t) + '</span>').join('') +
          '</div>' +
        '</div>';

      if (depth === 0) {
        attachDragPhysics(card, pup);
        card.querySelectorAll('[data-photo-step]').forEach((btn) => {
          btn.addEventListener('pointerdown', (e) => e.stopPropagation());
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const delta = Number(btn.dataset.photoStep);
            const cur = state.photoIndices[pup.id] || 0;
            state.photoIndices[pup.id] = (cur + delta + pup.photos.length) % pup.photos.length;
            renderSwipeDeck();
          });
        });
        card.querySelectorAll('[data-open-video]').forEach((b) => {
          b.addEventListener('pointerdown', (e) => e.stopPropagation());
          b.addEventListener('click', (e) => { e.stopPropagation(); openPuppyDetailModal(b.dataset.openVideo, true); });
        });
        card.querySelectorAll('[data-photo-dot]').forEach((dot) => {
          dot.addEventListener('pointerdown', (e) => e.stopPropagation());
          dot.addEventListener('click', (e) => {
            e.stopPropagation();
            state.photoIndices[pup.id] = Number(dot.dataset.photoDot);
            renderSwipeDeck();
          });
        });
      }

      stack.appendChild(card);
    });
  }

  function attachDragPhysics(card, pup) {
    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let dragging = false;

    const adoptStamp = card.querySelector('.swipe-stamp.adopt');
    const passStamp = card.querySelector('.swipe-stamp.pass');

    card.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      currentX = 0;
      card.classList.add('dragging');
      card.setPointerCapture(e.pointerId);
    });

    card.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      currentX = e.clientX - startX;
      const dy = (e.clientY - startY) * 0.25;
      const rot = currentX * 0.055;
      card.style.transform = 'translate(' + currentX + 'px, ' + dy + 'px) rotate(' + rot + 'deg)';
      adoptStamp.style.opacity = String(Math.min(Math.max(currentX / 110, 0), 1));
      passStamp.style.opacity = String(Math.min(Math.max(-currentX / 110, 0), 1));
    });

    function finishDrag() {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('dragging');
      if (currentX > 95) {
        triggerSwipe('right');
      } else if (currentX < -95) {
        triggerSwipe('left');
      } else {
        card.style.transform = '';
        adoptStamp.style.opacity = '0';
        passStamp.style.opacity = '0';
      }
    }

    card.addEventListener('pointerup', finishDrag);
    card.addEventListener('pointercancel', finishDrag);
  }

  function triggerSwipe(direction) {
    const remaining = getRemainingDeck();
    if (remaining.length === 0) return;
    const pup = remaining[0];
    const topCard = $('swipeStack').querySelector('.swipe-card:last-child');

    if (topCard) {
      const adoptStamp = topCard.querySelector('.swipe-stamp.adopt');
      const passStamp = topCard.querySelector('.swipe-stamp.pass');
      if (direction === 'right') {
        adoptStamp.style.opacity = '1';
        topCard.style.transform = 'translate(460px, -20px) rotate(22deg)';
      } else {
        passStamp.style.opacity = '1';
        topCard.style.transform = 'translate(-460px, -20px) rotate(-22deg)';
      }
      topCard.style.opacity = '0';
    }

    state.history.push({ puppyId: pup.id, direction });
    if (direction === 'right') addToCart(pup.id);

    setTimeout(() => {
      state.deckIndex += 1;
      renderSwipeDeck();
    }, 220);
  }

  function rewindDeck() {
    if (state.history.length === 0 || state.deckIndex === 0) {
      showToast('Nothing to rewind');
      return;
    }
    const last = state.history.pop();
    state.deckIndex = Math.max(0, state.deckIndex - 1);
    if (last.direction === 'right') {
      removeFromCart(last.puppyId);
    }
    renderSwipeDeck();
  }

  function renderGridView() {
    const grid = $('gridModeContainer');
    grid.innerHTML = CONFIG.puppies
      .map((pup) => {
        const selected = state.cartIds.includes(pup.id);
        return (
          '<article class="grid-puppy-card ' + (selected ? 'selected' : '') + '">' +
            '<div class="grid-puppy-img">' +
              '<img src="' + escapeHtml(pup.photos[0]) + '" alt="' + escapeHtml(pup.name) + '" loading="lazy" decoding="async" />' +
              mediaPillHtml(pup) +
              '<span class="gender-float-pill">' + escapeHtml(pup.gender) + '</span>' +
              '<span class="fee-float-pill">$' + pup.fee + '</span>' +
            '</div>' +
            '<div class="grid-puppy-body">' +
              '<div>' +
                '<div class="puppy-title-row"><strong style="font-family:var(--font-display);font-size:1.22rem;color:var(--forest);">' + escapeHtml(pup.name) + '</strong><span class="puppy-age">' + escapeHtml(pup.weight) + '</span></div>' +
                '<div class="puppy-coat">' + escapeHtml(pup.coat) + '</div>' +
              '</div>' +
              '<div class="grid-puppy-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-view-profile="' + escapeHtml(pup.id) + '" style="flex:1;">Profile</button>' +
                '<button type="button" class="btn ' + (selected ? 'btn-emerald' : 'btn-primary') + ' btn-sm" data-toggle-cart="' + escapeHtml(pup.id) + '" style="flex:1.2;">' +
                  (selected ? 'Selected' : 'Adopt +$' + pup.fee) +
                '</button>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');

    grid.querySelectorAll('[data-toggle-cart]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleCart;
        if (state.cartIds.includes(id)) removeFromCart(id);
        else addToCart(id);
      });
    });

    grid.querySelectorAll('[data-open-video]').forEach((b) => b.addEventListener('click', () => openPuppyDetailModal(b.dataset.openVideo, true)));
    grid.querySelectorAll('[data-view-profile]').forEach((btn) => {
      btn.addEventListener('click', () => openPuppyDetailModal(btn.dataset.viewProfile));
    });
  }

  function openPuppyDetailModal(puppyId, focusVideo) {
    const pup = CONFIG.puppies.find((p) => p.id === puppyId);
    if (!pup) return;
    const selected = state.cartIds.includes(pup.id);
    $('detailModalTitle').textContent = pup.name + ' — ' + pup.gender + ' (' + pup.age + ')';
    $('puppyDetailContent').innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:16px;">' +
        (pup.photos || []).map((src) => '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(pup.name) + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;border:1px solid var(--border);" />').join('') +
      '</div>' +
      ((pup.videos || []).length ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:0 0 16px;">' + pup.videos.map(src => '<video controls playsinline preload="metadata" src="' + escapeHtml(src) + '" style="width:100%;max-height:320px;border-radius:12px;background:#101810;"></video>').join('') + '</div>' : '') +
      '<p style="margin:0 0 10px;color:var(--ink-muted);"><strong>Coat:</strong> ' + escapeHtml(pup.coat) + ' &bull; <strong>Current Weight:</strong> ' + escapeHtml(pup.weight) + '</p>' +
      '<p style="margin:0 0 10px;">' + escapeHtml(pup.blurb) + '</p>' +
      '<p style="margin:0 0 14px;padding:12px;border-radius:10px;background:var(--emerald-bg);color:#145238;font-size:0.86rem;"><strong>Health &amp; Starter Bundle:</strong> ' + escapeHtml(pup.health) + '</p>' +
      '<div class="trait-pills" style="margin-bottom:18px;">' +
        (pup.traits || []).map((t) => '<span class="trait-pill">' + escapeHtml(t) + '</span>').join('') +
      '</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:10px;">' +
        '<button type="button" class="btn btn-secondary" data-close-modal="puppyDetailModal">Close</button>' +
        '<button type="button" class="btn ' + (selected ? 'btn-outline-danger' : 'btn-emerald') + '" id="modalTogglePupBtn">' +
          (selected ? 'Remove from Cart' : 'Add to Adoption Cart ($' + pup.fee + ')') +
        '</button>' +
      '</div>';

    $('puppyDetailModal').classList.remove('hidden');
    if (focusVideo) { const v = $('puppyDetailContent').querySelector('video'); if (v) setTimeout(() => v.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); }
    $('modalTogglePupBtn').addEventListener('click', () => {
      if (state.cartIds.includes(pup.id)) removeFromCart(pup.id);
      else addToCart(pup.id);
      $('puppyDetailModal').classList.add('hidden');
    });
  }

  function renderLitterGallery() {
    const grid = $('litterGalleryGrid');
    grid.innerHTML = CONFIG.litterGallery
      .map(
        (item, idx) =>
          '<button type="button" class="litter-tile" data-gallery-idx="' + idx + '">' +
            '<img src="' + escapeHtml(item.src) + '" alt="' + escapeHtml(item.caption) + '" loading="lazy" />' +
            '<span class="litter-caption">' + escapeHtml(item.caption) + '</span>' +
          '</button>'
      )
      .join('');

    grid.querySelectorAll('[data-gallery-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = CONFIG.litterGallery[Number(btn.dataset.galleryIdx)];
        $('lightboxImg').src = item.src;
        $('lightboxCaption').textContent = item.caption;
        $('lightboxModal').classList.remove('hidden');
      });
    });
  }

  // Step 1 -> Step 2 (Exact 5-Second Spinner)
  function proceedStep1ToStep2() {
    if (state.cartIds.length === 0) {
      showToast('Select at least one puppy before continuing.');
      return;
    }
    $('cartDrawerBackdrop').classList.add('hidden');
    runFiveSecondSpinner(
      'Holding Your Puppy Selection',
      'Preparing ZIP code and regional pickup eligibility verification...',
      () => setStep(2)
    );
  }

  // =========================================================================
  // Step 2 — ZIP Code Lookup & City/State Prompt
  // =========================================================================
  async function lookupZipCode() {
    const zip = $('zipInput').value.replace(/\D/g, '').slice(0, 5);
    $('zipInput').value = zip;
    if (zip.length !== 5) {
      $('zipStatusMsg').textContent = 'Please enter a valid 5-digit US ZIP code.';
      return;
    }

    $('zipStatusMsg').textContent = 'Looking up City and State for ZIP ' + zip + '...';
    $('zipResultBox').classList.add('hidden');

    let found = null;
    try {
      const res = await fetch('https://api.zippopotam.us/us/' + zip);
      if (res.ok) {
        const data = await res.json();
        if (data.places && data.places.length > 0) {
          found = {
            city: data.places[0]['place name'],
            state: data.places[0]['state abbreviation']
          };
        }
      }
    } catch {}

    if (!found && CONFIG.zipFallback[zip]) {
      found = CONFIG.zipFallback[zip];
    }

    if (found) {
      state.location = { zip, city: found.city, state: found.state, confirmed: false };
      $('zipDetectedPlace').textContent = found.city + ', ' + found.state + ' ' + zip;
      $('zipResultBox').classList.remove('hidden');
      $('manualLocationBox').classList.add('hidden');
      $('zipStatusMsg').textContent = 'Location found. Confirm below to continue.';
    } else {
      $('zipStatusMsg').textContent = 'ZIP ' + zip + ' was not auto-resolved offline. Enter your City & State manually below.';
      $('manualLocationBox').classList.remove('hidden');
    }
  }

  function confirmLocationAndProceed(zip, city, stateAbbr) {
    state.location = {
      zip: zip || '00000',
      city: city.trim(),
      state: stateAbbr.trim().toUpperCase(),
      confirmed: true
    };
    $('headerLocationText').textContent = state.location.city + ', ' + state.location.state;
    $('appCity').value = state.location.city;
    $('appStateZip').value = state.location.state + ' ' + state.location.zip;

    runFiveSecondSpinner(
      'Verifying Location: ' + state.location.city + ', ' + state.location.state,
      'Loading your personal screening application and care agreement...',
      () => setStep(3)
    );
  }

  // =========================================================================
  // Step 3 — Application Screening Form
  // =========================================================================
  function handleApplicationSubmit(e) {
    e.preventDefault();
    const housing = $('appHousing').value;
    const needsLandlord = housing.startsWith('Rent');
    const landlordVal = needsLandlord ? $('appLandlord').value : 'N/A (' + housing + ')';

    const requiredFields = [
      ['appFullName', 'Full Legal Name'],
      ['appPhone', 'Mobile Phone Number'],
      ['appEmail', 'Email Address'],
      ['appYears', 'Years at Current Address'],
      ['appStreet', 'Street Address'],
      ['appCity', 'City'],
      ['appHousing', 'Housing Status'],
      ['appHousehold', 'Household Members & Yard Setup'],
      ['appCurrentPets', 'Current Pets & Dog Experience'],
      ['appCareFreq', 'Daily Care Routine'],
      ['appVetPlan', 'Veterinary Care Plan']
    ];

    const ship = $('appDelivery').value === 'shipping';
    requiredFields.push(['appDelivery', 'Pickup or Shipping'], ['appDate', 'Preferred Date'], ['appWindow', 'Time Window']);
    const bad = !/^\S+@\S+\.\S{2,}$/.test($('appEmail').value.trim()) ? ['appEmail', 'a valid email address'] : $('appPhone').value.replace(/\D/g, '').length < 10 ? ['appPhone', 'a 10-digit phone number'] : !$('appYears').checkValidity() ? ['appYears', 'a valid number of years'] : $('appDate').value && !$('appDate').checkValidity() ? ['appDate', 'a date from tomorrow up to 90 days ahead'] : null;
    for (const [id, label] of requiredFields) {
      if (!$(id).value.trim()) {
        $(id).focus();
        showToast('Please complete: ' + label);
        return;
      }
    }

    if (bad) { $(bad[0]).focus(); showToast('Please enter ' + bad[1] + '.'); return; }
    if (needsLandlord && !landlordVal) {
      $('appLandlord').focus();
      showToast('Please confirm Landlord Pet Approval.');
      return;
    }

    if (!$('appCarePledge').checked) {
      $('appCarePledge').focus();
      showToast('Please agree to the rehoming fee and Dachshund care commitment.');
      return;
    }

    state.applicantDraft = {
      fullName: $('appFullName').value.trim(),
      phone: $('appPhone').value.trim(),
      email: $('appEmail').value.trim(),
      yearsAtAddress: $('appYears').value.trim(),
      streetAddress: $('appStreet').value.trim(),
      city: $('appCity').value.trim(),
      state: state.location.state,
      zip: state.location.zip,
      housingType: housing,
      landlordApproval: landlordVal,
      householdDetails: $('appHousehold').value.trim(),
      currentPets: $('appCurrentPets').value.trim(),
      careFrequency: $('appCareFreq').value.trim(),
      vetReadiness: $('appVetPlan').value.trim(),
      carePledgeAccepted: true,
      delivery: ship ? 'Shipping' : 'Pickup',
      preferredDate: $('appDate').value,
      timeWindow: $('appWindow').value
    };

    runFiveSecondSpinner('Checking Your Application', 'Preparing your payment step...', () => setStep(4));
  }

  // =========================================================================
  // Step 4 — Full-Color Payment Method Selection & Receipt Upload
  // =========================================================================
  function renderPaymentMethods() {
    const list = $('paymentMethodList');
    const methods = Object.values(CONFIG.paymentAccounts);

    list.innerHTML = methods
      .map((m) => {
        const active = m.available && state.selectedPayMethod === m.id;
        return (
          '<button type="button" class="pay-method-btn ' + escapeHtml(m.id) + (active ? ' active' : '') + '" data-pay-method="' + escapeHtml(m.id) + '"' + (m.available ? '' : ' disabled') + '>' +
            '<span class="pay-left">' +
              '<span class="pay-logo-badge">' +
                '<img src="' + escapeHtml(m.logoUrl) + '" alt="' + escapeHtml(m.name) + ' Logo" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline\';" />' +
                '<span style="display:none;font-family:var(--font-mono);font-weight:800;color:var(--forest);font-size:0.86rem;">' + escapeHtml(m.fallbackMark) + '</span>' +
              '</span>' +
              '<span>' +
                '<div class="pay-name">' + escapeHtml(m.name) + '</div>' +
                '<div class="pay-sub">' + escapeHtml(m.available ? m.subtitle : 'Currently unavailable') + '</div>' +
              '</span>' +
            '</span>' +
            '<span class="pay-select-pill">' + (!m.available ? 'Unavailable' : active ? 'Selected' : 'Select') + '</span>' +
          '</button>'
        );
      })
      .join('');

    list.querySelectorAll('[data-pay-method]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPayMethod = btn.dataset.payMethod;
        renderPaymentMethods();
        renderPaymentDetails();
      });
    });
  }

  function renderPaymentDetails() {
    const panel = $('paymentDetailsPanel');
    const total = getCartTotal();
    const acc = CONFIG.paymentAccounts[state.selectedPayMethod];
    if (!acc.available) { panel.innerHTML = '<p class="field-hint">No payment method is available right now. Please check back later.</p>'; return; }

    if (acc.id === 'crypto') {
      const net = acc.networks[state.selectedCrypto];
      const est = (total / net.rateUsd).toFixed(state.selectedCrypto === 'USDT' || state.selectedCrypto === 'USDC' ? 2 : 6);
      panel.innerHTML =
        '<strong style="color:var(--forest);font-size:1rem;">' + escapeHtml(acc.name) + ' Instructions</strong>' +
        '<p class="field-hint" style="margin:6px 0 0;">' + escapeHtml(acc.instructions) + '</p>' +
        '<div class="crypto-tabs">' +
          Object.keys(acc.networks).filter((k) => acc.networks[k].address)
            .map((sym) => '<button type="button" class="crypto-chip ' + (sym === state.selectedCrypto ? 'active' : '') + '" data-crypto-sym="' + sym + '">' + sym + '</button>')
            .join('') +
        '</div>' +
        '<div class="copy-field-row">' +
          '<div><div class="field-hint">Estimated Amount (' + escapeHtml(net.label) + ')</div><div class="copy-value">' + est + ' ' + state.selectedCrypto + ' (' + formatMoney(total) + ')</div></div>' +
        '</div>' +
        '<div class="copy-field-row">' +
          '<div><div class="field-hint">Wallet Address</div><div class="copy-value">' + escapeHtml(net.address) + '</div></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-copy-val="' + escapeHtml(net.address) + '" data-copy-lbl="Wallet address">Copy</button>' +
        '</div>';

      panel.querySelectorAll('[data-crypto-sym]').forEach((chip) => {
        chip.addEventListener('click', () => {
          state.selectedCrypto = chip.dataset.cryptoSym;
          renderPaymentDetails();
        });
      });
    } else if (acc.id === 'ach') {
      panel.innerHTML =
        '<strong style="color:var(--forest);font-size:1rem;">ACH Bank Transfer Instructions</strong>' +
        '<p class="field-hint" style="margin:6px 0 0;">' + escapeHtml(acc.instructions) + '</p>' +
        '<div class="copy-field-row"><div><div class="field-hint">Bank &amp; Account Name</div><div class="copy-value">' + escapeHtml(acc.bankName + ' — ' + acc.accountName) + '</div></div></div>' +
        '<div class="copy-field-row"><div><div class="field-hint">ABA Routing Number</div><div class="copy-value">' + escapeHtml(acc.routingNumber) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-copy-val="' + escapeHtml(acc.routingNumber) + '" data-copy-lbl="Routing number">Copy</button></div>' +
        '<div class="copy-field-row"><div><div class="field-hint">Account Number</div><div class="copy-value">' + escapeHtml(acc.accountNumber) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-copy-val="' + escapeHtml(acc.accountNumber) + '" data-copy-lbl="Account number">Copy</button></div>';
    } else {
      panel.innerHTML =
        '<strong style="color:var(--forest);font-size:1rem;">' + escapeHtml(acc.name) + ' Instructions</strong>' +
        '<p class="field-hint" style="margin:6px 0 0;">' + escapeHtml(acc.instructions) + '</p>' +
        '<div class="copy-field-row"><div><div class="field-hint">Amount to Send</div><div class="copy-value">' + formatMoney(total) + '</div></div></div>' +
        '<div class="copy-field-row"><div><div class="field-hint">' + escapeHtml(acc.displayLabel) + '</div><div class="copy-value">' + escapeHtml(acc.handle) + '</div></div><button type="button" class="btn btn-secondary btn-sm" data-copy-val="' + escapeHtml(acc.handle) + '" data-copy-lbl="' + escapeHtml(acc.name) + ' handle">Copy</button></div>';
    }

    panel.querySelectorAll('[data-copy-val]').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.dataset.copyVal, btn.dataset.copyLbl));
    });
  }

  function renderReceiptPreview() {
    const wrap = $('receiptPreviewWrap');
    if (!state.uploadedReceipt) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      return;
    }
    const r = state.uploadedReceipt;
    const isImg = r.type && r.type.startsWith('image/');
    wrap.classList.remove('hidden');
    wrap.innerHTML =
      '<div class="upload-preview">' +
        '<div style="display:flex;align-items:center;gap:12px;min-width:0;">' +
          (isImg
            ? '<img src="' + r.dataUrl + '" alt="Uploaded receipt preview" />'
            : '<div style="width:60px;height:60px;border-radius:10px;background:var(--forest);color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-weight:700;">PDF</div>') +
          '<div style="min-width:0;"><div style="font-weight:700;color:var(--forest);word-break:break-word;">' + escapeHtml(r.name) + '</div><div class="field-hint">Receipt attached and ready for submission</div></div>' +
        '</div>' +
        '<button type="button" class="btn btn-outline-danger btn-sm" id="btnRemoveReceipt">Remove</button>' +
      '</div>';

    $('btnRemoveReceipt').addEventListener('click', () => {
      state.uploadedReceipt = null;
      $('receiptFileInput').value = '';
      renderReceiptPreview();
    });
  }

  async function handleReceiptSelected(file) {
    if (!file) return;
    try {
      state.uploadedReceipt = await processReceiptFile(file);
      renderReceiptPreview();
      showToast('Payment receipt attached.');
    } catch (err) {
      showToast(err.message || 'Could not process receipt file.');
    }
  }

  function generateTrackingId() {
    const rand = Math.floor(1000 + Math.random() * 9000);
    return 'LTH-2026-' + rand;
  }

  async function handleFinalOrderSubmit() {
    if (!state.applicantDraft) {
      showToast('Please complete the adoption application first.');
      setStep(3);
      return;
    }
    if (!state.uploadedReceipt) {
      showToast('Please upload your payment receipt before submitting.');
      return;
    }

    const acc = CONFIG.paymentAccounts[state.selectedPayMethod];
    if (!acc.available) { showToast('That payment method is unavailable.'); return; }
    const trackingId = generateTrackingId();
    const now = new Date().toISOString();

    const newOrder = {
      trackingId,
      createdAt: now,
      updatedAt: now,
      applicationStatus: 'pending',
      paymentStatus: 'pending',
      puppies: getCartPuppies().map((p) => ({
        id: p.id,
        name: p.name,
        gender: p.gender,
        coat: p.coat,
        fee: p.fee,
        photo: p.photos[0]
      })),
      totalFee: getCartTotal(),
      location: { ...state.location },
      applicant: { ...state.applicantDraft },
      payment: {
        method: acc.id,
        methodLabel: acc.id === 'crypto' ? 'Crypto (' + state.selectedCrypto + ')' : acc.name,
        referenceNote: $('paymentRefInput').value.trim(),
        receiptName: state.uploadedReceipt.name,
        receiptType: state.uploadedReceipt.type,
        receiptDataUrl: state.uploadedReceipt.dataUrl,
        submittedAt: now
      },
      adminDecision: {
        applicationNote: '',
        pickupName: '',
        pickupAddress: '',
        pickupPhone: '',
        pickupNotes: '',
        paymentDeclineReason: '',
        decidedAt: ''
      }
    };

    const btn = $('btnSubmitOrder');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await saveNewOrder(newOrder);
    } catch (err) {
      showToast('Not sent: ' + err.message + '. Please press submit again.');
      return;
    } finally {
      btn.disabled = false;
    }

    await new Promise((done) => runFiveSecondSpinner('Submitting Your Application', 'Your application was received. Preparing your confirmation...', done));
    const a = newOrder.applicant;
    $('confirmSchedule').textContent = a.delivery + ' requested for ' + a.preferredDate + ', ' + a.timeWindow + '. Our team will confirm the final time.';
    state.uploadedReceipt = null; renderReceiptPreview(); $('receiptFileInput').value = '';
    state.lastTrackingId = trackingId;
    state.trackedOrderId = trackingId;
    $('confirmTrackingCode').textContent = trackingId;
    setStep(5);
    showToast('Order ' + trackingId + ' submitted for admin verification.');
  }

  // =========================================================================
  // View 2 — Live Order & Payment Tracking Portal
  // =========================================================================
  function statusBadgeHtml(status, prefix) {
    const labelMap = {
      pending: 'Pending Review',
      approved: 'Approved',
      received: 'Payment Received',
      declined: 'Declined'
    };
    const cls = 'status-badge status-' + (status || 'pending');
    return '<span class="' + cls + '">' + (prefix ? escapeHtml(prefix) + ': ' : '') + escapeHtml(labelMap[status] || status) + '</span>';
  }

  async function handleTrackLookup(inputId) {
    const code = (inputId !== undefined ? inputId : $('trackInput').value).trim().toUpperCase();
    const container = $('trackerResultContainer');
    if (!code) {
      showToast('Enter an order tracking number.');
      return;
    }
    state.trackedOrderId = code;
    $('trackInput').value = code;

    const order = await fetchOrderById(code);
    if (!order) {
      container.innerHTML =
        '<div class="tracker-result-card" style="text-align:center;">' +
          '<h3 style="font-size:1.35rem;margin-bottom:6px;">Tracking Number Not Found</h3>' +
          '<p class="field-hint">No adoption order matched <strong>' + escapeHtml(code) + '</strong>. Double-check the ID or test sample order <strong>LTH-2026-1042</strong>.</p>' +
        '</div>';
      return;
    }

    const appS = order.applicationStatus || 'pending';
    const payS = order.paymentStatus || 'pending';
    const dec = order.adminDecision || {};

    const s1 = 'done';
    const s2 = appS === 'approved' ? 'done' : appS === 'declined' ? 'declined' : 'current';
    const s3 = payS === 'received' ? 'done' : payS === 'declined' ? 'declined' : appS === 'approved' ? 'current' : '';
    const s4 = payS === 'received' ? 'done' : '';

    let dynamicOutcomeHtml = '';

    // Payment Confirmed -> Display Admin's Pickup Contact Name, Address, Phone Number
    if (payS === 'received') {
      dynamicOutcomeHtml +=
        '<div class="pickup-confirmed-card">' +
          '<div class="eyebrow" style="color:var(--emerald);margin-bottom:4px;"><span class="eyebrow-dot" style="background:var(--emerald);"></span><span>Payment Verified &amp; Pickup Ready</span></div>' +
          '<h3 style="font-size:1.45rem;">Your Puppy Pickup Location Details</h3>' +
          '<p class="field-hint" style="color:#16543A;margin:4px 0 0;">Payment has been confirmed by our admin team. Please use the verified contact details below for pickup coordination.</p>' +
          '<div class="pickup-grid">' +
            '<div class="pickup-field"><div class="pickup-field-label">Pickup Contact Name</div><div class="pickup-field-value">' + escapeHtml(dec.pickupName || 'Provided by Admin') + '</div></div>' +
            '<div class="pickup-field"><div class="pickup-field-label">Pickup Location Address</div><div class="pickup-field-value">' + escapeHtml(dec.pickupAddress || 'Provided by Admin') + '</div></div>' +
            '<div class="pickup-field"><div class="pickup-field-label">Pickup Phone Number</div><div class="pickup-field-value">' + escapeHtml(dec.pickupPhone || 'Provided by Admin') + '</div></div>' +
          '</div>' +
          (dec.pickupNotes
            ? '<div style="margin-top:14px;padding:12px 14px;background:#fff;border-radius:10px;border:1px solid #C6E8D7;font-size:0.88rem;"><strong>Pickup Instructions:</strong> ' + escapeHtml(dec.pickupNotes) + '</div>'
            : '') +
        '</div>';
    }

    // Payment Declined -> Display Admin's Reason Context + Inline Corrected Receipt Re-Upload
    if (payS === 'declined') {
      dynamicOutcomeHtml +=
        '<div class="decline-alert-card">' +
          '<div class="eyebrow" style="color:var(--crimson);margin-bottom:4px;"><span class="eyebrow-dot" style="background:var(--crimson);"></span><span>Payment Verification Declined</span></div>' +
          '<h3 style="font-size:1.4rem;color:var(--crimson);">Action Needed: Review Admin Message &amp; Re-upload Receipt</h3>' +
          '<div class="decline-reason-box"><strong>Admin Reason:</strong> ' + escapeHtml(dec.paymentDeclineReason || 'Payment receipt could not be verified.') + '</div>' +
          '<div style="margin-top:16px;padding:16px;background:#fff;border-radius:12px;border:1px solid #F2B8BC;">' +
            '<strong style="color:var(--forest);display:block;margin-bottom:8px;">Upload Corrected Payment Receipt</strong>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
              '<input type="file" id="reuploadFileInput" accept="image/*,.pdf" style="font-size:0.86rem;" />' +
              '<input type="text" id="reuploadRefInput" placeholder="Updated reference # (optional)" style="padding:9px 12px;border-radius:10px;border:1px solid var(--border-strong);font-size:0.86rem;flex:1;min-width:180px;" />' +
              '<button type="button" class="btn btn-primary btn-sm" id="btnSubmitReupload">Submit Corrected Receipt</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    // Application Declined -> Display Admin Reason
    if (appS === 'declined') {
      dynamicOutcomeHtml +=
        '<div class="decline-alert-card">' +
          '<div class="eyebrow" style="color:var(--crimson);margin-bottom:4px;"><span class="eyebrow-dot" style="background:var(--crimson);"></span><span>Application Declined</span></div>' +
          '<h3 style="font-size:1.35rem;color:var(--crimson);">Application Update from Admin</h3>' +
          '<div class="decline-reason-box"><strong>Reason:</strong> ' + escapeHtml(dec.applicationNote || 'Application was not approved at this time.') + '</div>' +
        '</div>';
    }

    // Still Pending Notice
    if (payS === 'pending' && appS !== 'declined') {
      dynamicOutcomeHtml +=
        '<div style="margin-top:20px;padding:18px;border-radius:14px;background:var(--amber-bg);border:1.5px solid #F3D39B;color:#6E3E04;font-size:0.9rem;">' +
          '<strong>Verification In Progress:</strong> Your payment receipt (' + escapeHtml(order.payment?.methodLabel || 'Submitted') + ') is queued for review. Once confirmed, you will receive a phone call and your pickup contact name, address, and phone number will appear right here.' +
        '</div>';
    }

    container.innerHTML =
      '<div class="tracker-result-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;padding-bottom:16px;border-bottom:1px solid var(--border);">' +
          '<div>' +
            '<div style="font-family:var(--font-mono);font-size:1.2rem;font-weight:800;color:var(--forest);">' + escapeHtml(order.trackingId) + '</div>' +
            '<div class="field-hint">Applicant: ' + escapeHtml(order.applicant?.fullName) + ' &bull; Submitted ' + escapeHtml(formatDate(order.createdAt)) + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            statusBadgeHtml(appS, 'Application') +
            statusBadgeHtml(payS, 'Payment') +
          '</div>' +
        '</div>' +

        '<div class="tracker-stages">' +
          '<div class="stage-pill ' + s1 + '"><div class="stage-step-label">Stage 1</div><div class="stage-title">Application Sent</div></div>' +
          '<div class="stage-pill ' + s2 + '"><div class="stage-step-label">Stage 2</div><div class="stage-title">' + (appS === 'approved' ? 'App Approved' : appS === 'declined' ? 'App Declined' : 'App Under Review') + '</div></div>' +
          '<div class="stage-pill ' + s3 + '"><div class="stage-step-label">Stage 3</div><div class="stage-title">' + (payS === 'received' ? 'Payment Verified' : payS === 'declined' ? 'Payment Declined' : 'Checking Receipt') + '</div></div>' +
          '<div class="stage-pill ' + s4 + '"><div class="stage-step-label">Stage 4</div><div class="stage-title">' + (payS === 'received' ? 'Pickup Address Live' : 'Pickup Pending') + '</div></div>' +
        '</div>' +

        dynamicOutcomeHtml +

        '<div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--border);display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">' +
          '<div class="detail-block">' +
            '<h4>Reserved Puppies</h4>' +
            (order.puppies || [])
              .map((p) => '<div class="detail-kv"><strong>' + escapeHtml(p.name) + '</strong> (' + escapeHtml(p.gender) + ') — $' + p.fee + '</div>')
              .join('') +
            '<div class="detail-kv" style="margin-top:8px;"><strong>Total Fee:</strong> ' + formatMoney(order.totalFee) + '</div>' +
          '</div>' +
          '<div class="detail-block">' +
            '<h4>Payment Details</h4>' +
            '<div class="detail-kv"><strong>Method:</strong> ' + escapeHtml(order.payment?.methodLabel || 'N/A') + '</div>' +
            '<div class="detail-kv"><strong>Reference:</strong> ' + escapeHtml(order.payment?.referenceNote || 'Not entered') + '</div>' +
            '<div class="detail-kv"><strong>Receipt File:</strong> ' + escapeHtml(order.payment?.receiptName || 'Attached') + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const chatPanel=$('orderChatPanel'); if(chatPanel){chatPanel.classList.remove('hidden');chatPanel.dataset.trackingId=order.trackingId;chatPanel.dataset.email='';$('orderChatMessages').innerHTML='<p class=\"field-hint\">Enter the email address used on the application to load your conversation.</p>'; }
    const reBtn = $('btnSubmitReupload');
    if (reBtn) {
      reBtn.addEventListener('click', async () => {
        const fInput = $('reuploadFileInput');
        if (!fInput.files || !fInput.files[0]) {
          showToast('Choose your corrected receipt file first.');
          return;
        }
        try {
          const processed = await processReceiptFile(fInput.files[0]);
          await resubmitOrderReceipt(order.trackingId, {
            receiptName: processed.name,
            receiptType: processed.type,
            receiptDataUrl: processed.dataUrl,
            referenceNote: $('reuploadRefInput').value.trim()
          });
          showToast('Corrected receipt uploaded! Status returned to Pending Review.');
          handleTrackLookup(order.trackingId);
        } catch (err) {
          showToast(err.message || 'Upload failed.');
        }
      });
    }
  }

  // =========================================================================
  // View 3 — Full Admin Panel
  // =========================================================================
  function renderAdminPanel() {
    const all = state.orders || [];
    const kpiPendingApp = all.filter((o) => o.applicationStatus === 'pending').length;
    const kpiPendingPay = all.filter((o) => o.paymentStatus === 'pending').length;
    const kpiConfirmed = all.filter((o) => o.paymentStatus === 'received').length;
    const kpiDeclined = all.filter((o) => o.paymentStatus === 'declined' || o.applicationStatus === 'declined').length;

    $('adminKpiGrid').innerHTML =
      '<div class="kpi-card"><div class="kpi-label">Total Applications</div><div class="kpi-value">' + all.length + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">Pending App Review</div><div class="kpi-value">' + kpiPendingApp + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">Pending Payment</div><div class="kpi-value">' + kpiPendingPay + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">Payment Received</div><div class="kpi-value" style="color:var(--emerald);">' + kpiConfirmed + '</div></div>' +
      '<div class="kpi-card"><div class="kpi-label">Declined</div><div class="kpi-value" style="color:var(--crimson);">' + kpiDeclined + '</div></div>';

    const q = state.adminSearch.trim().toLowerCase();
    const filtered = all.filter((o) => {
      if (state.adminFilter === 'pending_payment' && o.paymentStatus !== 'pending') return false;
      if (state.adminFilter === 'payment_received' && o.paymentStatus !== 'received') return false;
      if (state.adminFilter === 'declined' && o.paymentStatus !== 'declined' && o.applicationStatus !== 'declined') return false;

      if (!q) return true;
      const haystack = [
        o.trackingId,
        o.applicant?.fullName,
        o.applicant?.phone,
        o.applicant?.email,
        o.applicant?.city,
        o.applicant?.state,
        (o.puppies || []).map((p) => p.name).join(' ')
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const listEl = $('adminOrderList');
    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="admin-order-card" style="text-align:center;color:var(--ink-subtle);">No matching applications found for this filter.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((o) => {
        const a = o.applicant || {};
        const p = o.payment || {};
        const d = o.adminDecision || {};
        const isImg = p.receiptDataUrl && (p.receiptType?.startsWith('image/') || p.receiptDataUrl.startsWith('data:image/'));

        let decisionSummary = '';
        if (o.paymentStatus === 'received') {
          decisionSummary =
            '<div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--emerald-bg);border:1px solid #A8DFC4;font-size:0.84rem;color:#145238;">' +
              '<strong>Live Pickup Details Shown to Adopter:</strong> ' +
              escapeHtml(d.pickupName) + ' &bull; ' + escapeHtml(d.pickupAddress) + ' &bull; ' + escapeHtml(d.pickupPhone) +
              (d.pickupNotes ? ' &bull; Note: ' + escapeHtml(d.pickupNotes) : '') +
            '</div>';
        } else if (o.paymentStatus === 'declined') {
          decisionSummary =
            '<div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--crimson-bg);border:1px solid #F2B8BC;font-size:0.84rem;color:#7A161D;">' +
              '<strong>Payment Decline Message Shown to Adopter:</strong> ' + escapeHtml(d.paymentDeclineReason) +
            '</div>';
        } else if (o.applicationStatus === 'declined') {
          decisionSummary =
            '<div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--crimson-bg);border:1px solid #F2B8BC;font-size:0.84rem;color:#7A161D;">' +
              '<strong>Application Decline Reason:</strong> ' + escapeHtml(d.applicationNote) +
            '</div>';
        }

        return (
          '<article class="admin-order-card">' +
            '<div class="admin-order-top">' +
              '<div>' +
                '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                  '<span style="font-family:var(--font-mono);font-size:1.08rem;font-weight:800;color:var(--forest);">' + escapeHtml(o.trackingId) + '</span>' +
                  '<strong style="font-size:1.05rem;">' + escapeHtml(a.fullName || 'Unnamed Applicant') + '</strong>' +
                  '<span class="field-hint">&bull; ' + escapeHtml(formatDate(o.createdAt)) + '</span>' +
                '</div>' +
                '<div class="field-hint" style="margin-top:4px;">' +
                  'Selected: ' + (o.puppies || []).map((pup) => escapeHtml(pup.name + ' (' + pup.gender + ')')).join(', ') +
                  ' &bull; Total: <strong>' + formatMoney(o.totalFee) + '</strong> via <strong>' + escapeHtml(p.methodLabel || 'N/A') + '</strong>' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                statusBadgeHtml(o.applicationStatus, 'App') +
                statusBadgeHtml(o.paymentStatus, 'Pay') +
              '</div>' +
            '</div>' +

            '<div class="admin-detail-grid">' +
              '<div class="detail-block">' +
                '<h4>Personal &amp; Address</h4>' +
                '<div class="detail-kv"><strong>Phone:</strong> ' + escapeHtml(a.phone) + '</div>' +
                '<div class="detail-kv"><strong>Email:</strong> ' + escapeHtml(a.email) + '</div>' +
                '<div class="detail-kv"><strong>Address:</strong> ' + escapeHtml(a.streetAddress) + ', ' + escapeHtml(a.city) + ', ' + escapeHtml(a.state) + ' ' + escapeHtml(a.zip) + '</div>' +
                '<div class="detail-kv"><strong>Years at Address:</strong> ' + escapeHtml(a.yearsAtAddress) + ' yrs</div>' +
              '</div>' +
              '<div class="detail-block">' +
                '<h4>Home &amp; Experience</h4>' +
                '<div class="detail-kv"><strong>Housing:</strong> ' + escapeHtml(a.housingType) + '</div>' +
                '<div class="detail-kv"><strong>Landlord Approval:</strong> ' + escapeHtml(a.landlordApproval) + '</div>' +
                '<div class="detail-kv"><strong>Household / Yard:</strong> ' + escapeHtml(a.householdDetails) + '</div>' +
                '<div class="detail-kv"><strong>Current Pets:</strong> ' + escapeHtml(a.currentPets) + '</div>' +
              '</div>' +
              '<div class="detail-block">' +
                '<h4>Daily Care &amp; Veterinary Plan</h4>' +
                '<div class="detail-kv"><strong>Care Schedule:</strong> ' + escapeHtml(a.careFrequency) + '</div>' +
                '<div class="detail-kv"><strong>Vet Plan:</strong> ' + escapeHtml(a.vetReadiness) + '</div>' +
                '<div class="detail-kv"><strong>Care &amp; Fee Pledge:</strong> ' + (a.carePledgeAccepted ? 'Signed &amp; Accepted' : 'Not signed') + '</div>' +
              '</div>' +
            '</div>' +

            '<div class="admin-receipt-bar">' +
              '<div class="admin-receipt-left">' +
                (isImg
                  ? '<img class="admin-receipt-thumb" src="' + p.receiptDataUrl + '" alt="Payment receipt" data-view-receipt="' + escapeHtml(o.trackingId) + '" />'
                  : '<div class="admin-receipt-thumb" style="display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-weight:700;color:var(--forest);" data-view-receipt="' + escapeHtml(o.trackingId) + '">FILE</div>') +
                '<div>' +
                  '<div style="font-weight:800;color:var(--forest);font-size:0.9rem;">Uploaded Payment Receipt (' + escapeHtml(p.methodLabel || 'Payment') + ')</div>' +
                  '<div class="field-hint">File: ' + escapeHtml(p.receiptName || 'Receipt') + (p.referenceNote ? ' &bull; Ref: ' + escapeHtml(p.referenceNote) : '') + '</div>' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-view-receipt="' + escapeHtml(o.trackingId) + '">View Full Receipt</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-preview-tracker="' + escapeHtml(o.trackingId) + '">Open in Tracker</button>' +
              '</div>' +
            '</div>' +

            decisionSummary +

            '<div class="admin-action-bar">' +
              '<p class="field-hint">' + escapeHtml([o.applicant?.delivery, o.applicant?.preferredDate, o.applicant?.timeWindow, 'Mail to: ' + [o.applicant?.streetAddress, o.applicant?.city, o.applicant?.state, o.applicant?.zip].join(', ')].filter(Boolean).join(' · ')) + '</p><button type="button" class="btn btn-outline-danger btn-sm" data-refund="' + escapeHtml(o.trackingId) + '">Refund by check</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-admin-chat="' + escapeHtml(o.trackingId) + '">Open applicant chat</button>' +
              '<div class="admin-action-group">' +
                '<button type="button" class="btn btn-primary btn-sm" data-admin-approve-app="' + escapeHtml(o.trackingId) + '">Approve Application</button>' +
                '<button type="button" class="btn btn-outline-danger btn-sm" data-admin-decline-app="' + escapeHtml(o.trackingId) + '">Decline Application</button>' +
              '</div>' +
              '<div class="admin-action-group">' +
                '<button type="button" class="btn btn-emerald btn-sm" data-admin-pay-received="' + escapeHtml(o.trackingId) + '">Payment Received</button>' +
                '<button type="button" class="btn btn-danger btn-sm" data-admin-pay-decline="' + escapeHtml(o.trackingId) + '">Payment Decline</button>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');

    // Wire Admin Card Buttons
    listEl.querySelectorAll('[data-view-receipt]').forEach((el) => {
      el.addEventListener('click', () => openReceiptViewer(el.dataset.viewReceipt));
    });

    listEl.querySelectorAll('[data-preview-tracker]').forEach((el) => {
      el.addEventListener('click', () => {
        state.trackedOrderId = el.dataset.previewTracker;
        switchView('track');
      });
    });

    listEl.querySelectorAll('[data-admin-approve-app]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await submitAdminDecision(btn.dataset.adminApproveApp, {
          action: 'approve_application',
          reason: 'Application approved by admin.'
        });
        renderAdminPanel();
        showToast('Application ' + btn.dataset.adminApproveApp + ' approved.');
      });
    });

    listEl.querySelectorAll('[data-admin-decline-app]').forEach((btn) => {
      btn.addEventListener('click', () => openDeclineModal(btn.dataset.adminDeclineApp, 'decline_application'));
    });

    listEl.querySelectorAll('[data-admin-pay-received]').forEach((btn) => {
      btn.addEventListener('click', () => openPickupModal(btn.dataset.adminPayReceived));
    });

    listEl.querySelectorAll('[data-admin-pay-decline]').forEach((btn) => {
      btn.addEventListener('click', () => openDeclineModal(btn.dataset.adminPayDecline, 'payment_declined'));
    });
  }

  function openPickupModal(trackingId) {
    const order = state.orders.find((o) => o.trackingId === trackingId);
    state.activeModalOrderId = trackingId;
    $('pickupModalOrderRef').textContent = 'Order ' + trackingId + ' — ' + (order?.applicant?.fullName || '');
    $('pickupNameInput').value = order?.adminDecision?.pickupName || '';
    $('pickupAddressInput').value = order?.adminDecision?.pickupAddress || '';
    $('pickupPhoneInput').value = order?.adminDecision?.pickupPhone || '';
    $('pickupNotesInput').value = order?.adminDecision?.pickupNotes || '';
    $('adminPickupModal').classList.remove('hidden');
  }

  function openDeclineModal(trackingId, mode) {
    const order = state.orders.find((o) => o.trackingId === trackingId);
    state.activeModalOrderId = trackingId;
    state.activeDeclineMode = mode;

    const isPay = mode === 'payment_declined';
    $('declineModalTitle').textContent = isPay
      ? 'Decline Payment — Provide Reason'
      : 'Decline Application — Provide Reason';
    $('declineModalOrderRef').textContent = 'Order ' + trackingId + ' — ' + (order?.applicant?.fullName || '');
    $('declineSubmitBtn').textContent = isPay ? 'Confirm Payment Decline' : 'Confirm Application Decline';
    $('declineReasonInput').value = '';

    const chips = isPay
      ? [
          'Receipt image is blurry or cut off — please upload a clear screenshot showing the full confirmation number.',
          'Payment amount does not match the listed rehoming fee total.',
          'Transfer has not appeared in our account yet — please verify the handle/address and re-upload proof.',
          'Uploaded file is not a valid payment confirmation receipt.'
        ]
      : [
          'Selected puppy has already been reserved by an earlier approved family.',
          'Landlord pet approval is required before we can approve placement.',
          'Unable to verify daily puppy supervision schedule for a 9-week-old pup.'
        ];

    const chipBox = $('declineQuickChips');
    chipBox.innerHTML = chips
      .map((txt, i) => '<button type="button" class="quick-chip" data-chip-idx="' + i + '">' + escapeHtml(txt.slice(0, 48)) + '...</button>')
      .join('');
    chipBox.querySelectorAll('[data-chip-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('declineReasonInput').value = chips[Number(btn.dataset.chipIdx)];
      });
    });

    $('adminDeclineModal').classList.remove('hidden');
  }

  function openReceiptViewer(trackingId) {
    const order = state.orders.find((o) => o.trackingId === trackingId);
    if (!order || !order.payment?.receiptDataUrl) {
      showToast('No receipt file attached to this order.');
      return;
    }
    const p = order.payment;
    $('receiptViewerMeta').textContent =
      order.trackingId + ' • ' + (p.methodLabel || 'Payment') + ' • ' + (p.receiptName || 'Receipt') +
      (p.referenceNote ? ' • Ref: ' + p.referenceNote : '');
    $('receiptDownloadLink').href = p.receiptDataUrl;
    $('receiptDownloadLink').download = p.receiptName || (order.trackingId + '-receipt');

    const isPdf = (p.receiptType || '').includes('pdf') || p.receiptDataUrl.startsWith('data:application/pdf');
    $('receiptViewerBody').innerHTML = isPdf
      ? '<iframe src="' + p.receiptDataUrl + '" style="width:100%;height:65vh;border:1px solid var(--border);border-radius:12px;"></iframe>'
      : '<img src="' + p.receiptDataUrl + '" alt="Uploaded Payment Receipt" style="max-width:100%;max-height:70vh;object-fit:contain;border-radius:12px;border:1px solid var(--border);margin:0 auto;" />';

    $('receiptViewerModal').classList.remove('hidden');
  }

  // =========================================================================
  // Event Binding & Boot
  // =========================================================================
  function bindEvents() {
    // Header Nav & Footer Nav
    $('brandHomeBtn').addEventListener('click', () => {
      switchView('adopt');
      setStep(1);
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-footer-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.footerNav));
    });

    // Cart Drawer
    $('openCartBtn').addEventListener('click', () => $('cartDrawerBackdrop').classList.remove('hidden'));
    $('sidebarOpenDrawerBtn').addEventListener('click', () => $('cartDrawerBackdrop').classList.remove('hidden'));
    $('closeCartDrawerBtn').addEventListener('click', () => $('cartDrawerBackdrop').classList.add('hidden'));
    $('cartDrawerBackdrop').addEventListener('click', (e) => {
      if (e.target === $('cartDrawerBackdrop')) $('cartDrawerBackdrop').classList.add('hidden');
    });

    // Step 1 Mode Toggle & Swipe Actions
    $('btnSwipeMode').addEventListener('click', () => {
      state.browseMode = 'swipe';
      $('btnSwipeMode').classList.add('active');
      $('btnGridMode').classList.remove('active');
      $('swipeModeContainer').classList.remove('hidden');
      $('gridModeContainer').classList.add('hidden');
    });
    $('btnGridMode').addEventListener('click', () => {
      state.browseMode = 'grid';
      $('btnGridMode').classList.add('active');
      $('btnSwipeMode').classList.remove('active');
      $('swipeModeContainer').classList.add('hidden');
      $('gridModeContainer').classList.remove('hidden');
      renderGridView();
    });

    $('btnPass').addEventListener('click', () => triggerSwipe('left'));
    $('btnAdopt').addEventListener('click', () => triggerSwipe('right'));
    $('btnRewind').addEventListener('click', rewindDeck);
    $('btnInfo').addEventListener('click', () => {
      const rem = getRemainingDeck();
      if (rem[0]) openPuppyDetailModal(rem[0].id);
    });

    document.addEventListener('keydown', (e) => {
      if (state.activeView !== 'adopt' || state.step !== 1 || state.browseMode !== 'swipe') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') triggerSwipe('right');
      if (e.key === 'ArrowLeft') triggerSwipe('left');
    });

    $('btnContinueToZip').addEventListener('click', proceedStep1ToStep2);
    $('drawerContinueBtn').addEventListener('click', proceedStep1ToStep2);

    // Step 2 ZIP Verification
    $('btnLookupZip').addEventListener('click', lookupZipCode);
    $('zipInput').addEventListener('input', () => {
      const clean = $('zipInput').value.replace(/\D/g, '').slice(0, 5);
      $('zipInput').value = clean;
      if (clean.length === 5) lookupZipCode();
    });
    $('btnConfirmZipChoice').addEventListener('click', () => {
      confirmLocationAndProceed(state.location.zip, state.location.city, state.location.state);
    });
    $('btnManualLocationToggle').addEventListener('click', () => {
      $('manualLocationBox').classList.remove('hidden');
      $('manualCity').value = state.location.city || '';
      $('manualState').value = state.location.state || '';
    });
    $('btnConfirmManualLocation').addEventListener('click', () => {
      const c = $('manualCity').value.trim();
      const s = $('manualState').value.trim().toUpperCase();
      const z = $('zipInput').value.replace(/\D/g, '').slice(0, 5) || '00000';
      if (!c || s.length !== 2) {
        showToast('Enter a valid City and 2-letter State code.');
        return;
      }
      confirmLocationAndProceed(z, c, s);
    });
    $('btnBackToStep1').addEventListener('click', () => setStep(1));

    // Step 3 Application
    $('appHousing').addEventListener('change', () => {
      const isRent = $('appHousing').value.startsWith('Rent');
      $('landlordFieldWrap').classList.toggle('hidden', !isRent);
    });
    $('adoptionForm').addEventListener('submit', handleApplicationSubmit);
    $('btnBackToStep2').addEventListener('click', () => setStep(2));

    // Step 4 Payment & Receipt Upload
    $('btnChooseReceipt').addEventListener('click', () => $('receiptFileInput').click());
    $('receiptFileInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handleReceiptSelected(e.target.files[0]);
    });

    const dz = $('receiptDropzone');
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleReceiptSelected(e.dataTransfer.files[0]);
    });

    $('btnBackToStep3').addEventListener('click', () => setStep(3));
    $('btnSubmitOrder').addEventListener('click', handleFinalOrderSubmit);

    // Step 5 Confirmation Banner
    $('btnCopyTracking').addEventListener('click', () => copyText(state.lastTrackingId, 'Tracking number'));
    $('btnGoTrackPayment').addEventListener('click', () => {
      state.trackedOrderId = state.lastTrackingId;
      switchView('track');
    });
    $('btnStartNewOrder').addEventListener('click', () => {
      state.cartIds = [];
      state.deckIndex = 0;
      state.history = [];
      state.uploadedReceipt = null;
      $('receiptFileInput').value = '';
      $('paymentRefInput').value = '';
      renderReceiptPreview();
      syncCartUI();
      renderSwipeDeck();
      setStep(1);
    });

    // Tracker View
    $('btnTrackLookup').addEventListener('click', () => handleTrackLookup());
    $('trackInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleTrackLookup();
    });
    $('btnFillSampleTrack').addEventListener('click', () => handleTrackLookup('LTH-2026-1042'));
    $('btnRefreshTrack').addEventListener('click', () => {
      if ($('trackInput').value.trim()) {
        handleTrackLookup($('trackInput').value.trim());
        showToast('Order status refreshed.');
      }
    });

    // Admin Panel Toolbar & Modals
    $('btnAddDog')?.addEventListener('click', addDogListing);
    $('btnAdminLogout')?.addEventListener('click', async()=>{try{await fetch('/api/admin/logout',{method:'POST',credentials:'same-origin'});}finally{window.location.href=window.location.pathname;}});
    $('btnAdminRefresh')?.addEventListener('click', async () => {
      await fetchAllOrders();
      renderAdminPanel();
      showToast('Admin orders refreshed.');
    });
    $('btnEnableAdminAlerts')?.addEventListener('click', async () => {
      if (!('Notification' in window)) return showToast('Browser notifications are not supported here. In-panel alerts remain active.');
      const permission = await Notification.requestPermission();
      showToast(permission === 'granted' ? 'Browser alerts enabled for new applications.' : 'Browser alerts not enabled. In-panel alerts remain active.');
    });
    $('adminSearchInput')?.addEventListener('input', (e) => {
      state.adminSearch = e.target.value;
      renderAdminPanel();
    });
    $('adminFilterPills')?.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.adminFilter = pill.dataset.filter;
        $('adminFilterPills').querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
        renderAdminPanel();
      });
    });

    $('adminOrderList')?.addEventListener('click',async e=>{const r=e.target.closest('[data-refund]');if(!r)return;const num=prompt('Mail the check first, then enter its number:');if(!num?.trim())return;try{await adminApi('/api/orders/'+encodeURIComponent(r.dataset.refund)+'/decision',{method:'PATCH',body:JSON.stringify({action:'refund_check',reason:num.trim()})});await fetchAllOrders();renderAdminPanel();showToast('Refund recorded.');}catch(err){showToast(err.message)}});
    const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA'); $('appDate').min = day(1); $('appDate').max = day(90);
    $('adminOrderList')?.addEventListener('click',e=>{const b=e.target.closest('[data-admin-chat]');if(b)window.PawsExtras.adminChat(b.dataset.adminChat);});
    $('orderChatForm')?.addEventListener('submit',async e=>{e.preventDefault();const panel=$('orderChatPanel'),id=panel.dataset.trackingId,email=$('orderChatEmail').value.trim(),message=$('orderChatText').value.trim();try{const r=await fetch('/api/orders/'+encodeURIComponent(id)+'/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,message})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not send message');$('orderChatText').value='';await loadApplicantChat(id,email);showToast('Message sent.');}catch(err){showToast(err.message)}});
    $('orderChatEmail')?.addEventListener('change',()=>{const id=$('orderChatPanel').dataset.trackingId;if(id)loadApplicantChat(id,$('orderChatEmail').value.trim())});
    $('btnInstallAdminPwa')?.addEventListener('click',async()=>{if(window.__pwaPrompt){window.__pwaPrompt.prompt();await window.__pwaPrompt.userChoice;window.__pwaPrompt=null;}else showToast('On iPhone: open Share, then Add to Home Screen. On Android: use Install App in the browser menu.');});

    $('adminPickupForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('pickupNameInput').value.trim();
      const addr = $('pickupAddressInput').value.trim();
      const phone = $('pickupPhoneInput').value.trim();
      const notes = $('pickupNotesInput').value.trim();
      if (!name || !addr || !phone) {
        showToast('Enter Pickup Contact Name, Address, and Phone Number.');
        return;
      }
      await submitAdminDecision(state.activeModalOrderId, {
        action: 'payment_received',
        pickupName: name,
        pickupAddress: addr,
        pickupPhone: phone,
        pickupNotes: notes
      });
      $('adminPickupModal').classList.add('hidden');
      renderAdminPanel();
      showToast('Payment confirmed! Pickup details are now live on the Order Tracker.');
    });

    $('adminDeclineForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const reason = $('declineReasonInput').value.trim();
      if (!reason) {
        showToast('Enter a clear reason message for the applicant.');
        return;
      }
      await submitAdminDecision(state.activeModalOrderId, {
        action: state.activeDeclineMode,
        reason
      });
      $('adminDeclineModal').classList.add('hidden');
      renderAdminPanel();
      showToast('Decline reason saved and visible to the applicant on the Order Tracker.');
    });

    // Global Modal Close Buttons & Backdrop Click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.dataset.closeModal).classList.add('hidden'));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
  }

  function loadApplicantChat(id,email){const host=$('orderChatMessages');if(host&&email)window.PawsExtras.chat(host,id,email);}
  async function loadPayments(){try{const r=await fetch('/api/payments',{cache:'no-store'});const {methods}=await r.json();for(const [id,acc] of Object.entries(CONFIG.paymentAccounts)){const m=methods[id]||{};acc.available=!!m.available;if(id==='crypto'){for(const [sym,n] of Object.entries(acc.networks))n.address=m[sym]||'';}else Object.assign(acc,m);}}catch{Object.values(CONFIG.paymentAccounts).forEach(a=>a.available=false);}
    const first=Object.values(CONFIG.paymentAccounts).find(a=>a.available);if(!CONFIG.paymentAccounts[state.selectedPayMethod]?.available)state.selectedPayMethod=first?first.id:'paypal';
    const c=CONFIG.paymentAccounts.crypto;if(!c.networks[state.selectedCrypto].address)state.selectedCrypto=Object.keys(c.networks).find(k=>c.networks[k].address)||'BTC';renderPaymentMethods();renderPaymentDetails();}
  // ---------------------------------------------------------------------------
  // Staff: dog listings and media library
  // ---------------------------------------------------------------------------
  const MEDIA_BY_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm' };
  const MEDIA_TYPES = new Set(Object.values(MEDIA_BY_EXT));
  const MAX_MEDIA_BYTES = 18 * 1024 * 1024;
  const STATUS_LABEL = { draft: 'Draft', published: 'Published', reserved: 'Reserved', rehomed: 'Rehomed' };

  function mediaTypeOf(file) {
    if (MEDIA_TYPES.has(file.type)) return file.type;
    return MEDIA_BY_EXT[(file.name.split('.').pop() || '').toLowerCase()] || '';   // some phones send an empty type
  }
  function explainBadFile(file) {
    if (/\.(mov|hevc)$/i.test(file.name) || file.type === 'video/quicktime') return file.name + ': iPhone .MOV videos are not supported. Convert it to MP4 (H.264) and add it again.';
    if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)) return file.name + ': HEIC photos are not supported. Use a JPG or PNG (iPhone: Settings > Camera > Formats > Most Compatible).';
    return file.name + ': unsupported file type. Use JPG, PNG, WebP, MP4 or WebM.';
  }
  const readAsDataUrl = (file) => new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = () => reject(new Error(file.name + ': could not be read.')); fr.readAsDataURL(file); });
  const decodeImage = (file) => new Promise((resolve, reject) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { URL.revokeObjectURL(url); resolve(img); }; img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(file.name + ': this image could not be read. Try a JPG or PNG.')); }; img.src = url; });

  // Validate and prepare one file for upload. Photos are scaled to 1600 px (smaller files = faster homepage).
  async function prepareMedia(file) {
    const type = mediaTypeOf(file);
    if (!type) throw new Error(explainBadFile(file));
    if (file.size > MAX_MEDIA_BYTES) throw new Error(file.name + ': larger than 18 MB (' + (file.size / 1048576).toFixed(1) + ' MB).');
    if (type.startsWith('video/')) return { fileName: file.name, mimeType: type, dataUrl: await readAsDataUrl(file) };
    const img = await decodeImage(file), scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && type === 'image/jpeg' && file.size < 1.5 * 1048576) return { fileName: file.name, mimeType: type, dataUrl: await readAsDataUrl(file) };
    const canvas = document.createElement('canvas'); canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { fileName: file.name, mimeType: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', 0.85) };
  }

  async function adminApi(url, options = {}) {
    let r;
    try { r = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options }); }
    catch { throw new Error('Could not reach the server. Check your connection and try again.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (d.error) throw new Error(d.error);
      if (r.status === 401) throw new Error('Your staff session expired. Sign in again.');
      if (r.status === 413) throw new Error('The upload is too large for the server. Use files under 18 MB.');
      if (r.status === 502 || r.status === 503 || r.status === 504) throw new Error('The server is busy or restarting. Wait a moment and try again.');
      throw new Error('Request failed (' + r.status + ').');
    }
    return d;
  }

  async function loadPublicDogs() {
    try {
      const r = await fetch('/api/dogs', { cache: 'no-store' }); if (!r.ok) return;
      const d = await r.json();
      if (Array.isArray(d.dogs) && (d.managed || d.dogs.length)) {
        CONFIG.puppies = d.dogs.map(x => ({ id: x.id, name: x.name, gender: x.sex || 'Not specified', age: x.age || 'Age not listed', coat: x.breed || 'Breed not listed', weight: x.age || '', fee: Number(x.price) || 0, traits: [], blurb: x.description || '', health: 'Ask the current caregiver for available care records and confirm medical details with an independent licensed veterinarian.', photos: (x.photos || []).length ? x.photos : ['assets/favicon.svg'], videos: x.videos || [] }));
        CONFIG.litterGallery = CONFIG.puppies.flatMap(p => (p.photos || []).map(src => ({ src, caption: p.name + ' — ' + (p.coat || 'Dog profile') })));
        state.deckIndex = 0;
      }
    } catch (e) { console.warn('Dog catalog API unavailable; using bundled catalog.', e); }
  }

  function mediaChipsHtml(d) {
    const photos = (d.photos || []).map((u, i) => '<div class="media-chip" data-kind="photo" data-i="' + i + '"><img src="' + escapeHtml(u) + '" alt="" loading="lazy" decoding="async"><span class="media-chip-tag' + (i === 0 ? ' cover' : '') + '">' + (i === 0 ? 'Cover (shown first)' : 'Photo ' + (i + 1)) + '</span><div class="media-chip-actions">' +
      (i > 0 ? '<button type="button" data-media-act="cover">Make cover</button><button type="button" data-media-act="left" aria-label="Move earlier">&larr;</button>' : '') +
      (i < d.photos.length - 1 ? '<button type="button" data-media-act="right" aria-label="Move later">&rarr;</button>' : '') +
      '<button type="button" data-media-act="remove">Remove</button></div></div>').join('');
    const videos = (d.videos || []).map((u, i) => '<div class="media-chip" data-kind="video" data-i="' + i + '"><video src="' + escapeHtml(u) + '#t=0.1" preload="metadata" muted playsinline></video><span class="media-chip-tag">Video ' + (i + 1) + '</span><div class="media-chip-actions"><button type="button" data-media-act="remove">Remove</button></div></div>').join('');
    return (photos + videos) || '<p class="field-hint">No photos or videos yet. Use the box above, then Save listing.</p>';
  }
  function statusNote(d) { return d.status === 'published' ? 'Live on the homepage.' : 'Not on the homepage yet: set Status to Published and save.'; }

  function renderDogEditors(dogs) {
    const host = $('dogEditorList'); if (!host) return;
    host.innerHTML = dogs.length ? dogs.map(d => '<article class="dog-editor-card" data-dog-id="' + escapeHtml(d.id) + '"><div class="dog-editor-preview">' + (d.photos && d.photos[0] ? '<img loading="lazy" decoding="async" src="' + escapeHtml(d.photos[0]) + '" alt="' + escapeHtml(d.name) + '">' : '<span>No photo</span>') + '</div><div class="dog-editor-fields">' +
      '<div class="dog-editor-wide dog-editor-head"><span class="dog-status-badge ' + escapeHtml(d.status) + '" data-status-badge>' + escapeHtml(STATUS_LABEL[d.status] || d.status) + '</span><span class="field-hint" data-status-note>' + statusNote(d) + '</span></div>' +
      '<label>Dog name<input data-field="name" value="' + escapeHtml(d.name) + '" maxlength="80"></label><label>Breed<input data-field="breed" value="' + escapeHtml(d.breed || '') + '"></label><label>Age<input data-field="age" value="' + escapeHtml(d.age || '') + '"></label><label>Sex<input data-field="sex" value="' + escapeHtml(d.sex || '') + '"></label><label>Rehoming fee ($)<input data-field="price" type="number" min="0" step="0.01" value="' + (Number(d.price) || 0) + '"></label>' +
      '<label>Status<select data-field="status">' + Object.entries(STATUS_LABEL).map(([v, l]) => '<option value="' + v + '"' + (d.status === v ? ' selected' : '') + '>' + l + (v === 'published' ? ' (shown on homepage)' : v === 'draft' ? ' (hidden)' : ' (hidden)') + '</option>').join('') + '</select></label>' +
      '<label class="dog-editor-wide">Description<textarea data-field="description" rows="3">' + escapeHtml(d.description || '') + '</textarea></label>' +
      '<label class="dog-editor-wide">Add photos / videos<input type="file" data-media multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.webm"><small>JPG, PNG, WebP, MP4 or WebM, up to 18 MB each. Photos are resized automatically. Added files appear below; press Save listing to publish the change.</small></label>' +
      '<div class="dog-editor-media dog-editor-wide" data-media-list>' + mediaChipsHtml(d) + '</div>' +
      '<p class="dog-editor-status dog-editor-wide" role="status" data-card-status></p>' +
      '<div class="dog-editor-actions dog-editor-wide"><button type="button" class="btn btn-primary btn-sm" data-save-dog>Save listing</button><button type="button" class="btn btn-outline-danger btn-sm" data-delete-dog>Delete listing</button></div></div></article>').join('')
      : '<p class="catalog-empty">No custom dog listings yet. Add a dog to create the first listing.</p>';

    host.querySelectorAll('.dog-editor-card').forEach(card => {
      const d = dogs.find(x => x.id === card.dataset.dogId); if (!d) return;
      const list = card.querySelector('[data-media-list]'), note = card.querySelector('[data-card-status]');
      const say = (msg, bad) => { note.textContent = msg; note.classList.toggle('error', !!bad); };
      const refreshMedia = () => {
        list.innerHTML = mediaChipsHtml(d);
        const prev = card.querySelector('.dog-editor-preview'); prev.innerHTML = d.photos && d.photos[0] ? '<img decoding="async" src="' + escapeHtml(d.photos[0]) + '" alt="">' : '<span>No photo</span>';
      };
      card.querySelector('[data-field=status]').addEventListener('change', e => { const v = e.target.value; const b = card.querySelector('[data-status-badge]'); b.className = 'dog-status-badge ' + v; b.textContent = STATUS_LABEL[v]; card.querySelector('[data-status-note]').textContent = v === 'published' ? 'Will go live on the homepage when you press Save listing.' : 'Hidden from the homepage after you press Save listing.'; });
      list.addEventListener('click', e => {
        const btn = e.target.closest('[data-media-act]'); if (!btn) return;
        const chip = btn.closest('.media-chip'), i = Number(chip.dataset.i), arr = chip.dataset.kind === 'photo' ? d.photos : d.videos, act = btn.dataset.mediaAct;
        if (act === 'remove') arr.splice(i, 1);
        else if (act === 'cover') arr.unshift(arr.splice(i, 1)[0]);
        else if (act === 'left' && i > 0) arr.splice(i - 1, 0, arr.splice(i, 1)[0]);
        else if (act === 'right' && i < arr.length - 1) arr.splice(i + 1, 0, arr.splice(i, 1)[0]);
        refreshMedia(); say('Media changed. Press Save listing to apply it to the homepage.');
      });
      card.querySelector('[data-save-dog]').addEventListener('click', async (ev) => {
        const btn = ev.currentTarget, input = card.querySelector('[data-media]'), files = [...input.files], problems = [];
        btn.disabled = true; say('');
        try {
          const fields = {}; card.querySelectorAll('[data-field]').forEach(el => fields[el.dataset.field] = el.value);
          // 1) check every file first so a bad file is reported before anything is uploaded
          const ready = [];
          for (const f of files) { try { ready.push({ f, body: await prepareMedia(f) }); } catch (e) { problems.push(e.message); } }
          // 2) upload one by one; a failure only skips that file
          for (let k = 0; k < ready.length; k++) {
            btn.textContent = 'Uploading ' + (k + 1) + ' of ' + ready.length + '…';
            try { const up = await adminApi('/api/admin/media', { method: 'POST', body: JSON.stringify(ready[k].body) }); (up.kind === 'video' ? d.videos : d.photos).push(up.url); }
            catch (e) { problems.push(ready[k].f.name + ': ' + e.message); }
          }
          input.value = '';
          // 3) save the listing with everything that did upload
          btn.textContent = 'Saving…';
          const saved = await adminApi('/api/admin/dogs/' + encodeURIComponent(d.id), { method: 'PUT', body: JSON.stringify({ ...fields, price: Number(fields.price), photos: d.photos, videos: d.videos }) });
          Object.assign(d, saved.dog);
          await loadPublicDogs(); renderSwipeDeck(); renderGridView(); renderLitterGallery(); updateCatalogLabels();
          const base = 'Saved. ' + (d.status === 'published' ? 'This listing is live on the homepage.' : 'Status is ' + STATUS_LABEL[d.status] + ', so it is NOT shown on the homepage. Set Status to Published and save to show it.');
          card.querySelector('[data-status-badge]').className = 'dog-status-badge ' + d.status; card.querySelector('[data-status-badge]').textContent = STATUS_LABEL[d.status]; card.querySelector('[data-status-note]').textContent = statusNote(d);
          refreshMedia();
          say(problems.length ? base + ' ' + problems.length + ' file(s) were not added: ' + problems.join(' | ') : base, problems.length > 0);
          showToast(problems.length ? 'Saved, but ' + problems.length + ' file(s) were not added.' : (d.status === 'published' ? 'Saved. Live on the homepage.' : 'Saved as ' + STATUS_LABEL[d.status] + ' (not on the homepage).'));
        } catch (e) { say('Not saved: ' + e.message, true); showToast('Not saved: ' + e.message); }
        finally { btn.disabled = false; btn.textContent = 'Save listing'; }
      });
      card.querySelector('[data-delete-dog]').addEventListener('click', async () => {
        if (!confirm('Delete "' + d.name + '"? Its uploaded photos and videos are deleted too. This cannot be undone.')) return;
        try { await adminApi('/api/admin/dogs/' + encodeURIComponent(d.id), { method: 'DELETE' }); await loadAdminDogs(); await loadPublicDogs(); renderSwipeDeck(); renderGridView(); renderLitterGallery(); updateCatalogLabels(); showToast('Listing deleted.'); }
        catch (e) { showToast(e.message); }
      });
    });
  }
  async function loadAdminDogs() { try { const d = await adminApi('/api/admin/dogs'); renderDogEditors(d.dogs || []); } catch (e) { const host = $('dogEditorList'); if (host) host.textContent = 'Could not load listings: ' + e.message; } }
  async function addDogListing() {
    try {
      const d = await adminApi('/api/admin/dogs', { method: 'POST', body: JSON.stringify({ name: 'New dog', status: 'draft', price: 150, photos: [], videos: [] }) });
      await loadAdminDogs();
      const card = document.querySelector('[data-dog-id="' + CSS.escape(d.dog.id) + '"]'); card?.scrollIntoView({ behavior: 'smooth', block: 'center' }); card?.querySelector('[data-field="name"]')?.focus();
      showToast('New draft created. Fill it in, add photos, set Status to Published, then Save listing.');
    } catch (e) { showToast(e.message); }
  }

  async function init() {
    bindEvents();
    await loadPublicDogs();
    updateCatalogLabels();
    renderSwipeDeck();
    renderLitterGallery();
    syncCartUI();
    await detectBackend();
    await loadPayments();
    await fetchAllOrders();
    if (IS_STAFF) switchView('admin');
  }

  setInterval(() => { if (state.activeView === 'admin' && state.useApi) { connectAdminLive(); fetchAllOrders().then(renderAdminPanel).catch(() => {}); } }, 30000);
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__pwaPrompt=e;});
  
  function connectAdminLive(){if(window.__pawsAdminSocket&&window.__pawsAdminSocket.readyState<2)return;const proto=location.protocol==='https:'?'wss:':'ws:';const ws=new WebSocket(proto+'//'+location.host+'/ws');window.__pawsAdminSocket=ws;ws.onmessage=e=>{let d;try{d=JSON.parse(e.data)}catch{return}if(d.type==='new_application'){fetchAllOrders().then(renderAdminPanel).catch(()=>{});if('Notification'in window&&Notification.permission==='granted')new Notification('New adoption application',{body:'Tracking number '+d.trackingId,icon:'/assets/favicon.png'});}};ws.onclose=()=>setTimeout(()=>{if(state.activeView==='admin')connectAdminLive()},5000)}
  document.addEventListener('DOMContentLoaded', init);
})();
