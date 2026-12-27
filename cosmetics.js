'use strict';
/* Total Siege Armory. Cosmetic only: nothing here changes health, damage, cost, or income.
   Purchase goes through window.TotalSiegeIAP when a store SDK is attached
   (Apple StoreKit / Google Play Billing). Until then, purchase() records a local placeholder receipt.
   A standard code field at checkout accepts a family unlock. That path is not labeled in the store. */
(function (root) {
  const KEY = 'ts_cosmetics_v1';
  const FAMILY = 'TS-FAMILY-7K2';
  const PACKS = [
    { id: 'paint-desert', slot: 'paint', value: 'desert', name: 'Desert Camo', kind: 'Army paint', price: 0.99, blurb: 'Sand and tan bands. Team color stays readable on the trim.' },
    { id: 'paint-arctic', slot: 'paint', value: 'arctic', name: 'Arctic White', kind: 'Army paint', price: 1.49, blurb: 'Pale winter bands over the team color.' },
    { id: 'paint-stealth', slot: 'paint', value: 'stealth', name: 'Stealth Black and Gold', kind: 'Army paint', price: 1.99, blurb: 'Black panels with a thin gold band. Team color stays on the outline.' },
    { id: 'paint-woodland', slot: 'paint', value: 'woodland', name: 'Woodland', kind: 'Army paint', price: 0.99, blurb: 'Green field bands. Team color stays readable.' },
    { id: 'skin-chrome', slot: 'skin', value: 'chrome', name: 'Chrome Commander', kind: 'Commander skin', price: 1.99, blurb: 'Polished commander trim and a chrome crest on factories.' },
    { id: 'skin-gold', slot: 'skin', value: 'gold', name: 'Gold-Trimmed Commander', kind: 'Commander skin', price: 1.99, blurb: 'Gold trim on the commander and a gold crest on factories.' },
    { id: 'skin-scarred', slot: 'skin', value: 'scarred', name: 'Battle-Scarred Commander', kind: 'Commander skin', price: 1.99, blurb: 'Worn commander trim and a darkened crest on factories.' },
    { id: 'nuke-plasma', slot: 'nuke', value: 'plasma', name: 'Blue Plasma Wave', kind: 'Explosion', price: 0.99, blurb: 'Commander detonations and missile blasts bloom blue.' },
    { id: 'nuke-emp', slot: 'nuke', value: 'emp', name: 'Green EMP Pulse', kind: 'Explosion', price: 1.49, blurb: 'A green pulse replaces the standard blast flash.' },
    { id: 'nuke-classic', slot: 'nuke', value: 'classic', name: 'Orange Mushroom Cloud', kind: 'Explosion', price: 0.99, blurb: 'The classic orange column, shared with everyone in the match.' },
    { id: 'trail-crimson', slot: 'trail', value: 'crimson', name: 'Crimson Lasers', kind: 'Weapon trail', price: 0.99, blurb: 'Laser shots draw in crimson.' },
    { id: 'trail-electric', slot: 'trail', value: 'electric', name: 'Electric Blue Arcs', kind: 'Weapon trail', price: 0.99, blurb: 'Laser shots draw as electric blue arcs.' },
    { id: 'trail-emerald', slot: 'trail', value: 'emerald', name: 'Emerald Plasma Shots', kind: 'Weapon trail', price: 0.99, blurb: 'Laser shots draw in emerald.' },
    { id: 'voice-military', slot: 'voice', value: 'military', name: 'Military Radio', kind: 'Announcer', price: 1.99, blurb: 'A dry radio klaxon for alarms and eliminations.' },
    { id: 'voice-arcade', slot: 'voice', value: 'arcade', name: 'Retro Arcade', kind: 'Announcer', price: 1.99, blurb: 'Square-wave alarms and a short arcade sting.' },
    { id: 'voice-scifi', slot: 'voice', value: 'scifi', name: 'Sci-fi AI', kind: 'Announcer', price: 1.99, blurb: 'A clean synthetic alarm and elimination tone.' },
    { id: 'theme-tundra', slot: 'theme', value: 'tundra', name: 'Frozen Tundra', kind: 'Map theme', price: 1.99, blurb: 'Host theme. A cold grade over the battlefield. Everyone in the room sees it.' },
    { id: 'theme-volcanic', slot: 'theme', value: 'volcanic', name: 'Volcanic Ash', kind: 'Map theme', price: 1.99, blurb: 'Host theme. Ash and heat over the map. Everyone in the room sees it.' },
    { id: 'theme-canyon', slot: 'theme', value: 'canyon', name: 'Red Canyon', kind: 'Map theme', price: 1.99, blurb: 'Host theme. A red-rock grade. Everyone in the room sees it.' },
    { id: 'theme-night', slot: 'theme', value: 'night', name: 'Night Raid', kind: 'Map theme', price: 1.99, blurb: 'Host theme. A dark field with glowing unit lights. Everyone in the room sees it.' }
  ];
  const byId = {};
  for (const p of PACKS) { p.cosmetic = true; byId[p.id] = p; }
  const mem = { st: null };
  function blank() { return { owned: {}, equip: {} }; }
  function read() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(KEY);
        if (raw) return Object.assign(blank(), JSON.parse(raw));
      }
    } catch (e) {}
    return mem.st || blank();
  }
  function write(st) {
    mem.st = st;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
  }
  // iOS App Store shell only: every cosmetic pack is free and equippable. The web build is unchanged.
  function iosShell() {
    try {
      if (typeof navigator !== 'undefined' && /TotalSiegeIOSShell/i.test(navigator.userAgent || '')) return true;
      if (typeof window !== 'undefined' && window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()
          && typeof location !== 'undefined' && /^(capacitor|ionic):$/.test(location.protocol)) return true;
    } catch (e) {}
    return false;
  }
  const IOS_FREE = iosShell();
  if (IOS_FREE && typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.add('ts-ios-free');
    const css = document.createElement('style');
    css.textContent = '.ts-ios-free #armBuy,.ts-ios-free #armPrice,.ts-ios-free .armcode,.ts-ios-free .armcard .ob.buy{display:none!important}';
    (document.head || document.documentElement).appendChild(css);
  }
  function owns(id) { if (IOS_FREE && byId[id]) return true; return !!(read().owned && read().owned[id]); }
  function grant(id) {
    if (!byId[id]) return false;
    const st = read(); st.owned[id] = 1; write(st); return true;
  }
  function grantAll() { const st = read(); for (const p of PACKS) st.owned[p.id] = 1; write(st); return true; }
  function redeem(code) {
    const c = String(code || '').trim().toUpperCase();
    if (c && c === FAMILY) { grantAll(); return { ok: true }; }
    return { ok: false };
  }
  function purchase(sku) {
    const item = byId[sku];
    if (!item) return Promise.resolve({ ok: false, error: 'Unknown item' });
    const hook = (typeof window !== 'undefined' && window.TotalSiegeIAP && typeof window.TotalSiegeIAP.purchase === 'function')
      ? window.TotalSiegeIAP.purchase : null;
    const finish = (res) => {
      if (res && res.ok) grant(sku);
      return res || { ok: false };
    };
    if (hook) return Promise.resolve(hook({ sku, price: item.price, name: item.name, currency: 'USD' })).then(finish, () => ({ ok: false, error: 'Store checkout failed' }));
    return Promise.resolve(finish({ ok: true, placeholder: true, sku, price: item.price, transactionId: 'local-' + sku }));
  }
  function equip(id) {
    const item = byId[id];
    if (!item || !owns(id)) return false;
    const st = read();
    st.equip[item.slot] = item.value;
    if (item.slot === 'skin') st.equip.emblem = item.value;
    write(st);
    return true;
  }
  function clearSlot(slot) {
    const st = read();
    delete st.equip[slot];
    if (slot === 'skin') delete st.equip.emblem;
    write(st);
  }
  function look() {
    const eq = read().equip || {};
    return {
      paint: eq.paint || '',
      skin: eq.skin || '',
      emblem: eq.emblem || eq.skin || '',
      nuke: eq.nuke || '',
      trail: eq.trail || '',
      voice: eq.voice || '',
      theme: eq.theme || ''
    };
  }
  function reset() { write(blank()); }
  const api = { iosFree: () => IOS_FREE, packs: () => PACKS.map(p => Object.assign({}, p)), owns, grant, grantAll, redeem, purchase, equip, clearSlot, look, reset };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cosmetics = api;
})(typeof self !== 'undefined' ? self : this);
