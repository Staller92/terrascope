"""Готовые фотосканы природы с Poly Haven (лицензия CC0, https://polyhaven.com/license): скалы, земля, ели, небо для света.
В репозиторий они не кладутся: этот скрипт скачивает их по списку в art/cache/polyhaven/<имя>/.
python3 art/blender/fetch_assets.py          скачать всё по списку
python3 art/blender/fetch_assets.py --list   только показать размеры"""
import json
import os
import subprocess
import sys

API, HOME = 'https://api.polyhaven.com', os.path.join(os.path.dirname(__file__), '..', 'cache', 'polyhaven')
# что берём: модели (glTF с картинками 1k), плитки (2k jpg: цвет, нормаль, шероховатость, высота), небо (2k hdr)
# большие ели с Poly Haven (fir_tree_01, pine_tree_01) весят по полгигабайта и больше: берём молодую ель и размножаем её
MODELS = ['fir_sapling_medium', 'boulder_01', 'rock_moss_set_01', 'rock_face_01', 'rock_face_02', 'shrub_01',
          'dead_tree_trunk', 'tree_stump_01', 'grass_medium_01']
TILES = ['cliff_side', 'rock_face_03', 'mossy_rock', 'snow_02', 'river_small_rocks', 'forest_ground_04',
         'aerial_grass_rock', 'rocky_terrain_02']
SKIES = ['evening_meadow', 'alps_field', 'qwantani_sunset_puresky']
MAPS = ['Diffuse', 'nor_gl', 'Rough', 'Displacement']


def get(url):
    return subprocess.run(['curl', '-sSL', '-m', '60', url], check=True, capture_output=True).stdout


def wanted(name, kind):
    """[(адрес, путь внутри папки, размер)]"""
    f = json.loads(get(f'{API}/files/{name}'))
    if kind == 'sky':
        q = f['hdri']['2k']['hdr']
        return [(q['url'], f'{name}.hdr', q['size'])]
    if kind == 'tile':
        return [(f[m]['2k']['jpg']['url'], f'{name}_{m}.jpg', f[m]['2k']['jpg']['size']) for m in MAPS if m in f]
    q = f['gltf']['1k']['gltf']
    return [(q['url'], f'{name}.gltf', q['size'])] + [(v['url'], k, v['size']) for k, v in q.get('include', {}).items()]


total = 0
for kind, names in (('model', MODELS), ('tile', TILES), ('sky', SKIES)):
    for name in names:
        files = wanted(name, kind)
        size = sum(s for _, _, s in files)
        total += size
        print(f'{kind:6} {name:24} {size / 1e6:6.1f} МБ, файлов {len(files)}')
        if '--list' in sys.argv:
            continue
        for url, path, s in files:
            to = os.path.join(HOME, name, path)
            if os.path.exists(to) and os.path.getsize(to) == s:
                continue
            os.makedirs(os.path.dirname(to), exist_ok=True)
            subprocess.run(['curl', '-sSL', '-m', '600', '-o', to, url], check=True)
print(f'всего {total / 1e6:.0f} МБ в {os.path.abspath(HOME)}')
