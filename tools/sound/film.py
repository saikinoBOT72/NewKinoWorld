"""映画用の録音 (USC の Red Library、CC0) から作る、1回ずつの音。古い録音でこもるので、高い所を持ち上げる (shelf)。時刻は録音の中の秒。"""
import numpy as np
from .dsp import SR, add, band, luck, sec, shape, shelf, soft
from .hits import near, shot

lift = lambda x, much=6: shape(x, shelf(much))


def ease(x, rise=.1, fall=0):
    """静かに入って、静かに消える"""
    x = x.copy()
    x[:sec(rise)] *= np.linspace(0, 1, sec(rise))
    if fall: x[-sec(fall):] *= np.linspace(1, 0, sec(fall))
    return x


# ---- 波。1回ずつ
WAVES = [('R25-03', 14.7, 22.6, 2.0), ('R25-03', 24.3, 32.6, 2.3), ('R25-03', 36.6, 43.2, 4.2), ('R23-40', 7.3, 14.3, 2.2), ('R25-03', 1.5, 9.5, 3.2)]      # 始まり、終わり、いちばん高い所


@shot(5)
def wave(k, take):
    code, start, end, top = WAVES[k]
    x = take(code, near(.97, .04), start, end, quiet=False)
    n, t = len(x), np.arange(len(x)) / SR
    return lift(x * np.minimum(1, t / (.8 + .1 * k)) ** 1.5 * np.minimum(1, (n / SR - t) / 2.6) ** 1.3, 9)


# ---- 採る
CHOPS = [('R15-10', 5.35), ('R15-10', 11.94), ('R15-10', 15.24), ('R15-09', 5.5), ('R15-09', 7.91), ('R15-09', 22.91), ('R15-10', 13.66)]


@shot(7)
def chop(k, take):
    """斧が幹に食いこむ"""
    code, at = CHOPS[k]
    return soft(add((lift(take(code, near(1, .03), at, at + .5)), 1, 0), (take(f'opengameart/twig_snap-{k % 2 + 1}', near(.8)), .16, .014)), 1.15)


@shot(6)
def pick(k, take):
    """つるはしが岩に当たる"""
    at, ring_at = [11.01, 14.3, 16.03, 17.78, 23.19, 24.89][k], [2.18, 4.62, 7.53, 17.07, 4.62, 7.53][k]
    return soft(add((lift(take('R28-57', near(1, .03), at, at + .42)), 1, 0), (lift(take('R26-21', near(1.1), ring_at, ring_at + .5)), .55, 0)), 1.15)


@shot(5)
def crack(k, take):
    """石で岩を叩く"""
    at = [2.18, 4.62, 7.53, 10.5, 17.07][k]
    return soft(add((lift(take('R26-21', near(.86, .03), at, at + .5)), .9, 0), (take(f'impact-sounds/impactMining_00{k}', near(1.25)), .5, 0)), 1.2)


@shot(2)
def drum(k, take):
    """ドラム缶を叩く"""
    at = [3.78, 10.69][k]
    return soft(add((lift(take('R15-07', near(.8, .04), at, at + .3)), .9, 0), (take(f'impact-sounds/impactMetal_heavy_00{k}', near(.85)), .7, 0), (take(f'opengameart/clang-{k + 1}', near(.8)), .4, 0)), 1.2)


@shot(2)
def burst(k, take):
    """ドラム缶が割れて、中身が散らばる"""
    code, a, b = [('R27-37', 4.35, 6.0), ('R27-39', 6.41, 7.6)][k]
    return soft(add((take(f'impact-sounds/impactMetal_heavy_00{k + 3}', .62), .9, 0), (take(f'opengameart/clang-{[3, 1][k]}', .6), .5, 0), (lift(take(code, .8, a, b), 4), .75, .04), (take('opengameart/chain-1', .8), .25, .15)), 1.25)


@shot(3)
def bonus(k, take):
    """光る所に当てた合図。杭を打つ金づちの、澄んだ鳴り"""
    at = [19.5, 20.07, 20.61][k]
    return shape(take('R28-41', [1.35, 1.45, 1.55][k], at, at + .5), lambda f: band(900, None, 2)(f) * shelf(4)(f))


FALLS = [('R22-33', 5.2, 9.3, 10.5), ('R22-44', 6.8, 11.15, 13.3), ('R22-33', 18.5, 22.7, 23.9), ('R22-44', 19.0, 22.45, 24.9)]      # 裂け始め、着く、終わり


@shot(4, -2)
def fell(k, take):
    """木が倒れる。裂けて、枝が鳴って、着く。着くのは2.1秒 (wild.ts の DROP)。裂ける所も、倒れる所も、同じ1本の木"""
    (code, rip, hit, end), rate = FALLS[k], [1, 1, .88, .9][k]
    x, head = lift(take(code, rate, hit - 2.1 * rate, end, trim=False)), lift(take(code, rate, rip, rip + 1.5, trim=False))
    return soft(add((ease(head, .01), .8, 0), (ease(x, .5), 1, 0), (take('opengameart/wood_chop-1', .75), .35, 0), (take(f'impact-sounds/impactSoft_heavy_00{k}', .5), .5, 2.1)), 1.2)


# ---- 扉
@shot(3)
def wood_open(k, take):
    code, a, b = [('R09-23', 1.14, 1.68), ('R09-35', 4.78, 5.7), ('R09-23', 5.44, 6.5)][k]
    return add((lift(take(code, 1, a, b)), .9, 0), (take(f'rpg-audio/creak{k + 1}', near(.8)), .25, .16), (take('rpg-audio/metalLatch', near(.8)), .2, 0))


@shot(4)
def wood_shut(k, take):
    code, a, b = [('R09-10', 3.22, 3.98), ('R09-35', 11.0, 11.5), ('R09-24', 11.92, 12.3), ('R09-35', 17.04, 17.6)][k]
    return soft(add((lift(take(code, near(1, .02), a, b)), 1, 0), (take('rpg-audio/metalLatch', near(.9)), .14, .05)), 1.15)


@shot(3)
def metal_open(k, take):
    return add((take(f'opengameart/unlock-{k + 2}', near(.85)), .6, 0), (take(f'freesound/gate-{[2, 3, 2][k]}', near(1.25), [0, .4, 1.2][k], [1.1, 1.3, 2.3][k]), .42, .12), (take(f'impact-sounds/impactPlate_medium_00{k}', .8), .4, .09))


@shot(3)
def metal_shut(k, take):
    code, a, b = [('R09-01', .98, 1.75), ('R09-02', 2.35, 3.0), ('R09-02', 6.52, 7.2)][k]
    return soft(add((lift(take(code, near(.95, .02), a, b)), 1, 0), (take(f'impact-sounds/impactPlate_heavy_00{k}', .8), .4, 0), (take(f'opengameart/unlock-{k + 2}', near(.8)), .22, .16)), 1.2)


@shot(2)
def stone_open(k, take):
    a, b = [(20.9, 22.9), (56.4, 58.4)][k]
    return lift(take('R26-05', .95, a, b), 4)


@shot(2)
def stone_shut(k, take):
    a, b = [(30.3, 31.9), (37.0, 38.5)][k]
    return soft(add((lift(take('R26-05', .9, a, b), 4), .8, 0), (take(f'impact-sounds/impactMining_00{k + 2}', .5), .7, .55), (take(f'impact-sounds/impactSoft_heavy_00{k}', .55), .6, .55)), 1.2)


@shot(2)
def shutter(k, take):
    """鉄の幕を巻く。ころがる鉄の音と、当たって止まる音"""
    a = [16.3, 29.0][k]
    return soft(add((ease(lift(take('R09-32', near(1.1, .03), a, a + 2.1)), .12, .3), .8, 0), (lift(take('R18-37', .9, 1.9, 2.9)), .9, 1.5), (take('opengameart/chain-1', .9), .2, 0)), 1.15)


@shot(1)
def gate_open(k, take):
    return add((take('opengameart/unlock-3', .6), .5, 0), (ease(lift(take('R26-04', 1, 13.05, 16.1), 4), .15, .6), .9, .1))


@shot(1)
def gate_shut(k, take):
    return soft(add((ease(lift(take('R26-04', 1, 19.15, 22.1), 4), .3), 1, 0), (take('opengameart/chain-1', .8), .15, 1.15)), 1.15)


@shot(3)
def rattle(k, take):
    """錠が掛かっていて、開かない"""
    code, a, b = [('R29-49', .02, .75), ('R29-49', 2.06, 2.75), ('R09-83', 1.5, 2.5)][k]
    return add((lift(take(code, near(1.05), a, b)), 1, 0), (take('opengameart/unlock-4', .9), .25, .02))


# ---- 鳥と虫と蛙
def voice(take, code, a, b):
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
