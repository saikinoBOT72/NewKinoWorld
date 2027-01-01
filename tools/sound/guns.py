"""銃と弓の音。どれも本物の録音 (USC の Red Library の Guns Misc など) から1発ずつ切り出し、撃つ音は短く丸める。時刻は録音の中の秒。鳴らすのは bangs.ts。"""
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


def puff(x, long, high, start=.0015):
    """うるさくない銃声に。耳に刺さる高い音をけずり、角を丸め、long 秒ごとに3分の1へ早く消す。ひびきは画面 (mixer.ts) が付ける"""
    t = np.arange(len(x)) / 48000
    return shape(x, band(None, high, 1)) * np.exp(-t / long) * np.minimum(1, t / start)


# ---- 撃つ。本物らしさより、何度聞いても疲れないこと。短く、丸く
@shot(5, -4)
def rifle(k, take):
    """半自動小銃。軽く「パン」"""
    return add((puff(bang(take, 'R12-23', [.73, 6.79][k % 2], .5, near(1.05, .03)), .05, 2600), .8, 0), (puff(bang(take, 'R11-59', .47, .6, near(1.05, .03)), .08, 1100), .5, 0))


@shot(4, -4)
def shotgun(k, take):
    """水道管散弾銃。低く「ドン」"""
    return add((puff(bang(take, 'R11-58', BOOM[k], .8, near(.95, .03)), .1, 900), .9, 0), (puff(bang(take, 'R11-48', .23, .6, near(.95, .03)), .05, 2000), .4, 0))


@shot(4, -5)
def rifle_far(k, take):
    """遠くの小銃。割れる音は消え、ひびきが残る"""
    return shape(puff(bang(take, 'R12-09', ECHO[k + 4], 1.4, .94), .3, 1100, .006), band(70, None))


@shot(4, -5)
def shotgun_far(k, take):
    """遠くの散弾銃"""
    return shape(puff(bang(take, 'R11-58', BOOM[k], LONG[k], .9), .32, 700, .006), band(60, None))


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
