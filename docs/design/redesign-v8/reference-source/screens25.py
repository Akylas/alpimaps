# transit: a train in detail, with its follow control. Stops, times and numbers are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
from screens2 import pb
from screens21 import _e, ink, ink2, ink3, acc, label, FADE
from screens22 import lchip, fnt, num, late, livegl, hairline, pin, track_tile, follow_ok
import screens22 as S22
from screens23 import fchip
SHH=640
def BH(t): return SHH-10-26-pb(t)
def rc(t): return '#000' if _e(t) else t['tint']

STOPS=[('Grenoble','18:31','B',0),('Moirans','18:44',None,0),('Voiron','18:52',None,0),('Rives','18:59',None,0),('Réaumont-Saint-Cyr','19:05',None,0),
       ('Bourgoin-Jallieu','19:20',None,0),('L’Isle-d’Abeau','19:27',None,0),('Lyon Part-Dieu','19:39','4',0)]
def status(t,kind):
    e=_e(t)
    if kind=='ok': big='On time'; sub='Leaves Grenoble 18:31 · arrives 19:39'; col=ink(t)
    elif kind=='late': big='+7 min late'; sub='Leaves Grenoble 18:38 (was 18:31) · arrives 19:46'; col=ink(t) if e else t['danger']
    st=f'border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};'
    return (f'<div style="margin:0 16px 10px;padding:12px 12px 12px 16px;border-radius:{12 if e else 16}px;{st}display:flex;align-items:center;gap:12px;flex:none">'
            f'<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:6px;{num(t,22,700,col)}">{livegl(t,16)}{big}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:4px">{sub}</div></div>{track_tile(t,"B")}</div>')

def follow_block(t,followed):
    if not follow_ok(t): return ''
    if not followed:
        b=btn(t,'primary','Follow this train','bell',h=48,w=358)
        h='A notification and the widget tell you if it is late or cancelled.'
    else:
        b=btn(t,'tonal','Following · tap to stop','bellringing',h=48,w=358)
        h='Notified at 2 and 15 min late, and if cancelled. 1 of 3 trains.'
    return (f'<div style="padding:0 16px 10px;flex:none">{b}<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:6px;text-align:center">{h}</div></div>')

def stop_rows(t):
    e=_e(t); L=rc(t); out=''
    for i,(n,tm,tr,_) in enumerate(STOPS):
        first=i==0; last=i==len(STOPS)-1; h=52; end=first or last
        dot_fill=L if end else ('#fff' if (e or t['mode']=='light') else t['solid'])
        bars=''
        if not first: bars+=f'<div style="position:absolute;left:29.5px;top:0;width:5px;height:{h/2}px;background:{L}"></div>'
        if not last: bars+=f'<div style="position:absolute;left:29.5px;top:{h/2}px;width:5px;height:{h/2}px;background:{L}"></div>'
        dot=f'<div style="position:absolute;left:{32-9}px;top:{h/2-9}px;width:18px;height:18px;border-radius:50%;background:{dot_fill};border:3.5px solid {L};box-sizing:border-box"></div>'
        trk=f'<span style="font:{fnt(t,500)} 12px/1 {t["font"]};color:{ink2(t)}">Track {tr}</span>' if tr else ''
        out+=(f'<div style="position:relative;height:{h}px">{bars}{dot}<div style="position:absolute;left:64px;right:16px;top:0;height:{h}px;display:flex;align-items:center;gap:8px">'
              f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,700 if end else 400)} 16px/20px {t["font"]};color:{ink(t)}">{n}</div></div>{trk}<div style="{num(t,14,500 if not end else 700,ink2(t) if not end else ink(t))};min-width:42px;text-align:right">{tm}</div></div></div>')
    return out

def f_train(t,followed=False,kind='ok'):
    back=f'<span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>'
    ch=f'<span style="flex:none">{lchip(t,"TER",30,15,glyph=True)}</span>'
    head=(f'<div style="display:flex;align-items:center;gap:8px;height:60px;box-sizing:border-box;padding:0 8px;flex:none">{back}{ch}'
          f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 18px/22px {t["font"]};color:{ink(t)}">Lyon Part-Dieu</div>'
          f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">TER 96601 · AURA</div></div>{iconbtn(t,"path","standard",40,isz=22)}</div>')
    facts=f'<div style="display:flex;gap:8px;padding:0 16px 10px;flex:none;overflow:hidden">{fchip(t,"timer","1 h 08 · 8 stops")}{fchip(t,"bicycle","Bikes allowed")}{fchip(t,"wheelchair","Accessible")}</div>'
    return (f'{head}{status(t,kind)}{follow_block(t,followed)}{facts}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{stop_rows(t)}</div>')

def screen(plat,mode,key):
    if key in ('depfollow','depdone'): return S22.screen(plat,mode,key)
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)
    fn,kw={'train':(f_train,{}),'trainfol':(f_train,{'followed':True,'kind':'late'})}[key]
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column">{fn(t,**kw)}</div></div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
