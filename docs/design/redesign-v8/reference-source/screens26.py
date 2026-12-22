# transit: followed trains in the app (list, detail) and the change card with arrival and departure tracks.
# Android only (nothing follows a train on iOS). Trains, tracks and times are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
from screens2 import pb
from screens21 import _e, ink, ink2, ink3, acc, label, FADE
from screens22 import lchip, fnt, num, late, livegl, hairline, pin, track_tile
from screens24 import place, walk, leg, lc
SHH=660
def BH(t,shh=None): return (shh or SHH)-10-26-pb(t)

def tone(t,kind):
    e=_e(t)
    return ink(t) if e else {'ok':t['tint'],'late':t['amber'],'bad':t['danger']}[kind]
def spill(t,kind,text):
    e=_e(t); c=tone(t,kind)
    gl={'ok':'checkcircle','late':'warning','bad':'xcircle'}[kind]
    st='border:1.5px solid #000;' if e else f'background:{alpha(c,0.16)};'
    return (f'<span style="display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px 0 8px;border-radius:13px;{st}font:{fnt(t,700)} 13px/1 {t["font"]};color:{c};white-space:nowrap;flex:none">'
            f'{ic(t,gl,15,c,fill=True)}{text}</span>')

# ---- the track, big -------------------------------------------------------------
def tbig(t,val,cap='TRACK',w=84,h=92,vs=48,pending=False,hl=False,old=None):
    """the track is what you look for on a platform: the biggest thing of a followed train"""
    e=_e(t)
    if pending: st=f'border:2px dashed {"#000" if e else t["ink3"]};background:transparent;'; fg=ink2(t)
    elif hl:    st=f'background:{"#000" if e else t["tint"]};'; fg='#fff' if e else t['ontint']
    else:       st=('border:2.5px solid #000;background:#fff;' if e else f'background:{t["tintbg"]};'); fg='#000' if e else t['ontintbg']
    o=f'<span style="font:{fnt(t,500)} 12px/1 {t["font"]};text-decoration:line-through;opacity:.8;margin-left:4px">{old}</span>' if old else ''
    return (f'<div style="width:{w}px;height:{h}px;border-radius:{12 if e else 18}px;{st}box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;color:{fg}">'
            f'<div style="font:{fnt(t,600)} 11px/1 {t["font"]};letter-spacing:.8px;display:flex;align-items:center">{cap}{o}</div>'
            f'<div style="font:{fnt(t,700)} {vs}px/1.05 {t["font"]};margin-top:3px">{val}</div></div>')

# ---- the change: arrive on, leave from -----------------------------------------
CH={'ok':dict(arr=('2','19:20'),dep=('4','19:31'),pill=('ok','11 min'),hint='Change platform: arrive on 2, leave from 4'),
    'pending':dict(arr=(None,'19:20'),dep=(None,'19:31'),pill=('ok','11 min'),hint='Tracks not announced yet. You will be told as soon as they are'),
    'changed':dict(arr=('2','19:20'),dep=('5','19:31'),old='4',pill=('ok','11 min'),hint='Leaving track changed from 4 to 5'),
    'risk':dict(arr=('2','19:26'),dep=('4','19:31'),pill=('late','6 min · was 11'),hint='At risk: the first train is 6 min late'),
    'missed':dict(arr=('2','19:38'),dep=('4','19:31'),pill=('bad','Missed'),hint='TER 96888 left at 19:31',missed=True)}
def ctile(t,cap,tm,val,pending=False,hl=False,old=None,dim=False,chipn=None):
    e=_e(t)
    st=(f'border:{"1.5px dashed #000" if pending else "1.5px solid #000"};background:#fff;' if e else (f'border:1.5px dashed {t["ink3"]};' if pending else f'background:{t["fill"]};'))
    if hl: st=f'background:{"#000" if e else t["tint"]};'
    fg=('#fff' if e else t['ontint']) if hl else ink(t)
    fg2=('#fff' if e else t['ontint']) if hl else ink2(t)
    v='—' if val is None else val
    oldh=f'<span style="font:{fnt(t,500)} 13px/1 {t["font"]};text-decoration:line-through;opacity:.75;margin-left:6px">{old}</span>' if old else ''
    ch=f'<span style="margin-left:auto">{chipn}</span>' if chipn else ''
    return (f'<div style="flex:1;min-width:0;height:84px;box-sizing:border-box;border-radius:{10 if e else 14}px;{st}padding:9px 12px;color:{fg};{"opacity:.55;" if dim else ""}">'
            f'<div style="display:flex;align-items:center;gap:6px;font:{fnt(t,600)} 11px/1 {t["font"]};letter-spacing:.7px;color:{fg2}"><span>{cap}</span><span style="{num(t,12,500,fg2)}">{tm}</span>{ch}</div>'
            f'<div style="display:flex;align-items:baseline;margin-top:6px;color:{fg}"><span style="font:{fnt(t,500)} 13px/1 {t["font"]};color:{fg2};margin-right:6px">Track</span><span style="font:{fnt(t,700)} 40px/1 {t["font"]}">{v}</span>{oldh}</div></div>')
def change_card(t,kind='ok',place_='Bourgoin-Jallieu',w=358,replan=True):
    v=CH[kind]; e=_e(t); k,txt=v['pill']
    arr=ctile(t,'ARRIVE',v['arr'][1],v['arr'][0],pending=v['arr'][0] is None)
    dep=ctile(t,'LEAVE',v['dep'][1],v['dep'][0],pending=v['dep'][0] is None,hl=kind=='changed',old=v.get('old'),dim=v.get('missed',False),chipn=lchip(t,'TER',18,11,glyph=False))
    arrow=f'<span style="flex:none;display:flex">{ic(t,"arrowright",20,ink2(t))}</span>'
    rp=''
    if v.get('missed') and replan: rp=f'<div style="margin-top:8px">{btn(t,"tonal","Re-plan from here","path",h=38,w=w-24)}</div>'
    brd=(f'border:1.5px solid #000;' if e else '')
    return (f'<div style="width:{w}px;box-sizing:border-box;border-radius:{12 if e else 18}px;{brd}{"" if e else "background:"+alpha(tone(t,k),0.09)+";"}padding:10px 12px 12px;">'
            f'<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">{ic(t,"arrowsleftright",18,ink2(t))}<span style="flex:1;min-width:0;font:{fnt(t,600)} 14px/18px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Change at {place_}</span>{spill(t,k,txt)}</div>'
            f'<div style="display:flex;align-items:center;gap:6px">{arr}{arrow}{dep}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:8px">{v["hint"]}</div>{rp}</div>')

# ---- followed cards --------------------------------------------------------------
def pbar(t,frac,left,right,marks=()):
    e=_e(t); c='#000' if e else t['tint']; off='#000' if e else t['ink3']
    ms=''.join(f'<div style="position:absolute;left:{m*100}%;top:-3px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:{"#fff"};border:3px solid {c};box-sizing:border-box"></div>' for m in marks)
    return (f'<div><div style="position:relative;height:6px;border-radius:3px;background:{off if not e else "#fff"};{"border:1.5px solid #000;height:9px;box-sizing:border-box;" if e else ""}">'
            f'<div style="position:absolute;left:0;top:0;bottom:0;width:{frac*100}%;border-radius:3px;background:{c}"></div>{ms}</div>'
            f'<div style="display:flex;justify-content:space-between;margin-top:6px;font:400 12px/16px {t["font"]};color:{ink2(t)}"><span>{left}</span><span>{right}</span></div></div>')

def fcard(t,kind):
    e=_e(t)
    st=('border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};')
    if kind=='simple':
        top=(f'<div style="display:flex;align-items:center;gap:6px">{lchip(t,"TER",24,13,glyph=True)}<span style="{num(t,13,500,ink2(t))}">96601</span><span style="flex:1"></span>{spill(t,"late","+7 min")}</div>'
             f'<div style="font:{fnt(t,700)} 18px/22px {t["font"]};color:{ink(t)};margin-top:8px">Lyon Part-Dieu</div>')
        mid=(f'<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><div style="flex:1">'
             f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">Leaves in</div><div style="{num(t,34,700)}">12<span style="font-size:15px;font-weight:500"> min</span></div>'
             f'<div style="display:flex;align-items:center;gap:6px;margin-top:4px"><span style="{num(t,15,700)}">18:38</span><span style="{num(t,12,400,ink2(t))};text-decoration:line-through">18:31</span></div></div>{tbig(t,"B")}</div>')
        bar=f'<div style="margin-top:12px">{pbar(t,0.0,"Grenoble 18:38","Lyon Part-Dieu 19:46")}</div>'
        acts=''
        return f'<div style="margin:0 16px 12px;border-radius:{12 if e else 22}px;{st}padding:14px 14px 12px">{top}{mid}{bar}{card_actions(t)}</div>'
    top=(f'<div style="display:flex;align-items:center;gap:6px">{lchip(t,"TER",24,13,glyph=True)}<span style="color:{ink2(t)};display:flex">{ic(t,"arrowright",14,ink2(t))}</span>{lchip(t,"TER",24,13,glyph=True)}<span style="flex:1"></span>{spill(t,"late","Change at risk")}</div>'
         f'<div style="font:{fnt(t,700)} 18px/22px {t["font"]};color:{ink(t)};margin-top:8px">Grenoble → Lyon Bellecour</div>')
    mid=(f'<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><div style="flex:1">'
         f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">TER 96712 leaves in</div><div style="{num(t,34,700)}">9<span style="font-size:15px;font-weight:500"> min</span></div>'
         f'<div style="{num(t,15,700)};margin-top:4px">18:42</div></div>{tbig(t,"1")}</div>')
    bar=f'<div style="margin-top:12px">{pbar(t,0.0,"Grenoble 18:42","Lyon Bellecour 20:05",marks=(0.55,))}</div>'
    return f'<div style="margin:0 16px 12px;border-radius:{12 if e else 22}px;{st}padding:14px 14px 12px">{top}{mid}{bar}<div style="margin-top:12px">{change_card(t,"risk",w=330)}</div>{card_actions(t)}</div>'
def card_actions(t):
    return (f'<div style="display:flex;gap:8px;margin-top:12px">{btn(t,"tonal","Details","caretright",h=40,w=150)}'
            f'<span style="flex:1"></span>{btn(t,"tonal","Stop following","bellslash",h=40,w=150)}</div>')

def pheader(t,title,sub,back=False,right=''):
    b=f'<span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>' if back else ''
    return (f'<div style="display:flex;align-items:center;gap:8px;height:60px;box-sizing:border-box;padding:0 8px {"0 8px" if back else "0 16px"};flex:none">{b}'
            f'<div style="flex:1;min-width:0;padding-left:{0 if back else 8}px"><div style="font:{fnt(t,600)} 20px/24px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>{right}</div>')

def f_list(t):
    e=_e(t)
    empty=(f'<div style="margin:0 16px;height:48px;border-radius:{12 if e else 18}px;border:1.5px dashed {"#000" if e else t["ink3"]};display:flex;align-items:center;justify-content:center;gap:8px;font:400 13px/1 {t["font"]};color:{ink2(t)}">'
           f'{ic(t,"bell",18,ink2(t))}One more train can be followed: tap its bell</div>')
    return (f'{pheader(t,"Following","2 of 3 trains · updated just now",back=True,right=iconbtn(t,"arrowsclockwise","standard",40,isz=22))}'
            f'<div style="flex:1;overflow:hidden;{"" if e else FADE}">{fcard(t,"simple")}{fcard(t,"journey")}{empty}</div>')

# ---- detail of a followed journey -------------------------------------------------
def f_detail(t):
    e=_e(t); TER=lc(t,'TER'); W='walk'
    head=pheader(t,'18:33 → 20:05','Following · Grenoble → Lyon Bellecour',back=True,right=iconbtn(t,'bellringing','standard',40,isz=22,active=True)+iconbtn(t,'path','standard',40,isz=22))
    stat=(f'<div style="margin:0 16px 8px;display:flex;align-items:center;gap:12px;flex:none"><div style="flex:1"><div style="display:flex;align-items:center;gap:6px;{num(t,20,700,tone(t,"late"))}">{livegl(t,15)}TER 96712 is 6 min late</div>'
          f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:3px">Leaves Grenoble 18:48 (was 18:42) · arrives Bourgoin 19:26</div></div>{tbig(t,"1",w=72,h=80,vs=40)}</div>')
    body=(place(t,'Grenoble','18:48',None,(W,True),(TER,False))+
          leg(t,'TER','Bourgoin-Jallieu','TER 96712 · 38 min · 7 stops',stops=7,col=TER)+
          f'<div style="padding:4px 16px 12px">{change_card(t,"risk")}</div>'+
          leg(t,'TER','Lyon Part-Dieu','TER 96888 · 28 min · 6 stops',stops=6,col=TER)+
          place(t,'Lyon Part-Dieu','19:59',None,(TER,False),(W,True)))
    return f'{head}{stat}<div style="flex:1;overflow:hidden;{"" if e else FADE}">{body}</div>'

def _cpage(t,title,sub,items,note=''):
    e=_e(t)
    out=''.join(f'<div style="padding:0 16px 8px"><div style="font:{fnt(t,600)} 11px/14px {t["font"]};letter-spacing:.6px;color:{ink2(t)};text-transform:uppercase;margin:6px 0 4px">{n}</div>{change_card(t,k)}</div>' for n,k in items)
    nt=f'<div style="padding:8px 16px 0;font:400 13px/18px {t["font"]};color:{ink2(t)}">{note}</div>' if note else ''
    return f'{pheader(t,title,sub,back=True)}<div style="flex:1;overflow:hidden">{out}{nt}</div>'
def f_changes(t): return _cpage(t,"Change card","One card in the app, the widget and the notifications",[('Tracks known','ok'),('Tracks not announced yet','pending')],'The two tracks you need, side by side and big. Arrive on the left, leave on the right.')
def f_changes2(t): return _cpage(t,"Change card, continued","Same card everywhere",[('The leaving track changes','changed'),('A late train puts the change at risk','risk')],'A changed track is filled and shows the old one struck through.')
def f_changes3(t): return _cpage(t,"Change card, continued","Same card everywhere",[('Change missed','missed')],'Every state says its status in words, never only by colour. A missed change dims the train you lost and offers Re-plan.')

def screen(plat,mode,key):
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)
    fn={'list':f_list,'detail':f_detail,'changes':f_changes,'changes2':f_changes2,'changes3':f_changes3}[key]
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column">{fn(t)}</div></div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
