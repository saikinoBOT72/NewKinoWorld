"""1回ずつの音のうち、小さな録音 (npm の物) から作る物。同じ名前で何通りか作り、画面が順に選ぶ。大きな録音からの物は film.py。"""
import numpy as np
from .dsp import add, load, luck, soft

SHOTS = {}
# 人の話し声が入っている時刻 (秒)。声を見つける検出器 (silero-vad) で、全部の録音を調べた。重なる所を切ろうとすると止まる
TALK = {
    'R09-10': [(1.0, 2.2)], 'R09-32': [(0, 2.7)], 'R10-31': [(0, .3)], 'R10-43': [(.7, .9)], 'R15-07': [(22.3, 23.4)], 'R16-35': [(.7, 2.4)], 'R16-55': [(.2, 2.2)], 'R18-08': [(.2, 3.2)], 'R19-19': [(23.9, 24.2)], 'R22-33': [(1.4, 3.0)], 'R22-38': [(2.3, 3.7)], 'R22-44': [(.5, 1.4)],
    'R23-11': [(0, 6.5), (20.2, 99)], 'R23-46': [(.2, 4.6), (8.6, 9.7)], 'R24-14': [(.4, 1.7)], 'R26-05': [(46.1, 46.9), (51.4, 53.2), (59.8, 60.7), (68.7, 69.8)], 'R26-21': [(12.1, 16.1)], 'R27-16': [(16.0, 25.8)],
    'R28-41': [(1.8, 2.0)], 'R28-57': [(.4, 4.2)], 'R29-29': [(.4, 4.0)], 'R29-47': [(.4, 4.1)], 'R30-35': [(.1, 1.0)], 'R30-40': [(0, 1.5)]}
def shot(count, peak=-3.0):
    def keep(f):
        SHOTS[f.__name__] = (f, count, peak)
        return f
    return keep
near = lambda v, w=.05: v * luck.uniform(1 - w, 1 + w)


class Takes:
    """録音の置き場。使った物を used に残し、出どころの表にする"""
    def __init__(self, root):
        self.root, self.used = root, set()

    def __call__(self, name, rate=1.0, start=0.0, end=None, quiet=True, trim=True):
        """name = game-sound-effects の中の道か、Red Library の番号 (R15-10)。quiet = 番号の物は、録音の地の雑音をけずる。trim = 頭の無音を切る"""
        self.used.add(name)
        if any(start < b and (end or 999) > a for a, b in TALK.get(name, ())): raise ValueError(f'{name} の {start}〜{end} 秒は、人の声が入る')
        if '/' in name: return load(self.root / f'{name}.mp3', rate, start, end)
        return load(self.root / 'red' / f'{name}.flac', rate, start, end, clean=quiet, trim=quiet and trim)


# ---- 採る
@shot(5)
def knock(k, take):
    """石や鈍い物で幹を叩く"""
    return soft(add((take(f'impact-sounds/impactWood_medium_00{k}', near(.9)), .9, 0), (take(f'impact-sounds/impactGeneric_light_00{k}', near(1.1)), .3, 0)), 1.2)


@shot(3)
def crumble(k, take):
    """岩がくずれる"""
    rocks = [(take(f'impact-sounds/impactMining_00{luck.integers(5)}', near(.8, .25)), luck.uniform(.3, .8) * np.exp(-j * .12), j * .07 * luck.uniform(.6, 1.4)) for j in range(8)]
    small = [(take(f'impact-sounds/impactMining_00{luck.integers(5)}', near(1.9, .25)), luck.uniform(.06, .22), luck.uniform(.15, 1.1) ** 1.2) for _ in range(16)]      # 後から落ちる、かけら
    return soft(add(*rocks, (take('impact-sounds/impactSoft_heavy_002', .9), .35, 0), *small), 1.4)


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


# ---- 生き物と空 (画面が、木や岸の場所で鳴らす)
@shot(4, -8)
def gull(k, take):
    return take(f'opengameart/seagull-{[2, 4, 5, 5][k]}', [1, .97, 1, .9][k])
