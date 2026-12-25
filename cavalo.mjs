// Desenha um cavalo de xadrez que captura os dias com commits, sempre em lances válidos (em L).
// Uso: GITHUB_TOKEN=... node cavalo.mjs <usuario> <arquivo.svg>
import { writeFileSync } from 'node:fs';
const [usuario = 'Lucas-Moreschi', saida = 'cavalo.svg'] = process.argv.slice(2);
const resposta = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    query: 'query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{weeks{contributionDays{weekday contributionLevel}}}}}}',
    variables: { u: usuario },
  }),
});
const dados = await resposta.json();
if (!dados.data?.user) throw new Error(`GitHub não devolveu os commits: ${JSON.stringify(dados)}`);
const cal = dados.data.user.contributionsCollection.contributionCalendar;
const P = 16, M = 12, W = cal.weeks.length, H = 7, PASSO = 0.22;
const R = { FIRST_QUARTILE: 2.6, SECOND_QUARTILE: 3.7, THIRD_QUARTILE: 4.8, FOURTH_QUARTILE: 6 };
const id = (x, y) => x * H + y, vivos = new Map(), casas = new Set();
cal.weeks.forEach((s, x) => s.contributionDays.forEach(d => {
  casas.add(id(x, d.weekday));
  if (R[d.contributionLevel]) vivos.set(id(x, d.weekday), R[d.contributionLevel]);
}));
const L = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const viz = n => { const x = Math.floor(n / H), y = n % H;
  return L.map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && b < H && a < W && casas.has(id(a, b))).map(([a, b]) => id(a, b)); };
const falta = new Set(vivos.keys()), rota = [Math.min(...casas)], hora = new Map();
const pisa = n => { if (falta.delete(n)) hora.set(n, rota.length - 1); };
pisa(rota[0]);
while (falta.size) { // busca em largura até o alvo mais perto; no empate, o mais à esquerda
  const ini = rota.at(-1), pai = new Map([[ini, null]]); let borda = [ini], alvo = null;
  while (borda.length && alvo === null) {
    const prox = [];
    for (const n of borda) for (const v of viz(n)) if (!pai.has(v)) { pai.set(v, n); prox.push(v); }
    const c = prox.filter(n => falta.has(n)).sort((a, b) => a - b); if (c.length) alvo = c[0]; borda = prox;
  }
  if (alvo === null) break;
  const cam = []; for (let n = alvo; n !== ini; n = pai.get(n)) cam.unshift(n);
  for (const n of cam) { rota.push(n); pisa(n); }
}
const lances = rota.length - 1, dur = +(lances * PASSO + 3).toFixed(2), t = s => +(s / dur).toFixed(5);
const px = n => M + Math.floor(n / H) * P + P / 2, py = n => M + (n % H) * P + P / 2;
let s = '';
for (const n of casas) s += `<rect x="${px(n) - 8}" y="${py(n) - 8}" width="16" height="16" fill="${(Math.floor(n / H) + n % H) % 2 ? '#2B5A86' : '#224A70'}"/>`;
for (const [n, r] of vivos) s += `<circle cx="${px(n)}" cy="${py(n)}" r="${r}" fill="#F2B632">${hora.has(n) ? `<animate attributeName="opacity" calcMode="discrete" values="1;0" keyTimes="0;${Math.max(t(hora.get(n) * PASSO), 0.0001)}" dur="${dur}s" repeatCount="indefinite"/>` : ''}</circle>`;
const v = [], k = [];
rota.forEach((n, i) => { const q = `${px(n)} ${py(n)}`; v.push(q); k.push(t(i * PASSO)); if (i < lances) { v.push(q); k.push(t(i * PASSO + PASSO * 0.4)); } });
v.push(v.at(-1)); k.push(1);
const LW = W * P + 2 * M, LH = H * P + 2 * M;
writeFileSync(saida, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LW} ${LH}" width="${LW}" height="${LH}" role="img" aria-label="Um cavalo de xadrez captura os dias com commits do último ano"><rect width="${LW}" height="${LH}" rx="8" fill="#153554"/>${s}<g transform="translate(${v[0]})"><animateTransform attributeName="transform" type="translate" values="${v.join(';')}" keyTimes="${k.join(';')}" dur="${dur}s" repeatCount="indefinite"/><g transform="scale(.56) translate(-21 -22)"><path d="M12 38H35C35 25 34 13 22 9L20 4L16 10C11 13 9 19 6 24C5 27 8 30 11 28L17 24C19 24 21 23 22 21C22 28 13 29 12 38Z" fill="#fff" stroke="#0F2438" stroke-width="2.6" stroke-linejoin="round"/><circle cx="17" cy="15.5" r="1.7" fill="#0F2438"/></g></g></svg>`);
const ok = rota.every((n, i) => !i || viz(rota[i - 1]).includes(n));
console.log({ dias: vivos.size, capturados: hora.size, lances, dur, todosEmL: ok });
