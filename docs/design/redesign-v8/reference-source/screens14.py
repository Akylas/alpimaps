"""Tabbed settings sheet: the shared docked sheet of peak finder settings, map options, 3D terrain.
optional header (icon, title, subtitle, close), optional quick toggles, icon tabs, then sections."""
import tok
from ds import *
import screens7
from screens7 import W, TABS, tab_body, pano, panel_header, icon_tabs, sheet, handle
from screens5 import _inkc
from screens import statusbar, homebar, A
from screens2 import sbh, pb

def group_on_sheet(t,rows,w):
    """sections inside a sheet: the sheet is surface-container-low, so Android sections sit one tone up
    (container) and stay visible. iOS and E-ink are the plain group."""
    if t['plat']!='and': return group(t,rows,w)
    n=len(rows); out=''
    for i,x in enumerate(rows):
        a='24px' if i==0 else '6px'; b='24px' if i==n-1 else '6px'
        out+=f'<div style="background:{t["c"]};border-radius:{a} {a} {b} {b};overflow:hidden">{x}</div>'
    return f'<div style="width:{w}px;display:flex;flex-direction:column;gap:2px;box-sizing:border-box">{out}</div>'
def quick_toggles(t,items,w=W,h=56):
    """quick switches: square-ish tiles, icon above one word, 56 high. Up to 4 fill the row;
    more wrap into balanced rows (5 = 3+2, 6 = 3+3, 7 = 4+3), tiles keep one width.
    On = filled and bold, never colour alone. Same tile as the main menu (60 high there)."""
    import screens13, math
    n=len(items); gap=8
    rows=math.ceil(n/4); cols=math.ceil(n/rows)
    tw=(w-gap*(cols-1))/cols
    return f'<div style="display:grid;grid-template-columns:repeat({cols},{tw}px);gap:{gap}px;width:{w}px">'+''.join(screens13.toggle_tile(t,i,l,on,w=tw,h=h) for i,l,on in items)+'</div>'
def settings_sheet2(t,tab='Look',look='relief',h=560,header=True,toggles=None,title='Peak finder',icon='mountains',sub='Relief look',tabs=None,body_fn=None,show_tabs=True):
    """header=False drops the icon, title and close to save 52 pt; the sheet is dismissed by dragging it down."""
    tabs=tabs or TABS
    old=screens7.group; screens7.group=group_on_sheet
    try: body=(body_fn or tab_body)(t,tab,look)
    finally: screens7.group=old
    parts=[]
    if not header: parts.append('<div style="height:6px"></div>')
    if header: parts.append(panel_header(t,icon,title,sub,iconbtn(t,'x','standard',44,isz=22),w=W))
    if show_tabs: parts.append(icon_tabs(t,tabs,[x[1] for x in tabs].index(tab),W))
    if toggles: parts.append(quick_toggles(t,toggles))
    parts.append(f'<div style="display:flex;flex-direction:column;gap:6px;width:{W}px">{"".join(body)}</div>')
    inner=f'<div style="display:flex;flex-direction:column;gap:8px;width:{W}px">{"".join(parts)}</div>'
    return sheet(t,inner,w=390,h=h,pad=16,pb=0)
PK_TOGGLES=[('circlehalf','Dark',False),('sun','Sun path',True),('starfour','Stars',True)]
def peaks_sheet_screen(plat,mode,tab='Look',header=True,toggles=True,h=560):
    t,pn=pano(plat,mode); e=plat=='eink'
    o=pn+statusbar(t)+A(195-52,sbh(t)+12,tag(t,'ESE 118°','glass' if not e else 'outline','compass'))
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px;height:{h}px;overflow:hidden">{settings_sheet2(t,tab,"relief",h,header,PK_TOGGLES if toggles else None)}</div>'
    return t,o+homebar(t)

# ---- tab bar auto-hide: three states of a scrolled sheet ----
def tabbar_backing(t,bar,barh=64):
    """the returning tab bar carries its own background so the content cannot show through: iOS the sheet tone at 92 % with a
    24 blur, Android the sheet tone solid, E-ink white with a hairline. A 14 pt gradient of the same tone under it softens the edge.
    Full sheet width (bleeds over the 16 side padding). Overlays the content: nothing else moves."""
    p=t['plat']; e=p=='eink'
    if p=='ios':
        col='rgba(246,247,250,.92)' if t['mode']=='light' else 'rgba(30,30,33,.92)'; clear=col.rsplit(',',1)[0]+',0)'
        bg=f'background:{col};-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);'
    elif p=='and':
        col=t['c_low']; clear=alpha(col,0); bg=f'background:{col};'
    else:
        col='#fff'; clear='rgba(255,255,255,0)'; bg='background:#fff;border-bottom:1.5px solid #000;'
    fade='' if e else f'<div style="position:absolute;left:0;right:0;top:100%;height:14px;background:linear-gradient(to bottom,{col},{clear})"></div>'
    return f'<div style="position:absolute;left:-16px;top:0;width:390px;height:{barh}px;box-sizing:border-box;padding:6px 16px 0;{bg}">{bar}{fade}</div>'
def settings_sheet_scroll(t,state,h=420,offset=190):
    """state: 'hidden' (scrolled down, bar gone), 'wrong' (bar back, transparent, laid over the content),
    'right' (bar back with its own background and a short fade under it)."""
    old=screens7.group; screens7.group=group_on_sheet
    try: body=tab_body(t,'Look','relief')
    finally: screens7.group=old
    content=f'<div style="position:absolute;left:0;top:{4+ (0 if state=="hidden" else 0)}px;margin-top:-{offset}px;display:flex;flex-direction:column;gap:6px;width:{W}px">{"".join(body)}</div>'
    bar=icon_tabs(t,TABS,0,W)
    area=h-30
    if state=='hidden': over=''
    elif state=='wrong': over=f'<div style="position:absolute;left:0;top:6px;width:{W}px">{bar}</div>'
    else: over=tabbar_backing(t,bar)
    inner=f'<div style="position:relative;width:{W}px;height:{area}px;overflow:hidden">{content}{over}</div>'
    return sheet(t,inner,w=390,h=h,pad=16,pb=0)

def settings_sheet_anim(t,mode,offset,p,h=420):
    """one frame of the auto-hide: mode 'wrong'|'right', offset = scroll in px, p = how far the bar is back (0 hidden, 1 shown).
    The content is at the same place in both modes."""
    old=screens7.group; screens7.group=group_on_sheet
    try: body=tab_body(t,'Look','relief')
    finally: screens7.group=old
    bar=icon_tabs(t,TABS,0,W); barh=64; area=h-30; y0=6+barh-offset
    col=f'<div style="position:absolute;left:0;top:{y0}px;display:flex;flex-direction:column;gap:6px;width:{W}px">{"".join(body)}</div>'
    if mode=='wrong': over=f'<div style="position:absolute;left:0;top:6px;width:{W}px;transform:translateY({-(1-p)*barh:.1f}px);opacity:{min(1,p*1.6):.2f}">{bar}</div>'
    else: over=f'<div style="position:absolute;left:0;top:0;width:{W}px;transform:translateY({-(1-p)*(barh+16):.1f}px);opacity:{1 if p>0 else 0}">{tabbar_backing(t,bar)}</div>'
    inner=f'<div style="position:relative;width:{W}px;height:{area}px;overflow:hidden">{col}{over}</div>'
    return sheet(t,inner,w=390,h=h,pad=16,pb=0)
