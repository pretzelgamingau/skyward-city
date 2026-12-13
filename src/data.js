'use strict';
/* ===== Static game data: buildings, research pathways, perks, traits ===== */
const D = (() => {
  const MAP = 40, DIST = 10, DN = MAP / DIST; // 4x4 districts of 10x10
  const CAT = {
    res: { n: 'Residential', col: '#5ec27a', icon: 'home' },
    com: { n: 'Commercial', col: '#4aa8ff', icon: 'shop' },
    off: { n: 'Office', col: '#8b7cff', icon: 'office' },
    ind: { n: 'Industry', col: '#f2a33a', icon: 'factory' },
    svc: { n: 'Services', col: '#ff7a8a', icon: 'heart' },
    lnd: { n: 'Landmarks', col: '#ffd23f', icon: 'star' },
    trn: { n: 'Transit', col: '#2ec4d6', icon: 'train' }
  };
  const B = {};
  let order = 0;
  function def(id, o) { o.id = id; o.order = order++; o.s = o.s || 1; o.g = o.g || 1.18; o.max = o.max || 25; B[id] = o; return o; }
  const P13 = k => Math.pow(13, k), P85 = k => Math.pow(8.5, k), P4 = k => Math.pow(4, k);

  // ---------- Residential ----------
  const resT = (k, o) => Object.assign({ c: 'res', tier: k, cost: 800 * P13(k), val: 2.5 * P85(k), pop: Math.round(10 * P4(k)) }, o);
  def('cottage', resT(0, { n: 'Cottage Row', max: 20, style: 'house', fl: 1, fpl: 0.08, col: ['#f3e3c7', '#e7b48b', '#d9e8f2', '#f6d0c4'], roof: ['#c95f4a', '#5b7fa8', '#6c8f5b', '#9a6b4f'], desc: 'Cosy homes with pitched roofs. Cheap, cheerful, and where every city starts.' }));
  def('brownstone', resT(1, { n: 'Brownstone Walk-up', max: 30, style: 'brick', fl: 3, fpl: 0.12, col: ['#a8573e', '#8f4a36', '#b8724f', '#7d4a3a'], req: 'liv1', desc: 'Brick walk-ups with fire escapes and rooftop water tanks.' }));
  def('apartment', resT(2, { n: 'Apartment Block', max: 40, style: 'apt', fl: 5, fpl: 0.25, col: ['#eef0f3', '#e9e2d6', '#dfe7ee', '#f1e6dc'], req: 'liv2', desc: 'Mid-rise blocks with balconies. The backbone of a growing city.' }));
  def('pastel', resT(3, { n: 'Pastel Flats', max: 50, style: 'pastel', fl: 6, fpl: 0.3, cost: 800 * P13(3) * 0.7, col: ['#f4a7b9', '#9fd8cb', '#ffd59e', '#b8b3f2', '#a6d4f2'], req: 'liv3a', desc: 'Colourful, affordable flats. 30% cheaper to build and upgrade.' , cheap: 0.7 }));
  def('garden', resT(3, { n: 'Garden Tower', max: 50, style: 'garden', fl: 8, fpl: 0.35, col: ['#e8e4da', '#d7e3d0', '#efe7d8'], req: 'liv3b', fx: { r: 3, green: 6 }, desc: 'Terraced tower with rooftop gardens. Spreads happiness to its neighbours.' }));
  def('highrise', resT(4, { n: 'Residential Highrise', max: 55, style: 'deco', fl: 12, fpl: 0.5, col: ['#e6dccb', '#d8cbb6', '#cfd6dc'], req: 'liv4', desc: 'Art-deco setback tower. Thousands of homes on one plot.' }));
  def('luxury', resT(5, { n: 'Luxury Spire', max: 60, style: 'glass', fl: 18, fpl: 0.65, col: ['#9fc6e0', '#a9b8d8', '#b7d6d0'], req: 'liv5', desc: 'Sleek glass residences with sky pools. Wealthy residents pay well.' }));
  def('arcology', resT(6, { n: 'Eco Arcology', s: 2, max: 75, style: 'arcology', fl: 22, fpl: 0.7, cost: 800 * P13(6) * 3.2, val: 2.5 * P85(6) * 4.5, pop: Math.round(10 * P4(6) * 4.5), col: ['#e9efe6', '#dfe9e2'], req: 'liv6', fx: { r: 5, green: 10 }, desc: 'A vertical neighbourhood wrapped in greenery. Self-contained city in a tower.' }));

  // ---------- Commercial ----------
  const comT = (k, o) => Object.assign({ c: 'com', tier: k, cost: 1500 * P13(k), val: 4 * P85(k), jobs: Math.round(6 * P4(k)) }, o);
  def('shop', comT(0, { n: 'Corner Shop', max: 20, style: 'shop', fl: 1, fpl: 0.06, col: ['#ffffff', '#f6efe4', '#e9f1f6'], awn: ['#e5484d', '#2f9e6b', '#3b82f6', '#f59e0b'], desc: 'Groceries, coffee, a friendly awning. Needs residents nearby to thrive.' }));
  def('market', comT(1, { n: 'Market Hall', max: 30, style: 'market', fl: 2, fpl: 0.1, col: ['#c9a27e', '#b98d6a', '#d8b48e'], req: 'com1', desc: 'Covered market hall bustling with stalls.' }));
  def('arcade', comT(2, { n: 'Neon Arcade', max: 40, style: 'neon', fl: 4, fpl: 0.25, col: ['#d9d6d0', '#cfd3d8', '#e4ddd2'], req: 'com2', desc: 'Stacked shops wrapped in glowing signs and billboards.' }));
  def('dept', comT(3, { n: 'Department Store', max: 50, style: 'cyl', fl: 8, fpl: 0.3, col: ['#e8e8e8', '#dcdcdc'], req: 'com3a', desc: 'A landmark cylinder of fashion floors. Big draw for shoppers.' }));
  def('nightmkt', comT(3, { n: 'Night Market', max: 50, style: 'nightmkt', fl: 2, fpl: 0.12, col: ['#7a4a3a', '#5a3d5c'], req: 'com3b', att: 4, desc: 'Lantern-lit stalls. Draws tourists and earns double at night.' }));
  def('mall', comT(4, { n: 'Mega Mall', s: 2, max: 55, style: 'mall', fl: 5, fpl: 0.2, cost: 1500 * P13(4) * 3.2, val: 4 * P85(4) * 4.5, jobs: Math.round(6 * P4(4) * 4.5), col: ['#eceae6', '#e3e6ea'], req: 'com4', desc: 'Four city blocks of retail under a glass roof.' }));
  def('media', comT(5, { n: 'Media Tower', max: 60, style: 'media', fl: 16, fpl: 0.6, col: ['#2f3542', '#3a4150'], req: 'com5', ads: 1, desc: 'Giant screens on every face. Earns extra from transit crowds nearby.' }));
  def('spiremall', comT(6, { n: 'Shopping Spire', max: 70, style: 'glass', fl: 24, fpl: 0.7, col: ['#c8b6e2', '#b6c8e2'], req: 'com6', desc: 'A vertical shopping street reaching the clouds.' }));

  // ---------- Office ----------
  const offT = (k, o) => Object.assign({ c: 'off', tier: k, cost: 4000 * P13(k), val: 10 * P85(k), jobs: Math.round(12 * P4(k)) }, o);
  def('office', offT(0, { n: 'Small Office', max: 20, style: 'brick', fl: 2, fpl: 0.1, col: ['#c9b79c', '#b9a68a', '#d4c4ad'], desc: 'A modest office building. Pays well when staffed.' }));
  def('bureau', offT(1, { n: 'Business Bureau', max: 30, style: 'apt', fl: 5, fpl: 0.2, col: ['#d6dde6', '#c7d0db'], req: 'fin1', desc: 'Bright mid-rise offices for growing firms.' }));
  def('glasstower', offT(2, { n: 'Glass Tower', max: 45, style: 'glass', fl: 10, fpl: 0.5, col: ['#5b8db8', '#4f7fa8', '#6a9cc4'], req: 'fin2', desc: 'Blue curtain-wall tower. Helipad when tall enough.' }));
  def('hq', offT(3, { n: 'Corporate HQ', max: 55, style: 'deco', fl: 14, fpl: 0.55, col: ['#8a7e72', '#7a6e64'], req: 'fin3a', desc: 'Heavyweight headquarters. +20% income per education level nearby.' , eduBonus: 1 }));
  def('startup', offT(3, { n: 'Startup Hub', max: 55, style: 'startup', fl: 6, fpl: 0.3, col: ['#f2f2f2', '#ffe8c2'], req: 'fin3b', cheap: 0.6, cost: 4000 * P13(3) * 0.6, desc: 'Open-plan creative campus. Cheap to grow and boosts nearby offices.', fx: { r: 3, biz: 0.1 } }));
  def('fintower', offT(4, { n: 'Finance Tower', max: 60, style: 'deco', fl: 20, fpl: 0.6, col: ['#3d4a5c', '#4a5568'], req: 'fin4', desc: 'Granite and gold. Where the money lives.' }));
  def('megatower', offT(5, { n: 'Mega Tower', s: 2, max: 75, style: 'mega', fl: 30, fpl: 0.8, cost: 4000 * P13(5) * 3.2, val: 10 * P85(5) * 4.5, jobs: Math.round(12 * P4(5) * 4.5), col: ['#7fa8c9', '#6f98b9'], req: 'fin6', desc: 'A supertall that defines the skyline.' }));

  // ---------- Industry ----------
  const indT = (k, o) => Object.assign({ c: 'ind', tier: k, cost: 2500 * P13(k), val: 7 * P85(k), jobs: Math.round(15 * P4(k)), pol: 6 }, o);
  def('workshop', indT(0, { n: 'Workshop', max: 20, style: 'warehouse', fl: 1, fpl: 0.05, col: ['#b7b0a3', '#a69f92'], pol: 3, desc: 'Small makers and repair shops. A little noisy.' }));
  def('factory', indT(1, { n: 'Factory', max: 30, style: 'factory', fl: 2, fpl: 0.08, col: ['#b9785a', '#a86a50'], req: 'ind1', pol: 6, desc: 'Sawtooth roofs and a smoking chimney. Keep it away from homes.' }));
  def('logistics', indT(2, { n: 'Logistics Depot', max: 40, style: 'warehouse', fl: 2, fpl: 0.08, col: ['#8fa3b8', '#7d92a8'], req: 'ind2', pol: 4, desc: 'Trucks in, trucks out. Doubles output near a cargo terminal.' }));
  def('heavy', indT(3, { n: 'Heavy Industry', max: 50, style: 'factory', fl: 3, fpl: 0.1, col: ['#7c6a5e', '#6c5a4e'], req: 'ind3a', pol: 14, valMul: 1.6, desc: 'Steelworks and refineries. Huge output, heavy pollution.' }));
  def('cleantech', indT(3, { n: 'Clean-Tech Plant', max: 50, style: 'fab', fl: 3, fpl: 0.12, col: ['#e9f1f0', '#dff0ea'], req: 'ind3b', pol: 0, desc: 'Solar roofs, zero emissions. Residents don\'t mind living next door.' }));
  def('techfab', indT(4, { n: 'Tech Fab', max: 55, style: 'fab', fl: 4, fpl: 0.15, col: ['#d8dde3', '#cdd4dc'], req: 'ind4', pol: 2, desc: 'Chip fabrication clean rooms. High value, low noise.' }));
  def('fusion', indT(5, { n: 'Fusion Plant', s: 2, max: 70, style: 'fusion', fl: 5, fpl: 0.15, cost: 2500 * P13(5) * 3.2, val: 7 * P85(5) * 4.5, jobs: Math.round(15 * P4(5) * 4.5), col: ['#e3e8ee', '#d5dde6'], req: 'ind6', pol: 0, desc: 'A star in a bottle. Powers an entire economy.' }));

  // ---------- Services ----------
  def('park', { c: 'svc', tier: 0, n: 'Pocket Park', cost: 600, max: 15, style: 'park', fl: 0, fpl: 0, upk: 0.2, fx: { r: 3, green: 8 }, col: ['#7cc96b'], desc: 'Trees, benches and a path. Makes neighbours happier.' });
  def('plaza', { c: 'svc', tier: 1, n: 'Fountain Plaza', cost: 9000, max: 20, style: 'plaza', fl: 0, fpl: 0, upk: 2, fx: { r: 4, green: 10, safety: 2 }, col: ['#e8dcc6'], req: 'cul1', att: 1, desc: 'A paved square with a fountain. Locals and visitors gather here.' });
  def('clinic', { c: 'svc', tier: 1, n: 'Clinic', cost: 15000, max: 20, style: 'civic', fl: 2, fpl: 0.05, upk: 4, fx: { r: 5, health: 12 }, col: ['#f4f6f8'], accent: '#e5484d', req: 'liv1', desc: 'Local healthcare. Residents nearby are healthier and happier.' });
  def('school', { c: 'svc', tier: 1, n: 'School', cost: 22000, max: 20, style: 'civic', fl: 2, fpl: 0.05, upk: 5, fx: { r: 5, edu: 12 }, col: ['#f1d9b5'], accent: '#3b82f6', req: 'liv2', desc: 'Education raises happiness and makes offices more productive.' });
  def('police', { c: 'svc', tier: 1, n: 'Police Station', cost: 30000, max: 20, style: 'civic', fl: 2, fpl: 0.05, upk: 6, fx: { r: 6, safety: 12 }, col: ['#dfe6ef'], accent: '#1e40af', req: 'liv2', desc: 'Keeps streets safe. Safety boosts happiness.' });
  def('hospital', { c: 'svc', tier: 2, n: 'Hospital', cost: 3e6, max: 30, style: 'civic', fl: 6, fpl: 0.15, upk: 400, fx: { r: 9, health: 20 }, col: ['#f7f9fb'], accent: '#e5484d', req: 'liv4', desc: 'Major hospital with a wide reach.' });
  def('university', { c: 'svc', tier: 3, n: 'University', s: 2, cost: 6e8, max: 40, style: 'campus', fl: 4, fpl: 0.1, upk: 3e4, fx: { r: 12, edu: 25 }, col: ['#c9a27e'], req: 'liv7', att: 6, desc: 'A great university campus. Huge education boost for offices.' });
  def('botanic', { c: 'svc', tier: 2, n: 'Botanical Garden', s: 2, cost: 4e7, max: 30, style: 'botanic', fl: 1, fpl: 0, upk: 5000, fx: { r: 9, green: 22 }, col: ['#7cc96b'], req: 'cul4', att: 8, desc: 'Glasshouses and gardens. Loved by residents and tourists alike.' });

  // ---------- Landmarks (unique) ----------
  def('museum', { c: 'lnd', tier: 0, n: 'City Museum', cost: 9e5, max: 15, unique: 1, style: 'museum', fl: 3, fpl: 0, att: 40, upk: 50, fx: { r: 6, edu: 6 }, col: ['#efe6d6'], req: 'cul2', desc: 'Columns, a grand stair and a famous collection. Draws tourists.' });
  def('clock', { c: 'lnd', tier: 1, n: 'Clock Tower', cost: 8e6, max: 15, unique: 1, style: 'clock', fl: 10, fpl: 0, att: 160, upk: 200, fx: { r: 6, green: 4, safety: 4 }, col: ['#c9a27e'], req: 'cul3', desc: 'A city icon chiming the hours. Tourists love it.' });
  def('central', { c: 'lnd', tier: 2, n: 'Central Station', s: 2, cost: 6e7, max: 20, unique: 1, style: 'station', fl: 4, fpl: 0, att: 120, upk: 1000, col: ['#d9cdb8'], req: 'trn4', hub: 1, desc: 'A grand hall where every line meets. +50% ridership on all lines, more with level.' });
  def('exchange', { c: 'lnd', tier: 3, n: 'Stock Exchange', cost: 6e8, max: 20, unique: 1, style: 'museum', fl: 4, fpl: 0, att: 200, upk: 5000, col: ['#dcd6cc'], req: 'fin5', bank: 1, desc: 'Trading floor of the city. Office income +25%, +5% per level.' });
  def('stadium', { c: 'lnd', tier: 4, n: 'Stadium', s: 2, cost: 3e9, max: 20, unique: 1, style: 'stadium', fl: 3, fpl: 0, att: 2500, upk: 2e4, col: ['#e4e4e4'], req: 'cul5', desc: 'Match days fill the city with fans. Huge tourism, needs transit.' });
  def('port', { c: 'lnd', tier: 5, n: 'Port Terminal', s: 2, cost: 8e10, max: 20, unique: 1, style: 'port', fl: 2, fpl: 0, att: 4000, upk: 1e5, col: ['#8fa3b8'], req: 'ind5', water: 1, desc: 'Cranes and containers. Industry income +50%. Must touch water.', portBonus: 1 });
  def('wheel', { c: 'lnd', tier: 6, n: 'Observation Wheel', s: 2, cost: 9e11, max: 20, unique: 1, style: 'wheel', fl: 0, fpl: 0, att: 60000, upk: 1e6, col: ['#f2f2f2'], req: 'cul6', desc: 'A giant wheel turning over the skyline.' });
  def('opera', { c: 'lnd', tier: 7, n: 'Opera House', s: 2, cost: 4e13, max: 20, unique: 1, style: 'opera', fl: 2, fpl: 0, att: 9e5, upk: 4e7, col: ['#f7f4ee'], req: 'cul7', desc: 'Sweeping white shells. The cultural crown of the city.' });
  def('skyspire', { c: 'lnd', tier: 8, n: 'Sky Spire', s: 2, cost: 1.2e17, max: 1, unique: 1, style: 'skyspire', fl: 60, fpl: 0, att: 5e7, upk: 0, col: ['#dfe9f3'], req: 'cul8', final: 1, desc: 'The tallest structure ever imagined. Completing it marks the city as finished and opens Rebirth.' });

  // ---------- Transit structures ----------
  def('busstop', { c: 'trn', n: 'Bus Stop', mode: 'bus', cost: 1000, max: 10, style: 'busstop', overlay: 1, desc: 'Place on a road. Part of bus lines.' });
  def('tramstop', { c: 'trn', n: 'Tram Stop', mode: 'tram', cost: 30000, max: 10, style: 'tramstop', overlay: 1, req: 'trn2a', desc: 'Place on a road. Part of tram lines.' });
  def('metro', { c: 'trn', n: 'Metro Station', mode: 'metro', cost: 6e5, max: 10, style: 'metro', req: 'trn3', desc: 'Elevated rail station on its own plot.' });
  def('mono', { c: 'trn', n: 'Monorail Station', mode: 'mono', cost: 2e7, max: 10, style: 'mono', req: 'trn5a', desc: 'Sleek monorail platform.' });
  def('maglev', { c: 'trn', n: 'Maglev Terminal', mode: 'maglev', cost: 3e9, max: 10, style: 'maglev', req: 'trn7', desc: 'Floating high-speed rail.' });
  def('pier', { c: 'trn', n: 'Ferry Pier', mode: 'ferry', cost: 2e5, max: 10, style: 'pier', req: 'trn2b', water: 1, desc: 'Must touch water. Ferries carry commuters and tourists.' });
  def('cargo', { c: 'trn', n: 'Cargo Terminal', cost: 4e6, max: 15, style: 'cargo', req: 'ind2', upk: 200, fx: { r: 6, freight: 1 }, desc: 'Freight yard. Industry within reach earns +60%.' });

  const MODES = {
    bus: { n: 'Bus', stop: 'busstop', cap: 40, share: 0.12, r: 3, veh: 5000, speed: 1.6, road: 1, col: '#ffb020', track: 0, maxVeh: 12, elev: 0 },
    tram: { n: 'Tram', stop: 'tramstop', cap: 140, share: 0.2, r: 4, veh: 80000, speed: 1.8, road: 1, col: '#ff6b6b', track: 0, maxVeh: 14, elev: 0 },
    ferry: { n: 'Ferry', stop: 'pier', cap: 300, share: 0.22, r: 5, veh: 3e5, speed: 1.2, water: 1, col: '#3fb6ff', track: 0, maxVeh: 10, elev: 0 },
    metro: { n: 'Skyrail Metro', stop: 'metro', cap: 600, share: 0.32, r: 5, veh: 1.2e6, speed: 3.2, col: '#9b6bff', track: 25000, maxVeh: 16, elev: 46 },
    mono: { n: 'Monorail', stop: 'mono', cap: 1100, share: 0.4, r: 6, veh: 4e7, speed: 4.2, col: '#2fd3a0', track: 4e5, maxVeh: 16, elev: 70 },
    maglev: { n: 'Maglev', stop: 'maglev', cap: 3000, share: 0.5, r: 7, veh: 6e9, speed: 6.5, col: '#ff4fa3', track: 6e7, maxVeh: 18, elev: 96 }
  };
  const LINE_COLS = ['#ffb020', '#ff5d5d', '#4cc3ff', '#8b6bff', '#2fd3a0', '#ff7ac2', '#ffd23f', '#6be36b', '#ff8a3d', '#5aa7ff', '#c07bff', '#36e0e0'];

  // ---------- Research pathways ----------
  const MIN = {
    liv: { n: 'Living', col: '#5ec27a', icon: 'home', desc: 'Housing, health and wellbeing' },
    com: { n: 'Commerce', col: '#4aa8ff', icon: 'shop', desc: 'Shops, markets and nightlife' },
    fin: { n: 'Enterprise', col: '#8b7cff', icon: 'office', desc: 'Offices, banking and planning' },
    ind: { n: 'Industry', col: '#f2a33a', icon: 'factory', desc: 'Making, moving and exporting' },
    trn: { n: 'Transit', col: '#2ec4d6', icon: 'train', desc: 'How people move' },
    cul: { n: 'Culture', col: '#ffb02e', icon: 'star', desc: 'Parks, tourism and landmarks' }
  };
  const RCOST = t => 5000 * Math.pow(11.5, t - 1);
  const RTIME = [0, 60, 300, 1200, 3600, 7200, 12600, 18000, 25200, 36000];
  const RLVL = [0, 1, 4, 8, 13, 18, 22, 26, 28, 30];
  const R = {};
  function node(id, m, t, n, desc, o = {}) { R[id] = Object.assign({ id, m, t, n, desc, cost: RCOST(t) * (o.cm || 1), time: RTIME[t] * (o.tm || 1), lvl: RLVL[t], req: o.req || [], fx: o.fx || {} }, o); }
  // Living
  node('liv1', 'liv', 1, 'Brownstones', 'Unlocks Brownstone Walk-ups and Clinics.');
  node('liv2', 'liv', 2, 'Apartment Living', 'Unlocks Apartment Blocks, Schools and Police.', { req: ['liv1'] });
  node('livtax', 'liv', 2, 'Fair Rents', 'Residential income +25%.', { req: ['liv1'], fx: { res: 0.25 } });
  node('liv3a', 'liv', 3, 'Pastel Quarter', 'Unlocks Pastel Flats: cheap, dense, colourful. Locks Garden Towers.', { req: ['liv2'], excl: 'liv3b' });
  node('liv3b', 'liv', 3, 'Garden City', 'Unlocks Garden Towers that spread happiness. Locks Pastel Flats.', { req: ['liv2'], excl: 'liv3a' });
  node('livhap', 'liv', 3, 'Wellbeing Fund', 'All happiness +5.', { req: ['liv2'], fx: { hap: 5 } });
  node('liv4', 'liv', 4, 'Vertical Living', 'Unlocks Residential Highrises and Hospitals.', { req: ['liv3a|liv3b'] });
  node('livgrow', 'liv', 4, 'Housing Boom', 'Residents move in 2x faster. Residential income +30%.', { req: ['liv3a|liv3b'], fx: { res: 0.3, grow: 1 } });
  node('liv5', 'liv', 5, 'Luxury Market', 'Unlocks Luxury Spires.', { req: ['liv4'] });
  node('livtax2', 'liv', 5, 'Property Reform', 'Residential income +50%.', { req: ['liv4'], fx: { res: 0.5 } });
  node('liv6', 'liv', 6, 'Arcologies', 'Unlocks Eco Arcologies (2x2).', { req: ['liv5'] });
  node('liv7', 'liv', 7, 'Higher Learning', 'Unlocks the University campus.', { req: ['liv6'] });
  node('livtax3', 'liv', 7, 'Civic Pride', 'Residential income x2. Happiness +5.', { req: ['liv6'], fx: { res: 1, hap: 5 } });
  // Commerce
  node('com1', 'com', 1, 'Market Halls', 'Unlocks Market Halls.');
  node('comtax', 'com', 2, 'Shop Local', 'Commercial income +25%.', { req: ['com1'], fx: { com: 0.25 } });
  node('com2', 'com', 2, 'Neon District', 'Unlocks Neon Arcades.', { req: ['com1'] });
  node('com3a', 'com', 3, 'Flagship Stores', 'Unlocks Department Stores. Locks Night Markets.', { req: ['com2'], excl: 'com3b' });
  node('com3b', 'com', 3, 'After Dark', 'Unlocks Night Markets that draw tourists. Locks Department Stores.', { req: ['com2'], excl: 'com3a' });
  node('comads', 'com', 3, 'Billboards', 'Towers level 10+ near busy stations earn +20% from ads.', { req: ['com2'], fx: { ads: 0.2 } });
  node('com4', 'com', 4, 'Mega Malls', 'Unlocks Mega Malls (2x2).', { req: ['com3a|com3b'] });
  node('comtax2', 'com', 4, 'Consumer Boom', 'Commercial income +50%.', { req: ['com3a|com3b'], fx: { com: 0.5 } });
  node('com5', 'com', 5, 'Media Age', 'Unlocks Media Towers. Billboard bonus +20%.', { req: ['com4'], fx: { ads: 0.2 } });
  node('com6', 'com', 6, 'Vertical Retail', 'Unlocks Shopping Spires.', { req: ['com5'] });
  node('comtax3', 'com', 6, 'Global Brands', 'Commercial income x2.', { req: ['com5'], fx: { com: 1 } });
  // Enterprise
  node('fin1', 'fin', 1, 'Business Bureau', 'Unlocks Business Bureaus.');
  node('finslot', 'fin', 2, 'Planning Office', 'A second research slot.', { req: ['fin1'], fx: { slot: 1 }, cm: 1.5 });
  node('fin2', 'fin', 2, 'Curtain Walls', 'Unlocks Glass Towers.', { req: ['fin1'] });
  node('fintax', 'fin', 3, 'Corporate Tax', 'Office income +30%.', { req: ['fin2'], fx: { off: 0.3 } });
  node('fin3a', 'fin', 3, 'Headquarters', 'Unlocks Corporate HQs that thrive on education. Locks Startup Hubs.', { req: ['fin2'], excl: 'fin3b' });
  node('fin3b', 'fin', 3, 'Startup Scene', 'Unlocks Startup Hubs that boost neighbours. Locks Corporate HQs.', { req: ['fin2'], excl: 'fin3a' });
  node('finoff', 'fin', 4, 'Remote Ledger', 'Offline earnings +25% and offline time +4h.', { req: ['fin3a|fin3b'], fx: { offline: 0.25, offhrs: 4 } });
  node('fin4', 'fin', 4, 'High Finance', 'Unlocks Finance Towers.', { req: ['fin3a|fin3b'] });
  node('fin5', 'fin', 5, 'Exchange Charter', 'Unlocks the Stock Exchange landmark.', { req: ['fin4'] });
  node('finauto', 'fin', 5, 'City Advisors', 'Unlocks Auto-Upgrade: advisors spend a share of income on the best upgrades.', { req: ['fin4'], fx: { auto: 1 } });
  node('fin6', 'fin', 6, 'Supertalls', 'Unlocks Mega Towers (2x2).', { req: ['fin5'] });
  node('fintax2', 'fin', 6, 'Financial Capital', 'Office income x2.', { req: ['fin5'], fx: { off: 1 } });
  node('finslot2', 'fin', 7, 'Think Tank', 'A third research slot.', { req: ['fin6'], fx: { slot: 1 } });
  // Industry
  node('ind1', 'ind', 1, 'Factories', 'Unlocks Factories.');
  node('ind2', 'ind', 2, 'Logistics', 'Unlocks Logistics Depots and Cargo Terminals.', { req: ['ind1'] });
  node('indtax', 'ind', 2, 'Export Deals', 'Industry income +30%.', { req: ['ind1'], fx: { ind: 0.3 } });
  node('ind3a', 'ind', 3, 'Heavy Industry', 'Unlocks Heavy Industry: huge output, heavy pollution. Locks Clean-Tech.', { req: ['ind2'], excl: 'ind3b' });
  node('ind3b', 'ind', 3, 'Clean Tech', 'Unlocks zero-pollution Clean-Tech Plants. Locks Heavy Industry.', { req: ['ind2'], excl: 'ind3a' });
  node('indfil', 'ind', 4, 'Scrubbers', 'Industrial pollution -50%.', { req: ['ind3a|ind3b'], fx: { pol: -0.5 } });
  node('ind4', 'ind', 4, 'Silicon Valley', 'Unlocks Tech Fabs.', { req: ['ind3a|ind3b'] });
  node('ind5', 'ind', 5, 'Deep Water Port', 'Unlocks the Port Terminal landmark.', { req: ['ind4'] });
  node('indtax2', 'ind', 5, 'Automation', 'Industry income x2.', { req: ['ind4'], fx: { ind: 1 } });
  node('ind6', 'ind', 6, 'Fusion Power', 'Unlocks Fusion Plants (2x2).', { req: ['ind5'] });
  // Transit
  node('trn1', 'trn', 1, 'Express Buses', 'Bus capacity +50%. More buses per line.', { fx: { buscap: 0.5, veh: 2 } });
  node('trn2a', 'trn', 2, 'Tramways', 'Unlocks Trams. Locks the Ferry Network until Unified Transit.', { req: ['trn1'], excl: 'trn2b' });
  node('trn2b', 'trn', 2, 'Ferry Network', 'Unlocks Ferries on water. Locks Tramways until Unified Transit.', { req: ['trn1'], excl: 'trn2a' });
  node('trn3', 'trn', 3, 'Skyrail Metro', 'Unlocks the elevated Metro.', { req: ['trn2a|trn2b'] });
  node('trnfare', 'trn', 3, 'Smart Fares', 'Fare income +40%.', { req: ['trn2a|trn2b'], fx: { fare: 0.4 } });
  node('trn4', 'trn', 4, 'Interchange Hubs', 'Transfers between lines +25%. Unlocks Central Station.', { req: ['trn3'], fx: { xfer: 0.25 } });
  node('trnuni', 'trn', 4, 'Unified Transit', 'Unlocks whichever of Trams or Ferries you skipped.', { req: ['trn3'], fx: { unify: 1 } });
  node('trn5a', 'trn', 5, 'Monorail', 'Unlocks the Monorail. Locks Deep Metro.', { req: ['trn4'], excl: 'trn5b' });
  node('trn5b', 'trn', 5, 'Deep Metro', 'Metro capacity x2.5 and station reach +1. Locks the Monorail.', { req: ['trn4'], excl: 'trn5a', fx: { metrocap: 1.5, metror: 1 } });
  node('trnfare2', 'trn', 6, 'Transit Oriented', 'Fare income x2. Ridership +25%.', { req: ['trn5a|trn5b'], fx: { fare: 1, ride: 0.25 } });
  node('trn7', 'trn', 7, 'Maglev', 'Unlocks Maglev, the fastest line in the world.', { req: ['trnfare2'] });
  // Culture
  node('cul1', 'cul', 1, 'Public Spaces', 'Unlocks Fountain Plazas.');
  node('cul2', 'cul', 2, 'Heritage', 'Unlocks the City Museum.', { req: ['cul1'] });
  node('culrep', 'cul', 2, 'City Branding', 'Reputation gain +50%.', { req: ['cul1'], fx: { rep: 0.5 } });
  node('cul3', 'cul', 3, 'Civic Icons', 'Unlocks the Clock Tower.', { req: ['cul2'] });
  node('cultour', 'cul', 3, 'Tourism Board', 'Tourism income +50%.', { req: ['cul2'], fx: { tour: 0.5 } });
  node('cul4', 'cul', 4, 'Festivals', 'Unlocks Botanical Gardens. City events happen more often and last longer.', { req: ['cul3'], fx: { fest: 1 } });
  node('cul5', 'cul', 5, 'Sports City', 'Unlocks the Stadium.', { req: ['cul4'] });
  node('cultour2', 'cul', 5, 'Destination City', 'Tourism income x2.', { req: ['cul4'], fx: { tour: 1 } });
  node('cul6', 'cul', 6, 'Skyline Views', 'Unlocks the Observation Wheel.', { req: ['cul5'] });
  node('cul7', 'cul', 7, 'Grand Arts', 'Unlocks the Opera House.', { req: ['cul6'] });
  node('cul8', 'cul', 8, 'The Sky Spire', 'Unlocks the Sky Spire, the final monument. Needs every district.', { req: ['cul7', 'liv7', 'trn7'] , tm: 1.5 });

  const CHARTERS = [
    { id: 'transit', n: 'Transit Metropolis', desc: 'Fares x2, transit costs -30%, ridership +20%.', fx: { fare: 1, trnCost: -0.3, ride: 0.2 }, icon: 'train', col: '#2ec4d6' },
    { id: 'commerce', n: 'Commerce Capital', desc: 'Commercial income x2, shops cost -25%.', fx: { com: 1, comCost: -0.25 }, icon: 'shop', col: '#4aa8ff' },
    { id: 'finance', n: 'Financial Hub', desc: 'Office income x2, research 20% faster.', fx: { off: 1, rtime: -0.2 }, icon: 'office', col: '#8b7cff' },
    { id: 'industry', n: 'Industrial Powerhouse', desc: 'Industry income x2.5, pollution -30%.', fx: { ind: 1.5, pol: -0.3 }, icon: 'factory', col: '#f2a33a' },
    { id: 'culture', n: 'Culture Capital', desc: 'Tourism x2.5, reputation +50%.', fx: { tour: 1.5, rep: 0.5 }, icon: 'star', col: '#ffb02e' },
    { id: 'garden', n: 'Garden City', desc: 'Residential income x2, happiness +8.', fx: { res: 1, hap: 8 }, icon: 'home', col: '#5ec27a' }
  ];

  const PERKS = [
    { id: 'income', n: 'Civic Endowment', desc: '+20% all income per level.', max: 60, cost: l => Math.ceil(2 * Math.pow(1.35, l)) },
    { id: 'seed', n: 'Seed Fund', desc: 'Start each city with 4x more cash per level.', max: 12, cost: l => Math.ceil(3 * Math.pow(1.7, l)) },
    { id: 'rtime', n: 'Swift Planners', desc: 'Research 7% faster per level.', max: 10, cost: l => Math.ceil(4 * Math.pow(1.6, l)) },
    { id: 'slot', n: 'Extra Research Slot', desc: 'One more research slot per level.', max: 2, cost: l => [25, 150][l] || 999999 },
    { id: 'offhrs', n: 'Night Shift', desc: '+3h offline earnings cap per level.', max: 6, cost: l => Math.ceil(3 * Math.pow(1.8, l)) },
    { id: 'offeff', n: 'Sleepless City', desc: '+10% offline efficiency per level.', max: 5, cost: l => Math.ceil(4 * Math.pow(1.9, l)) },
    { id: 'trncap', n: 'Transit Legacy', desc: '+20% transit capacity per level.', max: 10, cost: l => Math.ceil(3 * Math.pow(1.6, l)) },
    { id: 'land', n: 'Land Office', desc: 'Districts 6% cheaper per level.', max: 10, cost: l => Math.ceil(5 * Math.pow(1.6, l)) },
    { id: 'rep', n: 'Famous Name', desc: '+25% reputation gain per level.', max: 10, cost: l => Math.ceil(3 * Math.pow(1.6, l)) },
    { id: 'head', n: 'Head Start', desc: 'Begin each city with tier 1 of every pathway researched.', max: 1, cost: () => 20 },
    { id: 'auto', n: 'Born Advisors', desc: 'Auto-Upgrade is available from day one.', max: 1, cost: () => 35 }
  ];

  const TRAITS = [
    { id: 'river', n: 'River City', desc: 'A winding river splits the city. Ferries +50%.', terrain: 'river', fx: { ferry: 0.5 } },
    { id: 'harbor', n: 'Harbour City', desc: 'Built on the coast. Industry +25%.', terrain: 'coast', fx: { ind: 0.25 } },
    { id: 'lake', n: 'Lakeside', desc: 'A lake in the heart of town. Tourism +40%.', terrain: 'lake', fx: { tour: 0.4 } },
    { id: 'rainy', n: 'Rainy City', desc: 'Everyone takes transit. Ridership +25%, parks -20%.', terrain: 'river', fx: { ride: 0.25, green: -0.2 } },
    { id: 'boom', n: 'Boom Town', desc: 'Cheap land, restless people. Buildings 15% cheaper, happiness -5.', terrain: 'none', fx: { bcost: -0.15, hap: -5 } },
    { id: 'isles', n: 'Archipelago', desc: 'Islands joined by bridges. Bridges half price, tourism +25%.', terrain: 'isles', fx: { bridge: -0.5, tour: 0.25 } },
    { id: 'hills', n: 'Hill Country', desc: 'Rocky outcrops everywhere. Happiness +5, fewer flat plots.', terrain: 'hills', fx: { hap: 5 } }
  ];

  const NAME_A = ['Port', 'New', 'East', 'West', 'North', 'Saint', 'Fort', 'Glen', 'Bright', 'Silver', 'Golden', 'Iron', 'Amber', 'Cedar', 'Maple', 'Harbor', 'Lumen', 'Nova', 'Azure', 'Coral'];
  const NAME_B = ['haven', 'ford', 'field', 'bridge', 'gate', 'vale', 'mouth', 'wick', 'ton', 'shore', 'crest', 'brook', 'stead', 'ridge', 'port', 'view', 'mere', 'wood', 'by', 'holm'];
  const DIST_NAMES = ['Old Town', 'Riverside', 'Midtown', 'The Docks', 'Uptown', 'Market Row', 'Hillcrest', 'Canal Ward', 'Ironworks', 'Chinatown', 'Little Lisbon', 'Garden Heights', 'Neon Quarter', 'Financial Row', 'University Park', 'Harbourfront', 'Brick Lane', 'Skyline Point', 'Lantern Bay', 'Copper Hill', 'Westgate', 'Eastside', 'Northbank', 'Southmoor'];
  const DIST_SPEC = [
    { id: 'res', n: 'Homely', desc: 'Residential +30%' }, { id: 'com', n: 'Bustling', desc: 'Commercial +30%' },
    { id: 'off', n: 'Business', desc: 'Office +30%' }, { id: 'ind', n: 'Industrial', desc: 'Industry +30%' },
    { id: 'tour', n: 'Scenic', desc: 'Tourism +50%' }, { id: 'trn', n: 'Connected', desc: 'Ridership +30%' }
  ];
  const ROADS = { 1: { n: 'Street', cap: 30, cost: 60 }, 2: { n: 'Avenue', cap: 80, cost: 900 }, 3: { n: 'Boulevard', cap: 200, cost: 25000 } };

  return { MAP, DIST, DN, CAT, B, MODES, LINE_COLS, MIN, R, RLVL, CHARTERS, PERKS, TRAITS, NAME_A, NAME_B, DIST_NAMES, DIST_SPEC, ROADS };
})();
if (typeof module !== 'undefined') module.exports = D;
