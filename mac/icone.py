"""Dessine l'icône de Kairos : un cerveau en lobes de couleur qui se croisent. Usage : icone.py dossier"""
import sys

import Quartz as Q
from Foundation import NSURL

# Lobes : ronds (x, y, rayon) sur une toile de 1024, y vers le bas
FRONT = [(330, 455, 118), (300, 560, 92), (420, 370, 112), (420, 510, 128)]
TOP = [(520, 350, 118), (640, 385, 122), (560, 460, 120)]
BACK = [(735, 480, 108), (745, 580, 92), (640, 540, 118)]
LOW = [(420, 650, 88), (520, 640, 100), (610, 650, 80)]
CYAN, AMBER, VIOLET, PINK = "00BFFF", "FFC000", "7D50F5", "FF4FC4"
CROSS = [(FRONT, TOP, "0A45E0"), (FRONT, LOW, "0A45E0"), (TOP, BACK, "FF4800"), (TOP, LOW, "FF4800"), (LOW, BACK, "7C16C9"), (FRONT, BACK, "0A45E0")]
FOLDS = [  # plis : départ, deux contrôles, arrivée
    ((262, 470), (330, 430), (350, 500), (420, 460)), ((385, 300), (400, 360), (470, 350), (478, 420)),
    ((590, 268), (560, 340), (640, 360), (610, 440)), ((400, 590), (500, 520), (600, 610), (700, 540)),
    ((800, 505), (770, 480), (750, 525), (705, 480)), ((478, 690), (500, 655), (540, 700), (590, 650)),
]


def color(hexa):
    return Q.CGColorCreateGenericRGB(*(int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)), 1)


def blob(circles):
    path = Q.CGPathCreateMutable()
    for x, y, r in circles:
        Q.CGPathAddEllipseInRect(path, None, Q.CGRectMake(x - r, y - r, 2 * r, 2 * r))
    return path


def draw(size, target, full):
    """full : carré plein, pour l'iPhone qui arrondit lui-même."""
    ctx = Q.CGBitmapContextCreate(None, size, size, 8, 0, Q.CGColorSpaceCreateWithName(Q.kCGColorSpaceSRGB), Q.kCGImageAlphaPremultipliedLast)
    Q.CGContextTranslateCTM(ctx, 0, size)
    Q.CGContextScaleCTM(ctx, size / 1024, -size / 1024)
    box = Q.CGRectMake(0, 0, 1024, 1024) if full else Q.CGRectMake(100, 100, 824, 824)
    Q.CGContextAddPath(ctx, Q.CGPathCreateWithRoundedRect(box, 0 if full else 186, 0 if full else 186, None))
    Q.CGContextSetFillColorWithColor(ctx, color("FFFFFF"))
    Q.CGContextFillPath(ctx)
    scale = 1.12 if full else 1.08
    Q.CGContextTranslateCTM(ctx, 512, 512)
    Q.CGContextScaleCTM(ctx, scale, scale)
    Q.CGContextTranslateCTM(ctx, -536, -500)
    # Tronc
    Q.CGContextSetLineCap(ctx, Q.kCGLineCapRound)
    Q.CGContextSetStrokeColorWithColor(ctx, color("7C16C9"))
    Q.CGContextSetLineWidth(ctx, 74)
    Q.CGContextMoveToPoint(ctx, 640, 660)
    Q.CGContextAddQuadCurveToPoint(ctx, 662, 740, 700, 775)
    Q.CGContextStrokePath(ctx)
    for lobe, tint in ((FRONT, CYAN), (TOP, AMBER), (BACK, VIOLET), (LOW, PINK)):
        Q.CGContextAddPath(ctx, blob(lobe))
        Q.CGContextSetFillColorWithColor(ctx, color(tint))
        Q.CGContextFillPath(ctx)
    for a, b, tint in CROSS:
        Q.CGContextSaveGState(ctx)
        for lobe in (a, b):
            Q.CGContextAddPath(ctx, blob(lobe))
            Q.CGContextClip(ctx)
        Q.CGContextSetFillColorWithColor(ctx, color(tint))
        Q.CGContextFillRect(ctx, Q.CGRectMake(0, 0, 1024, 1024))
        Q.CGContextRestoreGState(ctx)
    Q.CGContextSetStrokeColorWithColor(ctx, color("FFFFFF"))
    Q.CGContextSetLineWidth(ctx, 24)
    for (x, y), c1, c2, end in FOLDS:
        Q.CGContextMoveToPoint(ctx, x, y)
        Q.CGContextAddCurveToPoint(ctx, *c1, *c2, *end)
        Q.CGContextStrokePath(ctx)
    out = Q.CGImageDestinationCreateWithURL(NSURL.fileURLWithPath_(target), "public.png", 1, None)
    Q.CGImageDestinationAddImage(out, Q.CGBitmapContextCreateImage(ctx), None)
    Q.CGImageDestinationFinalize(out)


if __name__ == "__main__":
    folder = sys.argv[1]
    for side in (16, 32, 128, 256, 512):
        draw(side, f"{folder}/icon_{side}x{side}.png", False)
        draw(side * 2, f"{folder}/icon_{side}x{side}@2x.png", False)
    draw(1024, f"{folder}/../logo.png", True)
    draw(180, f"{folder}/../apple-touch-icon.png", True)
