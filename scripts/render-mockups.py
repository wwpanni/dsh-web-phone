#!/usr/bin/env python3
"""Render UI mockups for DSH Web Phone v1.0.4 redesign.

Requires Pillow (python3 -m pip install --target /tmp/pylibs pillow).
Outputs PNG files under docs/mockups/.
"""
import os
import sys

sys.path.insert(0, "/tmp/pylibs")
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "docs", "mockups")
os.makedirs(OUT, exist_ok=True)

FONT_PATH = "/tmp/fonts/NotoSansSC.ttf"
W, H = 750, 1624

DARK = dict(
    shell="#0E1014",
    web="#161617",
    card="#2B2B2E",
    card_border="#3A3A3F",
    surface="#1C1F26",
    surface2="#252A34",
    border="#2D323D",
    text="#F2F4F8",
    muted="#98A1B0",
    accent="#7C6BFF",
    accent2="#3B82F6",
    dock="#181B21",
    dock_border="#2B303A",
    sheet="#15171C",
    green="#34D399",
    danger="#F87171",
    dim=(0, 0, 0, 110),
    web_text="#F4F4F5",
    web_muted="#A1A1AA",
)

LIGHT = dict(
    shell="#F2F3F6",
    web="#F7F7F9",
    card="#FFFFFF",
    card_border="#E4E4E7",
    surface="#FFFFFF",
    surface2="#EEF0F5",
    border="#E2E5EC",
    text="#15171B",
    muted="#6D7584",
    accent="#5B5BF0",
    accent2="#2563EB",
    dock="#FFFFFF",
    dock_border="#E2E5EC",
    sheet="#FFFFFF",
    green="#059669",
    danger="#DC2626",
    dim=(0, 0, 0, 70),
    web_text="#18181B",
    web_muted="#71717A",
)

_font_cache = {}


def font(size, bold=False):
    key = (int(size), bold)
    if key not in _font_cache:
        f = ImageFont.truetype(FONT_PATH, key[0])
        try:
            f.set_variation_by_axes([700 if bold else 400])
        except Exception:
            pass
        _font_cache[key] = f
    return _font_cache[key]


def rgb(hexstr, a=None):
    h = hexstr.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return (r, g, b) if a is None else (r, g, b, a)


def text(d, xy, s, size, fill, anchor="la", bold=False, spacing=None):
    kw = {}
    if spacing is not None:
        kw["spacing"] = spacing
    d.text(xy, s, font=font(size, bold), fill=fill, anchor=anchor, **kw)


def tw(d, s, size, bold=False):
    return d.textlength(s, font=font(size, bold))


def blend(img, fn):
    """Draw translucent shapes on a temporary layer and alpha-composite."""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    fn(ImageDraw.Draw(layer))
    img.alpha_composite(layer)


def rrect(d, box, radius, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def shadow(base, box, radius, blur=16, dy=10, alpha=110, spread=0):
    """Add a soft drop shadow under a rounded rect onto RGBA base image."""
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    b = (box[0] - spread, box[1] - spread + dy, box[2] + spread, box[3] + spread + dy)
    ld.rounded_rectangle(b, radius=radius + spread, fill=(0, 0, 0, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(layer)


def gradient_rrect(base, box, radius, c1, c2, vertical=False):
    w, h = box[2] - box[0], box[3] - box[1]
    grad = Image.new("RGBA", (w, h))
    gd = ImageDraw.Draw(grad)
    for i in range(h if vertical else w):
        t = i / max(1, (h if vertical else w) - 1)
        col = tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3)) + (255,)
        if vertical:
            gd.line([(0, i), (w, i)], fill=col)
        else:
            gd.line([(i, 0), (i, h)], fill=col)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    base.paste(grad, (box[0], box[1]), mask)


def gradient_circle(base, cx, cy, r, c1, c2):
    size = r * 2
    grad = Image.new("RGBA", (size, size))
    gd = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(1, size - 1)
        col = tuple(int(c1[k] + (c2[k] - c1[k]) * t) for k in range(3)) + (255,)
        gd.line([(0, y), (size, y)], fill=col)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    base.paste(grad, (cx - r, cy - r), mask)


def check_mark(d, cx, cy, size, color, width=3):
    d.line(
        [(cx - size * 0.45, cy), (cx - size * 0.1, cy + size * 0.35), (cx + size * 0.5, cy - size * 0.35)],
        fill=color,
        width=width,
        joint="curve",
    )


def draw_status_bar(d, img, p, dark):
    """Status bar on themed shell background; returns nothing."""
    d.rectangle((0, 0, W, 66), fill=rgb(p["shell"]))
    text(d, (40, 34), "23:10", 27, rgb(p["text"]), anchor="lm", bold=True)
    # signal bars
    bx = W - 196
    for i in range(4):
        h = 8 + i * 5
        d.rounded_rectangle((bx + i * 11, 48 - h, bx + i * 11 + 7, 48), radius=3, fill=rgb(p["text"]))
    # wifi arcs
    wx, wy = W - 130, 48
    for r in (22, 14, 7):
        d.arc((wx - r, wy - r - 6, wx + r, wy + r - 6), start=225, end=315, fill=rgb(p["text"]), width=4)
    # battery
    tx, ty, tw_, th = W - 100, 31, 52, 28
    d.rounded_rectangle((tx, ty, tx + tw_, ty + th), radius=8, outline=rgb(p["text"]), width=3)
    d.rounded_rectangle((tx + tw_ + 2, ty + 8, tx + tw_ + 8, ty + th - 8), radius=3, fill=rgb(p["text"]))
    d.rounded_rectangle((tx + 5, ty + 5, tx + 5 + int((tw_ - 10) * 0.93), ty + th - 5), radius=4, fill=rgb(p["text"]))
    text(d, (tx - 10, 46), "93", 20, rgb(p["text"]), anchor="rm", bold=True)


def draw_dsh_web(d, img, p, dark):
    """Mock of the DSH web page inside the WebView."""
    web_bg = rgb(p["web"])
    d.rectangle((0, 66, W, 1480), fill=web_bg)
    fg = rgb(p["web_text"])
    muted = rgb(p["web_muted"])
    card = rgb(p["card"])
    card_border = rgb(p["card_border"])

    # top-left / top-right subtle buttons like in DSH page
    rrect(d, (36, 96, 82, 142), 12, outline=muted, width=3)
    d.line([(47, 106), (47, 132)], fill=muted, width=3)
    d.line([(36, 126), (62, 126)], fill=muted, width=3)
    rrect(d, (W - 82, 96, W - 36, 142), 12, outline=muted, width=3)
    d.line([(W - 47, 106), (W - 47, 132)], fill=muted, width=3)
    d.line([(W - 62, 126), (W - 36, 126)], fill=muted, width=3)

    # logo + title + badge
    cy = 560
    gradient_rrect(img, (W // 2 - 178, cy - 26, W // 2 - 130, cy + 22), 14, rgb(p["accent"]), rgb(p["accent2"]))
    text(d, (W // 2 - 154, cy), "D", 30, (255, 255, 255), anchor="mm", bold=True)
    text(d, (W // 2 - 118, cy + 2), "探索未至之境", 44, fg, anchor="lm", bold=True)
    badge_x = W // 2 + 172
    rrect(d, (badge_x, cy - 18, badge_x + 96, cy + 20), 19, fill=rgb(p["surface2"]))
    text(d, (badge_x + 48, cy + 1), "预览版", 21, fg, anchor="mm")

    # mode row
    my = 650
    text(d, (36, my), "默认  ∨      标准模式  ∨", 24, fg, anchor="lm")

    # input card
    box = (32, 720, W - 32, 980)
    if not dark:
        shadow(img, box, 26, blur=16, dy=6, alpha=40)
    d = ImageDraw.Draw(img)
    rrect(d, box, 26, fill=card, outline=card_border, width=2)
    text(d, (60, 760), "描述你想要构建的内容，/ 调用指令，@ 文件或", 22, muted, anchor="lm")
    text(d, (60, 796), "对话", 22, muted, anchor="lm")
    # row inside input card
    dy = 886
    d.ellipse((56, dy - 24, 104, dy + 24), outline=muted, width=3)
    d.line([(72, dy), (88, dy)], fill=muted, width=3)
    d.line([(80, dy - 8), (80, dy + 8)], fill=muted, width=3)
    # shield-ish chip
    d.rounded_rectangle((122, dy - 14, 158, dy + 14), radius=6, outline=muted, width=3)
    text(d, (176, dy), "∨", 22, muted, anchor="lm")
    text(d, (250, dy), "Hy4 flash · x0.03", 22, fg, anchor="lm")
    text(d, (450, dy), "High  ∨", 22, muted, anchor="lm")
    # send button
    gx = W - 100
    gradient_circle(img, gx, dy, 30, rgb(p["accent2"]), rgb(p["accent"]))
    d = ImageDraw.Draw(img)
    d.line([(gx, dy + 10), (gx, dy - 10)], fill=(255, 255, 255), width=3)
    d.line([(gx - 8, dy - 1), (gx, dy - 10), (gx + 8, dy - 1)], fill=(255, 255, 255), width=3)


def icon_home(d, cx, cy, color):
    d.line([(cx - 13, cy - 2), (cx, cy - 13), (cx + 13, cy - 2)], fill=color, width=4, joint="curve")
    rrect(d, (cx - 9, cy - 2, cx + 9, cy + 12), 3, outline=color, width=4)


def icon_globe(d, cx, cy, color):
    d.ellipse((cx - 12, cy - 12, cx + 12, cy + 12), outline=color, width=4)
    d.ellipse((cx - 6, cy - 12, cx + 6, cy + 12), outline=color, width=3)
    d.line([(cx - 12, cy), (cx + 12, cy)], fill=color, width=3)


def icon_update(d, cx, cy, color):
    d.line([(cx, cy - 12), (cx, cy + 3)], fill=color, width=4, joint="curve")
    d.line([(cx - 7, cy - 3), (cx, cy + 4), (cx + 7, cy - 3)], fill=color, width=4, joint="curve")
    d.line([(cx - 12, cy + 9), (cx + 12, cy + 9)], fill=color, width=4)
    d.line([(cx - 12, cy + 9), (cx - 12, cy + 5)], fill=color, width=4)
    d.line([(cx + 12, cy + 9), (cx + 12, cy + 5)], fill=color, width=4)


def icon_sliders(d, cx, cy, color):
    for i, (yy, kx) in enumerate([(cy - 8, cx + 4), (cy, cx - 5), (cy + 8, cx + 2)]):
        d.line([(cx - 12, yy), (cx + 12, yy)], fill=color, width=3)
        d.ellipse((kx - 4, yy - 4, kx + 4, yy + 4), fill=color)


def draw_dock(img, p, active=None, badge_update=True):
    """Full-width bottom bar that occupies its own layout space (web ends above it)."""
    d = ImageDraw.Draw(img)
    top = 1480
    # opaque bar background + top divider
    d.rectangle((0, top, W, H), fill=rgb(p["dock"]))
    d.line([(0, top), (W, top)], fill=rgb(p["dock_border"]), width=2)
    # bottom safe-area gesture indicator
    d.rounded_rectangle((W // 2 - 70, H - 14, W // 2 + 70, H - 9), radius=3, fill=rgb(p["muted"], 120))
    cols = {"update": W // 4, "settings": W * 3 // 4}
    icon_y = top + 46
    label_y = top + 88
    for key in ("update", "settings"):
        cx = cols[key]
        is_active = key == active
        color = rgb(p["accent"]) if is_active else rgb(p["muted"])
        if key == "update":
            icon_update(d, cx, icon_y, color)
            label = "更新"
            if badge_update:
                d.ellipse((cx + 14, icon_y - 22, cx + 30, icon_y - 6), fill=rgb(p["danger"]))
        else:
            icon_sliders(d, cx, icon_y, color)
            label = "设置"
        text(d, (cx, label_y), label, 22, color, anchor="mm", bold=is_active)
    return


def draw_home_screen(p, dark, active="home"):
    img = Image.new("RGBA", (W, H), rgb(p["shell"]) + (255,))
    d = ImageDraw.Draw(img)
    draw_status_bar(d, img, p, dark)
    draw_dsh_web(d, img, p, dark)
    draw_dock(img, p, active=active)
    return img


def overlay_sheet(img, p, top):
    dim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(dim).rectangle((0, 0, W, H), fill=p["dim"])
    img.alpha_composite(dim)
    # sheet shadow & panel
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((0, top - 30, W, H + 40), radius=34, fill=(0, 0, 0, 140))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, top, W, H + 36), radius=34, fill=rgb(p["sheet"]))
    blend(img, lambda ld: ld.rounded_rectangle((W // 2 - 36, top + 18, W // 2 + 36, top + 26), radius=4, fill=rgb(p["muted"], 150)))
    return ImageDraw.Draw(img)


def sheet_header(d, p, top, title):
    text(d, (36, top + 68), title, 34, rgb(p["text"]), anchor="lm", bold=True)
    cx, cy = W - 52, top + 66
    d.ellipse((cx - 20, cy - 20, cx + 20, cy + 20), fill=rgb(p["surface2"]))
    d.line([(cx - 7, cy - 7), (cx + 7, cy + 7)], fill=rgb(p["muted"]), width=3)
    d.line([(cx + 7, cy - 7), (cx - 7, cy + 7)], fill=rgb(p["muted"]), width=3)


def draw_sites_sheet(dark=True):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 840
    d = overlay_sheet(img, p, top)
    sheet_header(d, p, top, "DSH 连接")
    text(d, (36, top + 118), "选择要连接的 DSH 地址（局域网 / Lucky 反向代理）", 22, rgb(p["muted"]), anchor="lm")
    rows = [
        ("默认", "https://deepseek.6660519.xyz", True),
        ("家里局域网", "http://192.168.1.10:13080", False),
    ]
    y = top + 160
    for name, url, cur in rows:
        box = (32, y, W - 32, y + 116)
        rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
        # globe tile
        blend(img, lambda ld, yy=y: ld.rounded_rectangle((52, yy + 28, 112, yy + 88), radius=18, fill=rgb(p["accent"], 36)))
        d = ImageDraw.Draw(img)
        icon_globe(d, 82, y + 58, rgb(p["accent"]))
        text(d, (132, y + 42), name, 26, rgb(p["text"]), anchor="lm", bold=True)
        text(d, (132, y + 78), url, 19, rgb(p["muted"]), anchor="lm")
        if cur:
            d.ellipse((W - 92, y + 36, W - 56, y + 72), fill=rgb(p["accent"]))
            check_mark(d, W - 74, y + 54, 22, (255, 255, 255), width=3)
        else:
            # chevron
            d.line([(W - 76, y + 44), (W - 64, y + 58), (W - 76, y + 72)], fill=rgb(p["muted"]), width=3)
        y += 132
    # add button
    btn = (32, y + 28, W - 32, y + 112)
    shadow(img, btn, 24, blur=14, dy=6, alpha=100)
    gradient_rrect(img, btn, 24, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    text(d, (W // 2, btn[1] + 42), "＋  添加地址", 27, (255, 255, 255), anchor="mm", bold=True)
    text(d, (W // 2, btn[3] + 40), "地址保存在本机，切换后自动重新加载页面", 20, rgb(p["muted"]), anchor="mm")
    return img


def draw_update_sheet(dark=False):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 920
    d = overlay_sheet(img, p, top)
    sheet_header(d, p, top, "更新")
    # version card
    box = (32, top + 116, W - 32, top + 228)
    rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (60, top + 154), "当前版本", 20, rgb(p["muted"]), anchor="lm")
    text(d, (60, top + 194), "v1.0.4  ·  Android 104", 28, rgb(p["text"]), anchor="lm", bold=True)
    pill = (W - 178, top + 146, W - 52, top + 190)
    blend(img, lambda ld: ld.rounded_rectangle(pill, radius=22, fill=rgb(p["green"], 40)))
    d = ImageDraw.Draw(img)
    text(d, (W - 115, top + 168), "已是最新", 20, rgb(p["green"]), anchor="mm", bold=True)

    # primary button
    btn = (32, top + 268, W - 32, top + 360)
    shadow(img, btn, 24, blur=14, dy=6, alpha=100)
    gradient_rrect(img, btn, 24, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    icon_update(d, W // 2 - 78, btn[1] + 45, (255, 255, 255))
    text(d, (W // 2 - 44, btn[1] + 46), "检查 App 更新", 28, (255, 255, 255), anchor="lm", bold=True)

    # discovery card (state demo)
    box2 = (32, top + 390, W - 32, top + 560)
    rrect(d, box2, 22, fill=rgb(p["surface2"]))
    d.ellipse((56, top + 420, 84, top + 448), fill=rgb(p["accent"]))
    text(d, (100, top + 434), "发现新版本  v1.0.5", 24, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (56, top + 486), "• 修复设置页入口 • 优化深色模式底部卡片", 19, rgb(p["muted"]), anchor="lm")
    text(d, (56, top + 524), "APK 大小：约 63 MB", 19, rgb(p["muted"]), anchor="lm")
    # inline button
    rrect(d, (W - 196, top + 480, W - 56, top + 536), 16, fill=rgb(p["accent"]))
    text(d, (W - 126, top + 508), "下载并安装", 20, (255, 255, 255), anchor="mm", bold=True)

    text(d, (36, top + 606), "从 GitHub Releases 获取新版本，下载 APK 后直接安装；", 20, rgb(p["muted"]), anchor="lm")
    text(d, (36, top + 640), "更新不会清除已保存的站点。", 20, rgb(p["muted"]), anchor="lm")
    return img


def draw_settings_sheet(dark=True):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 740
    d = overlay_sheet(img, p, top)
    sheet_header(d, p, top, "设置")

    text(d, (36, top + 122), "外观", 22, rgb(p["muted"]), anchor="lm")
    seg = (32, top + 150, W - 32, top + 230)
    rrect(d, seg, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    labels = ["跟随系统", "浅色", "深色"]
    sw = (seg[2] - seg[0]) / 3
    for i, lab in enumerate(labels):
        x = seg[0] + sw * i
        if i == 0:
            rrect(d, (x + 6, seg[1] + 6, x + sw - 6, seg[3] - 6), 18, fill=rgb(p["accent"]))
            col = (255, 255, 255)
        else:
            col = rgb(p["muted"])
        text(d, (x + sw / 2, (seg[1] + seg[3]) / 2), lab, 22, col, anchor="mm", bold=(i == 0))

    # DSH connection card
    box = (32, top + 260, W - 32, top + 400)
    rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    rrect(d, (52, top + 290, 112, top + 350), 18, fill=rgb(p["accent"], 36))
    icon_globe(d, 82, top + 320, rgb(p["accent"]))
    text(d, (132, top + 302), "DSH 连接", 26, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (132, top + 342), "默认 · https://deepseek.6660519.xyz", 19, rgb(p["muted"]), anchor="lm")
    text(d, (W - 60, top + 330), "›", 34, rgb(p["muted"]), anchor="rm")
    text(d, (36, top + 432), "切换、添加或移除 DSH 地址", 19, rgb(p["muted"]), anchor="lm")

    # about card
    box2 = (32, top + 474, W - 32, top + 574)
    rrect(d, box2, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (60, top + 510), "DSH Web 手机版", 25, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (60, top + 546), "版本 v1.0.4（Android 104）", 19, rgb(p["muted"]), anchor="lm")
    text(d, (W - 60, top + 524), "›", 34, rgb(p["muted"]), anchor="rm")

    # danger row
    danger = (32, top + 594, W - 32, top + 684)
    blend(img, lambda ld: ld.rounded_rectangle(danger, radius=22, fill=rgb(p["danger"], 26), outline=rgb(p["danger"], 60), width=2))
    d = ImageDraw.Draw(img)
    text(d, (60, top + 639), "清空本机地址本", 24, rgb(p["danger"]), anchor="lm", bold=True)
    text(d, (W - 60, top + 639), "›", 30, rgb(p["danger"]), anchor="rm")

    text(d, (W // 2, top + 742), "DSH 手机端外壳", 20, rgb(p["muted"]), anchor="mm")
    return img


def save(img, name):
    path = os.path.join(OUT, name)
    img.convert("RGB").save(path, "PNG", optimize=True)
    print("wrote", path, img.size)


def montage(images, name, scale=0.42, pad=26):
    scaled = [im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS) for im in images]
    w = sum(im.width for im in scaled) + pad * (len(scaled) + 1)
    h = max(im.height for im in scaled) + pad * 2
    canvas = Image.new("RGB", (w, h), (24, 26, 32))
    x = pad
    for im in scaled:
        canvas.paste(im.convert("RGB"), (x, pad))
        x += im.width + pad
    path = os.path.join(OUT, name)
    canvas.save(path, "PNG", optimize=True)
    print("wrote", path, canvas.size)


def draw_add_sheet_keyboard():
    """Add-site sheet with the soft keyboard open (Android-like IME)."""
    p = DARK
    img = Image.new("RGBA", (W, H), rgb(p["shell"]) + (255,))
    d = ImageDraw.Draw(img)
    draw_status_bar(d, img, p, True)
    draw_dsh_web(d, img, p, True)
    # dock is hidden while the keyboard is up; content is dimmed behind sheet
    dim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(dim).rectangle((0, 0, W, H), fill=(0, 0, 0, 140))
    img.alpha_composite(dim)

    kb_top = 1040
    sheet_top = 360
    # sheet flush with keyboard, rounded top only
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, sheet_top, W, kb_top + 40), radius=34, fill=rgb(p["sheet"]))
    d.rectangle((0, kb_top, W, kb_top + 40), fill=rgb(p["sheet"]))
    blend(img, lambda ld: ld.rounded_rectangle((W // 2 - 36, sheet_top + 18, W // 2 + 36, sheet_top + 26), radius=4, fill=rgb(p["muted"], 150)))
    d = ImageDraw.Draw(img)
    sheet_header(d, p, sheet_top, "添加地址")
    text(d, (36, sheet_top + 118), "输入 DSH 地址并保存", 22, rgb(p["muted"]), anchor="lm")

    # focused URL input
    f1 = (32, sheet_top + 156, W - 32, sheet_top + 244)
    rrect(d, f1, 20, fill=rgb(p["surface"]), outline=rgb(p["accent"]), width=3)
    text(d, (58, sheet_top + 200), "https://deepseek.6660519.xyz", 24, rgb(p["text"]), anchor="lm")
    # cursor
    cx = 58 + tw(d, "https://deepseek.6660519.xyz", 24)
    d.line([(cx + 4, sheet_top + 180), (cx + 4, sheet_top + 222)], fill=rgb(p["accent"]), width=3)

    # name input
    f2 = (32, sheet_top + 262, W - 32, sheet_top + 350)
    rrect(d, f2, 20, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (58, sheet_top + 306), "名称（可选）", 24, rgb(p["muted"]), anchor="lm")

    # save button
    btn = (32, sheet_top + 386, W - 32, sheet_top + 470)
    shadow(img, btn, 24, blur=14, dy=6, alpha=110)
    gradient_rrect(img, btn, 24, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    text(d, (W // 2, btn[1] + 42), "保存并连接", 27, (255, 255, 255), anchor="mm", bold=True)
    text(d, (W // 2, sheet_top + 520), "支持局域网 http:// 与 Lucky 反向代理 https://", 20, rgb(p["muted"]), anchor="mm")

    # ---- keyboard ----
    d.rectangle((0, kb_top, W, H), fill=(24, 26, 31))
    d.line([(0, kb_top), (W, kb_top)], fill=(44, 48, 57), width=2)
    # suggestion strip
    sug = ["https", "deepseek", "6660519", "xyz"]
    sx = 40
    for s in sug:
        rrect(d, (sx, kb_top + 14, sx + 150, kb_top + 58), 14, fill=(40, 44, 53))
        text(d, (sx + 75, kb_top + 36), s, 21, rgb(p["muted"]), anchor="mm")
        sx += 168
    # key rows
    rows = [
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
        ["⇧", "z", "x", "c", "v", "b", "n", "m", "DEL"],
    ]
    key_bg = (46, 50, 59)
    key_fg = (238, 240, 244)
    y = kb_top + 76
    for ri, row in enumerate(rows):
        n = len(row)
        kw = 66 if ri < 2 else 74
        gap = 6
        total = n * kw + (n - 1) * gap
        if ri == 2:
            total = 9 * kw + 8 * gap
        x = (W - total) / 2
        for key in row:
            rrect(d, (x, y, x + kw, y + 78), 12, fill=key_bg)
            text(d, (x + kw / 2, y + 40), key, 22 if key == "DEL" else 30, key_fg, anchor="mm", bold=(len(key) == 1))
            x += kw + gap
        y += 86
    # bottom row
    bw = 112
    rrect(d, (14, y, 14 + 120, y + 78), 12, fill=key_bg)
    text(d, (74, y + 40), "?123", 24, key_fg, anchor="mm", bold=True)
    rrect(d, (142, y, 142 + 60, y + 78), 12, fill=key_bg)
    text(d, (172, y + 40), ",", 30, key_fg, anchor="mm", bold=True)
    rrect(d, (210, y, 210 + 350, y + 78), 12, fill=key_bg)
    text(d, (385, y + 40), "空格", 22, key_fg, anchor="mm")
    rrect(d, (568, y, 568 + 60, y + 78), 12, fill=key_bg)
    text(d, (598, y + 40), ".", 30, key_fg, anchor="mm", bold=True)
    rrect(d, (636, y, W - 14, y + 78), 12, fill=rgb(p["accent"]))
    text(d, ((636 + W - 14) / 2, y + 40), "完成", 24, (255, 255, 255), anchor="mm", bold=True)
    # nav bar
    d.line([(W // 2 - 50, H - 26), (W // 2 + 50, H - 26)], fill=(120, 126, 138), width=6)
    return img


if __name__ == "__main__":
    dark_home = draw_home_screen(DARK, True)
    light_home = draw_home_screen(LIGHT, False)
    sites = draw_sites_sheet(True)
    update = draw_update_sheet(False)
    settings_sheet = draw_settings_sheet(True)
    keyboard = draw_add_sheet_keyboard()

    save(dark_home, "01-home-dark.png")
    save(light_home, "02-home-light.png")
    save(sites, "03-sites-sheet-dark.png")
    save(update, "04-update-sheet-light.png")
    save(settings_sheet, "05-settings-sheet-dark.png")
    save(keyboard, "06-add-site-keyboard-dark.png")
    montage([dark_home, light_home, sites, update, settings_sheet, keyboard], "00-overview.png", scale=0.34, pad=18)
