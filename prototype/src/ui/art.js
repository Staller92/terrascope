/* ═══ КАРТИНКИ ═══ сборка кладёт их прямо в страницу, поэтому игра открывается и без интернета */
const $ = id => document.getElementById(id);
T.img = {}; T.tex = {};
T.loadArt = async () => {
  await Promise.all(Object.entries(ART).map(([k, src]) => new Promise(ok => { const i = new Image(); i.onload = i.onerror = () => { T.img[k] = i; ok(); }; i.src = src; })));
  for (const k of ['loam', 'red', 'sand', 'shale', 'lime', 'base', 'iron', 'copper', 'gold', 'diamond', 'uranium']) { const i = T.img['t_' + k] || T.img['o_' + k], n = i.naturalWidth || 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); let d; try { x.drawImage(i, 0, 0, n, n); d = x.getImageData(0, 0, n, n).data; } catch (e) { d = null; } if (!d || !d[3]) { const q = { loam: [96, 78, 62], red: [128, 58, 44], sand: [178, 142, 92], shale: [104, 100, 102], lime: [168, 150, 122], base: [54, 52, 58], iron: [120, 40, 24], copper: [70, 110, 80], gold: [214, 190, 140], diamond: [120, 130, 140], uranium: [150, 160, 60] }[k]; d = new Uint8ClampedArray(n * n * 4); for (let p = 0; p < n * n; p++) { const v = .85 + .3 * T.hash(p, 3); d.set([q[0] * v, q[1] * v, q[2] * v, 255], p * 4); } } T.tex[k] = { d, n }; }
};
