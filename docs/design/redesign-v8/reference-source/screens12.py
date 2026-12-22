import tok
from ds import *
from screens import statusbar, homebar, A, mapbg
from screens2 import user_dot, pb
TOP=52
def _e(t): return t['plat']=='eink'
def sbar(t,w):
    p=t['plat']
    if p=='eink': return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border:1.5px solid #000;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 12px;background:#fff;font:600 15px/1 {t["font"]};color:#000">{ic(t,"magnifyingglass",22,"#000")}Search</div>'
    h=44 if p=='ios' else 48
    st=lg(t,'reg',True) if p=='ios' else f"background:{t['c_high']};box-shadow:{t['shadow']};"
    return f'<div style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:{h/2}px;display:flex;align-items:center;gap:10px;padding:0 {16 if p=="ios" else 14}px;{st}font:{400 if p=="ios" else 500} {17 if p=="ios" else 16}px/1 {t["font"]};color:{t["ink2"]}">{ic(t,"magnifyingglass",20 if p=="ios" else 22,t["ink2"])}Search</div>'
def top_bar(t):
    p=t['plat']; bh=44 if p=='ios' else 48
    if p=='and': sb=iconbtn(t,'magnifyingglass','tonal',bh,isz=24)
    else: sb=iconbtn(t,'magnifyingglass','glass',bh,isz=22)
    return A(8,TOP,sb)+A(390-8-bh,TOP,iconbtn(t,'dotsthreevertical','glass' if p!='and' else 'mapround',bh,isz=22))
def left_y(t): return TOP+(44 if t['plat']=='ios' else 48)+10
def vbar_c(t,icons):
    p=t['plat']
    if p=='eink': return vbar(t,icons)
    st=(f"border-radius:24px;{lg(t,'thin',True)}" if p=='ios' else f"border-radius:24px;background:{t['c_high']};box-shadow:{t['shadow']};")
    b=''.join(f'<div style="height:40px;display:flex;align-items:center;justify-content:center">{ic(t,i,22,t["ink"] if p=="ios" else t["ink2"])}</div>' for i in icons)
    return f'<div style="width:48px;padding:4px 0;box-sizing:border-box;{st}">{b}</div>'
def small(t,inner,size=40,tinted=False,active=False):
    p=t['plat']
    if p=='eink': st=f"background:{'#000' if active else '#fff'};border:1.5px solid #000;border-radius:{size/2}px;"
    elif p=='ios': st=(tglass(t) if active else lg(t,'reg',True))+f"border-radius:{size/2}px;"
    else: st=(f"background:{t['tint']};" if active else f"background:{t['c_high']};box-shadow:{t['shadow']};")+f"border-radius:{size/2}px;"
    return f'<div style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none;{st}">{inner}</div>'
def _ink(t,active=False):
    if _e(t): return '#fff' if active else '#000'
    return t['ontint'] if active else (t['ink'] if t['plat']=='ios' else t['ink2'])
def bearing_btn(t,deg=-38):
    col=_ink(t) if _e(t) else t['tint']
    return small(t,f'<div style="transform:rotate({deg}deg);display:flex">{ic(t,"compass",22,col,fill=True)}</div>')
def heading_icon(t,col,on):
    f=col if on else 'none'
    return f'<svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 3 L18.5 20 L12 16.5 L5.5 20 Z" fill="{f}" stroke="{col}" stroke-width="1.9" stroke-linejoin="round"/></svg>'
def arrow_dot(t,x,y):
    e=t['plat']=='eink'; c='#000' if e else t['tint']
    return A(x-22,y-30,f'<svg width="44" height="60" viewBox="0 0 44 60"><path d="M22 2 L38 26 L6 26 Z" fill="{c}" fill-opacity="{0 if e else .22}" stroke="{c if e else "none"}" stroke-dasharray="2 3"/><circle cx="22" cy="36" r="13" fill="{t["solid"]}" stroke="{t["hair"]}"/><circle cx="22" cy="36" r="9" fill="{c}"/><path d="M22 30 L26.8 40.5 L22 38 L17.2 40.5 Z" fill="{"#fff" if e else t["ontint"]}"/></svg>')
def dir_btn(t,size=44):
    p=t['plat']; e=p=='eink'
    d=size-10
    if e: st="background:#000;"; col='#fff'
    elif p=='ios': st=tglass(t,floating=False); col=t['ontint']
    else: st=f"background:{t['tint']};"; col=t['ontint']
    return f'<div style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none"><div style="width:{d}px;height:{d}px;border-radius:9px;transform:rotate(45deg);display:flex;align-items:center;justify-content:center;{st}box-shadow:0 2px 6px rgba(0,0,0,.28)"><div style="transform:rotate(-45deg);display:flex">{ic(t,"arrowbendupright",22,col)}</div></div></div>'
def scale_w(t):
    col='#000' if _e(t) else ('#fff' if t['mode']=='dark' else '#14181B'); halo='#fff' if (t['mode']!='dark' or _e(t)) else '#000'
    sh=f"text-shadow:0 0 3px {halo},0 0 3px {halo};"
    return f'<div style="display:flex;flex-direction:column;align-items:flex-start;gap:1px;{sh}"><span style="font:600 11px/1 {t["datac"]};color:{col}">500 m</span><span style="display:block;width:70px;height:6px;border:2px solid {col};border-top:0;box-sizing:border-box;filter:drop-shadow(0 0 1px {halo})"></span></div>'
def spinner(t,size,w=3,col=None):
    col=col or ('#000' if _e(t) else t['tint'])
    r=(size-w)/2; c=2*3.14159*r
    return f'<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}" style="position:absolute;left:0;top:0"><circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{alpha(col,.22) if not _e(t) else "#ccc"}" stroke-width="{w}"/><circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-dasharray="{c*.28:.1f} {c:.1f}" transform="rotate(-70 {size/2} {size/2})"/></svg>'
def capsule(t,state='idle',mode_icon='bicycle',pulse=True):
    """mode half (compact) over the location half. state: idle | searching | watching"""
    p=t['plat']; e=p=='eink'
    w=48 if p!='and' else 52; mh=34; lh=w
    if e: st="border:1.5px solid #000;background:#fff;"; r=26
    elif p=='ios': st=lg(t,'reg',True); r=w/2
    else: st=f"background:{t['c_high']};box-shadow:{t['shadow']};"; r=w/2
    ink=_ink(t)
    mode=f'<div style="height:{mh}px;display:flex;align-items:center;justify-content:center">{ic(t,mode_icon,20,ink)}</div>'
    if state=='watching':
        icon='gpsfix'; col=_ink(t,True)
        if e: disc=f'<div style="position:relative;width:{lh-8}px;height:{lh-8}px;margin:4px;border-radius:50%;background:#000;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px #fff,0 0 0 4.5px #000">{ic(t,icon,24,"#fff")}</div>'
        else:
            halo=f'<div style="position:absolute;inset:-7px;border-radius:50%;border:2px solid {alpha(t["tint"],.40)}"></div><div style="position:absolute;inset:-14px;border-radius:50%;border:2px solid {alpha(t["tint"],.18)}"></div>'
            fill=(tglass(t,floating=False) if p=='ios' else f"background:{t['tint']};")
            disc=f'<div style="position:relative;width:{lh-8}px;height:{lh-8}px;margin:4px;"><div style="position:absolute;inset:0;border-radius:50%;{fill}display:flex;align-items:center;justify-content:center">{ic(t,icon,24,col,fill=True)}</div>{halo if pulse else ""}</div>'
    elif state=='searching':
        c=lh-8
        disc=f'<div style="position:relative;width:{c}px;height:{c}px;margin:4px;display:flex;align-items:center;justify-content:center">{spinner(t,c)}{ic(t,"crosshairsimple",24,"#000" if e else t["tint"])}</div>'
    else:
        disc=f'<div style="width:{lh-8}px;height:{lh-8}px;margin:4px;display:flex;align-items:center;justify-content:center">{ic(t,"crosshairsimple",24,"#000" if e else t["tint"])}</div>'
    return f'<div style="width:{w}px;border-radius:{r}px;{st}box-sizing:border-box;overflow:visible;position:relative">{mode}<div style="height:1px;margin:0 10px;background:{"#000" if e else t["hair"]};opacity:.7"></div>{disc}</div>',w
def status_pill(t,text,dot=True,warn=False):
    p=t['plat']; e=p=='eink'
    st=("background:#fff;border:1.5px solid #000;border-radius:16px;" if e else (lg(t,'reg',True)+"border-radius:16px;" if p=='ios' else f"background:{t['c_high']};box-shadow:{t['shadow']};border-radius:16px;"))
    dc='#000' if e else (t['danger'] if warn else t['tint'])
    d=f'<span style="width:8px;height:8px;border-radius:4px;background:{dc};flex:none;box-shadow:0 0 0 3px {alpha(dc,.25) if not e else "#ddd"}"></span>' if dot else ''
    return f'<div style="height:32px;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;gap:8px;{st}font:600 13px/1 {t["font"]};color:{"#000" if e else t["ink"]};white-space:nowrap">{d}{text}</div>'
def route_chrome(t,sheet_h):
    """the map buttons when a sheet is up: top bar, tools, list/layers and the locate capsule ride above the sheet"""
    ly=left_y(t); cap,cw=capsule(t,'idle'); base=sheet_h+12
    o=top_bar(t)+A(8,ly,vbar_c(t,['arrowsoutsimple','cube','chartlineup','path']))
    o+=f'<div style="position:absolute;left:8px;bottom:{base}px;display:flex;flex-direction:column;gap:10px">{small(t,ic(t,"listchecks",20,_ink(t)))}{small(t,ic(t,"stack",20,_ink(t)))}</div>'
    o+=f'<div style="position:absolute;right:8px;bottom:{base}px">{cap}</div>'
    return o
def map_screen2(plat,mode,state='idle'):
    t=tok.T(plat,mode); e=plat=='eink'
    o=mapbg(t,'ex')+statusbar(t)
    bb=pb(t)+12; ly=left_y(t)
    dot=user_dot(t,159,510)
    if state=='settled': dot=arrow_dot(t,159,510)
    if state in('place',): dot=''
    o+=dot
    if state=='place':
        o+=A(150,330,f'<div style="width:38px;height:38px;border-radius:19px 19px 19px 4px;transform:rotate(-45deg);background:{"#000" if e else t["tint"]};border:3px solid {t["solid"]};box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><div style="transform:rotate(45deg)">{ic(t,"mountains",18,"#fff" if e else t["ontint"],fill=True)}</div></div>')
    o+=top_bar(t)
    o+=A(8,ly,vbar_c(t,['arrowsoutsimple','cube','chartlineup','path']))
    cs={'idle':'idle','searching':'searching','watching':'watching','settled':'watching','place':'idle'}[state]
    cap,cw=capsule(t,cs,pulse=(state=='watching'))
    sheet_h=0
    if state=='place':
        W=358
        inner=f'<div style="display:flex;flex-direction:column;gap:8px;padding-top:6px;width:{W}px">{info_view(t,"Refuge de Bellachat","Alpine hut · 2 136 m","mappin",W)}</div>'
        sheet_h=96+pb(t)
        o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,inner,w=390,pad=16,pb=pb(t))}</div>'
    base=(bb if state!='place' else sheet_h+12)
    o+=f'<div style="position:absolute;left:8px;bottom:{bb if state!="place" else sheet_h+12}px;display:flex;flex-direction:column;gap:10px">{small(t,ic(t,"listchecks",20,_ink(t)))}{small(t,ic(t,"stack",20,_ink(t)))}</div>'
    o+=f'<div style="position:absolute;right:8px;bottom:{base}px">{cap}</div>'
    o+=f'<div style="position:absolute;right:{8+cw+12}px;bottom:{base+4}px">{scale_w(t)}</div>' if state in('idle','place','settled') else ''
    extras=''
    if state in('watching','settled'):
        on=state=='settled'
        extras+=small(t,heading_icon(t,_ink(t,on),on),40,active=on)+small(t,ic(t,'record',22,'#000' if _e(t) else t['danger'],fill=True),40)
    if state=='place':
        extras+=dir_btn(t,44)
    if extras: o+=f'<div style="position:absolute;right:{8+(cw-40)/2}px;bottom:{base+82+12}px;display:flex;flex-direction:column;gap:8px">{extras}</div>'
    if state=='searching': o+=f'<div style="position:absolute;right:{8+cw+8}px;bottom:{base+8}px">{status_pill(t,"Locating…  ±35 m")}</div>'
    if state=='watching': o+=f'<div style="position:absolute;right:{8+cw+8}px;bottom:{base+8}px">{status_pill(t,"Following  ±5 m")}</div>'
    if state in('watching','settled'):
        o+=A(8+48+8,ly,readout(t,196))
    if state=='settled':
        o+=A(390-8-40,ly,bearing_btn(t))
    elif state=='idle':
        pass
    if state=='settled': pass
    return t,o+homebar(t)
