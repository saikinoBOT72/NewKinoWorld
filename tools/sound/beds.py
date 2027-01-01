"""鳴り続ける自然の音。どれも輪になる雑音を、強さと明るさを動かして重ねる。寄せる波だけは1回ずつ (画面が岸の場所で鳴らす)。"""
import numpy as np
from .dsp import SR, add, band, both, crumbs, db, drift, lay, loop, luck, noise, ping, puff, sec, shape, tilt

N = sec(14)
RINGS = {}
ring = lambda f: RINGS.setdefault(f.__name__, f)


def drops(n, rate, freqs, thin, sides=True, hard=.3, deep=2.0):
    """雨つぶ。1つずつ高さと強さと場所がちがう"""
    out = np.zeros((2, n)) if sides else np.zeros(n)
    for _ in range(int(rate * n / SR)):
        f, d = np.exp(luck.uniform(*np.log(freqs))), thin * np.exp(luck.normal(0, .5))
        k = np.arange(sec(d * 6)) / SR
        x = (np.sin(2 * np.pi * f * k * (1 + .6 * k / d * .1)) * (1 - hard) + luck.standard_normal(len(k)) * hard) * np.exp(-k / d) * np.minimum(1, k / .0003)
        lay(out, x, luck.integers(n), min(luck.pareto(deep) + .05, 6), luck.uniform(-1, 1))
    return out / out.std()


@ring
def sea():
    """遠くの波の、とぎれない低いとどろき"""
    low = noise(N, both(band(45, 260), tilt(-3)), same=.35) * drift(N, .22, .45, 1, 2)
    mid = noise(N, both(band(220, 1500), tilt(-4.5)), same=.1) * drift(N, .3, .25, 1, 2) ** 1.5
    hiss = noise(N, both(band(1600, 7000), tilt(-3))) * drift(N, .35, 0, 1, 2) ** 2
    return low + mid * .55 + hiss * .09


@ring
def wind():
    """開けた所の風。耳もとの低いゆらぎと、空の鳴り"""
    body = noise(N, both(band(60, 420), tilt(-4)), same=.3) * drift(N, .35, .25, 1, 2) ** 1.4
    air = noise(N, both(band(350, 1600), tilt(-5))) * drift(N, .6, .1, 1, 2) ** 2
    return body + air * .4


@ring
def gale():
    """強い風のうなり。細い幅の音が、強さと一緒に上下する"""
    out = noise(N, both(band(70, 600), tilt(-4)), same=.3) * drift(N, .5, .3, 1, 2) ** 1.5
    for base, much in ((310, .5), (470, .4), (720, .22)):
        for side in (0, 1):
            push = drift(N, .45)
            pitch = base * (1 + .5 * (push - .5)) * (1 + .04 * side)
            a = shape(luck.standard_normal(N), band(0, base * .05, 1))
            b = shape(luck.standard_normal(N), band(0, base * .05, 1))
            turn = np.cumsum(pitch) * 2 * np.pi / SR
            turn += (round(turn[-1] / 2 / np.pi) * 2 * np.pi - turn[-1]) * np.arange(N) / N      # 輪になるよう、回る数を整数に
            tone = (a * np.cos(turn) + b * np.sin(turn)) * push ** 3
            out[side] += tone / tone.std() * much
    return out


@ring
def leaves():
    """針葉樹の葉ずれ。さーっという高い音と、小枝のふれ"""
    wash = noise(N, both(band(900, 9000, 1), tilt(-2.5))) * drift(N, .5, .08, 1, 2) ** 2.2
    fine = noise(N, both(band(3500, 14000), tilt(-2))) * drift(N, 1.1, 0, 1, 2) ** 3
    return wash / wash.std() + fine / fine.std() * .35 + drops(N, 260, (2500, 9000), .0025, hard=.8) * .16


@ring
def rain():
    """外の雨。地面と葉に当たる細かな粒と、遠くのざーっ"""
    far = noise(N, both(band(350, 9000, 1), tilt(-3)), same=.1) * drift(N, .4, .8, 1, 2)
    near = drops(N, 1500, (1400, 8500), .0016, hard=.55)
    fat = drops(N, 130, (380, 1500), .005, hard=.35)
    return far / far.std() + near * .55 + fat * .38


@ring
def roof():
    """木や石の屋根の下。上からの、にぶい連なり"""
    body = noise(N, both(band(90, 900, 1), tilt(-3.5)), same=.4) * drift(N, .4, .75, 1, 2)
    knock = drops(N, 420, (140, 620), .009, hard=.3)
    tick = drops(N, 260, (900, 2600), .003, hard=.5)
    drip = drops(N, 5, (700, 1500), .016, hard=0, deep=4)
    return body / body.std() + knock * .8 + tick * .2 + drip * .14


@ring
def tin():
    """鉄板の屋根の下。粒ごとに板が鳴る"""
    body = noise(N, both(band(250, 3200, 1), tilt(-3)), same=.3) * drift(N, .4, .75, 1, 2)
    hit = drops(N, 900, (700, 4200), .0045, hard=.35)
    call = drops(N, 120, (420, 1900), .022, hard=.05)
    return body / body.std() * .8 + hit * .8 + call * .42


@ring
def night():
    """夜の虫。コオロギ、スズムシ、遠くの草むら"""
    out = np.zeros((2, N))
    t = np.arange(N) / SR
    def insect(f, pulse, count, rest, pan, loud, far):
        """f = 高さ、pulse = 1秒の羽の打ち、count = ひと鳴きの打ち数、rest = 休み (秒)"""
        at = luck.uniform(0, 1)
        end = at + 14 - rest - count / pulse
        while at < end:
            note = np.zeros(sec(count / pulse + .05))
            fade = np.linspace(.35, 1, count) ** .7
            for c in range(count):
                n = sec(.72 / pulse)
                k = np.arange(n) / SR
                w = np.sin(np.pi * np.arange(n) / n) ** 1.3
                ff = f * (1 + .012 * np.sin(np.pi * k * pulse) + luck.normal(0, .0015))
                x = np.sin(2 * np.pi * np.cumsum(ff * np.ones(n)) / SR) + .06 * np.sin(4 * np.pi * np.cumsum(ff * np.ones(n)) / SR)
                lay(note, x * w, sec(c / pulse), fade[c] * luck.uniform(.85, 1))
            lay(out, shape(note, band(0, far)), sec(at), loud * luck.uniform(.8, 1), pan)
            at += count / pulse + rest * luck.uniform(.7, 1.5)
    insect(3900, 21, 14, .75, -.55, 1, 12000)
    insect(4150, 19, 18, 1.1, .7, .6, 8000)
    insect(3550, 24, 9, .5, .15, .32, 5000)
    insect(4420, 31, 56, 1.6, -.9, .28, 6000)
    insect(4300, 28, 64, 2.1, .45, .22, 5500)
    for f, pan, loud in ((4700, -.3, .05), (5150, .8, .045), (5600, -.8, .035)):      # とぎれない遠くの声
        f = round(f * 14) / 14
        beat = .5 + .5 * np.sin(2 * np.pi * round(46 * 14) / 14 * t + pan)
        lay(out, np.sin(2 * np.pi * f * t) * beat * drift(N, .4, .3, 1), 0, loud, pan)
    return out / out.std() + noise(N, both(band(2500, 9000), tilt(-3))) * .035


@ring
def pond():
    """池の水ぎわ。ちゃぷ、という小さな寄せ"""
    n = sec(10)
    out = noise(n, both(band(250, 2500), tilt(-5)), 1) * drift(n, .5, .1, 1) ** 2 * .5
    for _ in range(26):
        f = luck.uniform(320, 900)
        k = np.arange(sec(.16)) / SR
        x = np.sin(2 * np.pi * (f * k + f * 2.2 * k * k)) * np.exp(-k / luck.uniform(.018, .04)) * np.minimum(1, k / .004)
        lay(out, x, luck.integers(n), luck.uniform(.3, 1.6))
    return out


@ring
def fire():
    """たき火。低いゆらぎと、はぜる音"""
    n = sec(12)
    roar = noise(n, both(band(50, 420), tilt(-4)), 1) * drift(n, 4, .45, 1)
    hiss = noise(n, both(band(1500, 7500), tilt(-2)), 1) * drift(n, 2, .1, 1) ** 2
    out = roar + hiss * .1
    lay(out, crumbs(11.5, 34, (900, 7000), 1e9, .0016), 0, 1.3)
    for _ in range(17):      # 大きくはぜる
        x = add((puff(.05, band(700, 9000), .0004, .004), 1, 0), (ping([luck.uniform(300, 900)], [.012], [1.2], .08), 1, 0), (crumbs(.12, 120, (1500, 8000), .05, .002), .5, .01))
        lay(out, x, luck.integers(n), luck.uniform(.8, 2.6))
    return out


def wave(k):
    """寄せる波1回。盛り上がり、くずれ、広がって、砂へしみて引く"""
    long, top = 6.6 + k * .35, 1.5 + .22 * k
    n = sec(long)
    t = np.arange(n) / SR
    bump = lambda rise, fall: np.where(t < top, np.exp(-((t - top) / rise) ** 2), np.exp(-(np.maximum(0, t - top) / fall) ** 1.15))
    rag = lambda f, low: drift(n, f, low, 1)
    swell = noise(n, both(band(40, 210), tilt(-3)), 1) * bump(.75, .7)
    crash = noise(n, both(band(160, 2200), tilt(-4)), 1) * bump(.28, .55) * rag(5, .5)
    wash = noise(n, both(band(700, 6500), tilt(-3.5)), 1) * bump(.34, 1.25) * rag(7, .55)
    back = np.exp(-((t - top - 2.5) / 1.15) ** 2)
    fizz = noise(n, both(band(3200, 14000), tilt(-2)), 1) * (np.where(t > top, 1, 0) * (1 - np.exp(-np.maximum(0, t - top) / .35)) * np.exp(-np.maximum(0, t - top) / 1.5) + back * .28) * rag(12, .5)
    foam = crumbs(long, 240, (1800, 7000), 1e9, .0014)[:n] * np.exp(-((t - top - 1.5) / 1.1) ** 2)
    x = swell * .75 + crash * .9 + wash * .75 + fizz * .3 + foam * .45
    return x * np.minimum(1, t / .5) * np.minimum(1, (long - t) / .8)
