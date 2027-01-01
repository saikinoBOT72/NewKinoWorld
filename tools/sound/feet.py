"""足音。録音の中の1歩ずつを切り出す。地面の種類ごとに6通り。大きさと聞こえる遠さは content/sounds.json、鳴らすのは feet.ts。時刻は録音の中の秒 (足が着いていちばん大きい所)。"""
from .dsp import add, shape, shelf, soft
from .hits import near, shot

lift = lambda x, much=6, at=3500: shape(x, shelf(much, at))


def foot(take, code, at, rate=1.0, after=.34):
    """1歩。かかとが着く少し前から"""
    return take(code, near(rate, .03), at - .06, at + after)


EARTH = [6.99, 7.53, 8.07, 8.6, 9.18, 10.07]      # 土の上を走る、鈍い着地


@shot(6)
def dirt(k, take):
    """はだかの土"""
    return soft(add((lift(foot(take, 'R11-11', EARTH[k])), 1, 0), (foot(take, 'R10-18', [8.06, 8.68, 10.03, 10.94, 12.78, 15.61][k]), .45, 0)), 1.15)


@shot(6)
def grass(k, take):
    """草と落ち葉。葉の録音は 2.5〜5kHz が刺さるので、高い所を下げ、踏む重みを前に出す"""
    leaf = lift(foot(take, 'R10-44', [2.77, 3.91, 14.94, 20.23, 22.62, 24.67][k], .88), -13, 1900)
    return add((leaf / abs(leaf).max(), .55, 0), (take(f'impact-sounds/footstep_grass_00{k % 5}', near(.95)), .6, .04), (foot(take, 'R11-11', EARTH[k], .95), .5, 0))


@shot(6)
def sand(k, take):
    """砂浜。沈んで、ざくっと"""
    return lift(foot(take, 'R19-19', [14.08, .96, 2.65, 18.31, 19.89, 22.7][k], 1, .42), 5)


@shot(6)
def gravel(k, take):
    """道の砂利"""
    return add((lift(foot(take, 'R17-11', [10.72, 11.67, 12.61, 14.74, 16.39, 22.15][k]), 3), .9, 0), (foot(take, 'R11-11', EARTH[k]), .35, 0))


@shot(6)
def stone(k, take):
    """岩、石の床、コンクリート"""
    return lift(foot(take, 'R10-50', [.86, 2.93, 4.32, 5.05, 7.55, 8.94][k]), 5)


@shot(6)
def plank(k, take):
    """板の床"""
    return soft(add((lift(foot(take, 'R10-09', [3.74, 7.33, 8.01, 8.66, 9.54, 11.05][k])), .8, 0), (foot(take, 'R10-43', [2.6, 4.2, 4.78, 5.77, 9.38, 13.62][k], .92), .5, 0)), 1.1)


@shot(6)
def plate(k, take):
    """鉄板"""
    return lift(foot(take, 'R10-56', [1.22, 1.75, 2.27, 2.8, 4.92, 6.05][k], .95, .4), 5)


@shot(6)
def wade(k, take):
    """水の中を歩く"""
    return foot(take, 'R10-31', [8.83, 15.61, 17.94, 24.72, 27.05, 28.37][k], 1, .55)


@shot(3)
def land(k, take):
    """跳んだか落ちた後の、着地の重み。地面の音に重ねる"""
    return add((take(f'impact-sounds/impactSoft_heavy_00{k}', near(.8)), .9, 0), (lift(foot(take, 'R11-11', EARTH[k + 1], .85)), .5, 0), (take(f'rpg-audio/cloth{k + 1}', near(.95)), .35, .03))
