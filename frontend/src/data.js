// Loads the backend exports (RESPONSIBILITIES.md interface contract). All geometry is WGS84.
// The study area is Hebbal; ?area=<name> loads another exported area (data/areas.json lists them with their boxes).
export const AREA = new URLSearchParams(location.search).get('area') || 'hebbal'
export const AREA_NAMES = { hebbal: 'Hebbal', koramangala: 'Koramangala', baiyappanahalli: 'Baiyappanahalli – Benniganahalli',
  hebbal_tt: 'Hebbal (TomTom speeds)', baiyappanahalli_tt: 'Baiyappanahalli – Benniganahalli (TomTom speeds)' }
export const areaName = a => AREA_NAMES[a] || a
// Fallback study boxes (west, south, east, north), same as AREAS in backend/urban/data.py
const BBOXES = { hebbal: [77.5890, 13.0290, 77.6050, 13.0430], baiyappanahalli: [77.6500, 12.9850, 77.6720, 13.0030] }
// short names for the area switcher
export const AREA_SHORT = { hebbal: 'Hebbal', baiyappanahalli: 'Baiyappanahalli', koramangala: 'Koramangala',
  hebbal_tt: 'Hebbal · real speeds', baiyappanahalli_tt: 'Baiyappanahalli · real speeds' }
// every exported area (data/areas.json), for the switcher; loaded on its own so it works even if one area fails
export const loadAreas = () => fetch('/data/areas.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))

const cache = new Map()

function fetchJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(`/data/${path}`).then(r => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    }).catch(e => { cache.delete(path); throw e }))
  }
  return cache.get(path)
}
export const getJSON = file => fetchJSON(`${AREA}/${file}`)
const optional = (p, dflt) => p.catch(() => dflt)

export const candKey = (u, v) => `${u}|${v}`
export const runName = (cand, sim) => `c${String(cand).padStart(2, '0')}_${sim}`

export async function loadAll() {
  const areas = await optional(fetchJSON('areas.json'), { hebbal: { bbox: BBOXES.hebbal, scenarios: true } })
  const bbox = areas[AREA]?.bbox || BBOXES[AREA]
  if (!bbox) throw new Error(`area "${AREA}" has not been exported yet`)
  const empty = { type: 'FeatureCollection', features: [] }
  const [roads, buildings, zones, construction, candidates, edgeStats, scenarios, live, noise, parallel, traffic, combos] = await Promise.all([
    getJSON('roads.geojson'),
    getJSON('buildings.geojson'),
    // zones = obstacles + kind (water/park/institutional); older exports only have obstacles.geojson
    optional(getJSON('zones.geojson').catch(() => getJSON('obstacles.geojson')), empty),
    optional(getJSON('construction.geojson'), empty),
    // the rest exists only once the simulation pipeline has run for this area
    optional(getJSON('candidates.geojson'), empty),
    optional(getJSON('edge_stats.json'), {}),
    optional(getJSON('scenarios.json'), {}),
    optional(getJSON('live_traffic.json'), null),
    // repeated runs over several SUMO seeds (urban.noise), per candidate variant (1 lane 40 km/h, 2 lanes 60 km/h, ...)
    optional(getJSON('noise.json'), {}),
    // Phase 5 benchmark (urban.parallel): one row per worker count
    optional(getJSON('parallel.json'), null),
    // vehicle trajectories for the animation (urban.fcd): the list only; runs load on demand
    optional(getJSON('traffic.json'), null),
    // sets of roads built together (urban.combos)
    optional(getJSON('combos.json'), null),
  ])

  // Join scenario results to candidate geometry through (u, v), as the contract prefers.
  // screening results: macro (deterministic marouter assignment) when exported, else the older meso screen.
  // Internally the screening result stays under the key "meso"; `screen` says which model produced it, for labels
  // and for the per-road stats file names (scenario_stats/base_<screen>.json).
  const screen = scenarios.macro ? 'macro' : 'meso'
  const meso = new Map((scenarios[screen] || []).map(r => [candKey(r.u, r.v), r]))
  const micro = new Map((scenarios.micro || []).map(r => [candKey(r.u, r.v), r]))
  // ranking happens in App.jsx, because it depends on the user's scoring weights

  const selected = candidates.features
    .filter(f => f.properties.status === 'selected')
    .map(f => {
      const key = candKey(f.properties.u, f.properties.v)
      const c = { key, feature: f, props: f.properties, meso: meso.get(key), micro: micro.get(key) }
      const num = c.meso?.cand ?? c.micro?.cand
      // default variant first, then stronger ones; each entry = that variant's summary for this candidate
      c.noise = Object.entries(noise).filter(([, v]) => v.cands?.[num])
        .sort(([, a], [, b]) => a.lanes - b.lanes || a.kmh - b.kmh)
        .map(([id, v]) => ({ id, label: v.label, sim: v.sim, seeds: v.seeds, baseline: v.baseline, ...v.cands[num] }))
      return c
    })
  const others = candidates.features.filter(f => f.properties.status !== 'selected')

  return { areas, bbox, roads, buildings, zones, construction, edgeStats, selected, others, live, noise, parallel, screen, traffic, combos,
           baseline: scenarios.baseline || {}, hasMicro: micro.size > 0, hasSim: Object.keys(edgeStats).length > 0 }
}

// Per-edge stats for the before/after comparison. Both sides come from the same simulator (meso vs meso, micro vs
// micro), because meso and micro baselines differ on their own.
export async function loadComparison(cand, sim) {
  const [before, after] = await Promise.all([getJSON(`scenario_stats/base_${sim}.json`),
                                             getJSON(`scenario_stats/${runName(cand, sim)}.json`)])
  return { before, after }
}
