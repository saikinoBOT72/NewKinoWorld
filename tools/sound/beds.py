"""鳴り続ける自然の音と機械の輪。どれもCC0の録音を切って重ねるだけで、雑音や鳴りをコードで作らない (合成は、聞くと分かってしまう)。時刻は録音の中の秒。"""
import numpy as np
from .dsp import SR, add, band, both, drift, lay, loop, luck, sec, shape, shelf
from .hits import near

N = sec(14)
RINGS, HUMS = {}, {}
ring = lambda f: RINGS.setdefault(f.__name__, f)
hum = lambda f: HUMS.setdefault(f.__name__, f)


def wide(a, b, same=.35):
    """別々の所から切った2つを、左右に。どちらも輪"""
    a, b = a / a.std(), b / b.std()
    return np.array([a + same * b, b + same * a])


def field(take, code, *starts):
    """鳴り続ける録音の、14秒の輪"""
    return [loop(take(code, 1, s, s + 15.5, quiet=False), 1.5)[:N] for s in starts]


def again(x, turns, fade=.5):
    """短い録音を、溶かしてつなぎ、輪にする。turns = 始める所 (全体の何割か)"""
    x = loop(x, fade)
    return [np.roll(np.tile(x, -(-N // len(x)))[:N] if len(x) < N else x[:N], int(t * N)) for t in turns]


def blend(*layers):
    """輪を、平均の大きさをそろえて重ねる"""
    return sum(x / x.std() * g for x, g in layers)


# ---- 自然
@ring
def sea(take):
    return shape(blend((wide(*field(take, 'R23-19', 1), *field(take, 'R23-14', 1), .6), 1), (wide(*field(take, 'R23-21', 1, 11), .5), .6)), shelf(3))


@ring
def wind(take):
    """開けた所の風"""
    return shape(blend((wide(*field(take, 'R22-15', 1, 24)), 1), (wide(*field(take, 'R22-11', 12, 29)), .5)), band(0, 2200, 1))


@ring
def gale(take):
    """強い風のうなり"""
    return blend((wide(*field(take, 'R22-14', 2, 15)), .8), (wide(*field(take, 'R22-11', 12, 29)), .9), (wide(*field(take, 'R27-28', 6, 40)), .6))


@ring
def leaves(take):
    """葉ずれ。本物の葉をゆらした音を、風の強まりに合わせてたくさん重ねる (林の録音は、鳥が混じるので使わない)"""
    out = np.zeros((2, N))
    for side in (0, 1):
        push = drift(N, .4, .05) ** 1.6
        for _ in range(150):
            at = luck.integers(N)
            lay(out[side], shape(take(f'opengameart/leaves-{luck.integers(5) + 1}', near(.8, .25)), band(700, 6000, 1)), at, push[at] * luck.uniform(.4, 1))
    return out


@ring
def rain(take):
    return shape(blend((wide(*field(take, 'R23-32', 1, 13.5)), 1), (wide(*field(take, 'R30-25a', 3, 24)), .6)), shelf(5))


@ring
def roof(take):
    """木や石の屋根の下"""
    return blend((wide(*field(take, 'R30-24', 6, 42)), 1), (wide(*again(take('R22-26', 1, .6, 9.4, quiet=False), (0, .37))), .6))


@ring
def tin(take):
    """鉄の屋根の下。屋根の雨に、鉄板を打つ粒を重ねる"""
    out = np.zeros((2, N))
    plates = [shape(take(f'impact-sounds/impactTin_medium_00{k}', r), band(500, None, 1))[:sec(.09)] for k in range(5) for r in (1.7, 2.3, 3.0, 3.7)]
    plates = [x * np.linspace(1, 0, len(x)) for x in plates]
    for _ in range(int(14 * 55)): lay(out, plates[luck.integers(len(plates))], luck.integers(N), min(luck.pareto(2.2) + .08, 1.4), luck.uniform(-1, 1))
    return shape(blend((wide(*field(take, 'R30-24', 6, 42)), 1), (wide(*again(take('R22-26', 1, .6, 9.4, quiet=False), (0, .37))), .6), (out, .5)), shelf(3))


@ring
def night(take):
    """夜の虫"""
    return shape(wide(*field(take, 'R24-14', 5, 31), .2), both(band(300, None, 1), shelf(3)))


@ring
def pond(take):
    """池の水ぎわ。舟を打つ、小さな波"""
    a, b = take('R23-11', 1, 6.9, 13.9, quiet=False), take('R23-11', 1, 15.2, 20.0, quiet=False)
    k, n = sec(.6), len(a)
    x = np.zeros(n + len(b) - k)
    x[:n] += a * np.minimum(1, (n - np.arange(n)) / k) ** .5
    x[n - k:] += b * np.minimum(1, np.arange(len(b)) / k) ** .5
    return shape(loop(x, .6), band(120, None, 1))


@ring
def fire(take):
    """たき火"""
    a, b, c = loop(take('R09-66', 1, 3, 16, quiet=False), 1), loop(take('opengameart/campfire-1', 1, .3, 13.3), 1), loop(take('R09-67', 1, 2, 15, quiet=False), 1)
    return shape(blend((a, 1), (shape(b, band(300, None, 1)), .5), (c, .5)), shelf(4))


# ---- 機械
@hum
def engine(take):
    """燃料の発電機"""
    return loop(take('freesound/generator-2', 1, .5, 13.5), 1)


@hum
def coil(take):
    """電気の炉のうなり。冷蔵庫の録音"""
    return loop(take('freesound/fridge-2', 1, .5, 7.5), 1)


@hum
def crusher(take):
    """解体機。回る機械と、ころがる鉄"""
    n = sec(8)
    out = blend((loop(take('R04-58', .8, 1.5, 9, quiet=False), 1)[:n], 1), (loop(take('R12-51', .8, 4, 11.5, quiet=False), 1)[:n], .8), (loop(take('R27-37', .8, 3.1, 10.5, quiet=False), 1)[:n], .8))
    return shape(out, shelf(3))


@hum
def beam(take):
    """石油のくみ上げ機。ゆっくり上下するきしみと、にぶい当たり"""
    n = sec(12)
    out = loop(take('freesound/generator-2', .72, 0, 15)[:sec(13)], 1)[:n] * .6
    for j in range(4):
        lay(out, take('R16-30', .9, 3, 4.6), sec(j * 3), .3)
        lay(out, take('rpg-audio/creak2', .42), sec(j * 3 + 1.55), .6)
        lay(out, add((take('impact-sounds/impactMetal_heavy_001', .5), 1, 0), (take('impact-sounds/impactSoft_heavy_001', .6), .9, 0)), sec(j * 3 + 1.4), 1)
    return out


@hum
def blades(take):
    """風車の羽。風の録音が、羽の通るたびに強まる"""
    n = sec(8)
    beat = (.5 + .5 * np.cos(2 * np.pi * 1.5 * np.arange(n) / SR)) ** 2
    return shape(loop(take('R22-15', 1.25, 2, 15, quiet=False), 1)[:n], band(140, 3500, 1)) * (.22 + beat)
