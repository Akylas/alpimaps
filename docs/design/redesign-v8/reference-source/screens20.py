# route profile settings popover (Walk, Bike): sections, short titles, default tick, reset on changed rows. Names, values and French titles are samples of mine.
import tok
from ds import *
from screens import A
import screens2
from screens2 import sbh
PW=316
SW=60; SH=48; HD=60; TS=52
def rh(t): return 110 if t['plat']=='and' else 96
def _e(t): return t['plat']=='eink'
def ink(t): return '#000' if _e(t) else t['ink']
def ink2(t): return '#000' if _e(t) else t['ink2']
def ink3(t): return '#000' if _e(t) else t['ink3']
def acc(t): return '#000' if _e(t) else t['tint']
def hairl(t): return f'height:{1.5 if _e(t) else 1}px;background:{"#000" if _e(t) else t["hair"]};flex:none'

def typeseg(t,items,sel,w):
    """activity of the profile: icons only, the selected one names itself"""
    p=t['plat']; n=len(items); h=36 if p=='ios' else 40; cells=''
    for i,(icon,label) in enumerate(items):
        on=i==sel
        if p=='ios':
            th=(("background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.05);" if t['mode']=='light' else "background:rgba(255,255,255,.22);box-shadow:0 2px 6px rgba(0,0,0,.35);") if on else '')
            rad=f'border-radius:{h/2-3:.0f}px;'; col=t['tint'] if on else t['ink2']
        elif p=='and':
            r=h/2; th=f"background:{t['tint'] if on else t['tintbg']};"; col=t['ontint'] if on else t['ontintbg']
            rad=f'border-radius:{r:.0f}px;' if on else (f'border-radius:{r:.0f}px 6px 6px {r:.0f}px;' if i==0 else (f'border-radius:6px {r:.0f}px {r:.0f}px 6px;' if i==n-1 else 'border-radius:6px;'))
        else:
            th=f'background:{"#000" if on else "#fff"};{"border-left:1.5px solid #000;" if i else ""}'; rad=''; col='#fff' if on else '#000'
        lab=f'<span style="font:700 13px/1 {t["font"]};white-space:nowrap">{label}</span>' if on else ''
        cells+=f'<div style="flex:{2.5 if on else 1};min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;{rad}{th}color:{col}">{ic(t,icon,20,col,fill=on and p=="ios")}{lab}</div>'
    if p=='ios': return f'<div style="display:flex;width:{w}px;height:{h}px;padding:3px;box-sizing:border-box;border-radius:{h/2:.0f}px;background:{t["fill"]}">{cells}</div>'
    if p=='and': return f'<div style="display:flex;gap:2px;width:{w}px;height:{h}px">{cells}</div>'
    return f'<div style="display:flex;width:{w}px;height:{h}px;box-sizing:border-box;border:1.5px solid #000;border-radius:10px;overflow:hidden">{cells}</div>'

def mchip(t,text):
    p=t['plat']
    if p=='ios': st=f"background:{t['fill2']};border-radius:8px;height:26px;font:600 13px/1 {t['font']};"
    elif p=='and': st=f"background:{t['c_hh']};border-radius:8px;height:28px;font:500 13px/1 {t['font']};"
    else: st=f"border:1.5px solid #000;border-radius:8px;height:28px;font:700 13px/1 {t['font']};"
    return f'<span style="display:inline-flex;align-items:center;flex:none;box-sizing:border-box;padding:0 9px;{st}color:{ink(t)};white-space:nowrap">{text}</span>'

def prow(t,title,value,pos,dflt,cl,cr,changed=False,info=True):
    """one slider setting: title (dot when changed), reset only when changed, value chip, slider, end captions, a tick at the default"""
    p=t['plat']; iw=PW-32-28
    dot=f'<span style="position:absolute;left:6px;top:9px;width:6px;height:6px;border-radius:3px;background:{acc(t)}"></span>' if changed else ''
    inf=f'<span style="display:inline-block;vertical-align:-3px;margin-left:5px;line-height:0">{ic(t,"info",16,ink3(t))}</span>' if info else ''
    rs=f'<span style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;flex:none;margin-right:-2px">{ic(t,"arrowcounterclockwise",18,acc(t))}</span>' if changed else ''
    top=f'<div style="display:flex;align-items:center;gap:6px;height:28px"><div style="flex:1;min-width:0;height:28px;font:{500 if p!="eink" else 700} 15px/28px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}{inf}</div>{rs}{mchip(t,value)}</div>'
    tick=f'<div style="position:absolute;left:{dflt*iw-1}px;top:0;width:2px;height:6px;border-radius:1px;background:{ink3(t)}"></div>'
    tk=f'<div style="position:relative;height:6px;margin:{3 if p!="and" else 11}px 14px 0">{tick}</div>'
    caps=f'<div style="display:flex;justify-content:space-between;height:14px;margin:3px 14px 0;font:{400 if p!="eink" else 600} 11px/14px {t["font"]};color:{ink2(t)}"><span>{cl}</span><span>{cr}</span></div>'
    return f'<div style="position:relative;box-sizing:border-box;height:{rh(t)}px;padding:6px 16px 0">{dot}{top}<div style="margin:{6 if p!="and" else 14}px 14px 0;height:28px">{slider(t,pos,iw)}</div>{tk}{caps}</div>'

def srowsw(t,title,sub,on,changed=False):
    p=t['plat']
    dot=f'<span style="position:absolute;left:6px;top:11px;width:6px;height:6px;border-radius:3px;background:{acc(t)}"></span>' if changed else ''
    return (f'<div style="position:relative;box-sizing:border-box;height:{SW}px;padding:0 16px;display:flex;align-items:center;gap:12px">{dot}<div style="flex:1;min-width:0"><div style="font:{500 if p!="eink" else 700} 15px/1.2 {t["font"]};color:{ink(t)}">{title}<span style="display:inline-block;vertical-align:-3px;margin-left:5px;line-height:0">{ic(t,"info",16,ink3(t))}</span></div>'
            f'<div style="font:400 12px/1.3 {t["font"]};color:{ink2(t)};margin-top:2px">{sub}</div></div>{switch(t,on)}</div>')

def sec(t,icon,name,n,changed,open_,words):
    """section header: icon, name, how many settings changed (or how many there are), a caret"""
    e=_e(t); bg=''
    if open_ and t['plat']=='and': bg=f'background:{t["c_high"]};'
    right=(f'<span style="display:flex;align-items:center;gap:5px;font:600 12px/1 {t["font"]};color:{acc(t)}"><span style="width:6px;height:6px;border-radius:3px;background:{acc(t)}"></span>{changed} {words[0]}</span>' if changed
           else f'<span style="font:400 12px/1 {t["font"]};color:{ink3(t) if not e else "#000"}">{n} {words[1]}</span>')
    return (f'<div style="{hairl(t)}"></div><div style="height:{SH-1}px;box-sizing:border-box;padding:0 16px;display:flex;align-items:center;gap:12px;{bg}">{ic(t,icon,22,acc(t) if open_ else ink2(t))}'
            f'<span style="flex:1;font:{600 if t["plat"]!="eink" else 700} 15px/1 {t["font"]};color:{ink(t)}">{name}</span>{right}{ic(t,"caretup" if open_ else "caretdown",16,ink2(t))}</div>')

def pop(t,m,ax,H):
    """m: dict(icon,title,types,sel,sections,open,words,reset,tile). H: popover height cap"""
    p=t['plat']; e=_e(t); W=PW
    secs=m['sections']; nch=sum(1 for s in secs for r in s[2] if r.get('changed'))
    body=''; content=0
    for k,(icon,name,rows) in enumerate(secs):
        ch=sum(1 for r in rows if r.get('changed')); op=k==m['open']
        body+=sec(t,icon,name,len(rows),ch,op,m['words']); content+=SH
        if op:
            for r in rows:
                if r.get('switch') is not None: body+=srowsw(t,r['title'],r['sub'],r['switch'],r.get('changed',False)); content+=SW
                else: body+=prow(t,r['title'],r['value'],r['pos'],r['dflt'],r['cl'],r['cr'],r.get('changed',False)); content+=rh(t)
    bodyh=min(content+8,H-HD-TS-8)
    fade='-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 30px),transparent);mask-image:linear-gradient(180deg,#000 calc(100% - 30px),transparent);' if (content+8>bodyh and not e) else ''
    tile=(f'<div style="width:36px;height:36px;border-radius:11px;{"border:1.5px solid #000;" if e else "background:"+alpha(t["tint"],.16)+";"}display:flex;align-items:center;justify-content:center;flex:none">{ic(t,m["icon"],20,acc(t))}</div>')
    sub=f'{nch} {m["words"][0]}' if nch else m['words'][2]
    reset=(f'<span style="display:flex;align-items:center;gap:5px;height:36px;padding:0 8px;font:{600 if not e else 700} 14px/1 {t["font"]};color:{acc(t)}">{ic(t,"arrowcounterclockwise",18,acc(t))}{m["reset"]}</span>' if nch else '')
    head=(f'<div style="height:{HD}px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:10px 8px 0 14px">{tile}<div style="flex:1;min-width:0"><div style="font:{600 if not e else 700} 17px/20px {t["font"]};color:{ink(t)}">{m["title"]}</div>'
          f'<div style="font:400 12px/16px {t["font"]};color:{acc(t) if nch else ink2(t)}">{sub}</div></div>{reset}</div>')
    types=f'<div style="height:{TS}px;box-sizing:border-box;padding:6px 16px 8px">{typeseg(t,m["types"],m["sel"],W-32)}</div>'
    inner=f'{head}{types}<div style="height:{bodyh}px;overflow:hidden;{fade}">{body}</div>'
    return popover(t,inner,W,'top',ax)

# ---- data (samples) -------------------------------------------------------------
EN=('changed','settings','default settings')
FR=('modifiés','réglages','réglages par défaut')
def walk(fr=False,open_=0):
    if not fr:
        return dict(icon='personsimplewalk',title='Walk',types=[('personsimplewalk','Normal'),('personsimplehike','Mountain'),('personsimplerun','Running')],sel=0,open=open_,words=EN,reset='Reset',sections=[
          ('timer','Pace',[dict(title='Walking speed',value='4.5 km/h',pos=.184,dflt=.184,cl='Slow',cr='Fast'),
                           dict(title='Weighted',value='0.0',pos=0,dflt=0,cl='Light',cr='Heavy')]),
          ('mountains','Terrain',[dict(title='Hills',value='−4.0',pos=.762,dflt=.976,cl='Avoid',cr='Prefer',changed=True),
                                  dict(title='Hiking difficulty',value='T6',pos=1,dflt=1,cl='T1',cr='T6'),
                                  dict(title='Steps',value='10',pos=.5,dflt=.75,cl='Avoid',cr='Prefer',changed=True)]),
          ('footprints','Paths',[dict(title='Tracks',value='1.0',pos=1,dflt=1,cl='Avoid',cr='Prefer'),
                                 dict(title='Walkways',value='×0.8',pos=.96,dflt=.96,cl='Avoid',cr='Prefer'),
                                 dict(title='Sidewalks',value='×10',pos=.5,dflt=.5,cl='Avoid',cr='Prefer'),
                                 dict(title='Living streets',value='0.1',pos=.1,dflt=.1,cl='Avoid',cr='Prefer')]),
          ('roadhorizon','Roads and ferries',[dict(title='Roads',value='0.25',pos=.25,dflt=.25,cl='Avoid',cr='Prefer'),
                                              dict(title='Driveways',value='×20',pos=0,dflt=0,cl='Avoid',cr='Prefer'),
                                              dict(title='Alleys',value='×2',pos=.9,dflt=.9,cl='Avoid',cr='Prefer'),
                                              dict(title='Service roads',value='×1',pos=.95,dflt=.95,cl='Avoid',cr='Prefer'),
                                              dict(title='Service roads, penalty',value='15',pos=.25,dflt=.25,cl='Avoid',cr='Prefer'),
                                              dict(title='Ferries',value='0.0',pos=0,dflt=0,cl='Avoid',cr='Prefer')])])
    return dict(icon='personsimplewalk',title='Marche',types=[('personsimplewalk','Normal'),('personsimplehike','Montagne'),('personsimplerun','Course')],sel=0,open=3,words=FR,reset='Réinitialiser',sections=[
          ('timer','Allure',[dict(title='Vitesse de marche',value='4,5 km/h',pos=.184,dflt=.184,cl='Lent',cr='Rapide'),dict(title='Pondérée',value='0,0',pos=0,dflt=0,cl='Léger',cr='Lourd')]),
          ('mountains','Relief',[dict(title='Collines',value='−4,0',pos=.762,dflt=.976,cl='Éviter',cr='Préférer',changed=True),
                                 dict(title='Difficulté max.',value='T6',pos=1,dflt=1,cl='T1',cr='T6'),
                                 dict(title='Escaliers',value='10',pos=.5,dflt=.75,cl='Éviter',cr='Préférer',changed=True)]),
          ('footprints','Chemins',[dict(title='Sentiers et pistes',value='1,0',pos=1,dflt=1,cl='Éviter',cr='Préférer'),dict(title='Allées piétonnes',value='×0,8',pos=.96,dflt=.96,cl='Éviter',cr='Préférer'),
                                   dict(title='Trottoirs',value='×10',pos=.5,dflt=.5,cl='Éviter',cr='Préférer'),dict(title='Rues résidentielles',value='0,1',pos=.1,dflt=.1,cl='Éviter',cr='Préférer')]),
          ('roadhorizon','Routes et ferries',[dict(title='Routes',value='0,25',pos=.25,dflt=.25,cl='Éviter',cr='Préférer'),
                                              dict(title='Accès privés',value='×20',pos=0,dflt=0,cl='Éviter',cr='Préférer'),
                                              dict(title='Ruelles',value='×2',pos=.9,dflt=.9,cl='Éviter',cr='Préférer'),
                                              dict(title='Voies de service',value='×1',pos=.95,dflt=.95,cl='Éviter',cr='Préférer'),
                                              dict(title='Voies de service, pénalité',value='15',pos=.25,dflt=.25,cl='Éviter',cr='Préférer'),
                                              dict(title='Ferries',value='0,0',pos=0,dflt=0,cl='Éviter',cr='Préférer')])])
def bike():
    return dict(icon='personsimplebike',title='Bike',types=[('lightning','Enduro'),('roadhorizon','Road'),('bicycle','Normal'),('path','Gravel'),('mountains','Mountain')],sel=3,open=1,words=EN,reset='Reset',sections=[
          ('timer','Pace and load',[dict(title='Cycling speed',value='18 km/h',pos=.172,dflt=.152,cl='Slow',cr='Fast',changed=True),dict(title='Weighted',value='0.0',pos=0,dflt=0,cl='Light',cr='Heavy')]),
          ('mountains','Terrain and surfaces',[dict(title='Hills',value='0.5',pos=.976,dflt=.976,cl='Avoid',cr='Prefer'),
                                               dict(title='Bad surfaces',value='5',pos=.25,dflt=.25,cl='Tolerate',cr='Avoid'),
                                               dict(title='Paved surfaces only',sub='Never use dirt, gravel or sand',switch=False)]),
          ('roadhorizon','Roads',[dict(title='Roads',value='0.4',pos=.4,dflt=.4,cl='Avoid',cr='Prefer'),dict(title='Outside the bike network',value='15',pos=.25,dflt=.25,cl='Avoid',cr='Prefer'),
                                  dict(title='Service roads',value='×1',pos=.95,dflt=.95,cl='Avoid',cr='Prefer'),dict(title='Service roads, penalty',value='15',pos=.25,dflt=.25,cl='Avoid',cr='Prefer'),dict(title='Ferries',value='0.0',pos=0,dflt=0,cl='Avoid',cr='Prefer')]),
          ('footprints','Paths',[dict(title='Tracks',value='0.0',pos=.95,dflt=.95,cl='Avoid',cr='Prefer'),dict(title='Living streets',value='0.1',pos=.1,dflt=.1,cl='Avoid',cr='Prefer')])])
def screen(plat,mode,key):
    m={'walk':lambda:walk(False,0),'terrain':lambda:walk(False,1),'fr':lambda:walk(True),'bike':bike}[key]()
    bikesel=key=='bike'
    orig_seg=screens2.profile_seg; orig_pop=screens2._set_pop; orig_prof=screens2.PROFILES
    SEL=3 if bikesel else 2
    screens2.profile_seg=lambda t,items,sel=0,w=310,**k: orig_seg(t,items,SEL,w,**{**k,'custom':(SEL,)})
    if key=='fr': screens2.PROFILES=[('car','Voiture'),('motorcycle','Moto'),('personsimplewalk','Marche'),('bicycle','Vélo'),('train','Transport')]
    def mine(t,w=316,ax=182):
        maxh=844-(sbh(t)+48)-(34 if t['plat']=='ios' else 28)-8
        return pop(t,m,ax+(48.5 if bikesel else 0),maxh)
    screens2._set_pop=mine
    try: r=screens2.plan_screen(plat,mode,'tune')
    finally: screens2.profile_seg=orig_seg; screens2._set_pop=orig_pop; screens2.PROFILES=orig_prof
    return r
