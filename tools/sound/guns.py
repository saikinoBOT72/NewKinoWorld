"""銃と弓の音。どれも本物の録音 (USC の Red Library の Guns Misc など) から1発ずつ切り出し、撃つ音は厚く重ねる。時刻は録音の中の秒。鳴らすのは bangs.ts。"""
import numpy as np
from .dsp import add, band, sec, shape, shelf, soft
from .hits import near, shot

lift = lambda x, much=6: shape(x, shelf(much))


def bang(take, code, at, long, rate=1.0):
    """1発。鳴り始めをそろえて重ねられるように、立ち上がりの2ミリ秒前から切る"""
    x = take(code, rate, at - .05, at + long, quiet=False)
    return x[max(0, np.flatnonzero(abs(x) > .2)[0] - 96):]


def bit(take, code, at, long, rate=1.0, much=4):
    """金具の小さな音"""
    return lift(take(code, near(rate, .03), at - .015, at + long), much)


BOOM, LONG = [2.53, 3.89, 7.84, .57], [1.3, 1.5, 1.5, 1.5]      # 散弾銃の低い音と、次の1発が入らない長さ
ECHO = [.28, 3.67, 7.27, 10.55, 14.11, 17.66, 21.04, 24.61]      # 森のひびきの付いた小銃


def fade(x, hit, tail, much):
    """余韻をなめらかに消す。hit 秒で主な音が落ち、そのあと much の大きさの余韻が tail 秒かけて残る"""
    t = np.arange(len(x)) / 48000
    return x * ((1 - much) * np.exp(-t / hit) + much * np.exp(-t / tail))


# ---- 撃つ。厚みと余韻は残し、つぶさず、耳に刺さる高い音だけをけずる。遠くの音は、近くと同じ1発から作る
def rifle_shot(k, take):
    """鋭い頭、胴の鳴り、腹にひびく低い音、森の返り"""
    crack, body = bang(take, 'R12-23', [.73, 6.79][k % 2], .5, near(1, .02)), bang(take, 'R11-59', .47, 1.3, near(1, .02))
    boom, wood = bang(take, 'R11-58', BOOM[k % 4], LONG[k % 4], near(1.15, .02)), bang(take, 'R12-09', ECHO[k], 1.6)
    return add((fade(crack, .07, .2, .2), .75, 0), (fade(body, .12, .5, .4), .55, 0), (shape(fade(boom, .12, .3, .3), band(None, 350)), .8, 0), (fade(wood, .25, .8, .6), .65, .004))


def shotgun_shot(k, take):
    """太い胴と低い音が主役。頭は丸い"""
    body, boom, wide = bang(take, 'R11-48', .23, 1.5, near(.95, .02)), bang(take, 'R11-58', BOOM[k], LONG[k], near(.95, .02)), bang(take, 'R11-57', [.24, 4.18][k % 2], 1.9)
    return add((fade(body, .09, .35, .3), .55, 0), (fade(boom, .18, .5, .4), .95, 0), (shape(fade(boom, .16, .4, .3), band(None, 300)), .6, 0), (fade(wide, .2, .6, .5), .35, .01))


def away(x, high):
    """遠くで聞いた同じ1発。頭が丸まり、高い音が消え、森の返りが重なる"""
    x = shape(x * np.minimum(1, np.arange(len(x)) / sec(.008)), band(50, high, 1))
    return add((x, .7, 0), (x, .42, .15), (x, .3, .33), (x, .18, .58))


@shot(5, -2.5)
def rifle(k, take):
    """半自動小銃"""
    return soft(shape(rifle_shot(k, take), band(None, 6500, 1)), 1.1)


@shot(4, -2.5)
def shotgun(k, take):
    """水道管散弾銃"""
    return soft(shape(shotgun_shot(k, take), band(None, 4500, 1)), 1.2)


@shot(5, -4)
def rifle_far(k, take):
    """遠くの小銃"""
    return away(rifle_shot(k, take), 1500)


@shot(4, -4)
def shotgun_far(k, take):
    """遠くの散弾銃"""
    return away(shotgun_shot(k, take), 1000)


@shot(4, -4)
def bow_loose(k, take):
    """弦が戻り、矢が出ていく"""
    return add((lift(bang(take, 'R25-12', [13.39, 32.06, 41.91, 9.67][k], .4, near(1.1))), .9, 0), (take('opengameart/whoosh-4', near(1.5), 0, .5), .22, .02))


@shot(3, -8)
def bow_draw(k, take):
    """弓がしなる"""
    return add((take(f'rpg-audio/creak{k + 1}', near(1.25)), .5, .05), (take(f'rpg-audio/handleSmallLeather{["", "2"][k % 2]}', near(.95)), .4, 0))


# ---- 手元
@shot(2, -6)
def nock(k, take):
    """矢をつがえる"""
    return add((take(f'impact-sounds/impactWood_light_00{k}', near(1.5)), .6, .1), (take(f'rpg-audio/cloth{k + 1}', near(1.2)), .4, 0))


@shot(2, -5)
def mag_out(k, take):
    """弾倉を抜く"""
    return add((bit(take, 'R12-26', [3.72, 15.25][k], .22), .9, 0), (take(f'rpg-audio/cloth{k + 1}', near(1)), .25, .06))


@shot(2, -4)
def mag_in(k, take):
    """弾倉を差しこみ、はまる"""
    return add((bit(take, 'R12-26', [4.10, 15.64][k], .25, .92), .9, 0), (take(f'impact-sounds/impactPlate_light_00{k}', near(.8)), .25, .01))


@shot(2, -4)
def bolt(k, take):
    """引き手を引いて、放す"""
    at = [.40, 11.94][k]
    return add((bit(take, 'R12-26', at, .3), .8, 0), (bit(take, 'R12-26', at + .37, .35), 1, .16))


@shot(2, -4)
def pipe_open(k, take):
    """筒を引いて開け、空の弾を出す"""
    return add((bit(take, 'R11-50', [1.74, 3.46][k], .2, 1, 6), .9, 0), (take(f'freesound/casing-{k + 1}', near(.7), 0, .6), .25, .28))


@shot(2, -6)
def shell_in(k, take):
    """弾をこめる"""
    return add((bit(take, 'R12-24', 2.15, .2, [.95, 1.05][k]), .8, .03), (take(f'impact-sounds/impactGeneric_light_00{k}', near(1.3)), .35, 0))


@shot(2, -3)
def pipe_shut(k, take):
    """筒を閉める"""
    return add((bit(take, 'R11-50', [1.99, 3.75][k], .25, 1, 6), .8, 0), (take(f'impact-sounds/impactMetal_medium_00{k}', near(1.2)), .3, .01))


@shot(2, -6)
def click(k, take):
    """弾が無い"""
    return bit(take, 'R12-25', [.23, .60][k], .15, .9)


@shot(3, -8)
def casing(k, take):
    """から薬きょうが落ちる"""
    return take(f'freesound/casing-{k + 1}', near(1.1))


# ---- 当たる、通りすぎる
@shot(4)
def slug_dirt(k, take):
    """土や砂にめりこむ"""
    return soft(add((take(f'impact-sounds/impactSoft_heavy_00{k}', near(1.25)), .9, 0), (take(f'impact-sounds/footstep_grass_00{k}', near(1.2)), .45, .01)), 1.4)


@shot(4)
def slug_stone(k, take):
    """石がはじける"""
    return soft(add((take(f'impact-sounds/impactMining_00{k}', near(1.35)), .9, 0), (take(f'impact-sounds/impactGeneric_light_00{k}', near(1.5)), .4, 0)), 1.4)


@shot(4)
def slug_wood(k, take):
    """板や幹にめりこむ"""
    return soft(add((take(f'impact-sounds/impactWood_heavy_00{k}', near(1.25)), .9, 0), (take(f'opengameart/twig_snap-{k % 2 + 1}', near(1.3)), .35, .005)), 1.4)


@shot(4)
def slug_metal(k, take):
    """鉄板をうがつ"""
    return soft(add((take(f'impact-sounds/impactMetal_medium_00{k}', near(1.2)), .8, 0), (take(f'impact-sounds/impactTin_medium_00{k}', near(1.3)), .5, 0)), 1.3)


@shot(3, -5)
def slug_water(k, take):
    """水面をたたく"""
    return take(f'opengameart/splash-{k + 1}', near(1.3), 0, .9)


@shot(4)
def flesh(k, take):
    """体に当たる"""
    return soft(add((take(f'impact-sounds/impactPunch_heavy_00{k}', near(1)), .9, 0), (take(f'impact-sounds/impactSoft_medium_00{k}', near(.9)), .5, .004)), 1.2)


@shot(4, -4)
def arrow_hit(k, take):
    """矢が板に立って、ふるえる"""
    return add((take(f'impact-sounds/impactWood_medium_00{k}', near(1.3)), .9, 0), (take(f'impact-sounds/impactPlank_medium_00{k}', near(1.5)), .35, .01))


@shot(4, -5)
def ricochet(k, take):
    """はねた弾。撃った音の後ろの、うなりだけ"""
    code, at, end = [('R18-09', 3.38, 4.3), ('R18-09', .22, 1.5), ('R18-10', 49.12, 50.2), ('R18-10', 7.42, 8.3)][k]
    x = take(code, near(1.15, .06), at, end)
    x[:sec(.02)] *= np.linspace(0, 1, sec(.02))
    return shape(x, band(300, None))


@shot(4, -3)
def zip(k, take):
    """音より速い弾が、耳のそばを切る"""
    return add((shape(bang(take, 'R12-23', [.73, 6.79][k % 2], .09, near(1.5, .1)), band(1200, None)), .9, 0), (take('opengameart/whoosh-4', near(2.4, .1), .1, .5), .35, .01))


@shot(3, -5)
def swish(k, take):
    """矢や散弾が、そばを通る"""
    return add((take('opengameart/whoosh-4', near(1.8, .12), .1, .6), .7, 0), (take('opengameart/whoosh-2', near(1.3)), .5, .03))
