"""音を作る。assets/sounds/ の mp3 と、content/sounds.json の出どころを書く。

    python tools/sounds.py [名前 ...]     名前が無ければ全部。毎回同じ結果になる。numpy と ffmpeg が要る

録音は、npm の game-sound-effects (CC0の録音とKenneyの音を集めた物) から取り、out/sounds に置く。
"""
import io, json, sys, tarfile, urllib.request, zlib
from multiprocessing import Pool
from pathlib import Path
import numpy as np

HOME = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HOME / 'tools'))
from sound import beds, dsp, hits

PACK = 'https://registry.npmjs.org/game-sound-effects/-/game-sound-effects-0.2.6.tgz'
TAKES, OUT, TABLE = HOME / 'out/sounds', HOME / 'assets/sounds', HOME / 'content/sounds.json'
WAVES = 5

if not TAKES.exists():
    with tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(PACK).read())) as t:
        for m in t.getmembers():
            if m.isfile() and m.name.startswith('package/public/sounds/') and m.name.endswith('.mp3') and '..' not in m.name:
                to = TAKES / m.name.removeprefix('package/public/sounds/')
                to.parent.mkdir(parents=True, exist_ok=True)
                to.write_bytes(t.extractfile(m).read())

OUT.mkdir(parents=True, exist_ok=True)
def start(name):
    """名前ごとに同じ乱数から始める。1つだけ作り直しても、結果が変わらない"""
    dsp.luck.bit_generator.state = np.random.default_rng(zlib.crc32(name.encode())).bit_generator.state
    return hits.Takes(TAKES)

def make(name):
    take = start(name)
    if name in beds.RINGS: files, run = 1, lambda k, to: dsp.save(to, beds.RINGS[name](), rms=-23, ring=True)
    elif name in hits.HUMS: files, run = 1, lambda k, to: dsp.save(to, hits.HUMS[name](take), rms=-21, ring=True, rate='96k')
    elif name == 'wave': files, run = WAVES, lambda k, to: dsp.save(to, beds.wave(k), rate='112k')
    else:
        f, files, peak = hits.SHOTS[name]
        run = lambda k, to: dsp.save(to, f(k, take), peak=peak, rate='112k')
    for old in OUT.glob(f'{name}-*.mp3'): old.unlink()
    for k in range(files): run(k, OUT / f'{name}-{k}.mp3')
    return name, sorted(take.used) or 'コード'

if __name__ == '__main__':
    with Pool() as pool: done = pool.map(make, sys.argv[1:] or [*beds.RINGS, *hits.HUMS, 'wave', *hits.SHOTS], chunksize=1)
    table = json.loads(TABLE.read_text())
    table['from'].update(done)
    line = lambda v: json.dumps(v, ensure_ascii=False)
    TABLE.write_text('{\n' + ',\n'.join(f' {line(k)}: ' + (line(v) if isinstance(v, str) else '{\n' + ',\n'.join(f'  {line(a)}: {line(b)}' for a, b in v.items()) + '\n }') for k, v in table.items()) + '\n}\n')
    print(len(done), 'つ作った', sum(f.stat().st_size for f in OUT.iterdir()) // 1024, 'KB')
