#!/usr/bin/env python3
"""Render UI mockups for DSH Web Phone (current UI).

Requires Pillow (python3 -m pip install --target /tmp/pylibs pillow) and
NotoSansSC font at /tmp/fonts/NotoSansSC.ttf.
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
BAR_TOP = 1490
SHEET_H = H - 46

DARK = dict(
    shell="#0E1014", web="#151517", card="#2B2B2E", card_border="#3A3A3F",
    surface="#1C1F26", surface2="#252A34", border="#2D323D",
    text="#F2F4F8", muted="#98A1B0", accent="#7C6BFF", accent2="#3B82F6",
    bar="#181B21", bar_border="#2B303A", sheet="#15171C",
    green="#34D399", danger="#F87171", dim=(0, 0, 0, 110),
    web_text="#F4F4F5", web_muted="#A1A1AA", web_card="#1F2023",
)
LIGHT = dict(
    shell="#F2F3F6", web="#FFFFFF", card="#FFFFFF", card_border="#E4E4E7",
    surface="#FFFFFF", surface2="#EEF0F5", border="#E2E5EC",
    text="#15171B", muted="#6D7584", accent="#5B5BF0", accent2="#2563EB",
    bar="#FFFFFF", bar_border="#E2E5EC", sheet="#FFFFFF",
    green="#059669", danger="#DC2626", dim=(0, 0, 0, 70),
    web_text="#18181B", web_muted="#71717A", web_card="#FFFFFF",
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


def text(d, xy, s, size, fill, anchor="la", bold=False):
    d.text(xy, s, font=font(size, bold), fill=fill, anchor=anchor)


def blend(img, fn):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    fn(ImageDraw.Draw(layer))
    img.alpha_composite(layer)


def rrect(d, box, radius, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def shadow(base, box, radius, blur=16, dy=10, alpha=110):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(
        (box[0], box[1] + dy, box[2], box[3] + dy), radius=radius, fill=(0, 0, 0, alpha)
    )
    base.alpha_composite(layer.filter(ImageFilter.GaussianBlur(blur)))


def grad_rrect(base, box, radius, c1, c2):
    w, h = box[2] - box[0], box[3] - box[1]
    grad = Image.new("RGBA", (w * 2, 1))
    gd = ImageDraw.Draw(grad)
    for x in range(w * 2):
        t = x / (w * 2 - 1)
        gd.point((x, 0), fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,))
    grad = grad.resize((w, h))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    base.paste(grad, (box[0], box[1]), mask)


def check_mark(d, cx, cy, size, color, width=3):
    d.line([(cx - size * 0.45, cy), (cx - size * 0.1, cy + size * 0.38), (cx + size * 0.48, cy - size * 0.42)],
           fill=color, width=width, joint="curve")


def draw_status_bar(d, p):
    d.rectangle((0, 0, W, 66), fill=rgb(p["shell"]))
    text(d, (40, 34), "23:10", 27, rgb(p["text"]), anchor="lm", bold=True)
    bx = W - 196
    for i in range(4):
        h = 8 + i * 5
        d.rounded_rectangle((bx + i * 11, 48 - h, bx + i * 11 + 7, 48), radius=3, fill=rgb(p["text"]))
    wx, wy = W - 130, 48
    for r in (22, 14, 7):
        d.arc((wx - r, wy - r - 6, wx + r, wy + r - 6), start=225, end=315, fill=rgb(p["text"]), width=4)
    tx, ty, tw_, th = W - 100, 31, 52, 28
    d.rounded_rectangle((tx, ty, tx + tw_, ty + th), radius=8, outline=rgb(p["text"]), width=3)
    d.rounded_rectangle((tx + tw_ + 2, ty + 8, tx + tw_ + 8, ty + th - 8), radius=3, fill=rgb(p["text"]))
    d.rounded_rectangle((tx + 5, ty + 5, tx + 5 + int((tw_ - 10) * 0.93), ty + th - 5), radius=4, fill=rgb(p["text"]))


def draw_dsh_web(d, img, p, dark):
    d.rectangle((0, 66, W, BAR_TOP), fill=rgb(p["web"]))
    fg, muted = rgb(p["web_text"]), rgb(p["web_muted"])
    card = rgb(p["web_card"])
    card_border = rgb(p["card_border"]) if dark else rgb("#E8E8EA")

    # top-left sidebar toggle / top-right right-panel toggle
    for x0, mode in ((36, "left"), (W - 82, "right")):
        rrect(d, (x0, 96, x0 + 46, 142), 12, outline=muted, width=3)
        d.line([(x0 + 12, 108), (x0 + 34, 108)], fill=muted, width=3)
        d.line([(x0 + 12, 120), (x0 + 34, 120)], fill=muted, width=3)
        d.line([(x0 + 12, 132), (x0 + 26, 132)], fill=muted, width=3)

    cy = 520
    grad_rrect(img, (W // 2 - 180, cy - 26, W // 2 - 132, cy + 22), 14, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    text(d, (W // 2 - 156, cy), "D", 30, (255, 255, 255), anchor="mm", bold=True)
    text(d, (W // 2 - 118, cy + 2), "探索未至之境", 44, fg, anchor="lm", bold=True)
    bx = W // 2 + 172
    rrect(d, (bx, cy - 18, bx + 96, cy + 20), 19, fill=rgb(p["surface2"]))
    text(d, (bx + 48, cy + 1), "预览版", 21, fg, anchor="mm")

    text(d, (36, 620), "默认  ∨      标准模式  ∨", 24, fg, anchor="lm")

    box = (32, 690, W - 32, 950)
    if not dark:
        shadow(img, box, 26, blur=16, dy=6, alpha=40)
    d = ImageDraw.Draw(img)
    rrect(d, box, 26, fill=card, outline=card_border, width=2)
    text(d, (60, 732), "描述你想要构建的内容，/ 调用指令，@ 文件或", 22, muted, anchor="lm")
    text(d, (60, 768), "对话", 22, muted, anchor="lm")
    dy = 876
    d.ellipse((56, dy - 24, 104, dy + 24), outline=muted, width=3)
    d.line([(72, dy), (88, dy)], fill=muted, width=3)
    d.line([(80, dy - 8), (80, dy + 8)], fill=muted, width=3)
    d.rounded_rectangle((122, dy - 14, 158, dy + 14), radius=6, outline=muted, width=3)
    text(d, (176, dy), "∨", 22, muted, anchor="lm")
    text(d, (226, dy), "DeepSeek 模型 · 默认", 22, fg, anchor="lm")
    text(d, (462, dy), "High  ∨", 22, muted, anchor="lm")
    gx = W - 100
    d.ellipse((gx - 30, dy - 30, gx + 30, dy + 30), fill=rgb(p["accent2"]))
    d.line([(gx, dy + 10), (gx, dy - 10)], fill=(255, 255, 255), width=3)
    d.line([(gx - 8, dy - 1), (gx, dy - 10), (gx + 8, dy - 1)], fill=(255, 255, 255), width=3)


def icon_refresh(d, cx, cy, color):
    d.arc((cx - 13, cy - 13, cx + 13, cy + 13), start=40, end=330, fill=color, width=4)
    d.line([(cx + 6, cy - 13), (cx + 12, cy - 8)], fill=color, width=4)
    d.line([(cx + 6, cy - 13), (cx + 7, cy - 6)], fill=color, width=4)


def icon_menu(d, cx, cy, color):
    for yy in (-9, 0, 9):
        d.line([(cx - 13, cy + yy), (cx + 13, cy + yy)], fill=color, width=4)


def icon_globe(d, cx, cy, color):
    d.ellipse((cx - 12, cy - 12, cx + 12, cy + 12), outline=color, width=4)
    d.ellipse((cx - 6, cy - 12, cx + 6, cy + 12), outline=color, width=3)
    d.line([(cx - 12, cy), (cx + 12, cy)], fill=color, width=3)


def icon_key(d, cx, cy, color):
    d.ellipse((cx - 13, cy - 10, cx + 3, cy + 6), outline=color, width=4)
    d.line([(cx + 2, cy + 2), (cx + 14, cy + 14)], fill=color, width=4)
    d.line([(cx + 8, cy + 8), (cx + 12, cy + 4)], fill=color, width=4)


def icon_contrast(d, cx, cy, color):
    d.ellipse((cx - 12, cy - 12, cx + 12, cy + 12), outline=color, width=4)
    d.pieslice((cx - 10, cy - 10, cx + 10, cy + 10), start=90, end=270, fill=color)


def icon_download(d, cx, cy, color):
    d.line([(cx, cy - 12), (cx, cy + 3)], fill=color, width=4)
    d.line([(cx - 7, cy - 3), (cx, cy + 4), (cx + 7, cy - 3)], fill=color, width=4, joint="curve")
    d.line([(cx - 12, cy + 9), (cx + 12, cy + 9)], fill=color, width=4)


def icon_folder(d, cx, cy, color):
    d.rounded_rectangle((cx - 13, cy - 8, cx + 13, cy + 10), radius=4, outline=color, width=4)
    d.line([(cx - 13, cy - 8), (cx - 7, cy - 13), (cx + 2, cy - 13)], fill=color, width=4)


def icon_resize(d, cx, cy, color):
    d.line([(cx - 11, cy), (cx + 11, cy)], fill=color, width=4)
    d.line([(cx - 11, cy - 7), (cx - 11, cy + 7)], fill=color, width=4)
    d.line([(cx + 11, cy - 7), (cx + 11, cy + 7)], fill=color, width=4)


def icon_desktop(d, cx, cy, color):
    d.rounded_rectangle((cx - 13, cy - 11, cx + 13, cy + 6), radius=4, outline=color, width=4)
    d.line([(cx - 7, cy + 13), (cx + 7, cy + 13)], fill=color, width=4)
    d.line([(cx, cy + 6), (cx, cy + 13)], fill=color, width=4)


def icon_check(d, cx, cy, color):
    check_mark(d, cx, cy, 22, color, width=3)


ICONS = {
    "key": icon_key, "contrast": icon_contrast, "download": icon_download,
    "folder": icon_folder, "resize": icon_resize, "desktop": icon_desktop,
    "globe": icon_globe, "info": icon_contrast,
}


def draw_dock(img, p, badge=True):
    d = ImageDraw.Draw(img)
    d.rectangle((0, BAR_TOP, W, H), fill=rgb(p["bar"]))
    d.line([(0, BAR_TOP), (W, BAR_TOP)], fill=rgb(p["bar_border"]), width=2)
    d.rounded_rectangle((W // 2 - 70, H - 13, W // 2 + 70, H - 8), radius=3, fill=rgb(p["muted"], 120))
    for key, cx, label in (("refresh", W // 4, "刷新"), ("menu", W * 3 // 4, "菜单")):
        color = rgb(p["muted"])
        icon_y = BAR_TOP + 44
        if key == "refresh":
            icon_refresh(d, cx, icon_y, color)
        else:
            icon_menu(d, cx, icon_y, color)
            if badge:
                d.ellipse((cx + 14, icon_y - 22, cx + 30, icon_y - 6), fill=rgb(p["danger"]))
        text(d, (cx, BAR_TOP + 84), label, 22, color, anchor="mm")


def draw_home_screen(p, dark):
    img = Image.new("RGBA", (W, H), rgb(p["shell"]) + (255,))
    d = ImageDraw.Draw(img)
    draw_status_bar(d, p)
    draw_dsh_web(d, img, p, dark)
    draw_dock(img, p)
    return img


def overlay_sheet(img, p, top):
    dim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(dim).rectangle((0, 0, W, H), fill=p["dim"])
    img.alpha_composite(dim)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((0, top - 30, W, H + 40), radius=34, fill=(0, 0, 0, 140))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, top, W, H + 40), radius=34, fill=rgb(p["sheet"]))
    rrect(d, (W // 2 - 36, top + 18, W // 2 + 36, top + 26), 4, fill=rgb(p["muted"], 150))
    return ImageDraw.Draw(img)


def sheet_header(img, d, p, top, title, subtitle=None):
    text(d, (36, top + 66), title, 36, rgb(p["text"]), anchor="lm", bold=True)
    cy = top + 66
    if subtitle:
        text(d, (36, top + 112), subtitle, 22, rgb(p["muted"]), anchor="lm")
    cx, cy2 = W - 56, top + 66
    d.ellipse((cx - 24, cy2 - 24, cx + 24, cy2 + 24), fill=rgb(p["surface2"]))
    d.line([(cx - 8, cy2 - 8), (cx + 8, cy2 + 8)], fill=rgb(p["muted"]), width=3)
    d.line([(cx + 8, cy2 - 8), (cx - 8, cy2 + 8)], fill=rgb(p["muted"]), width=3)


def card_row(img, d, p, y, icon, title, sub, badge_dot=False, switch=None):
    box = (32, y, W - 32, y + 112)
    rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    blend(img, lambda ld: rrect(ld, (52, y + 28, 108, y + 84), 17, fill=rgb(p["accent"], 36)))
    d = ImageDraw.Draw(img)
    ICONS[icon](d, 80, y + 56, rgb(p["accent"]))
    text(d, (126, y + 40), title, 27, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (126, y + 76), sub, 20, rgb(p["muted"]), anchor="lm")
    if switch is not None:
        sw_x0, sw_y0 = W - 120, y + 38
        rrect(d, (sw_x0, sw_y0, sw_x0 + 64, sw_y0 + 36), 18,
              fill=rgb(p["accent"]) if switch else rgb(p["surface2"]))
        d.ellipse((sw_x0 + (34 if switch else 4), sw_y0 + 4, sw_x0 + (60 if switch else 30), sw_y0 + 32),
                  fill=(255, 255, 255))
    elif badge_dot:
        d.ellipse((W - 82, y + 52, W - 64, y + 70), fill=rgb(p["danger"]))
        d.line([(W - 62, y + 44), (W - 50, y + 56), (W - 62, y + 68)], fill=rgb(p["muted"]), width=3)
    else:
        d.line([(W - 62, y + 44), (W - 50, y + 56), (W - 62, y + 68)], fill=rgb(p["muted"]), width=3)


def draw_menu_sheet(dark=True):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 420
    d = overlay_sheet(img, p, top)
    sheet_header(img, d, p, top, "菜单")
    y = top + 118
    rows = [
        ("key", "登录管理", "DSH 连接、登录密码", False),
        ("contrast", "外观设置", "深浅色模式 · 当前：跟随系统", False),
        ("download", "更新", "发现新版本，点击查看", True),
        ("folder", "下载记录", "查看在 DSH 网页中下载的文件", False),
        ("resize", "底部栏高度调节", "调整底部按钮栏的高度", False),
        ("desktop", "访问电脑版", "开启后使用电脑版网页布局", None),
    ]
    for icon, title, sub, extra in rows:
        card_row(img, d, p, y, icon, title, sub,
                 badge_dot=extra is True, switch=False if extra is None else None)
        d = ImageDraw.Draw(img)
        y += 122
    text(d, (W // 2, y + 18), "DSH v1.3.13", 20, rgb(p["muted"]), anchor="mm")
    return img


def draw_appearance_sheet(dark=False):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 760
    d = overlay_sheet(img, p, top)
    sheet_header(img, d, p, top, "外观设置", "选择 App 界面的深浅色外观")
    text(d, (36, top + 162), "外观模式", 22, rgb(p["muted"]), anchor="lm")
    seg = (32, top + 190, W - 32, top + 280)
    rrect(d, seg, 22, fill=rgb(p["surface2"]), outline=rgb(p["border"]), width=2)
    labels = ["跟随系统", "浅色", "深色"]
    sw = (seg[2] - seg[0]) / 3
    for i, lab in enumerate(labels):
        x = seg[0] + sw * i
        if i == 0:
            rrect(d, (x + 6, seg[1] + 6, x + sw - 6, seg[3] - 6), 17, fill=rgb(p["accent"]))
            col = (255, 255, 255)
        else:
            col = rgb(p["muted"])
        text(d, (x + sw / 2, (seg[1] + seg[3]) / 2), lab, 24, col, anchor="mm", bold=(i == 0))
    text(d, (40, top + 316), "深浅色外观只作用于 App 外壳（状态栏、安全区、底栏和弹窗），", 20, rgb(p["muted"]), anchor="lm")
    text(d, (40, top + 352), "不会强制改变 DSH 网页自身的主题。", 20, rgb(p["muted"]), anchor="lm")
    text(d, (40, top + 404), "选择「跟随系统」时，App 会随手机的深浅色设置自动切换。", 20, rgb(p["muted"]), anchor="lm")
    rrect(d, (32, top + 470, W - 32, top + 590), 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (60, top + 510), "当前模式：跟随系统", 26, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (60, top + 550), "浅色 / 深色仅切换 App 外壳，DSH 网页主题由 DSH 自身设置决定", 19, rgb(p["muted"]), anchor="lm")
    return img


def draw_login_sheet(dark=True):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 610
    d = overlay_sheet(img, p, top)
    sheet_header(img, d, p, top, "登录管理", "管理 DSH 连接、自动登录密码与退出登录")
    text(d, (36, top + 160), "连接", 22, rgb(p["muted"]), anchor="lm")
    card_row(img, d, p, top + 188, "globe", "DSH 连接", "默认 · https://dsh.example.com")
    d = ImageDraw.Draw(img)
    text(d, (44, top + 326), "切换、添加或移除已保存的 DSH 地址", 19, rgb(p["muted"]), anchor="lm")
    text(d, (36, top + 384), "自动登录", 22, rgb(p["muted"]), anchor="lm")
    card_row(img, d, p, top + 412, "key", "登录密码", "已保存（仅本机）· 登录过期时自动登录")
    d = ImageDraw.Draw(img)
    text(d, (44, top + 550), "密码只保存在本机，不会上传到云端", 19, rgb(p["muted"]), anchor="lm")
    box = (32, top + 596, W - 32, top + 694)
    rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (60, top + 630), "DSH", 26, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (60, top + 666), "v1.3.13", 19, rgb(p["muted"]), anchor="lm")
    rrect(d, (W - 96, top + 615, W - 40, top + 671), 17, fill=rgb(p["surface2"]))
    icon_key(d, W - 68, top + 643, rgb(p["accent"]))
    danger = (32, top + 716, W - 32, top + 796)
    blend(img, lambda ld: rrect(ld, danger, 20, fill=rgb(p["danger"], 26), outline=rgb(p["danger"], 60), width=2))
    d = ImageDraw.Draw(img)
    text(d, (60, top + 756), "退出登录", 26, rgb(p["danger"]), anchor="lm", bold=True)
    d.line([(W - 66, top + 746), (W - 54, top + 758), (W - 66, top + 770)], fill=rgb(p["danger"]), width=3)
    text(d, (W // 2, top + 844), "DSH 手机端外壳", 20, rgb(p["muted"]), anchor="mm")
    return img


def draw_connect_sheet(dark=True):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 780
    d = overlay_sheet(img, p, top)
    sheet_header(img, d, p, top, "DSH 连接", "选择要连接的 DSH 地址（局域网 / 公网 / 反向代理）")
    y = top + 166
    for name, url, cur in (
        ("默认", "https://dsh.example.com", True),
        ("局域网", "http://192.168.0.100:13080", False),
    ):
        box = (32, y, W - 32, y + 112)
        rrect(d, box, 22, fill=rgb(p["surface"]),
              outline=rgb(p["accent"]) if cur else rgb(p["border"]), width=2)
        rrect(d, (52, y + 28, 106, y + 82), 17,
              fill=rgb(p["accent"], 56) if cur else rgb(p["surface2"]))
        icon_globe(d, 79, y + 55, rgb(p["accent"]) if cur else rgb(p["muted"]))
        text(d, (122, y + 40), name, 26, rgb(p["text"]), anchor="lm", bold=True)
        text(d, (122, y + 76), url, 19, rgb(p["muted"]), anchor="lm")
        if cur:
            d.ellipse((W - 180, y + 42, W - 148, y + 74), fill=rgb(p["accent"]))
            check_mark(d, W - 164, y + 58, 18, (255, 255, 255), width=3)
        else:
            d.line([(W - 170, y + 44), (W - 158, y + 56), (W - 170, y + 68)], fill=rgb(p["muted"]), width=3)
        text(d, (W - 44, y + 56), "删除", 20, rgb(p["danger"]), anchor="rm", bold=True)
        y += 128
    btn = (32, y + 16, W - 32, y + 100)
    grad_rrect(img, btn, 20, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    text(d, (W // 2, (btn[1] + btn[3]) / 2), "＋ 添加地址", 28, (255, 255, 255), anchor="mm", bold=True)
    text(d, (W // 2, btn[3] + 38), "支持局域网 / 公网 / 反向代理地址", 19, rgb(p["muted"]), anchor="mm")
    text(d, (W // 2, btn[3] + 74), "地址保存在本机，切换后自动重新加载页面", 19, rgb(p["muted"]), anchor="mm")
    return img


def draw_update_sheet(dark=False):
    p = DARK if dark else LIGHT
    img = draw_home_screen(p, dark)
    top = 640
    d = overlay_sheet(img, p, top)
    sheet_header(img, d, p, top, "更新")
    box = (32, top + 112, W - 32, top + 226)
    rrect(d, box, 22, fill=rgb(p["surface"]), outline=rgb(p["border"]), width=2)
    text(d, (60, top + 150), "当前版本", 20, rgb(p["muted"]), anchor="lm")
    text(d, (60, top + 192), "v1.3.13  ·  Android 143", 28, rgb(p["text"]), anchor="lm", bold=True)
    pill = (W - 186, top + 146, W - 52, top + 190)
    blend(img, lambda ld: rrect(ld, pill, 22, fill=rgb(p["green"], 40)))
    d = ImageDraw.Draw(img)
    text(d, (W - 119, top + 168), "已是最新", 20, rgb(p["green"]), anchor="mm", bold=True)

    btn = (32, top + 258, W - 32, top + 340)
    grad_rrect(img, btn, 20, rgb(p["accent"]), rgb(p["accent2"]))
    d = ImageDraw.Draw(img)
    text(d, (W // 2, (btn[1] + btn[3]) / 2), "检查 App 更新", 28, (255, 255, 255), anchor="mm", bold=True)

    box2 = (32, top + 370, W - 32, top + 806)
    rrect(d, box2, 22, fill=rgb(p["surface2"]))
    d.ellipse((56, top + 400, 84, top + 428), fill=rgb(p["accent"]))
    text(d, (100, top + 414), "发现新版本 v1.3.13", 24, rgb(p["text"]), anchor="lm", bold=True)
    text(d, (56, top + 462), "更新日志", 19, rgb(p["muted"]), anchor="lm", bold=True)
    notes = [
        "• 新增菜单「外观设置」，可选跟随系统 / 浅色 / 深色",
        "• 「登录管理」只保留连接、登录密码与退出登录",
        "• 修复首次进入 App 偶发闪屏，统一启动底色",
    ]
    yy = top + 506
    for line in notes:
        text(d, (56, yy), line, 20, rgb(p["text"]), anchor="lm")
        yy += 42
    text(d, (56, yy + 14), "APK 大小：约 65 MB", 19, rgb(p["muted"]), anchor="lm")
    rrect(d, (W - 196, yy + 54, W - 56, yy + 114), 16, fill=rgb(p["accent"]))
    text(d, (W - 126, yy + 84), "下载更新", 21, (255, 255, 255), anchor="mm", bold=True)
    rrect(d, (W - 196 - 190, yy + 54, W - 56 - 190, yy + 114), 16, fill=rgb(p["surface"]))
    text(d, (W - 316, yy + 84), "国内源下载", 21, rgb(p["text"]), anchor="mm", bold=True)
    text(d, (36, top + 850), "从 GitHub Releases 获取新版本；下载 APK 后直接安装，", 19, rgb(p["muted"]), anchor="lm")
    text(d, (36, top + 886), "更新不会清除已保存的地址。", 19, rgb(p["muted"]), anchor="lm")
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


def main():
    home_dark = draw_home_screen(DARK, True)
    home_light = draw_home_screen(LIGHT, False)
    menu_dark = draw_menu_sheet(True)
    appearance_light = draw_appearance_sheet(False)
    login_dark = draw_login_sheet(True)
    connect_dark = draw_connect_sheet(True)
    update_light = draw_update_sheet(False)
    save(home_dark, "01-home-dark.png")
    save(home_light, "02-home-light.png")
    save(menu_dark, "03-menu-sheet-dark.png")
    save(appearance_light, "04-appearance-sheet-light.png")
    save(login_dark, "05-login-management-dark.png")
    save(connect_dark, "06-connect-sheet-dark.png")
    save(update_light, "07-update-sheet-light.png")
    montage([home_dark, menu_dark, appearance_light, login_dark, connect_dark_padded(connect_dark)], "00-overview.png")


def connect_dark_padded(img):
    return img


if __name__ == "__main__":
    main()
