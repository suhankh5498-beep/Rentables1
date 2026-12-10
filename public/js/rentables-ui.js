/**
 * Rentables Shopping-App UI Core
 * Palette: Deep Petrol #14505C | Saffron #F2B134 | Clay #D9674A | Cream #FAF5EC | Ink #1E2A2F
 */

(function () {
  const WISHLIST_KEY = 'rentables_wishlist_v1';
  const BAG_KEY = 'rentables_bag_v1';

  const CATEGORIES = [
    { key: 'all', label: 'All Gear', icon: 'apps' },
    { key: 'cameras', label: 'Cameras', icon: 'photo_camera' },
    { key: 'gaming', label: 'Gaming', icon: 'sports_esports' },
    { key: 'camping', label: 'Camping', icon: 'camping' },
    { key: 'audio', label: 'Audio', icon: 'headphones' },
    { key: 'party', label: 'Party', icon: 'celebration' },
    { key: 'tools', label: 'Tools', icon: 'construction' },
    { key: 'drones', label: 'Drones', icon: 'flight' }
  ];

  function getCategoryIcon(catKey) {
    const found = CATEGORIES.find(c => c.key === catKey);
    return found ? found.icon : 'inventory_2';
  }

  function renderItemMedia(item, extraClass) {
    const img = (item && item.images && item.images[0]) || (item && item.imageUrl) || '';
    if (img) {
      return `<img src="${img}" alt="${item.title}" class="${extraClass}"/>`;
    }
    return `<div class="w-full h-full bg-[#FAF5EC] text-[#14505C] flex flex-col items-center justify-center gap-1">
              <span class="material-symbols-outlined text-4xl opacity-60">${getCategoryIcon(item && item.category)}</span>
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">No Photo</span>
            </div>`;
  }

  function getWishlist() {
    try { return JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]'); } catch { return []; }
  }

  function saveWishlist(list) {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    updateHeaderBadges();
  }

  function isWishlisted(itemId) {
    return getWishlist().includes(itemId);
  }

  function toggleWishlist(itemId) {
    let list = getWishlist();
    const exists = list.includes(itemId);
    if (exists) {
      list = list.filter(id => id !== itemId);
      showToast('Removed from Wishlist', 'info');
    } else {
      list.push(itemId);
      showToast('Saved to Wishlist', 'success');
    }
    saveWishlist(list);

    document.querySelectorAll(`[data-wishlist-btn="${itemId}"]`).forEach(btn => {
      const icon = btn.querySelector('.heart-icon');
      if (!exists) {
        btn.classList.add('text-[#D9674A]');
        btn.classList.remove('text-slate-600');
        if (icon) icon.style.fontVariationSettings = "'FILL' 1";
      } else {
        btn.classList.remove('text-[#D9674A]');
        btn.classList.add('text-slate-600');
        if (icon) icon.style.fontVariationSettings = "'FILL' 0";
      }
    });

    if (typeof window.onWishlistUpdated === 'function') window.onWishlistUpdated();
    renderWishlistDrawerContent();
  }

  function getBag() {
    try { return JSON.parse(localStorage.getItem(BAG_KEY) || '[]'); } catch { return []; }
  }

  function saveBag(bag) {
    localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    updateHeaderBadges();
  }

  function addToBag(itemId, durationDays = 1, durationLabel = '1 Day') {
    const item = window.RentablesStore && window.RentablesStore.getListingById(itemId);
    if (!item) return;

    let bag = getBag();
    const existing = bag.find(entry => entry.itemId === itemId);
    if (existing) {
      existing.durationDays = durationDays;
      existing.durationLabel = durationLabel;
      showToast(`Updated "${item.title}" in Rental Bag`, 'success');
    } else {
      bag.push({ itemId, durationDays, durationLabel, addedAt: Date.now() });
      showToast(`Added "${item.title}" to Rental Bag`, 'success');
    }
    saveBag(bag);
    renderBagDrawerContent();
  }

  function updateBagItemDuration(itemId, days) {
    const labels = { 1: '1 Day', 3: '3 Days', 7: '1 Week', 30: '1 Month' };
    let bag = getBag();
    const entry = bag.find(e => e.itemId === itemId);
    if (entry) {
      entry.durationDays = Number(days);
      entry.durationLabel = labels[Number(days)] || `${days} Days`;
      saveBag(bag);
      renderBagDrawerContent();
    }
  }

  function removeFromBag(itemId) {
    saveBag(getBag().filter(e => e.itemId !== itemId));
    renderBagDrawerContent();
  }

  function calcItemPrice(item, days) {
    if (!item) return 0;
    const daily = Number(item.daily_rate || item.pricePerDay) || Math.round((Number(item.pricePerWeek) || 400) / 4);
    if (days === 1) return daily;
    if (days === 3) return Math.round(daily * 2.8);
    if (days === 7) return Number(item.pricePerWeek) || daily * 5;
    if (days === 30) return Number(item.pricePerMonth) || daily * 18;
    return daily * days;
  }

  function updateHeaderBadges() {
    const wishCount = getWishlist().length;
    const bagCount = getBag().length;
    const wishBadge = document.getElementById('wishlist-count-badge');
    const bagBadge = document.getElementById('bag-count-badge');
    if (wishBadge) {
      wishBadge.textContent = wishCount;
      wishBadge.classList.toggle('hidden', wishCount === 0);
    }
    if (bagBadge) {
      bagBadge.textContent = bagCount;
      bagBadge.classList.toggle('hidden', bagCount === 0);
    }
  }

  function openLoginModal() {
    const existing = document.getElementById('rentables-auth-modal');
    if (existing) {
      existing.classList.remove('hidden');
      return;
    }
    const modal = document.createElement('div');
    modal.id = 'rentables-auth-modal';
    modal.className = 'fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E8DFD1] shadow-2xl text-[#1E2A2F]">
        <div class="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 class="font-heading font-extrabold text-lg text-[#14505C]">Sign In to RENTABLES</h3>
            <p class="text-xs text-slate-500">Access listing submissions, tracker, and account</p>
          </div>
          <button onclick="document.getElementById('rentables-auth-modal').classList.add('hidden')" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500">✕</button>
        </div>
        <form id="auth-modal-form" class="pt-4 flex flex-col gap-3 text-xs">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Full Display Name</label>
            <input type="text" id="auth-name" required placeholder="e.g. Priya Verma" class="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EC] border border-slate-200 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"/>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Email Address</label>
            <input type="email" id="auth-email" required placeholder="you@example.com" class="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EC] border border-slate-200 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"/>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Neighborhood / Locality</label>
            <input type="text" id="auth-location" placeholder="e.g. Indiranagar, Bengaluru" class="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF5EC] border border-slate-200 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"/>
          </div>
          <button type="submit" class="mt-2 w-full py-3 rounded-lg bg-[#F2B134] hover:bg-[#dfa028] text-[#1E2A2F] font-extrabold text-sm transition-colors">
            Continue →
          </button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('auth-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.RentablesStore.login({
          name: document.getElementById('auth-name').value.trim(),
          email: document.getElementById('auth-email').value.trim(),
          location: document.getElementById('auth-location').value.trim()
        });
        modal.classList.add('hidden');
        showToast('Signed in successfully!', 'success');
        window.location.reload();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function renderNavbar(activeRoute) {
    const store = window.RentablesStore;
    const user = (store && store.getUser()) || {};
    const isAuth = store && store.isAuthenticated();
    const isAdmin = store && store.isAdmin();
    const userLocation = user.location || 'Laxmi Nagar, Delhi';
    const isVerified = Boolean(user.kycVerified);
    const firstName = user.name ? user.name.split(' ')[0] : '';

    const urlParams = new URLSearchParams(window.location.search);
    const currentQ = urlParams.get('q') || '';
    const currentCat = urlParams.get('cat') || 'all';

    const categoryOptionsHtml = CATEGORIES.map(c =>
      `<option value="${c.key}" ${currentCat === c.key ? 'selected' : ''}>${c.label}</option>`
    ).join('');

    const categoryStripHtml = CATEGORIES.map(c => {
      const isActive = (activeRoute === 'browse' && currentCat === c.key);
      return `<a href="/browse?cat=${c.key}" class="shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${isActive ? 'bg-[#F2B134] text-[#1E2A2F] font-bold' : 'text-white/85 hover:text-white hover:bg-white/10'}">${c.label}</a>`;
    }).join('');

    const wishCount = getWishlist().length;
    const bagCount = getBag().length;

    const mobileTabs = [
      { key: 'home', label: 'Home', icon: 'home', href: '/' },
      { key: 'browse', label: 'Browse', icon: 'search', href: '/browse' },
      { key: 'owner', label: 'List +', icon: 'add_circle', href: '/owner' },
      { key: 'renter', label: 'Rentals', icon: 'inventory_2', href: '/renter' },
      { key: 'kyc', label: 'Account', icon: 'person', href: '/kyc' }
    ];

    const mobileNavHtml = `
      <nav class="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div class="grid grid-cols-5 h-14">
          ${mobileTabs.map(t => {
            const active = activeRoute === t.key;
            return `
              <a href="${t.href}" class="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${active ? 'text-[#14505C] font-bold' : 'text-slate-500'}">
                <span class="material-symbols-outlined text-[20px] ${active ? 'text-[#F2B134]' : ''}">${t.icon}</span>
                <span>${t.label}</span>
              </a>
            `;
          }).join('')}
        </div>
      </nav>
    `;

    const drawersHtml = `
      <div id="rental-bag-drawer" class="hidden fixed inset-0 z-[100]">
        <div onclick="RentablesUI.closeBagDrawer()" class="absolute inset-0 bg-black/50 backdrop-blur-xs"></div>
        <aside class="absolute right-0 top-0 bottom-0 w-full max-w-md bg-white text-[#1E2A2F] shadow-2xl flex flex-col">
          <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#14505C] text-white">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-[#F2B134]">shopping_bag</span>
              <h3 class="font-heading font-bold text-base">Your Rental Bag</h3>
            </div>
            <button onclick="RentablesUI.closeBagDrawer()" class="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white">✕</button>
          </div>
          <div id="bag-drawer-items" class="flex-1 overflow-y-auto p-5 flex flex-col gap-3 bg-[#FAF5EC]"></div>
          <div id="bag-drawer-footer" class="p-5 border-t border-slate-200 bg-white flex flex-col gap-3"></div>
        </aside>
      </div>

      <div id="wishlist-drawer" class="hidden fixed inset-0 z-[100]">
        <div onclick="RentablesUI.closeWishlistDrawer()" class="absolute inset-0 bg-black/50 backdrop-blur-xs"></div>
        <aside class="absolute right-0 top-0 bottom-0 w-full max-w-md bg-white text-[#1E2A2F] shadow-2xl flex flex-col">
          <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#14505C] text-white">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-[#D9674A]">favorite</span>
              <h3 class="font-heading font-bold text-base">Saved Wishlist</h3>
            </div>
            <button onclick="RentablesUI.closeWishlistDrawer()" class="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white">✕</button>
          </div>
          <div id="wishlist-drawer-items" class="flex-1 overflow-y-auto p-5 flex flex-col gap-3 bg-[#FAF5EC]"></div>
        </aside>
      </div>
    `;

    setTimeout(() => {
      if (!document.getElementById('rental-bag-drawer')) {
        const wrap = document.createElement('div');
        wrap.innerHTML = drawersHtml + mobileNavHtml;
        document.body.appendChild(wrap);
        renderBagDrawerContent();
        renderWishlistDrawerContent();
      }
    }, 0);

    const accountHtml = isAuth
      ? `<div class="hidden sm:flex items-center gap-2">
           <a href="/kyc" class="flex flex-col px-2.5 py-1 rounded-lg hover:bg-white/10 transition-colors leading-tight">
             <span class="text-[10px] text-white/75">Hi, ${firstName || 'Member'}</span>
             <span class="text-xs font-bold flex items-center gap-1 ${isVerified ? 'text-[#8CD843]' : 'text-[#F2B134]'}">
               ${isVerified ? '<span class="material-symbols-outlined text-[13px]">verified</span> KYC Verified' : 'Verify KYC'}
             </span>
           </a>
           <button type="button" onclick="RentablesStore.logout().then(() => location.reload())" title="Sign Out" class="text-[10px] text-white/70 hover:text-white underline">Sign out</button>
         </div>`
      : `<button type="button" onclick="RentablesUI.openLoginModal()" class="hidden sm:flex flex-col px-2.5 py-1 rounded-lg hover:bg-white/10 transition-colors leading-tight text-left">
           <span class="text-[10px] text-white/75">Hello, Sign in</span>
           <span class="text-xs font-bold text-[#F2B134]">Account &amp; KYC</span>
         </button>`;

    const adminLinkHtml = isAdmin
      ? `<a href="/admin/listings" class="px-2.5 py-1 rounded-md bg-[#D9674A] text-white font-bold hover:opacity-90 transition-opacity">Admin Pipeline</a>`
      : `<a href="/admin/listings" class="text-white/70 hover:text-white transition-colors">Admin</a>`;

    return `
    <header class="fixed top-0 w-full z-50 shadow-md">
      <!-- Tier 1: Main Deep Petrol Bar -->
      <div class="bg-[#14505C] text-white">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-5">
          <a href="/" class="flex items-center gap-2.5 shrink-0">
            <div class="h-10 w-10 rounded-lg bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0">
              <img src="/public/assets/rentables-logo.png" onerror="this.onerror=null; this.src='/assets/rentables-logo.png';" alt="Rentables Logo" class="h-full w-full object-contain" />
            </div>
            <div class="hidden sm:flex flex-col">
              <span class="font-heading font-extrabold text-lg leading-none tracking-tight text-white">RENTABLES</span>
              <span class="text-[8px] font-bold text-[#F2B134] tracking-[0.2em] uppercase mt-0.5">ACCESS OVER OWNERSHIP</span>
            </div>
          </a>

          <button type="button" onclick="RentablesUI.promptLocation()" class="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors text-left shrink-0">
            <span class="material-symbols-outlined text-[#F2B134] text-[20px]">location_on</span>
            <div class="leading-tight">
              <span class="text-[10px] text-white/70 block">Deliver to</span>
              <span id="nav-location-label" class="text-xs font-bold text-white max-w-[125px] truncate block">${userLocation}</span>
            </div>
          </button>

          <form action="/browse" method="GET" class="flex-1 flex items-center bg-white rounded-lg overflow-hidden h-10 shadow-inner max-w-2xl border-2 border-transparent focus-within:border-[#F2B134]">
            <select name="cat" class="hidden sm:block h-full bg-[#FAF5EC] text-[#1E2A2F] text-xs font-semibold px-3 border-r border-slate-200 focus:outline-none cursor-pointer">
              ${categoryOptionsHtml}
            </select>
            <input name="q" value="${currentQ.replace(/"/g, '&quot;')}" class="flex-1 h-full px-3 text-xs sm:text-sm text-[#1E2A2F] placeholder:text-slate-400 focus:outline-none" placeholder="Search cameras, PS5, camping tents, drills..." type="text"/>
            <button type="submit" class="h-full px-4 bg-[#F2B134] hover:bg-[#dfa028] text-[#1E2A2F] flex items-center justify-center transition-colors">
              <span class="material-symbols-outlined text-[20px] font-bold">search</span>
            </button>
          </form>

          <div class="flex items-center gap-1.5 sm:gap-3 shrink-0">
            ${accountHtml}

            <button type="button" onclick="RentablesUI.openWishlistDrawer()" class="relative p-2 rounded-lg hover:bg-white/10 transition-colors flex items-center" title="Wishlist">
              <span class="material-symbols-outlined text-[22px] text-white">favorite</span>
              <span id="wishlist-count-badge" class="${wishCount === 0 ? 'hidden' : ''} absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D9674A] text-white text-[10px] font-extrabold flex items-center justify-center">${wishCount}</span>
            </button>

            <button type="button" onclick="RentablesUI.openBagDrawer()" class="relative px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-1.5" title="Rental Bag">
              <div class="relative">
                <span class="material-symbols-outlined text-[23px] text-[#F2B134]">shopping_bag</span>
                <span id="bag-count-badge" class="${bagCount === 0 ? 'hidden' : ''} absolute -top-1 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8CD843] text-[#1E2A2F] text-[10px] font-extrabold flex items-center justify-center">${bagCount}</span>
              </div>
              <span class="hidden lg:inline text-xs font-bold">Bag</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Tier 2: Category Strip & Quick Links -->
      <div class="bg-[#0E3A43] text-white border-t border-white/10">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 h-10 flex items-center justify-between gap-4">
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            ${categoryStripHtml}
          </div>

          <div class="hidden lg:flex items-center gap-4 text-xs font-semibold shrink-0">
            <a href="/renter" class="text-white/85 hover:text-white transition-colors">My Rentals</a>
            <a href="/inspection" class="text-white/85 hover:text-white transition-colors">Inspection</a>
            ${adminLinkHtml}
            <a href="/owner" class="px-2.5 py-1 rounded-md bg-[#F2B134] text-[#1E2A2F] font-extrabold hover:bg-[#dfa028] transition-colors">+ List Your Product</a>
          </div>
        </div>
      </div>
    </header>
    `;
  }

  function renderProductCard(item) {
    const dailyPrice = Number(item.daily_rate || item.pricePerDay) || Math.round((Number(item.pricePerWeek) || 400) / 4);
    const upfrontDaily = Math.round(dailyPrice / 2);
    const wishlisted = isWishlisted(item.id);
    const reviews = item.reviews || [];
    const ratingText = reviews.length > 0
      ? `${(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)} ★`
      : 'New';

    const ownerName = item.owner_display_name || (item.owner && item.owner.name) || 'Verified Owner';
    const ownerVerified = Boolean(item.owner_verified || (item.owner && item.owner.verified));

    return `
    <article class="bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col justify-between group hover:shadow-lg transition-all">
      <div>
        <div class="relative aspect-[4/5] bg-[#FAF5EC] overflow-hidden">
          <a href="/product?id=${item.id}" class="block w-full h-full">
            ${renderItemMedia(item, 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-500')}
          </a>

          <!-- Top-Left RENTABLES Inspected Pill -->
          <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#14505C] text-[#FAF5EC] text-[10px] font-bold uppercase tracking-wide shadow-sm flex items-center gap-1">
            <span class="material-symbols-outlined text-[12px] text-[#F2B134]">verified</span>
            <span>RENTABLES Inspected</span>
          </span>

          <!-- Top-Right Wishlist Heart -->
          <button type="button" data-wishlist-btn="${item.id}" onclick="RentablesUI.toggleWishlist('${item.id}')" class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm shadow flex items-center justify-center transition-transform hover:scale-110 ${wishlisted ? 'text-[#D9674A]' : 'text-slate-600'}" title="Save to Wishlist">
            <span class="material-symbols-outlined text-[18px] heart-icon" style="font-variation-settings: 'FILL' ${wishlisted ? 1 : 0};">favorite</span>
          </button>

          <!-- Bottom-Left Rating Pill -->
          <span class="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded bg-white/95 text-[#1E2A2F] text-[11px] font-bold shadow-sm">
            ${ratingText}
          </span>
        </div>

        <div class="p-3 sm:p-3.5">
          <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            <span>${item.category}</span>
            <span>${item.owner_city_area || item.neighborhood || ''}</span>
          </div>

          <h3 class="font-heading font-semibold text-xs sm:text-sm text-[#1E2A2F] line-clamp-1 group-hover:text-[#14505C] transition-colors">
            <a href="/product?id=${item.id}">${item.title}</a>
          </h3>

          <!-- Public Owner Identity Attribution -->
          <div class="mt-1 flex items-center gap-1 text-[11px] text-slate-600">
            <span class="truncate">Listed by <strong class="text-[#14505C]">${ownerName}</strong></span>
            ${ownerVerified ? '<span class="material-symbols-outlined text-[14px] text-emerald-600 shrink-0" title="KYC Verified Owner">verified</span>' : ''}
          </div>

          <div class="mt-2 flex items-baseline gap-1.5">
            <span class="text-base sm:text-lg font-extrabold text-[#1E2A2F]">₹${dailyPrice}</span>
            <span class="text-[11px] text-slate-500">/day</span>
          </div>

          <div class="mt-1.5">
            <span class="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              Pay ₹${upfrontDaily} upfront (50%)
            </span>
          </div>
        </div>
      </div>

      <div class="px-3 pb-3 sm:px-3.5 sm:pb-3.5">
        <button type="button" onclick="RentablesUI.addToBag('${item.id}', 1, '1 Day')" class="w-full py-2 rounded-lg bg-[#14505C] hover:bg-[#F2B134] hover:text-[#1E2A2F] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5">
          <span class="material-symbols-outlined text-[15px]">add_shopping_cart</span>
          <span>Add to Bag</span>
        </button>
      </div>
    </article>
    `;
  }

  function renderBagDrawerContent() {
    const itemsContainer = document.getElementById('bag-drawer-items');
    const footerContainer = document.getElementById('bag-drawer-footer');
    if (!itemsContainer || !footerContainer) return;

    const bag = getBag();
    if (bag.length === 0) {
      itemsContainer.innerHTML = `
        <div class="my-auto text-center py-12 px-4">
          <span class="material-symbols-outlined text-5xl text-slate-300">shopping_bag</span>
          <h4 class="font-bold text-[#1E2A2F] mt-3 text-sm">Your Rental Bag is empty</h4>
          <p class="text-xs text-slate-500 mt-1">Add inspected gear to reserve with 50% upfront.</p>
          <a href="/browse" class="mt-4 inline-block px-5 py-2.5 rounded-lg bg-[#F2B134] text-[#1E2A2F] text-xs font-extrabold">Browse Gear</a>
        </div>
      `;
      footerContainer.innerHTML = '';
      return;
    }

    let totalCombined = 0;
    let totalUpfront = 0;

    itemsContainer.innerHTML = bag.map(entry => {
      const item = window.RentablesStore && window.RentablesStore.getListingById(entry.itemId);
      if (!item) return '';
      const price = calcItemPrice(item, entry.durationDays);
      const upfront = Math.round(price / 2);
      totalCombined += price;
      totalUpfront += upfront;

      return `
        <div class="bg-white rounded-xl p-3 border border-slate-200 flex gap-3 shadow-xs">
          <div class="w-16 h-20 rounded-lg overflow-hidden shrink-0 bg-[#FAF5EC]">
            ${renderItemMedia(item, 'w-full h-full object-cover')}
          </div>
          <div class="flex-1 min-w-0 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-2">
              <a href="/product?id=${item.id}" class="text-xs font-bold text-[#1E2A2F] line-clamp-1 hover:text-[#14505C]">${item.title}</a>
              <button onclick="RentablesUI.removeFromBag('${item.id}')" class="text-slate-400 hover:text-[#D9674A] text-xs">✕</button>
            </div>
            <div class="flex items-center justify-between gap-2 my-1">
              <select onchange="RentablesUI.updateBagItemDuration('${item.id}', this.value)" class="text-[11px] font-semibold bg-[#FAF5EC] border border-slate-200 rounded px-2 py-1 text-[#1E2A2F] focus:outline-none">
                <option value="1" ${entry.durationDays === 1 ? 'selected' : ''}>1 Day</option>
                <option value="3" ${entry.durationDays === 3 ? 'selected' : ''}>3 Days</option>
                <option value="7" ${entry.durationDays === 7 ? 'selected' : ''}>1 Week</option>
                <option value="30" ${entry.durationDays === 30 ? 'selected' : ''}>1 Month</option>
              </select>
              <span class="text-xs font-extrabold text-[#1E2A2F]">₹${price}</span>
            </div>
            <div class="text-[11px] font-bold text-emerald-700">Due Today: ₹${upfront} (50%)</div>
          </div>
        </div>
      `;
    }).join('');

    footerContainer.innerHTML = `
      <div class="flex flex-col gap-1.5 text-xs">
        <div class="flex justify-between text-slate-500">
          <span>Total Rental Value (${bag.length} item${bag.length > 1 ? 's' : ''})</span>
          <span class="font-bold text-[#1E2A2F]">₹${totalCombined}</span>
        </div>
        <div class="flex justify-between text-sm font-extrabold text-emerald-700 pt-1 border-t border-slate-100">
          <span>Combined 50% Upfront Due Today</span>
          <span>₹${totalUpfront}</span>
        </div>
        <div class="flex justify-between text-[11px] text-slate-400">
          <span>Remaining 50% Due on Return</span>
          <span>₹${totalCombined - totalUpfront}</span>
        </div>
      </div>
      <button id="bag-checkout-btn" onclick="RentablesUI.checkoutBag()" class="w-full py-3 rounded-xl bg-[#F2B134] hover:bg-[#dfa028] text-[#1E2A2F] font-extrabold text-sm shadow transition-colors flex items-center justify-center gap-2">
        <span>Checkout &amp; Pay ₹${totalUpfront} (50%)</span>
        <span class="material-symbols-outlined text-[18px]">lock</span>
      </button>
    `;
  }

  function renderWishlistDrawerContent() {
    const container = document.getElementById('wishlist-drawer-items');
    if (!container) return;

    const wishlist = getWishlist();
    if (wishlist.length === 0) {
      container.innerHTML = `
        <div class="my-auto text-center py-12 px-4">
          <span class="material-symbols-outlined text-5xl text-slate-300">favorite</span>
          <h4 class="font-bold text-[#1E2A2F] mt-3 text-sm">No saved items yet</h4>
          <p class="text-xs text-slate-500 mt-1">Tap the heart icon on any product to save it.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = wishlist.map(itemId => {
      const item = window.RentablesStore && window.RentablesStore.getListingById(itemId);
      if (!item) return '';
      const daily = Number(item.daily_rate || item.pricePerDay) || Math.round((Number(item.pricePerWeek) || 400) / 4);
      return `
        <div class="bg-white rounded-xl p-3 border border-slate-200 flex gap-3 shadow-xs">
          <div class="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-[#FAF5EC]">
            ${renderItemMedia(item, 'w-full h-full object-cover')}
          </div>
          <div class="flex-1 min-w-0 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-2">
              <a href="/product?id=${item.id}" class="text-xs font-bold text-[#1E2A2F] line-clamp-1">${item.title}</a>
              <button onclick="RentablesUI.toggleWishlist('${item.id}')" class="text-slate-400 hover:text-[#D9674A] text-xs">✕</button>
            </div>
            <div class="flex items-center justify-between mt-2">
              <span class="text-xs font-extrabold text-[#14505C]">₹${daily}/day</span>
              <button onclick="RentablesUI.addToBag('${item.id}', 1, '1 Day'); RentablesUI.openBagDrawer(); RentablesUI.closeWishlistDrawer();" class="px-3 py-1 rounded bg-[#14505C] text-white text-[11px] font-bold">
                Move to Bag
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  async function checkoutBag() {
    const bag = getBag();
    if (bag.length === 0) return;

    const btn = document.getElementById('bag-checkout-btn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span>Confirming Escrow Bookings...</span>';
    }

    try {
      for (const entry of bag) {
        await window.RentablesStore.createBooking({
          itemId: entry.itemId,
          durationDays: entry.durationDays,
          durationLabel: entry.durationLabel
        });
      }
      saveBag([]);
      renderBagDrawerContent();
      showToast('All bag items reserved! Redirecting to My Rentals...', 'success');
      setTimeout(() => { window.location.href = '/renter'; }, 700);
    } catch (e) {
      showToast(e.message, 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span>Retry Checkout</span>';
      }
    }
  }

  function openBagDrawer() {
    renderBagDrawerContent();
    const el = document.getElementById('rental-bag-drawer');
    if (el) el.classList.remove('hidden');
  }

  function closeBagDrawer() {
    const el = document.getElementById('rental-bag-drawer');
    if (el) el.classList.add('hidden');
  }

  function openWishlistDrawer() {
    renderWishlistDrawerContent();
    const el = document.getElementById('wishlist-drawer');
    if (el) el.classList.remove('hidden');
  }

  function closeWishlistDrawer() {
    const el = document.getElementById('wishlist-drawer');
    if (el) el.classList.add('hidden');
  }

  async function promptLocation() {
    const current = (window.RentablesStore && window.RentablesStore.getUser().location) || 'Laxmi Nagar, Delhi';
    const next = window.prompt('Enter your delivery neighborhood or city:', current);
    if (next && next.trim()) {
      try {
        await window.RentablesStore.setLocation(next.trim());
        const lbl = document.getElementById('nav-location-label');
        if (lbl) lbl.textContent = next.trim();
        showToast(`Location updated to ${next.trim()}`, 'success');
        if (typeof window.onLocationUpdated === 'function') window.onLocationUpdated(next.trim());
      } catch (e) {
        showToast(e.message, 'error');
      }
    }
  }

  function showToast(message, type) {
    let container = document.getElementById('rentables-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'rentables-toast-container';
      container.className = 'fixed bottom-20 md:bottom-6 right-5 z-[9999] flex flex-col gap-2 max-w-sm';
      document.body.appendChild(container);
    }

    const bg = type === 'error'
      ? 'bg-[#D9674A] text-white border-white/20'
      : 'bg-[#14505C] text-white border-[#F2B134]/60';
    const icon = type === 'error' ? 'error' : 'check_circle';
    const iconColor = type === 'error' ? 'text-white' : 'text-[#F2B134]';

    const el = document.createElement('div');
    el.className = `px-4 py-3 rounded-xl border shadow-2xl flex items-center gap-2.5 text-xs font-semibold transition-all ${bg}`;
    el.innerHTML = `<span class="material-symbols-outlined text-[18px] ${iconColor}">${icon}</span><span>${message}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }

  window.RentablesUI = {
    CATEGORIES,
    renderNavbar,
    renderProductCard,
    renderItemMedia,
    toggleWishlist,
    isWishlisted,
    addToBag,
    updateBagItemDuration,
    removeFromBag,
    checkoutBag,
    openBagDrawer,
    closeBagDrawer,
    openWishlistDrawer,
    closeWishlistDrawer,
    openLoginModal,
    promptLocation,
    showToast,
    renderDevSwitcher: () => '',
    initSwitcher: () => {}
  };
})();
