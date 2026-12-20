# transit: the train as a full page with its own map, like the item details page (a sheet hides the map you want to move).
# Android only for follow. Stops, times, tracks and positions are samples of mine.
import tok
from ds import *
import screens as S
from screens import statusbar, homebar, A, tag_at
from screens12 import small, _ink
from screens21 import _e, ink, ink2, ink3, acc, FADE
from screens22 import lchip, fnt, num, livegl, follow_ok
from screens26 import tbig, spill, tone, pheader, change_card, pbar
from screens24 import place, leg, lc

STOPS=[('Grenoble','18:38','B'),('Moirans','18:50',None),('Voiron','18:58',None),('Rives','19:05',None),('Réaumont-Saint-Cyr','19:12',None),
       ('Bourgoin-Jallieu','19:26',None),('L’Isle-d’Abeau','19:33',None),('Lyon Part-Dieu','19:46','3')]
def rc(t): return '#000' if _e(t) else t['tint']
def bg(t): return '#fff' if _e(t) else t['surface']
PTS=[(26,176),(78,150),(124,142),(168,116),(212,100),(256,84),(306,60),(358,34)]

def mapwin(t,w=390,h=210,train=None,expanded=False,legs=None,sel=None,labels=(0,4,7)):
    """map with the train path. train = position between stop i and i+1 as (i,frac). legs: change view"""
    e=_e(t); m='eink' if e else t['mode']
    sx=w/390; sy=h/210
    pts=[(x*sx,y*sy) for x,y in PTS]
    if expanded: pts=[(30+i*47,640-i*70+(14 if i%2 else -6)) for i in range(8)]
    d='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts)
    col=rc(t); cas='#fff' if not e else '#fff'
    sv=[f'<path d="{d}" fill="none" stroke="{cas}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>']
    if train and not legs:
        i,f=train; x0,y0=pts[i]; x1,y1=pts[i+1]; tx,ty=x0+(x1-x0)*f,y0+(y1-y0)*f
        done='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts[:i+1])+f' L{tx:.1f},{ty:.1f}'
        rest=f'M{tx:.1f},{ty:.1f} L'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts[i+1:])
        sv.append(f'<path d="{done}" fill="none" stroke="{col}" stroke-opacity="{1 if e else .4}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" {"stroke-dasharray=\"1 7\"" if e else ""}/>')
        sv.append(f'<path d="{rest}" fill="none" stroke="{col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    elif legs:
        c1,c2=(('#000','#000') if e else (t['tint'],t['amber']))
        a='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts[:6]); b='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts[5:])
        sv.append(f'<path d="{a}" fill="none" stroke="{c1}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="{b}" fill="none" stroke="{c2}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" {"stroke-dasharray=\"10 6\"" if e else ""}/>')
    else:
        sv.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    fillc='#fff'
    for i,(x,y) in enumerate(pts):
        end=i in (0,len(pts)-1); chg=legs and i==5
        r=8 if (end or chg) else 5
        sv.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fillc if not end else col}" stroke="{col}" stroke-width="3"/>')
        if i==sel: sv.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="13" fill="none" stroke="{col}" stroke-width="3"/>')
    o=f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" style="position:absolute;left:0;top:0">'+''.join(sv)+'</svg>'
    for i in labels:
        x,y=pts[i]; nm=STOPS[i][0]; last=i==len(pts)-1
        if last: pos=f'left:{x-14:.1f}px;top:{y+(0 if expanded else 14):.1f}px;transform:translate(-100%,-50%)'
        elif i==0 or expanded: pos=f'left:{x+14:.1f}px;top:{y:.1f}px;transform:translate(0,-50%)'
        else: pos=f'left:{x:.1f}px;top:{y+20:.1f}px;transform:translate(-50%,-50%)'
        o+=f'<div style="position:absolute;{pos}">{tag(t,nm,"dark")}</div>'
    if train and not legs:
        i,f=train; x0,y0=pts[i]; x1,y1=pts[i+1]; tx,ty=x0+(x1-x0)*f,y0+(y1-y0)*f
        st=('background:#000;border:3px solid #fff;' if e else f'background:{t["tint"]};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);')
        halo='' if e else f'<div style="position:absolute;left:{tx-24:.1f}px;top:{ty-24:.1f}px;width:48px;height:48px;border-radius:24px;background:{t["tint"]};opacity:.25"></div>'
        o+=halo+f'<div style="position:absolute;left:{tx-17:.1f}px;top:{ty-17:.1f}px;width:34px;height:34px;border-radius:17px;{st}box-sizing:border-box;display:flex;align-items:center;justify-content:center">{ic(t,"trainregional",18,"#fff" if e else t["ontint"],fill=True)}</div>'
    base=(f'<img src="{S.MAPS.get("ex_"+m,"")}" alt="" style="position:absolute;left:0;top:{0 if expanded else -300}px;width:390px;height:844px;display:block;background:#8b9096">')
    return f'<div style="position:relative;width:{w}px;height:{h}px;overflow:hidden">{base}{o}</div>'

def mapbtns(t,expanded=False,train=True):
    ic1='arrowsinsimple' if expanded else 'arrowsoutsimple'
    b=small(t,ic(t,ic1,22,_ink(t)))+(f'<div style="height:8px"></div>'+small(t,ic(t,'crosshairsimple',22,_ink(t))) if train else '')
    return f'<div style="position:absolute;right:12px;top:{48 if expanded else 12}px">{b}</div>'

def topbar(t,title,sub,right=True):
    return (f'<div style="display:flex;align-items:center;gap:6px;height:56px;box-sizing:border-box;padding:0 8px;flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}'
            f'<span style="flex:none">{lchip(t,"TER",26,13,glyph=True)}</span><div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 16px/20px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>'
            +(iconbtn(t,"dotsthreevertical","standard",40,isz=22) if right else '')+'</div>')

def status(t,kind,arrive=True):
    e=_e(t); c=tone(t,'late' if kind=='late' else 'ok')
    big={'late':'+7 min late','ok':'On time','wait':'Leaves in 12 min'}[kind]
    sub={'late':'Next stop Réaumont-Saint-Cyr 19:12 · arrives 19:46','ok':'Leaves Grenoble 18:31 · arrives 19:39','wait':'Leaves Grenoble 18:38 (was 18:31) · arrives 19:46'}[kind]
    st='border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};'
    tile=tbig(t,'3',cap='ARRIVE',w=76,h=80,vs=40) if arrive else tbig(t,'B',w=76,h=80,vs=40)
    return (f'<div style="margin:10px 16px 8px;padding:10px 12px 10px 14px;border-radius:{12 if e else 18}px;{st}display:flex;align-items:center;gap:12px;flex:none">'
            f'<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:6px;{num(t,20,700,c if kind=="late" else ink(t))}">{livegl(t,15)}{big}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:3px">{sub}</div></div>{tile}</div>')
def followbtn(t,followed):
    if not follow_ok(t): return ''
    b=btn(t,'tonal','Following · tap to stop','bellringing',h=44,w=358) if followed else btn(t,'primary','Follow this train','bell',h=44,w=358)
    h='Notified at 2 and 15 min late, and if cancelled. 1 of 3 trains.' if followed else 'A notification and the widget tell you if it is late or cancelled.'
    return f'<div style="padding:0 16px 6px;flex:none">{b}<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:4px;text-align:center">{h}</div></div>'

def stops(t,train=None,board=0,sel=None):
    e=_e(t); L=rc(t); out=''; h=46
    for i,(n,tm,tr) in enumerate(STOPS):
        first=i==0; last=i==len(STOPS)-1
        passed=train is not None and i<=train[0]
        dim='opacity:.55;' if passed else ''
        bars=''
        if not first: bars+=f'<div style="position:absolute;left:29.5px;top:0;width:5px;height:{h/2}px;background:{L};{dim}"></div>'
        if not last: bars+=f'<div style="position:absolute;left:29.5px;top:{h/2}px;width:5px;height:{h/2}px;background:{L};{dim}"></div>'
        end=first or last
        dotf=L if end or passed else '#fff'
        dot=f'<div style="position:absolute;left:23px;top:{h/2-9}px;width:18px;height:18px;border-radius:50%;background:{dotf};border:3.5px solid {L};box-sizing:border-box;{dim}"></div>'
        trk=f'<span style="font:{fnt(t,500)} 12px/1 {t["font"]};color:{ink2(t)}">Track {tr}</span>' if tr else ''
        you=f'<span style="font:{fnt(t,600)} 11px/1 {t["font"]};color:{ink2(t)};margin-left:6px">you board here</span>' if i==board and train is None else ''
        hl=''
        if i==sel: hl=f'<div style="position:absolute;left:8px;right:8px;top:2px;bottom:2px;border-radius:{10 if e else 14}px;{"border:1.5px solid #000;" if e else "background:"+t["fill"]+";"}"></div>'
        out+=(f'<div style="position:relative;height:{h}px">{hl}{bars}{dot}<div style="position:absolute;left:64px;right:16px;top:0;height:{h}px;display:flex;align-items:center;gap:8px;{dim}">'
              f'<div style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="font:{fnt(t,700 if end else 400)} 15px/20px {t["font"]};color:{ink(t)}">{n}</span>{you}</div>{trk}<div style="{num(t,14,500 if not end else 700,ink2(t) if not end else ink(t))};min-width:42px;text-align:right">{tm}</div></div></div>')
        if train is not None and i==train[0]:
            c=tone(t,'ok')
            out+=(f'<div style="height:30px;display:flex;align-items:center;gap:8px;padding-left:64px;font:{fnt(t,600)} 12px/1 {t["font"]};color:{ink(t)}">{ic(t,"trainregional",16,rc(t),fill=True)}Train is here · tap a stop to see it on the map</div>')
    return out

def page(t,inner,mapw,tb):
    return (f'<div style="position:absolute;inset:0;background:{bg(t)}"></div>{statusbar(t)}'
            f'<div style="position:absolute;left:0;top:32px;width:390px;height:{844-32-(34 if t["plat"]=="ios" else 28)}px;display:flex;flex-direction:column">{tb}'
            f'<div style="position:relative;flex:none">{mapw}</div>{inner}</div>')
def f_page(t,followed=False,en_route=False):
    mp=mapwin(t,train=(3,0.55) if en_route else None,sel=4 if en_route else None,labels=(0,4,7) if en_route else (0,7))+mapbtns(t,train=en_route)
    kind='late' if followed or en_route else 'wait'
    inner=(status(t,kind,arrive=en_route)+followbtn(t,followed)+f'<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{stops(t,train=(3,0) if en_route else None,sel=4 if en_route else None)}</div>')
    return page(t,inner,mp,topbar(t,'Lyon Part-Dieu','TER 96601 · AURA · 1 h 08'))
def f_full(t):
    e=_e(t)
    mp=mapwin(t,w=390,h=844,train=(3,0.55),expanded=True,labels=(0,3,4,7))+mapbtns(t,expanded=True)
    top=(f'<div style="position:absolute;left:8px;top:32px;display:flex;align-items:center;gap:8px">{small(t,ic(t,"arrowleft",24,_ink(t)))}</div>')
    card=(f'<div style="position:absolute;left:12px;right:12px;bottom:{40 if t["plat"]!="ios" else 46}px;border-radius:{12 if e else 24}px;'
          +('background:#fff;border:2px solid #000;' if e else f'background:{t["c"]};box-shadow:{t["shadow"]};')
          +f'padding:12px 14px"><div style="display:flex;align-items:center;gap:8px">{lchip(t,"TER",22,12,glyph=True)}<span style="{num(t,12,500,ink2(t))}">96601 to Lyon Part-Dieu</span><span style="flex:1"></span>{spill(t,"late","+7 min")}</div>'
          f'<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><div style="flex:1"><div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)}">Next: Réaumont-Saint-Cyr</div><div style="font:400 13px/18px {t["font"]};color:{ink2(t)}">19:12 · in 6 min · then Bourgoin-Jallieu 19:26</div></div>{tbig(t,"3",cap="ARRIVE",w=64,h=68,vs=34)}</div>'
          f'<div style="margin-top:10px">{btn(t,"tonal","Following · tap to stop","bellringing",h=40,w=330) if follow_ok(t) else ""}</div></div>')
    return f'<div style="position:absolute;left:0;top:0;width:390px;height:844px">{mp}</div>'+statusbar(t)+top+card
def f_journey(t):
    e=_e(t); TER=lc(t,'TER'); W='walk'
    mp=mapwin(t,legs=True,labels=(0,5,7))+mapbtns(t,train=False)
    stat=(f'<div style="margin:10px 16px 8px;display:flex;align-items:center;gap:12px;flex:none"><div style="flex:1"><div style="display:flex;align-items:center;gap:6px;{num(t,20,700,tone(t,"late"))}">{livegl(t,15)}TER 96712 is 6 min late</div>'
          f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:3px">Leaves Grenoble 18:48 (was 18:42) · arrives Bourgoin 19:26</div></div>{tbig(t,"1",w=72,h=80,vs=40)}</div>')
    body=(f'<div style="padding:0 16px 8px">{change_card(t,"risk")}</div>'+
          leg(t,'TER','Bourgoin-Jallieu','TER 96712 · 38 min · 7 stops',stops=7,col=TER)+
          leg(t,'TER','Lyon Part-Dieu','TER 96888 · 28 min · 6 stops',stops=6,col=TER)+
          place(t,'Lyon Part-Dieu','19:59',None,(TER,False),(W,True)))
    tb=(f'<div style="display:flex;align-items:center;gap:6px;height:56px;box-sizing:border-box;padding:0 8px;flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}'
        f'<div style="flex:1;min-width:0;padding-left:6px"><div style="font:{fnt(t,600)} 16px/20px {t["font"]};color:{ink(t)}">18:48 → 20:05</div><div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">Following · Grenoble → Lyon Bellecour</div></div>'
        f'{iconbtn(t,"bellringing","standard",40,isz=22,active=True)}{iconbtn(t,"dotsthreevertical","standard",40,isz=22)}</div>')
    return page(t,stat+f'<div style="flex:1;overflow:hidden;{"" if e else FADE}">{body}</div>',mp,tb)

def screen(plat,mode,key):
    t=tok.T(plat,mode)
    fn={'page':lambda: f_page(t),'follow':lambda: f_page(t,followed=True,en_route=True),'full':lambda: f_full(t),'journey':lambda: f_journey(t)}[key]
    return t,fn()+homebar(t)
