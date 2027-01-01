"""音を作る。録音を重ねるだけで、合成は使わない (聞くと分かる)。assets/sounds/ の mp3 と、content/sounds.json の出どころを書く。

    python tools/sounds.py [名前 ...]     名前が無ければ全部。毎回同じ結果になる。numpy と ffmpeg が要る

音を作るか直したら、毎回、試聴ページ「島の音の試し聞き」(https://claude.ai/artifact/DdV5F9hwLbn7ou3s47bkLV) の mp3 と大きさの表も直し、リンクを渡す。

録音は2か所から取り、out/sounds に置く。どちらもCC0。
・npm の game-sound-effects (Kenney、OpenGameArt、Freesound の物)
・archive.org の Red Library (南カリフォルニア大学 USC の映画用の録音)。つなぐ先の許可に、RED の項目を置いているサーバーが要る
"""
import io, json, re, sys, tarfile, urllib.parse, urllib.request, zlib
from multiprocessing import Pool
from pathlib import Path
import numpy as np

HOME = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HOME / 'tools'))
from sound import beds, dsp, feet, film, guns, hits      # feet と film と guns は、読むと hits.SHOTS に足す

PACK = 'https://registry.npmjs.org/game-sound-effects/-/game-sound-effects-0.2.6.tgz'
TAKES, OUT, TABLE = HOME / 'out/sounds', HOME / 'assets/sounds', HOME / 'content/sounds.json'

if not TAKES.exists():
    with tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(PACK).read())) as t:
        for m in t.getmembers():
            if m.isfile() and m.name.startswith('package/public/sounds/') and m.name.endswith('.mp3') and '..' not in m.name:
                to = TAKES / m.name.removeprefix('package/public/sounds/')
                to.parent.mkdir(parents=True, exist_ok=True)
                to.write_bytes(t.extractfile(m).read())

OUT.mkdir(parents=True, exist_ok=True)
CODES = sorted(set(re.findall(r"'(R\d\d-\d\d[a-z]?)'", ''.join((HOME / f'tools/sound/{f}.py').read_text() for f in ('film', 'feet', 'guns', 'beds')))))
RED = 'Crashes Machines_1 Tools Doors Creaks Fire Metal Nature_Rain Nature_Wind Water_1 Water_2 Footsteps_1 Footsteps_2 Footsteps_3 Footsteps_4 Animals_Birds Animals_Misc Guns_Misc Foley_Props_3'.split()
lost = [c for c in CODES if not (TAKES / f'red/{c}.flac').exists()]
for lib in RED if lost else []:
    d = json.load(urllib.request.urlopen(f'https://archive.org/metadata/Red_Library_{lib}'))
    for f in d['files']:
        if f['name'].endswith('.flac') and (code := f['name'][:7].rstrip('-')) in lost:
            (TAKES / 'red').mkdir(exist_ok=True)
            (TAKES / f"red/{code}.flac").write_bytes(urllib.request.urlopen(f"https://{d['d1']}{d['dir']}/{urllib.parse.quote(f['name'])}").read())

def start(name):
    """名前ごとに同じ乱数から始める。1つだけ作り直しても、結果が変わらない"""
    dsp.luck.bit_generator.state = np.random.default_rng(zlib.crc32(name.encode())).bit_generator.state
    return hits.Takes(TAKES)

def make(name):
    take = start(name)
    if name in beds.RINGS: files, run = 1, lambda k, to: dsp.save(to, beds.RINGS[name](take), rms=-23, ring=True)
    elif name in beds.HUMS: files, run = 1, lambda k, to: dsp.save(to, beds.HUMS[name](take), rms=-21, ring=True, rate='96k')
    else:
        f, files, peak = hits.SHOTS[name]
        run = lambda k, to: dsp.save(to, f(k, take), peak=peak, rate='112k')
    for old in OUT.glob(f'{name}-*.mp3'): old.unlink()
    for k in range(files): run(k, OUT / f'{name}-{k}.mp3')
    return name, [('USC Red Library ' if '/' not in u else '') + u for u in sorted(take.used)]

if __name__ == '__main__':
    with Pool() as pool: done = pool.map(make, sys.argv[1:] or [*beds.RINGS, *beds.HUMS, *hits.SHOTS], chunksize=1)
    table = json.loads(TABLE.read_text())
    table['from'].update(done)
    line = lambda v: json.dumps(v, ensure_ascii=False)
    TABLE.write_text('{\n' + ',\n'.join(f' {line(k)}: ' + (line(v) if isinstance(v, str) else '{\n' + ',\n'.join(f'  {line(a)}: {line(b)}' for a, b in v.items()) + '\n }') for k, v in table.items()) + '\n}\n')
    print(len(done), 'つ作った', sum(f.stat().st_size for f in OUT.iterdir()) // 1024, 'KB')
