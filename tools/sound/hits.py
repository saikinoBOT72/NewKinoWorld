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
    """録音の置き場。用いた物を used に残し、出どころの表にする"""
    def __init__(self, root):
        self.root, self.used = root, set()

    def __call__(self, name, rate=1.0, start=0.0, end=None):
        self.used.add(name)
        return load(self.root / f'{name}.mp3', rate, start, end)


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
@shot(6)
def chop(k, take):
    """斧が幹に食いこむ"""
    bite = take(f'opengameart/wood_chop-{[2, 4][k % 2]}', near(.92))
    return soft(add((bite, .75, 0), (take(f'impact-sounds/impactWood_heavy_00{k % 5}', near(.95)), .8, .001), (log(128), .55, 0), (puff(.05, band(900, 7000), .0006, .008), .22, 0),
                    (take(f'opengameart/twig_snap-{k % 2 + 1}', near(.8)), .16, .012), (splinters(1), .2, .02)), 1.3)


@shot(5)
def knock(k, take):
    """石や鈍い物で幹を叩く"""
    return soft(add((take(f'impact-sounds/impactWood_medium_00{k}', near(.9)), .9, 0), (log(165), .5, 0), (take(f'impact-sounds/impactGeneric_light_00{k}', near(1.1)), .3, 0), (puff(.04, band(700, 4500), .0006, .007), .16, 0), (splinters(.4), .1, .015)), 1.2)


@shot(6)
def pick(k, take):
    """つるはしが岩に当たる"""
    return soft(add((take(f'impact-sounds/impactMining_00{k % 5}', near(1.05)), .9, 0), (steel(2350), .17, 0), (puff(.05, band(1500, 12000), .0004, .007), .34, 0), (puff(.16, band(250, 1800), .001, .03), .3, .001), (pebbles(1), .3, .05)), 1.3)


@shot(5)
def crack(k, take):
    """石で岩を叩く"""
    f = near(820, .1)
    return soft(add((take(f'impact-sounds/impactMining_00{k}', near(1.28)), .6, 0), (ping([f, f * 1.83, f * 2.9, f * 4.3], [.018, .013, .009, .006], [1, .8, .7, .5], .1), .5, 0), (puff(.05, band(1100, 9000), .0004, .009), .4, 0), (pebbles(.6), .22, .04)), 1.3)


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


@shot(3, -2)
def fell(k, take):
    """木が倒れる。裂けて、きしみ、枝が鳴って、地面に着く"""
    down = 2.1      # 絵の木が着く秒 (wild.ts の DROP)
    n = sec(2.8)
    t = np.arange(n) / SR
    wind = noise(n, both(band(500, 7000), tilt(-3)), 1) * np.clip(t / down, 0, 1) ** 2.2 * np.where(t < down + .1, 1, np.exp(-(t - down - .1) / .22))
    groan = np.zeros(sec(1.9))
    at = 0.0
    while at < 1.7:      # きしみは、間のつまっていく裂け
        lay(groan, ping([near(310, .2), near(720, .2), near(1500, .25)], [.02, .012, .006], [1, .7, .4], .1), sec(at), luck.uniform(.4, 1))
        at += .085 * np.exp(-at * 1.3) * luck.uniform(.5, 1.5) + .006
    rip = [(take(f'opengameart/twig_snap-{j % 2 + 1}', near(.55, .15)), luck.uniform(.3, .6), luck.uniform(0, 1.7)) for j in range(8)]
    bush = [(take(f'opengameart/leaves-{j % 5 + 1}', near(.8, .2)), luck.uniform(.2, .4), down - .25 + luck.uniform(0, .6)) for j in range(6)]
    thud = add((puff(.8, both(band(35, 190), tilt(-3)), .006, .14), 1, 0), (log(62, .6), .8, 0), (take(f'impact-sounds/impactSoft_heavy_00{k}', .7), .6, 0), (take(f'impact-sounds/impactWood_heavy_00{k}', .6), .6, .01), (splinters(1.4, .9), .3, .02))
    return soft(add((take('opengameart/wood_chop-1', .7), .5, 0), (groan, .38, .1), *rip, (wind, .1, .2), *bush, (thud, 1.15, down), (take(f'impact-sounds/impactWood_medium_00{k}', .7), .3, down + .24)), 1.4)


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
@shot(3)
def wood_open(k, take):
    return add((take('rpg-audio/metalLatch', near(.8)), .45, 0), (take(f'rpg-audio/doorOpen_{k % 2 + 1}', near(.94)), .8, .04), (take(f'rpg-audio/creak{k + 1}', near(.78)), .4, .14), (log(105), .15, .04))


@shot(3)
def wood_shut(k, take):
    return soft(add((take(f'rpg-audio/creak{k + 1}', near(.95)), .2, 0), (take(f'rpg-audio/doorClose_{k + 1}', near(.88)), .9, .1), (take(f'impact-sounds/impactWood_heavy_00{k}', .8), .6, .17), (log(88), .5, .17), (take('rpg-audio/metalLatch', near(.9)), .3, .24)), 1.2)


def plate(pitch, long=1.2, ring=.3):
    """扉の大きさの鉄板が鳴る"""
    f = near(pitch)
    return ping([f, f * 1.47, f * 2.09, f * 2.56, f * 3.9, f * 5.3, f * 8.1], [ring, ring * .9, ring * .7, ring * .6, ring * .4, ring * .28, ring * .14], [1, .9, .8, .6, .45, .3, .2], long)


@shot(3)
def metal_open(k, take):
    return add((take(f'opengameart/unlock-{k + 2}', near(.85)), .6, 0), (take(f'freesound/gate-{[2, 3, 2][k]}', near(1.25), [0, .4, 1.2][k], [1.1, 1.3, 2.3][k]), .42, .12), (plate(118), .22, .1), (take(f'impact-sounds/impactPlate_medium_00{k}', .8), .35, .09))


@shot(3)
def metal_shut(k, take):
    return soft(add((take(f'impact-sounds/impactMetal_heavy_00{k}', .7), .8, .05), (take(f'impact-sounds/impactPlate_heavy_00{k}', .72), .8, .05), (plate(96), .5, .05), (puff(.3, band(45, 260), .002, .07), .5, .05), (take(f'opengameart/unlock-{k + 2}', near(.8)), .4, .2)), 1.25)


@shot(2)
def stone_open(k, take):
    """重い扉が、床をこする"""
    n = sec(1.0)
    drag = noise(n, both(band(90, 1400), tilt(-4)), 1) * drift(n, 14, .1, 1) ** 1.5 * np.sin(np.linspace(0, np.pi, n)) ** .6
    return soft(add((take(f'impact-sounds/impactMining_00{k}', .6), .6, 0), (drag, .22, .06), (pebbles(.7, 1), .12, .1), (take(f'rpg-audio/creak{k + 1}', .6), .25, .1)), 1.2)


@shot(2)
def stone_shut(k, take):
    return soft(add((stone_open(k, take)[:sec(.5)] * np.linspace(.6, .2, sec(.5)), 1, 0), (take(f'impact-sounds/impactMining_00{k + 2}', .5), .9, .4), (puff(.5, band(35, 240), .003, .1), .8, .4), (log(60, .5), .6, .4)), 1.3)


@shot(2)
def shutter(k, take):
    """鉄の幕を巻く"""
    out = np.zeros(sec(1.7))
    at, n = 0.0, 0
    while at < 1.4:
        lay(out, add((take(f'impact-sounds/impactTin_medium_00{n % 5}', near(1.1, .12)), .5, 0), (take(f'impact-sounds/impactPlate_light_00{n % 5}', near(1.2, .12)), .35, 0)), sec(at), luck.uniform(.5, 1))
        at += .062 * luck.uniform(.85, 1.15); n += 1
    return soft(add((out, .7, 0), (take('opengameart/chain-1', .9), .5, 0), (take(f'impact-sounds/impactMetal_heavy_00{k}', .7), .7, 1.45), (plate(110), .25, 1.45)), 1.2)


@shot(2)
def gate_open(k, take):
    """大きな門"""
    return soft(add((take('opengameart/unlock-3', .6), .7, 0), (take('freesound/gate-3', near(.8), .1, 1.9), .5, .15), (take(f'rpg-audio/creak{k + 1}', .45), .6, .2), (plate(62, 1.8, .45), .18, .12), (puff(.4, band(40, 200), .01, .12), .4, .12)), 1.2)


@shot(2)
def gate_shut(k, take):
    return soft(add((take(f'rpg-audio/creak{k + 2}', .5), .35, 0), (take(f'impact-sounds/impactWood_heavy_00{k}', .5), .9, .5), (take(f'impact-sounds/impactMetal_heavy_00{k + 2}', .55), .7, .5), (plate(70, 1.6, .4), .35, .5), (puff(.6, band(35, 220), .003, .14), .9, .5), (take('opengameart/chain-1', .8), .25, .6)), 1.3)


@shot(3)
def rattle(k, take):
    """錠が掛かっていて、開かない"""
    hit = lambda at, g: (take(f'impact-sounds/impactMetal_light_00{luck.integers(5)}', near(.7, .1)), g, at)
    return add(hit(0, .6), hit(.09, .8), hit(.17, .5), (take('opengameart/unlock-4', .9), .5, .02), (take(f'impact-sounds/impactWood_medium_00{k}', .8), .4, .09))


# ---- 生き物と空 (画面が、木や岸の場所で鳴らす)
@shot(3, -6)
def warbler(k, take):
    """ほーほけきょ。長くふくらむ笛と、跳ねる3つの音"""
    base = near([980, 1080, 1180][k], .01)
    def whistle(points, long, swell):
        n = sec(long)
        u = np.linspace(0, 1, n)
        f = np.interp(u, *zip(*points))
        turn = 2 * np.pi * np.cumsum(f * (1 + .003 * np.sin(2 * np.pi * 27 * u * long))) / SR
        return (np.sin(turn) + .035 * np.sin(2 * turn)) * np.sin(np.pi * u) ** swell
    return add((whistle([(0, base), (1, base * 1.006)], .95, 1.6), .7, 0), (whistle([(0, 2300), (.3, 3100), (1, 1900)], .11, .6), 1, 1.0), (whistle([(0, 2100), (.5, 3900), (1, 3300)], .13, .6), .9, 1.13), (whistle([(0, 3300), (.35, 2100), (1, 1650)], .2, .7), .9, 1.28))


@shot(3, -8)
def tit(k, take):
    """つぴ、つぴ、つぴ"""
    out, at = np.zeros(sec(2.4)), 0.0
    high, low = near([6100, 5700, 6500][k], .01), near([4100, 3900, 4500][k], .01)
    for _ in range([4, 5, 3][k]):
        for f, g, long in ((high, .6, .07), (low, 1, .11)):
            n = sec(long)
            u = np.linspace(0, 1, n)
            lay(out, np.sin(2 * np.pi * np.cumsum(f * (1.05 - .1 * u)) / SR) * np.sin(np.pi * u) ** .7 * (.8 + .2 * np.sin(2 * np.pi * 95 * u * long)), sec(at), g * luck.uniform(.9, 1))
            at += long + .035
        at += .13
    return out


@shot(4, -8)
def gull(k, take):
    return take(f'opengameart/seagull-{[2, 4, 5, 5][k]}', [1, .97, 1, .9][k])


@shot(2, -8)
def owl(k, take):
    return take(f'freesound/owl-{[1, 3][k]}')


@shot(4, -8)
def frog(k, take):
    return take(f'opengameart/frog-{k + 1}')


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
