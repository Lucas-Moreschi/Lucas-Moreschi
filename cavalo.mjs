// Desenha o gráfico de commits do GitHub com peões e um cavalo que captura todos eles,
// sempre em lances válidos (em L).
// Uso: GITHUB_TOKEN=... node cavalo.mjs <usuario> <arquivo.svg>
import { writeFileSync } from 'node:fs';

const [usuario = 'Lucas-Moreschi', saida = 'cavalo.svg'] = process.argv.slice(2);

const SEMANAS = 26;
const CASA = 22; // tamanho de cada casa, em pixels
const TOPO = 24; // espaço para os nomes dos meses
const LANCE = 0.48; // segundos por lance
const NIVEIS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const VERDES = ['', '#157A3C', '#22A34E', '#35D068', '#9BF7B4'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SALTOS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const PEAO = 'M-8 10H8C8 5 4 4 3 -1H5V-3H3A5 5 0 1 0 -3 -3H-5V-1H-3C-4 4 -8 5 -8 10Z';
const CAVALO = 'M12 38H35C35 25 34 13 22 9L20 4L16 10C11 13 9 19 6 24C5 27 8 30 11 28L17 24C19 24 21 23 22 21C22 28 13 29 12 38Z';

async function buscarSemanas() {
  const resposta = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{weeks{contributionDays{date weekday contributionLevel}}}}}}',
      variables: { u: usuario },
    }),
  });
  const { data, ...erro } = await resposta.json();
  if (!data?.user) throw new Error(`O GitHub não devolveu os commits: ${JSON.stringify(erro)}`);
  return data.user.contributionsCollection.contributionCalendar.weeks.slice(-SEMANAS);
}

// Cada casa é um número: semana * 7 + dia da semana.
const semanas = await buscarSemanas();
const nivel = new Map(semanas.flatMap((semana, s) =>
  semana.contributionDays.map((dia) => [s * 7 + dia.weekday, NIVEIS.indexOf(dia.contributionLevel)])));

function vizinhas(casa) {
  const semana = Math.floor(casa / 7), dia = casa % 7;
  return SALTOS.map(([a, b]) => [semana + a, dia + b])
    .filter(([s, d]) => s >= 0 && d >= 0 && d < 7 && nivel.has(s * 7 + d))
    .map(([s, d]) => s * 7 + d);
}

// Busca em largura: menor caminho até o peão mais próximo. No empate, o mais à esquerda.
function caminhoAtePeao(inicio, peoes) {
  const anterior = new Map([[inicio, null]]);
  let borda = [inicio];
  while (borda.length) {
    const proxima = [];
    for (const casa of borda) for (const v of vizinhas(casa)) {
      if (!anterior.has(v)) { anterior.set(v, casa); proxima.push(v); }
    }
    const [alvo] = proxima.filter((casa) => peoes.has(casa)).sort((a, b) => a - b);
    if (alvo !== undefined) {
      const caminho = [];
      for (let casa = alvo; casa !== inicio; casa = anterior.get(casa)) caminho.unshift(casa);
      return caminho;
    }
    borda = proxima;
  }
  return null;
}

const peoes = new Set([...nivel].filter(([, n]) => n > 0).map(([casa]) => casa));
const total = peoes.size;
const rota = [Math.min(...nivel.keys())];
const captura = new Map(); // casa -> número do lance em que o peão sai
const pisar = (casa) => { if (peoes.delete(casa)) captura.set(casa, rota.length - 1); };
pisar(rota[0]);
while (peoes.size) {
  const caminho = caminhoAtePeao(rota.at(-1), peoes);
  if (!caminho) break;
  for (const casa of caminho) { rota.push(casa); pisar(casa); }
}

const lances = rota.length - 1;
const duracao = +((lances + 6) * LANCE).toFixed(2); // seis pulinhos no lugar antes de recomeçar
const tempo = (lance) => +((lance * LANCE) / duracao).toFixed(5);
const repete = `dur="${duracao}s" repeatCount="indefinite"`;
const x = (casa) => Math.floor(casa / 7) * CASA + CASA / 2;
const y = (casa) => TOPO + (casa % 7) * CASA + CASA / 2;

const texto = (tx, ty, t, ancora = 'start') =>
  `<text x="${tx}" y="${ty}" text-anchor="${ancora}" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="12" fill="#8b949e">${t}</text>`;
const quadrado = (cx, cy, cor) => `<rect x="${cx - 9.5}" y="${cy - 9.5}" width="19" height="19" rx="4" ${cor}/>`;
const desenharDia = (cx, cy, n, animacao = '') => quadrado(cx, cy, 'fill="#8b949e" fill-opacity=".16"') + (n
  ? `<g>${quadrado(cx, cy, `fill="${VERDES[n]}"`)}<path transform="translate(${cx} ${cy}) scale(.8)" d="${PEAO}" fill="#fff" stroke="#0B3D20" stroke-width="1.6" stroke-linejoin="round"/>${animacao}</g>`
  : '');
const sumir = (casa) => captura.has(casa)
  ? `<animate attributeName="opacity" calcMode="discrete" values="1;0" keyTimes="0;${Math.max(tempo(captura.get(casa)), 0.0001)}" ${repete}/>`
  : '';

function desenharMeses() {
  const mes = semanas.map((s) => Number(s.contributionDays[0].date.slice(5, 7)) - 1);
  return mes.map((m, s) => (m !== mes[s - 1] && mes[s + 1] === m && mes[s + 2] === m ? texto(s * CASA + 2, 14, MESES[m]) : '')).join('');
}

function desenharLegenda(largura, altura) {
  const ly = altura - 11, lx = largura - 34 - 5 * CASA;
  return texto(lx - 4, ly + 4, 'Menos', 'end') + texto(largura - 2, ly + 4, 'Mais', 'end')
    + NIVEIS.map((_, n) => desenharDia(lx + CASA / 2 + n * CASA, ly, n)).join('');
}

function desenharCavalo() {
  const posicoes = [], tempos = [];
  rota.forEach((casa, i) => {
    const p = `${x(casa)} ${y(casa)}`;
    posicoes.push(p); tempos.push(tempo(i));
    if (i < lances) { posicoes.push(p); tempos.push(tempo(i + 0.45)); } // parado antes de pular
  });
  posicoes.push(posicoes.at(-1)); tempos.push(1);
  const c = CASA * 1.25;
  return `<g><animateTransform attributeName="transform" type="translate" values="${posicoes.join(';')}" keyTimes="${tempos.join(';')}" ${repete}/>`
    + `<ellipse cy="${c * 0.36}" rx="${c * 0.32}" ry="${c * 0.1}" fill="#000" opacity=".35"/>`
    + `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 ${-c * 0.6};0 0" keyTimes="0;.45;.725;1" calcMode="spline" keySplines="0 0 1 1;.2 .6 .4 1;.6 0 .8 .4" dur="${LANCE}s" repeatCount="indefinite"/>`
    + `<g transform="scale(.8) translate(-21 -25)"><path d="${CAVALO}" fill="#fff" stroke="#0F2438" stroke-width="2.6" stroke-linejoin="round"/><circle cx="17" cy="15.5" r="1.7" fill="#0F2438"/></g></g></g>`;
}

const largura = SEMANAS * CASA, altura = TOPO + 7 * CASA + 26;
const dias = [...nivel].map(([casa, n]) => desenharDia(x(casa), y(casa), n, sumir(casa))).join('');
writeFileSync(saida, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" width="${largura}" height="${altura}" role="img" aria-label="Gráfico de commits dos últimos seis meses, com um cavalo de xadrez capturando os peões">${desenharMeses()}${dias}${desenharLegenda(largura, altura)}${desenharCavalo()}</svg>\n`);

const validos = rota.every((casa, i) => !i || vizinhas(rota[i - 1]).includes(casa));
if (!validos || captura.size !== total) throw new Error('O cavalo fez um lance inválido ou deixou peões para trás');
console.log({ peoes: total, lances, duracao });
