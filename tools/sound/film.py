"""映画用の録音 (USC の Red Library、CC0) から作る音。9kHzより上と広がりが無いので、そこだけコードで足す。時刻は録音の中の秒。"""
import numpy as np
from . import beds
from .dsp import SR, add, band, both, crumbs, drift, lay, loop, luck, noise, ping, puff, sec, shape, soft, tilt
from .hits import SHOTS, bonus, drum, log, near, pebbles, plate, shot, splinters, steel

RINGS = {}
N = beds.N
ring = lambda f: RINGS.setdefault(f.__name__, f)


def sheen(x, much=.4):
    """上の音域。録音の 3.5〜8kHz の強さをなぞる、細かな空気"""
    w = np.hanning(sec(.004))
    push = lambda r: np.sqrt(np.maximum(np.convolve(shape(r, band(3500, 8000)) ** 2, w / w.sum(), 'same'), 0))
    air = lambda r: push(r) * noise(len(r), band(8200, 15500, 3), 1)
    return x + much * (air(x) if x.ndim == 1 else np.array([air(r) for r in x]))


def wide(a, b, same=.35):
    """別々の所から切った2つを、左右に。どちらも輪"""
    a, b = a / a.std(), b / b.std()
    return np.array([a + same * b, b + same * a])


def field(take, code, *starts):
    """鳴り続ける録音の、14秒の輪"""
    return [loop(take(code, 1, s, s + 15.5, quiet=False), 1.5)[:N] for s in starts]


def blend(*layers):
    """ステレオの輪を、平均の大きさをそろえて重ねる"""
    return sum(x / x.std() * g for x, g in layers)


# ---- 輪
@ring
def sea(take):
    return sheen(blend((wide(*field(take, 'R23-19', 1), *field(take, 'R23-14', 1), .6), 1), (beds.sea(), .5)), .2)


@ring
def rain(take):
    return sheen(blend((wide(*field(take, 'R23-32', 1, 13.5)), 1), (beds.rain(), .55)), .45)


@ring
def roof(take):
    return blend((wide(*field(take, 'R30-24', 6, 42)), 1), (beds.roof(), .6))


@ring
def gale(take):
    return blend((wide(*field(take, 'R22-14', 2, 15)), .8), (wide(*field(take, 'R22-11', 12, 29)), .8), (beds.wind(), .4))


@ring
def wind(take):
    return blend((beds.wind(), 1), (shape(wide(*field(take, 'R22-11', 12, 29)), band(0, 1800, 1)), .5))


@ring
def night(take):
    return sheen(blend((wide(*field(take, 'R24-14', 5, 31), .2), 1), (beds.night(), .45)), .25)


@ring
def fire(take):
    a = loop(take('R09-66', 1, 3, 16, quiet=False), 1)
    return sheen(a / a.std() + beds.fire() / beds.fire().std() * .6, .5)


# ---- 波。1回ずつ
WAVES = [('R25-03', 14.7, 22.6, 2.0), ('R25-03', 24.3, 32.6, 2.3), ('R25-03', 36.6, 43.2, 4.2), ('R23-40', 7.3, 14.3, 2.2), ('R25-03', 1.5, 9.5, 3.2)]      # 始まり、終わり、いちばん高い所


@shot(5)
def wave(k, take):
    code, start, end, top = WAVES[k]
    x = take(code, near(.97, .04), start, end, quiet=False)
    n, t = len(x), np.arange(len(x)) / SR
    rise = .8 + .1 * k
    wash = beds.wave(k)      # 砂へしみる、細かな泡。山は 1.5 + .22k 秒
    out = sheen(x * np.minimum(1, t / rise) ** 1.5 * np.minimum(1, (n / SR - t) / 2.6) ** 1.3, .4)
    at = top - 1.5 - .22 * k
    w = shape(wash if at >= 0 else wash[sec(-at):], band(1100, None, 1)) * .8
    m = min(len(w), n - sec(max(0, at)))
    w = w[:m] * np.minimum(1, (m - np.arange(m)) / sec(1))
    out[sec(max(0, at)):sec(max(0, at)) + m] += w
    return out


# ---- 採る
CHOPS = [('R15-10', 5.35), ('R15-10', 11.94), ('R15-10', 15.24), ('R15-09', 5.5), ('R15-09', 7.91), ('R15-09', 22.91), ('R15-10', 13.66)]


@shot(7)
def chop(k, take):
    """斧が幹に食いこむ"""
    code, at = CHOPS[k]
    return soft(add((sheen(take(code, near(1, .03), at, at + .5), .6), 1, 0), (log(120), .22, 0), (splinters(1), .2, .018), (take(f'opengameart/twig_snap-{k % 2 + 1}', near(.8)), .1, .014)), 1.15)


@shot(6)
def pick(k, take):
    """つるはしが岩に当たる"""
    at, ring_at = [11.01, 14.3, 16.03, 17.78, 23.19, 24.89][k], [2.18, 4.62, 7.53, 17.07, 4.62, 7.53][k]
    return soft(add((sheen(take('R28-57', near(1, .03), at, at + .42), .6), 1, 0), (sheen(take('R26-21', near(1.1), ring_at, ring_at + .5)), .5, 0), (steel(2350), .07, 0), (pebbles(1), .2, .05)), 1.15)


@shot(5)
def crack(k, take):
    """石で岩を叩く"""
    at = [2.18, 4.62, 7.53, 10.5, 17.07][k]
    return soft(add((sheen(take('R26-21', near(.86, .03), at, at + .5)), .9, 0), (take(f'impact-sounds/impactMining_00{k}', near(1.25)), .5, 0), (pebbles(.6), .18, .04)), 1.2)


hollow = drum
@shot(4)
def drum(k, take):
    """ドラム缶を叩く"""
    at = [3.78, 10.69, 11.75, 12.83][k]
    return soft(add((sheen(take('R15-07', near(.8, .04), at, at + [.3, .3, .6, .7][k])), .8, 0), (hollow(k, take), .75, 0)), 1.15)


@shot(4, -2)
def fell(k, take):
    """木が倒れる。裂けて、枝が鳴って、着く。着くのは2.1秒 (wild.ts の DROP)"""
    code, hit, end = [('R22-33', 9.3, 10.5), ('R22-44', 11.15, 13.3), ('R22-33', 22.7, 23.9), ('R22-44', 22.45, 24.9)][k]
    x = sheen(take(code, 1, hit - 2.1, end), .5)
    x[:sec(.25)] *= np.linspace(0, 1, sec(.25))
    rip = take('R27-16', near(.9), [3.0, 20.4, 30.0, 45.0][k], [4.4, 21.8, 31.4, 46.4][k])
    thud = add((puff(.7, both(band(38, 170), tilt(-3)), .006, .13), 1, 0), (log(66, .6), .6, 0))
    return soft(add((take('opengameart/wood_chop-1', .75), .5, 0), (sheen(rip), .5, .05), (x, 1, 0), (thud, .5, 2.1), (splinters(1.2, .8), .14, 2.12)), 1.2)


# ---- 扉
@shot(3)
def wood_open(k, take):
    code, a, b = [('R09-23', 1.14, 1.68), ('R09-35', 4.78, 5.7), ('R09-23', 5.44, 6.5)][k]
    return add((sheen(take(code, 1, a, b)), .9, 0), (take(f'rpg-audio/creak{k + 1}', near(.8)), .25, .16), (take('rpg-audio/metalLatch', near(.8)), .2, 0))


@shot(4)
def wood_shut(k, take):
    code, a, b = [('R09-10', 3.22, 3.98), ('R09-35', 11.0, 11.5), ('R09-24', 11.92, 12.3), ('R09-35', 17.04, 17.6)][k]
    return soft(add((sheen(take(code, near(1, .02), a, b), .5), 1, 0), (log(92), .2, .01), (take('rpg-audio/metalLatch', near(.9)), .14, .05)), 1.15)


@shot(3)
def metal_shut(k, take):
    code, a, b = [('R09-01', .98, 1.75), ('R09-02', 2.35, 3.0), ('R09-02', 6.52, 7.2)][k]
    return soft(add((sheen(take(code, near(.95, .02), a, b), .6), 1, 0), (plate(104), .16, .005), (take(f'impact-sounds/impactPlate_heavy_00{k}', .8), .35, 0), (take(f'opengameart/unlock-{k + 2}', near(.8)), .22, .16)), 1.2)


@shot(2)
def stone_open(k, take):
    a, b = [(20.9, 22.9), (56.4, 58.4)][k]
    return sheen(take('R26-05', .95, a, b), .4)


@shot(2)
def stone_shut(k, take):
    a, b = [(30.3, 31.9), (37.0, 38.5)][k]
    return soft(add((sheen(take('R26-05', .9, a, b), .4), .8, 0), (take(f'impact-sounds/impactMining_00{k + 2}', .5), .7, .55), (puff(.5, band(38, 240), .003, .1), .5, .55)), 1.2)


@shot(2)
def gate_open(k, take):
    code, a, b = [('R29-47', 11.8, 15.05), ('R26-04', 13.05, 16.1)][k]
    x = sheen(take(code, 1, a, b), .4)
    x[:sec(.15)] *= np.linspace(0, 1, sec(.15))
    x[-sec(.6):] *= np.linspace(1, 0, sec(.6))
    return add((take('opengameart/unlock-3', .6), .5, 0), (x, .9, .1))


@shot(2)
def gate_shut(k, take):
    a, b = [(8.9, 11.5), (19.15, 22.1)][k]
    x = sheen(take('R26-04', 1, a, b), .5)
    x[:sec(.3)] *= np.linspace(0, 1, sec(.3))
    return soft(add((x, 1, 0), (plate(70, 1.6, .4), .1, 1.05), (take('opengameart/chain-1', .8), .15, 1.15)), 1.15)


@shot(3)
def rattle(k, take):
    """錠が掛かっていて、開かない"""
    code, a, b = [('R29-49', .02, .75), ('R29-49', 2.06, 2.75), ('R09-83', 1.5, 2.5)][k]
    return add((sheen(take(code, near(1.05), a, b)), 1, 0), (take('opengameart/unlock-4', .9), .25, .02))


# ---- 鳥と虫と蛙
def voice(take, code, a, b):
    """澄んだ声。空気を足すとざらつくので、そのまま"""
    x = take(code, near(1, .01), a, b)
    k = min(sec(.08), len(x) // 4)
    x[:k] *= np.linspace(0, 1, k)
    return x


@shot(3, -6)
def song(k, take):
    return voice(take, 'R30-40', *[(2.4, 4.8), (6.7, 8.2), (10.7, 12.6)][k])


@shot(3, -6)
def call(k, take):
    return voice(take, 'R30-38', *[(2.7, 4.5), (5.3, 7.0), (8.2, 10.1)][k])


@shot(3, -6)
def chatter(k, take):
    return voice(take, 'R30-35', *[(1.5, 4.2), (4.3, 6.9), (7.6, 9.9)][k])


@shot(3, -8)
def owl(k, take):
    return voice(take, 'R01-27', 2.6, 5.2) if k == 2 else take(f'freesound/owl-{[1, 3][k]}')


@shot(5, -8)
def frog(k, take):
    code, a, b = [('R01-47', 1.2, 1.8), ('R01-47', 2.45, 3.05), ('R01-47', 3.7, 4.25), ('R28-20', 6.9, 8.3), ('R28-20', 13.7, 14.9)][k]
    return voice(take, code, a, b)
