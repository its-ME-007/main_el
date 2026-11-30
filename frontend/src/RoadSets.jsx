// Sets of candidate roads built together (backend urban.combos, data/<area>/combos.json).
// macro = greedy search, one row per tried set, `kept` = the best set at each step; micro = the final set, one row per seed.
const signed = (v, d = 1) => v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}`

// mean, sd, verdict over seeds (same rule as urban.noise: |mean| > 2 standard errors, n > 2)
function summarize(rows) {
  const n = rows.length, mean = k => rows.reduce((s, r) => s + r[k], 0) / n
  const dT = mean('dT'), sd = Math.sqrt(rows.reduce((s, r) => s + (r.dT - dT) ** 2, 0) / Math.max(1, n - 1))
  const real = n > 2 && Math.abs(dT) > 2 * sd / Math.sqrt(n)
  return { n, dT, sd, score: mean('score'), vph: mean('cand_vph'), real }
}

export default function RoadSets({ combos, selected, singles, onPick }) {
  const kept = (combos.macro || []).filter(r => r.kept)
  const micro = {}
  for (const r of combos.micro || []) (micro[r.set] ||= []).push(r)
  // best single road on the micro check, to compare the set against
  const best = singles.filter(c => c.seed?.verdict === 'real effect').sort((a, b) => b.seed.score - a.seed.score)[0]
  return (
    <div className="sets">
      <p className="muted small rank-note">Roads built together. Greedy search on the macro screen: each step keeps the
        best set and tries adding one more road. Synergy &gt; 0 = the roads help each other, &lt; 0 = they compete.
        Click a set to show its roads.</p>
      {Object.entries(micro).map(([name, rows]) => {
        const s = summarize(rows)
        return (
          <div key={name} className={`set-card ${selected === name ? 'active' : ''}`} onClick={() => onPick(name)}>
            <div className="row"><b>{name.replaceAll('+', ' + ')}</b>
              <em className={`tag ${s.real ? (s.dT > 0 ? 'ok' : 'fail') : ''}`}>{s.real ? 'real effect' : 'within noise'}</em></div>
            <div className="small">Micro check, {s.n} seeds: delay <b className={s.dT > 0 ? 'good' : 'bad'}>{signed(s.dT)} ± {s.sd.toFixed(1)} %</b>,
              score <b className={s.score > 0 ? 'good' : 'bad'}>{signed(s.score)}</b>, {Math.round(s.vph)} veh/h on the new roads</div>
            {best && <div className="muted small">Best single road: {best.name} {signed(best.seed.dT)} %, score {signed(best.seed.score)}
              {' '}→ the set is {s.score > best.seed.score ? 'better' : 'not better'}</div>}
          </div>
        )
      })}
      <table className="set-steps small">
        <thead><tr><th>Step</th><th>Set (macro)</th><th>ΔT %</th><th>ΔQ %</th><th>Synergy</th><th>Score</th></tr></thead>
        <tbody>{kept.map(r => (
          <tr key={r.set} className={selected === r.set ? 'active' : ''} onClick={() => onPick(r.set)}>
            <td>{r.step}</td><td>{r.set.replaceAll('+', ' + ')}</td><td>{signed(r.dT)}</td><td>{signed(r.dQ)}</td>
            <td className={r.synergy > 0 ? 'good' : r.synergy < 0 ? 'bad' : ''}>{signed(r.synergy, 2)}</td><td>{signed(r.score)}</td>
          </tr>))}
        </tbody>
      </table>
      <p className="muted small">Map colours show single-road results; per-road traffic for a whole set is not exported.</p>
    </div>
  )
}
