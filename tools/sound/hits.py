"""1回ずつの音 (採る、扉、拾う) と、機械の輪。CC0の録音に、コードで作った芯や破片を重ねる。同じ名前で何通りか作り、画面が順に選ぶ。"""
import numpy as np
from .dsp import SR, add, band, both, crumbs, db, drift, lay, load, loop, luck, noise, ping, puff, sec, shape, soft, tilt

SHOTS, HUMS = {}, {}
def shot(count, peak=-3.0):
    def keep(f):
        SHOTS[f.__name__] = (f, count, peak)
        return f
    return keep
hum = lambda f: HUMS.setdefault(f.__name__, f)
near = lambda v, w=.05: v * luck.uniform(1 - w, 1 + w)


class Takes:
    """録音の置き場。使った物を used に残し、出どころの表にする"""
    def __init__(self, root):
        self.root, self.used = root, set()

    def __call__(self, name, rate=1.0, start=0.0, end=None, quiet=True):
        """name = game-sound-effects の中の道か、Red Library の番号 (R15-10)。quiet = 番号の物は、録音の地の雑音をけずる"""
        self.used.add(name)
        if '/' in name: return load(self.root / f'{name}.mp3', rate, start, end)
        return load(self.root / 'red' / f'{name}.flac', rate, start, end, clean=quiet, trim=quiet)


def log(deep, long=.3):
    """丸太の芯。低い鳴りが短く残る"""
    f = near(deep, .06)
    return ping([f, f * 1.62, f * 2.51, f * 3.9, f * 5.4], [.06, .042, .026, .014, .008], [1, .7, .5, .3, .2], long)


def splinters(amount, long=.3):
    """木くずが散る"""
    return shape(crumbs(long, 190 * amount, (1300, 6500), .07, .0022), band(900, 11000))


def pebbles(amount, long=.7):
    """石のかけらが落ちる"""
    x = crumbs(long, 90 * amount, (1100, 5200), .2, .005, .35)
    return shape(x, band(700, 10000))


def steel(pitch, long=.5, ring=.11):
    """鉄の刃が鳴る。高い倍音が、少しずつずれて消える"""
    f = near(pitch, .04)
    return ping([f, f * 1.51, f * 2.29, f * 3.17, f * 4.02], [ring, ring * .8, ring * .6, ring * .4, ring * .25], [1, .8, .7, .45, .3], long)


# ---- 採る
@shot(5)
def knock(k, take):
    """石や鈍い物で幹を叩く"""
    return soft(add((take(f'impact-sounds/impactWood_medium_00{k}', near(.9)), .9, 0), (log(165), .5, 0), (take(f'impact-sounds/impactGeneric_light_00{k}', near(1.1)), .3, 0), (puff(.04, band(700, 4500), .0006, .007), .16, 0), (splinters(.4), .1, .015)), 1.2)


@shot(4)
def drum(k, take):
    """ドラム缶を叩く"""
    f = near(92, .05)
    return soft(add((take(f'impact-sounds/impactMetal_heavy_00{k}', near(.85)), .7, 0), (ping([f, f * 2.13, f * 3.41, f * 5.2, f * 7.7, f * 11.3], [.34, .26, .2, .13, .09, .05], [1, .8, .7, .5, .35, .2], 1.1), .6, 0), (take(f'opengameart/clang-{k % 3 + 1}', near(1.25)), .3, 0), (puff(.04, band(900, 8000), .0004, .008), .2, 0)), 1.3)


@shot(3)
def bonus(k, take):
    """光る所に当てた。上に重なる、澄んだ短い鳴り"""
    f = 1568 * [1, 1.122, 1.26][k]
    return add((ping([f, f * 2.01, f * 3.02], [.16, .08, .04], [1, .35, .15], .55), 1, 0), (puff(.02, band(3000, 12000), .0004, .003), .3, 0))


@shot(3)
def crumble(k, take):
    """岩がくずれる"""
    rocks = [(take(f'impact-sounds/impactMining_00{luck.integers(5)}', near(.8, .25)), luck.uniform(.3, .8) * np.exp(-j * .12), j * .07 * luck.uniform(.6, 1.4)) for j in range(8)]
    return soft(add(*rocks, (puff(.9, both(band(50, 500), tilt(-3)), .01, .17), .55, 0), (pebbles(2.4, 1.3), .5, .08), (puff(.9, band(900, 6000), .03, .2), .1, .05)), 1.4)


@shot(2)
def burst(k, take):
    """ドラム缶が割れて、中身が散らばる"""
    f = near(74)
    return soft(add((take(f'impact-sounds/impactMetal_heavy_00{k + 3}', .62), .9, 0), (ping([f, f * 2.2, f * 3.6, f * 5.9, f * 8.8], [.5, .36, .24, .15, .1], [1, .8, .6, .4, .25], 1.4), .55, 0), *[(take(f'impact-sounds/impactTin_medium_00{j}', near(.9, .2)), .34, .12 + j * .1 * luck.uniform(.7, 1.3)) for j in range(5)], (take('opengameart/chain-1', .8), .2, .1)), 1.3)


@shot(5)
def pluck(k, take):
    """草や実を摘む"""
    return add((take(f'opengameart/leaves-{k + 1}', near(1.05), 0, .7), .8, 0), (take(f'opengameart/twig_snap-{k % 2 + 1}', near(1.2)), .3, .07), (take(f'rpg-audio/cloth{k % 4 + 1}', near(1.1)), .2, .05))


@shot(4)
def grab(k, take):
    """拾って、かばんへ"""
    return add((take(f'rpg-audio/cloth{k + 1}', near(1.05)), .7, 0), (take(f'rpg-audio/handleSmallLeather{["", "2"][k % 2]}', near(1)), .45, .05))


@shot(4)
def rustle(k, take):
    """箱か棚を開ける"""
    return add((take('rpg-audio/metalLatch', near(.85, .1)), .4, 0), (take(f'rpg-audio/creak{k % 3 + 1}', near(.9, .1)), .22, .05), (take(f'rpg-audio/cloth{k + 1}', near(.9)), .5, .12), (take(f'impact-sounds/impactWood_light_00{k}', near(.75)), .3, .03))


# ---- 扉
def plate(pitch, long=1.2, ring=.3):
    """扉の大きさの鉄板が鳴る"""
    f = near(pitch)
    return ping([f, f * 1.47, f * 2.09, f * 2.56, f * 3.9, f * 5.3, f * 8.1], [ring, ring * .9, ring * .7, ring * .6, ring * .4, ring * .28, ring * .14], [1, .9, .8, .6, .45, .3, .2], long)


@shot(3)
def metal_open(k, take):
    return add((take(f'opengameart/unlock-{k + 2}', near(.85)), .6, 0), (take(f'freesound/gate-{[2, 3, 2][k]}', near(1.25), [0, .4, 1.2][k], [1.1, 1.3, 2.3][k]), .42, .12), (plate(118), .22, .1), (take(f'impact-sounds/impactPlate_medium_00{k}', .8), .35, .09))


@shot(2)
def shutter(k, take):
    """鉄の幕を巻く"""
    out = np.zeros(sec(1.7))
    at, n = 0.0, 0
    while at < 1.4:
        lay(out, add((take(f'impact-sounds/impactTin_medium_00{n % 5}', near(1.1, .12)), .5, 0), (take(f'impact-sounds/impactPlate_light_00{n % 5}', near(1.2, .12)), .35, 0)), sec(at), luck.uniform(.5, 1))
        at += .062 * luck.uniform(.85, 1.15); n += 1
    return soft(add((out, .7, 0), (take('opengameart/chain-1', .9), .5, 0), (take(f'impact-sounds/impactMetal_heavy_00{k}', .7), .7, 1.45), (plate(110), .25, 1.45)), 1.2)


# ---- 生き物と空 (画面が、木や岸の場所で鳴らす)
@shot(4, -8)
def gull(k, take):
    return take(f'opengameart/seagull-{[2, 4, 5, 5][k]}', [1, .97, 1, .9][k])


# ---- 機械。輪
@hum
def engine(take):
    """燃料の発電機"""
    return loop(take('freesound/generator-2', 1, .5, 13.5), 1)


def tone(n, f, parts, waver=.0):
    """うなり。f は輪に合うよう、少しだけ直す"""
    t = np.arange(n) / SR
    f = round(f * n / SR) * SR / n
    return sum(a * np.sin(2 * np.pi * f * m * t + luck.uniform(0, 6)) for m, a in parts) * (1 - waver + waver * drift(n, .8))


@hum
def coil(take):
    """電気炉と冷蔵庫の、50Hzのうなり"""
    n = sec(6)
    return tone(n, 50, [(1, .5), (2, 1), (3, .2), (4, .35), (6, .18), (8, .08), (12, .05)], .15) + noise(n, band(80, 900), 1) * .12 + noise(n, band(2500, 7000), 1) * .015


@hum
def crusher(take):
    """解体機。回る歯車と、かみ砕く鉄"""
    n = sec(8)
    out = tone(n, 47, [(1, 1), (2, .7), (3, .5), (5, .25)], .2) * .5 + noise(n, both(band(120, 2400), tilt(-4)), 1) * drift(n, 6, .4, 1) * .5
    for j in range(64):
        at = j * .125 + luck.uniform(-.008, .008)
        lay(out, take(f'impact-sounds/impactTin_medium_00{j % 5}', near(.75, .1)), sec(at), luck.uniform(.25, .6))
        if j % 7 in (2, 5):
            lay(out, take(f'impact-sounds/impactPlate_medium_00{j % 5}', near(.7, .2)), sec(at + .05), luck.uniform(.8, 1.7))
    return out


@hum
def beam(take):
    """石油のくみ上げ機。ゆっくり上下するきしみと、にぶい当たり"""
    n = sec(12)
    out = loop(take('freesound/generator-2', .72, 0, 15)[:sec(13)], 1)[:n] * .6
    for j in range(4):
        lay(out, take('freesound/gate-3', .62, .2, 1.3), sec(j * 3), .8)
        lay(out, take('rpg-audio/creak2', .42), sec(j * 3 + 1.55), .6)
        lay(out, add((take('impact-sounds/impactMetal_heavy_001', .5), 1, 0), (puff(.3, band(40, 220), .003, .08), 1, 0)), sec(j * 3 + 1.4), 1)
    return out


@hum
def blades(take):
    """風車の羽"""
    n = sec(6)
    t = np.arange(n) / SR
    beat = (.5 + .5 * np.cos(2 * np.pi * 1.5 * t)) ** 3
    return noise(n, both(band(180, 1900), tilt(-4)), 1) * (.16 + beat) + tone(n, 88, [(1, .2), (2, .1)], .3)
