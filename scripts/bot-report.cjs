'use strict';

// Keep the full replay in the JSON export. The report only embeds what its reader uses.
function reportData(data) {
  const texts = [], indices = new Map();
  function index(value) {
    const text = String(value ?? '');
    if (!indices.has(text)) {
      indices.set(text, texts.length);
      texts.push(text);
    }
    return indices.get(text);
  }
  function decision(d = {}) {
    return {choice:index(d.choice), reason:index(d.reason), target:d.target || null};
  }
  const games = data.games.map(game => ({
    id:game.id, seed:game.seed, result:game.result,
    rounds:game.rounds.map(round => ({
      round:round.round, opening:round.opening, faces:round.faces, canAttack:round.canAttack,
      allDefend:round.allDefend, outcome:round.outcome, eliminated:round.eliminated, remaining:round.remaining,
      reports:(round.abilityOutcomes || []).map(r => index(r.text)),
      seats:round.seats.map(s => ({
        role:s.role, character:s.character, light:s.light, dark:s.dark, die:s.die,
        status:s.usesAbility ? 'used' : s.canAbility ? 'held' : 'unavailable',
        abilityReason:index(s.canAbility || s.usesAbility ? s.strategy.reason : s.abilityReason),
        fortune:decision(s.fortune), strategy:decision(s.strategy), combat:decision(s.combat)
      }))
    }))
  }));
  return {games,texts};
}

function showReport(data) {
  const $ = id => document.getElementById(id);
  const names = {sun:'日位', moon:'月位', star:'星位', fool:'愚者', temperance:'节制', magician:'魔术师'};
  const statuses = {used:'发动', held:'可用但保留', unavailable:'不可用'};
  const characters = ['fool','temperance','magician'];
  const escape = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const name = id => names[id] || id || '—';
  const text = id => data.texts[id] || '未记录原因';
  const rate = (n,total) => total ? (100*n/total).toFixed(1)+'%' : '—';
  const fraction = (n,total) => '<strong>'+rate(n,total)+'</strong><small>'+n+' / '+total+'</small>';
  const games = data.games, rounds = games.flatMap((game,gi) => game.rounds.map(round => ({gi,round})));
  const finished = games.filter(g => g.result);
  const terminalLoss = finished.filter(g => g.result.type === 'loss').length;
  const duels = games.filter(g => g.rounds.some(r => r.seats.length === 2)).length;
  $('overall').textContent = rate(duels,games.length);
  $('matches').textContent = duels+' / '+games.length+' 局进入两席对决';
  $('sample').textContent = games.length+' 局对测，'+rounds.length+' 个回合。最终无人留在场上的有 '+terminalLoss+' 局（'+rate(terminalLoss,finished.length)+'）。';
  const attackable = rounds.filter(x => x.round.canAttack.length);
  const locked = rounds.filter(x => !x.round.canAttack.length);
  function stratum(label,group) {
    const defend = group.filter(x => x.round.allDefend).length;
    const losses = group.filter(x => x.round.outcome?.type === 'loss').length;
    return '<tr><th scope="row">'+label+'</th><td>'+group.length+'</td><td>'+fraction(defend,group.length)+'</td><td>'+fraction(losses,group.length)+'</td></tr>';
  }
  $('rates').innerHTML = stratum('至少一席可进攻',attackable)
    +stratum('三席均锁攻',locked.filter(x => x.round.seats.length === 3))
    +stratum('剩余两席均锁攻',locked.filter(x => x.round.seats.length === 2));
  function tally(values) {
    const counts = new Map();
    for (const value of values) counts.set(value,(counts.get(value) || 0)+1);
    return [...counts].sort((a,b) => b[1]-a[1] || String(a[0]).localeCompare(String(b[0]),'zh'));
  }
  function reasons(values) {
    if (!values.length) return '<p>当前条件下没有记录。</p>';
    return '<ul class="reasons">'+tally(values).map(([why,n]) =>
      '<li><button type="button" data-reason="'+escape(why)+'" title="查看此原因对应的回合"><span>'+escape(why)+'</span><b>'+n+' 次 ›</b></button></li>').join('')+'</ul>';
  }
  const defensiveReasons = attackable.filter(x => x.round.allDefend)
    .flatMap(({round}) => round.seats.filter(s => round.canAttack.includes(s.role)).map(s => text(s.combat.reason)));
  $('defense').innerHTML = reasons(defensiveReasons);
  const seats = rounds.flatMap(x => x.round.seats);
  $('usage').innerHTML = characters.map(char => {
    const own = seats.filter(s => s.character === char);
    return '<tr><th scope="row">'+name(char)+'</th>'+Object.keys(statuses).map(k => '<td>'+own.filter(s => s.status === k).length+'</td>').join('')+'</tr>';
  }).join('');
  function updateReasons() {
    const matches = seats.filter(s => s.character === $('person').value && s.status === $('status').value);
    $('motives').innerHTML = reasons(matches.map(s => text(s.abilityReason)));
  }
  $('person').onchange = $('status').onchange = updateReasons;
  updateReasons();

  function ending(round) {
    const result = round.outcome;
    const eliminated = round.eliminated.length ? round.eliminated.map(name).join('、')+'达到 4 黑暗出局。' : '';
    if (!result) return eliminated + round.remaining.map(name).join('、')+'继续下一回合。';
    if (result.type === 'loss') return eliminated+'场上已无存活席，本局无人获胜。';
    return eliminated + result.roles.map(name).join('、') + (result.type === 'tie' ? '同轮达到 7 光辉，并列获胜。'
      : round.remaining.length === 1 ? '成为最后一席，获胜。' : '达到 7 光辉，获胜。');
  }
  function renderDecision(d) {
    return '<b>'+escape(data.texts[d.choice] || '—')+'</b>'+(d.target ? '<em> → '+escape(name(d.target))+'</em>' : '')+
      '<p>'+escape(text(d.reason))+'</p>';
  }
  let current = 0, filtered = [], reasonFilter = null;
  function drawRound() {
    const count = filtered.length;
    $('prev').disabled = !count || current <= 0;
    $('next').disabled = !count || current >= count-1;
    $('position').textContent = count ? (current+1)+' / '+count : '0 / 0';
    if (!count) { $('round').innerHTML = '<p>当前筛选下没有回合。</p>'; return; }
    const {gi,round:r} = filtered[current], game = games[gi];
    const countLabel = r.seats.length === 2 ? '两席' : '三席';
    const fighters = r.canAttack.length ? r.canAttack.map(name).join('、')+'可攻' : countLabel+'均锁攻';
    const reports = r.reports.map(id => '<p>'+escape(text(id))+'</p>').join('');
    const rows = r.seats.map(s => {
      const face = r.faces?.[s.role] ?? '—', opening = r.opening?.[s.role] ?? '—';
      return '<article class="seat"><h4>'+escape(name(s.role))+' · '+escape(name(s.character))+'</h4>'+
        '<p class="meta">开骰 '+escape(opening)+'　落定 '+escape(face)+'　有效 '+escape(s.die)+'</p>'+
        '<p class="meta">'+escape(s.light)+' 光辉 · '+escape(s.dark)+' 黑暗</p>'+
        '<dl><dt>运势</dt><dd>'+renderDecision(s.fortune)+'</dd><dt>战术</dt><dd>'+renderDecision(s.strategy)+'</dd>'+
        '<dt>本领</dt><dd>'+statuses[s.status]+(s.status === 'unavailable' ? ' · '+escape(text(s.abilityReason)) : '')+'</dd>'+
        '<dt>攻防</dt><dd>'+renderDecision(s.combat)+'</dd></dl></article>';
    }).join('');
    $('round').innerHTML = '<header class="round-head"><h3>第 '+escape(game.id)+' 局 · 第 '+escape(r.round)+' 回合</h3>'+
      '<small>种子 '+escape(game.seed)+'</small></header><p>'+escape(fighters)+'　·　'+(r.allDefend ? countLabel+'全防' : '有人进攻')+'</p>'+
      '<div class="seat-grid">'+rows+'</div><aside><b>本轮结果</b><p>'+escape(ending(r))+'</p>'+reports+'</aside>';
  }
  function filter(resetGame) {
    const a = $('attack').value, d = $('defend').value;
    const matches = rounds.filter(({round:r}) =>
      (a === 'any' || (a === 'yes') === Boolean(r.canAttack.length)) &&
      (d === 'any' || (d === 'yes') === r.allDefend) &&
      (!reasonFilter || reasonFilter.matches(r)));
    const present = [...new Set(matches.map(r => r.gi))];
    if (resetGame) {
      const previous = $('game').value;
      $('game').innerHTML='<option value="">全部对局</option>'+present.map(gi =>
        '<option value="'+gi+'">第 '+escape(games[gi].id)+' 局</option>').join('');
      if (previous !== '' && present.includes(Number(previous))) $('game').value=previous;
    }
    const chosen = $('game').value;
    filtered = chosen === '' ? matches : matches.filter(x => x.gi === Number(chosen));
    current = 0; drawRound();
  }
  $('attack').onchange = $('defend').onchange = () => filter(true);
  $('game').onchange = () => filter(false);
  function showRelated(event) {
    const why = event.target.closest('[data-reason]')?.dataset.reason;
    if (!why) return;
    const defense = event.currentTarget.id === 'defense';
    const character = $('person').value, status = $('status').value;
    reasonFilter = {matches:r => defense
      ? r.allDefend && r.seats.some(s => r.canAttack.includes(s.role) && text(s.combat.reason) === why)
      : r.seats.some(s => s.character === character && s.status === status && text(s.abilityReason) === why)};
    $('attack').value = defense ? 'yes' : 'any';
    $('defend').value = defense ? 'yes' : 'any';
    $('game').value = '';
    $('reason-label').textContent=(defense?'可攻仍守':name(character)+' · '+statuses[status])+'　'+why;
    $('reason-filter').hidden=false;
    filter(true);
    $('review-title').focus();
  }
  $('defense').onclick = $('motives').onclick = showRelated;
  $('clear-reason').onclick = () => {
    reasonFilter = null; $('reason-filter').hidden=true; filter(true); $('attack').focus();
  };
  $('prev').onclick = () => { if (current > 0) {current--;drawRound();} };
  $('next').onclick = () => { if (current+1 < filtered.length) {current++;drawRound();} };
  filter(true);
}

function renderReport(data) {
  const packed = JSON.stringify(reportData(data)).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>日月星 · 三席 AI 对测</title>
<style>
:root{color-scheme:dark;--bg:#101d26;--panel:#192832;--line:#42504f;--paper:#f1e9d7;--dim:#bcc7c5;--gold:#e5c389}*{box-sizing:border-box}
body{margin:0;color:var(--paper);background:var(--bg);font:16px/1.55 system-ui,"Microsoft YaHei",sans-serif}
main{max-width:1040px;margin:auto;padding:32px clamp(16px,4vw,48px) 50px}h1,h2,h3,h4{font-family:Georgia,"Songti SC",SimSun,serif;line-height:1.3}h1{font-size:clamp(30px,5vw,46px);margin:0 0 7px}h2{font-size:24px;margin:0 0 12px}h3,h4{margin:0}
p{margin:5px 0 12px}section{border-top:1px solid var(--line);padding:24px 0}.hero{display:flex;align-items:end;justify-content:space-between;gap:16px;padding-bottom:20px}.hero p{color:var(--dim)}
.metric{display:grid;text-align:right;line-height:1.2}.metric strong{font:500 clamp(32px,6vw,58px) Georgia,serif;color:var(--gold)}.metric span,small,.meta{color:var(--dim);font-size:13px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid var(--line);padding:9px 7px;text-align:right}th:first-child{text-align:left}thead{font-size:14px;color:var(--dim)}tbody th{font-weight:550}td small{display:block}td strong{color:var(--gold)}
details{margin-top:12px}summary{cursor:pointer;color:var(--gold)}.reasons{list-style:none;padding:0;margin:8px 0;max-height:19em;overflow:auto}.reasons li{display:flex;justify-content:space-between;gap:18px;border-bottom:1px solid #34434a;padding:6px 0}.reasons b{white-space:nowrap}.controls{display:flex;flex-wrap:wrap;align-items:end;gap:8px 16px;margin:10px 0}label{display:grid;font-size:13px;color:var(--dim);gap:2px}
button,select{font:inherit;font-size:14px;color:var(--paper);background:var(--panel);border:1px solid #66716b;border-radius:4px;min-height:38px;padding:4px 9px}button{cursor:pointer}button:disabled{opacity:.4;cursor:default}button:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.reasons li{padding:0}.reasons li button{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;border:0;border-radius:0;padding:7px 4px;background:transparent;width:100%}.reasons li button:hover{background:var(--panel)}.reasons li b,#reason-label{color:var(--gold)}
.pager{display:flex;align-items:center;gap:10px;margin-left:auto}.pager span{font:14px ui-monospace,monospace}.round-head{display:flex;justify-content:space-between;gap:10px;align-items:center}
#round{background:var(--panel);padding:16px;border-radius:6px}.seat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.seat{border-top:2px solid var(--gold);padding-top:10px}.seat:nth-child(2){border-color:#8ac1bf}.seat:nth-child(3){border-color:#bcadd1}.seat h4{font-size:18px}.meta{margin:3px 0}
dl{margin:10px 0}dt{font-size:13px;color:var(--dim);margin-top:6px}dd{margin:0}dd p{font-size:14px;color:#d0d8d4;margin:2px 0 9px}em{font-style:normal;color:var(--gold)}aside{border-top:1px solid var(--line);padding-top:9px}
@media(max-width:640px){main{padding:18px 12px 32px}.hero{align-items:start}.seat-grid{grid-template-columns:1fr}.seat{padding:8px 2px}.pager{margin:4px 0}th,td{padding:7px 3px;font-size:13px}.round-head{flex-wrap:wrap}.metric span{max-width:8em}h2{font-size:21px}}
</style><main><header class="hero"><div><h1>三席 AI 对测</h1><p id="sample"></p></div><div class="metric"><strong id="overall"></strong><span id="matches"></span></div></header>
<section><h2>全防发生在哪些回合</h2><p>按战术生效后的进攻资格分组。全防率和无人存活率均按该组回合数计算。无人存活指所有在场席在该回合同时出局。</p>
<table><thead><tr><th>攻防窗口</th><th>回合数</th><th>全防率</th><th>无人存活率</th></tr></thead><tbody id="rates"></tbody></table>
<details><summary>可攻却全防时，AI 选择防守的理由</summary><div id="defense"></div></details></section>
<section><h2>本领如何使用</h2><p>每名人物每回合计一次。「不可用」包括已消耗本局机会和当前局面不符。</p><table><thead><tr><th>人物</th><th>发动</th><th>可用但保留</th><th>不可用</th></tr></thead><tbody id="usage"></tbody></table>
<details><summary>按人物查看决策原因与次数</summary><div class="controls"><label>人物<select id="person"><option value="fool">愚者</option><option value="temperance">节制</option><option value="magician">魔术师</option></select></label>
<label>本领决策<select id="status"><option value="used">发动</option><option value="held">可用但保留</option><option value="unavailable">不可用</option></select></label></div><div id="motives"></div></details></section>
<section><h2 id="review-title" tabindex="-1">逐回合复盘</h2><div id="reason-filter" hidden><span id="reason-label"></span> <button type="button" id="clear-reason">清除原因筛选</button></div><div class="controls"><label>可进攻席位<select id="attack"><option value="any">不限</option><option value="yes">至少一席可攻</option><option value="no">在场席均锁攻</option></select></label>
<label>实际攻防<select id="defend"><option value="any">不限</option><option value="yes">只看全防</option><option value="no">只看有人进攻</option></select></label><label>对局<select id="game"></select></label>
<div class="pager"><button id="prev" type="button">上一回合</button><span id="position" aria-live="polite"></span><button id="next" type="button">下一回合</button></div></div><div id="round"></div></section>
<section><h2>如何读这份复盘</h2><p>可攻仍守的理由来自 AI 做决定时的策略。强制防守按场上人数单列，可用于比较锁攻和全防惩罚在三人局与两人局的影响。</p></section>
</main><script type="application/json" id="data">${packed}</script><script>(${showReport.toString()})(JSON.parse(document.getElementById('data').textContent));</script></html>`;
}

module.exports = renderReport;
module.exports.renderReport = renderReport;
