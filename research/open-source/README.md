# Открытый код на примете

| Проект | Что умеет | Лицензия | Трудность | Нам |
|---|---|---|---|---|
| [SebLague/Hydraulic-Erosion](https://github.com/SebLague/Hydraulic-Erosion) | размыв склонов каплями, C# | MIT | средняя: переписать на Python | горы и русла в Blender |
| [weigert/SimpleHydrology](https://github.com/weigert/SimpleHydrology/blob/master/README.md) | реки и озёра вместе с размывом, C++ | MIT | высокая | настоящая речная сеть |
| [ctkrug/erosion](https://github.com/ctkrug/erosion) | капли в браузере, WebGL 2 | MIT | низкая | быстрая проба формы |
| [THREE.Terrain](https://libraries.io/bower/THREE.Terrain) | набор генераторов рельефа для Three.js r160+ | MIT | низкая | сравнение в турнире |
| [LoopStructural](https://pypi.org/project/LoopStructural/) | недра неявными функциями, Python | проверить перед использованием | высокая | сверка наших слоёв, не для игры |
| [GemPy](https://pypi.org/project/gempy/2.3.2) | то же | проверить перед использованием | высокая | как выше |
| [pynoddy](https://github.com/cgre-aachen/pynoddy) | недра из событий | авторы меняют лицензию, **код не брать** | высокая | только идея |
| [kosmos](https://github.com/kaylendog/kosmos) | рельеф на Rust и WebGPU | GPL-3.0, **в игру нельзя** | | не берём |

## Данные рельефа
[Copernicus DEM GLO-30](https://dataspace.copernicus.eu/node/1306): весь мир, шаг 30 м, бесплатно. При распространении нужна [подпись о владельце](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30_2024_1). Годится как основа для гор: настоящая форма, дальше размыв и свет наши.
