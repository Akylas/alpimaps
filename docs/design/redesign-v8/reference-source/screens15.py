# transit lines popover: a real action button + four kind tiles
import tok
from ds import *
from screens import statusbar, homebar, A, mapbg
import screens12, screens13
from screens12 import TOP, top_bar, left_y, vbar_c, small, _ink, capsule, scale_w
PW=292
KINDS=[('tram','Tram'),('bus','Bus'),('subway','Metro'),('trainregional','RER')]
def transit_body(t,showing,off=()):
    p=t['plat']; pad=12; iw=PW-2*pad
    if showing:
        row=f'<div style="display:flex;gap:8px">{btn(t,"primary","Lines here","magnifyingglass",h=44,w=iw-8-96)}{btn(t,"tonal","Hide","eyeslash",h=44,w=96)}</div>'
    else:
        row=btn(t,'primary','Lines here','magnifyingglass',h=44,w=iw)
    n=len(KINDS); gap=8; tw=(iw-gap*(n-1))/n
    tiles=''.join(screens13.toggle_tile(t,i,l,i not in off,w=tw,h=60) for i,l in KINDS)
    lab=f'font:{700 if p=="eink" else 600} 12px/1 {t["font"]};color:{"#000" if p=="eink" else t["ink2"]};{"text-transform:uppercase;letter-spacing:.6px;" if p=="eink" else ""}'
    return f'<div style="padding:{pad}px;display:flex;flex-direction:column;gap:10px;width:{PW}px;box-sizing:border-box">{row}<div style="{lab}margin:4px 4px 0">Show on the map</div><div style="display:flex;gap:{gap}px">{tiles}</div></div>'
def transit_screen(plat,mode,state='idle'):
    t,o=screens12.map_screen2(plat,mode,'idle')
    p=t['plat']; e=p=='eink'
    # the tools bar again, with the transit button added and lit
    icons=['arrowsoutsimple','cube','chartlineup','path','train']
    ly=left_y(t)
    o+=A(8,ly,f'<div style="width:48px;height:{4*40+8+8}px;background:inherit"></div>') if False else ''
    bar=vbar_c(t,icons)
    o+=A(8,ly,bar)
    cy=ly+4+4*40+20      # centre of the transit button
    if e:
        cy=ly+2+4*46+23
        o+=A(9.5,ly+1.5+4*46,f'<div style="width:45px;height:46px;background:#000;border-radius:0 0 10px 10px;display:flex;align-items:center;justify-content:center">{ic(t,"train",22,"#fff")}</div>')
    else:
        if p=='ios': lit=f"background:{t['tintbg']};"; col=t['tint']
        else: lit=f"background:{t['tint']};"; col=t['ontint']
        o+=A(12,cy-20,f'<div style="width:40px;height:40px;border-radius:20px;{lit}display:flex;align-items:center;justify-content:center">{ic(t,"train",22,col)}</div>')
    body=transit_body(t,state!='idle',off=('bus',) if state=='off' else ())
    if p=='ios': st=lg(t,'thick',True)+'border-radius:24px;'; arc=t['m_thick']
    elif p=='and': st=f"background:{t['c']};box-shadow:{t['shadow']};border-radius:24px;"; arc=t['c']
    else: st='background:#fff;border:1.5px solid #000;border-radius:14px;'; arc='#fff'
    ptop=cy-100
    ar='' if p=='and' else f'<div style="position:absolute;left:-6px;top:{cy-ptop-7}px;width:14px;height:14px;transform:rotate(45deg);background:{arc};{"border-left:1.5px solid #000;border-bottom:1.5px solid #000;" if e else ""}"></div>'
    o+=f'<div style="position:absolute;left:66px;top:{ptop}px;{st}">{ar}<div style="position:relative;border-radius:inherit;overflow:hidden">{body}</div></div>'
    return t,o
