# transit: journeys, results and one journey in detail. Places, lines and times are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
from screens2 import pb
from screens21 import _e, ink, ink2, ink3, acc, label, FADE
from screens22 import lchip, fnt, num, late, livegl, hairline, pin, LN
from screens23 import thdr, fchip
SHH=640
def BH(t): return SHH-10-26-pb(t)
def lc(t,n):
    c=LN.get(n,(None,))[0]
    return '#000' if _e(t) else (c or t['tint'])

# ---- results --------------------------------------------------------------------
def legbar(t,legs,W=358):
    """one bar for the whole journey: a block per leg, as long as the leg lasts"""
    tot=sum(m for _,m in legs); e=_e(t); gap=3; usable=W-gap*(len(legs)-1)
    out=''
    for k,m in legs:
        w=max(26,usable*m/tot)
        if k=='walk':
            st=f'border:1.5px dashed {"#000" if e else t["ink3"]};background:transparent;'
            inner=ic(t,'personsimplewalk',16,ink2(t))
        elif k=='wait':
            continue
        else:
            c=LN.get(k,(None,None,'bus')); fg=c[1] if c[0] else ink(t)
            if e: st='border:1.5px solid #000;background:#fff;'; fg='#000'
            elif c[0]: st=f'background:{c[0]};'
            else: st=f'background:{t["tintbg"]};'; fg=t['ink'] if t['plat']!='and' else t['ontintbg']
            gl=ic(t,c[2],14,fg,fill=True)
            inner=(gl+(f'<span style="font:700 12px/1 {t["font"]}">{k}</span>' if w>=58 else ''))
            inner=f'<span style="display:flex;align-items:center;gap:3px;color:{fg}">{inner}</span>'
        out+=f'<div style="width:{w:.1f}px;flex:none;height:26px;border-radius:{8 if e else 13}px;{st}box-sizing:border-box;display:flex;align-items:center;justify-content:center;overflow:hidden">{inner}</div>'
    return f'<div style="display:flex;gap:{gap}px">{out}</div>'

def jrow(t,start,end,dur,legs,meta,tag=None,warn=None):
    e=_e(t)
    tg=''
    if tag: tg=f'<span style="font:{fnt(t,700)} 12px/16px {t["font"]};color:{acc(t)}">{tag}</span><span style="color:{ink3(t) if not e else "#000"}"> · </span>'
    wn=''
    if warn: wn=f'<span style="margin-left:auto;display:inline-flex;align-items:center;gap:4px;font:{fnt(t,600)} 12px/16px {t["font"]};color:{ink(t) if e else t["amber"]}">{ic(t,"warning",14,ink(t) if e else t["amber"],fill=True)}{warn}</span>'
    return (f'<div style="padding:0 16px"><div style="padding:12px 0;border-bottom:{hairline(t)}">'
            f'<div style="display:flex;align-items:baseline;gap:8px"><span style="{num(t,19,700)}">{start}</span><span style="color:{ink3(t) if not e else "#000"}">{ic(t,"arrowright",16,ink2(t))}</span><span style="{num(t,19,700)}">{end}</span>'
            f'<span style="margin-left:auto;{num(t,17,700)}">{dur}</span></div>'
            f'<div style="margin:9px 0 8px">{legbar(t,legs)}</div>'
            f'<div style="display:flex;align-items:center;font:400 12px/16px {t["font"]};color:{ink2(t)}">{tg}<span>{meta}</span>{wn}</div></div></div>')

def f_results(t):
    right=iconbtn(t,'arrowsclockwise','standard',40,isz=22)
    head=(f'<div style="display:flex;align-items:center;gap:8px;height:60px;box-sizing:border-box;padding:0 8px;flex:none"><span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>'
          f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 20px/24px {t["font"]};color:{ink(t)}">Journeys</div>'
          f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Your location → Lyon Part-Dieu</div></div>{right}</div>')
    opts=f'<div style="display:flex;gap:8px;padding:0 16px 4px;flex:none">{chip(t,"Now","clock","filter",False,34)}{chip(t,"Leave at","clockcountdown","filter",False,34)}</div>'
    rows=(jrow(t,'18:25','19:45','1 h 20',[('walk',6),('TER',68),('walk',6)],'direct · leaves in 6 min · track B',tag='Fastest')+
          jrow(t,'18:33','20:05','1 h 32',[('walk',9),('TER',38),('wait',11),('TER',28),('walk',6)],'1 change · leaves in 9 min',warn='Tight change')+
          jrow(t,'18:25','19:56','1 h 31',[('walk',6),('TER',68),('wait',3),('E',11),('walk',3)],'1 change · leaves in 6 min')+
          jrow(t,'18:50','20:14','1 h 24',[('walk',6),('TER',72),('walk',6)],'direct · track 1 · +7 min late'))
    return f'{head}{opts}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{rows}</div>'

# ---- detail ---------------------------------------------------------------------
GX=84
def bar(t,col,top,h,dashed=False):
    if dashed:
        c='#000' if _e(t) else t['ink3']
        return f'<div style="position:absolute;left:{GX-2}px;top:{top}px;width:4px;height:{h}px;background:repeating-linear-gradient(180deg,{c} 0 5px,transparent 5px 10px)"></div>'
    return f'<div style="position:absolute;left:{GX-2.5}px;top:{top}px;width:5px;height:{h}px;background:{col}"></div>'
def place(t,name,tarr=None,tdep=None,before=None,after=None,end=False,pill=None,h=56):
    """before/after: (colour, dashed) of the leg that comes in / goes out"""
    e=_e(t); full=bool(end or before is None or after is None)
    c=(after or before)[0]
    if c=='walk': c='#000' if e else t['ink3']
    times=''
    if tarr: times+=f'<div style="{num(t,15,700)}">{tarr}</div>'
    if tdep and tdep!=tarr: times+=f'<div style="{num(t,13 if tarr else 15,400 if tarr else 700,ink2(t) if tarr else ink(t))}">{tdep}</div>'
    pl=''
    if pill:
        txt,tone=pill; col=ink(t) if (e or tone=='ok') else t['amber']
        gl=ic(t,'warning' if tone!='ok' else 'clockcountdown',14,col,fill=tone!='ok')
        pl=(f'<div style="margin-top:4px"><span style="display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:12px;'
            f'{"border:1.5px solid #000;" if e else "background:"+(t["fill"] if tone=="ok" else alpha(t["amber"],0.16))+";"}font:{fnt(t,600)} 12px/1 {t["font"]};color:{col}">{gl}{txt}</span></div>')
    ph=h+(24 if pill else 0)
    dot_fill=c if full else ('#fff' if (e or t['mode']=='light') else t['solid'])
    dot=f'<div style="position:absolute;left:{GX-10}px;top:{(h/2)-10}px;width:20px;height:20px;border-radius:50%;background:{dot_fill};border:3.5px solid {c};box-sizing:border-box"></div>'
    bars=''
    if before: bars+=bar(t,before[0],0,h/2,before[1])
    if after: bars+=bar(t,after[0],h/2,ph-h/2,after[1])
    return (f'<div style="position:relative;height:{ph}px">{bars}{dot}<div style="position:absolute;left:0;top:0;width:{GX-20}px;height:{h}px;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;padding-right:0">{times}</div>'
            f'<div style="position:absolute;left:{GX+22}px;right:16px;top:0;min-height:{h}px;display:flex;flex-direction:column;justify-content:center"><div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)}">{name}</div>{pl}</div></div>')
def walk(t,txt,col=None,h=44):
    return (f'<div style="position:relative;height:{h}px">{bar(t,"",0,h,True)}<div style="position:absolute;left:{GX+22}px;right:16px;top:0;height:{h}px;display:flex;align-items:center;gap:8px;font:400 14px/18px {t["font"]};color:{ink2(t)}">'
            f'{ic(t,"personsimplewalk",18,ink2(t))}<span>{txt}</span></div></div>')
def leg(t,name,title,sub,stops=None,expanded=False,col=None,h=None):
    e=_e(t); c=col or lc(t,name)
    ex=''
    if stops is not None:
        ic_=ic(t,'caretup' if expanded else 'caretdown',16,acc(t))
        ex=f'<div style="display:flex;align-items:center;gap:4px;margin-top:6px;font:{fnt(t,500)} 13px/16px {t["font"]};color:{acc(t)}">{ic_}{len(stops) if expanded else stops} stops</div>' if not expanded else ''
        if expanded:
            ex=f'<div style="display:flex;align-items:center;gap:4px;margin-top:6px;font:{fnt(t,500)} 13px/16px {t["font"]};color:{acc(t)}">{ic_}Hide {len(stops)} stops</div>'
            ex+=''.join(f'<div style="display:flex;gap:12px;padding:5px 0 0;font:400 13px/16px {t["font"]};color:{ink2(t)}"><span style="width:40px;{num(t,13,400,ink2(t))}">{a}</span><span style="color:{ink(t)}">{b}</span></div>' for a,b in stops)
    return (f'<div style="position:relative">{bar(t,c,0,"100%".replace("%","")) if False else ""}'
            f'<div class="leg" style="position:relative;padding:8px 16px 10px {GX+22}px"><div style="position:absolute;left:{GX-2.5}px;top:0;bottom:0;width:5px;background:{c}"></div>'
            f'<div style="display:flex;align-items:center;gap:8px">{lchip(t,name,26,14)}<span style="font:{fnt(t,600)} 15px/20px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</span></div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-top:5px">{sub}</div>{ex}'
            f'<div style="display:flex;align-items:center;gap:4px;margin-top:6px;font:{fnt(t,500)} 13px/16px {t["font"]};color:{acc(t)}">{ic(t,"path",16,acc(t))}Show on map</div></div></div>')

def jfollow(t,followed):
    from screens22 import follow_ok
    if not follow_ok(t): return ''
    b=btn(t,'tonal' if followed else 'primary','Following · tap to stop' if followed else 'Follow this journey','bellringing' if followed else 'bell',h=44,w=358)
    h='Follows each train of the journey and warns you of a late one or a missed change.'
    return f'<div style="padding:0 16px 8px;flex:none">{b}</div>'
def dhdr(t,title,sub,bell=False):
    r=iconbtn(t,'path','standard',40,isz=22)
    return (f'<div style="display:flex;align-items:center;gap:4px;height:60px;box-sizing:border-box;padding:0 8px;flex:none"><span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>'
            f'<div style="flex:1;min-width:0;padding-left:4px"><div style="{num(t,20,700)}">{title}</div><div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">{sub}</div></div>{r}</div>')

def f_detail(t,variant=1):
    TER=lc(t,'TER'); W='walk'
    if variant==1:
        body=(place(t,'Your location','18:25',None,None,(W,True))+walk(t,'Walk 6 min · 450 m')+
              place(t,'Grenoble','18:31',None,(W,True),(TER,False))+
              leg(t,'TER','Lyon Part-Dieu','TER 96601 · Track B · 1 h 08 · 11 stops',stops=11,col=TER)+
              place(t,'Lyon Part-Dieu','19:39',None,(TER,False),(W,True))+walk(t,'Walk 6 min · 480 m')+
              place(t,'Lyon Bellecour','19:45',None,(W,True),None,end=True))
        head=dhdr(t,'18:25 → 19:45','1 h 20 · direct · 1 stop to change')
        head=dhdr(t,'18:25 → 19:45','1 h 20 · direct')
        return f'{head}{jfollow(t,False)}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>'
    st=[('18:44','Voiron'),('18:53','Rives'),('19:01','Réaumont-Saint-Cyr')]
    body=(place(t,'Grenoble','18:42',None,(W,True),(TER,False))+
          leg(t,'TER','Bourgoin-Jallieu','TER 96712 · Track 1 · 38 min',stops=st,expanded=True,col=TER)+
          place(t,'Bourgoin-Jallieu','19:20','19:31',(TER,False),(TER,False),pill=('11 min to change','ok'))+
          leg(t,'TER','Lyon Part-Dieu','TER 96888 · Track 2 · 28 min',stops=6,col=TER)+
          place(t,'Lyon Part-Dieu','19:59',None,(TER,False),(W,True))+walk(t,'Walk 6 min')+
          place(t,'Lyon Bellecour','20:05',None,(W,True),None,end=True))
    head=dhdr(t,'18:33 → 20:05','1 h 32 · 1 change',bell=True)
    return f'{head}{jfollow(t,True)}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>'

def f_detail_tight(t):
    TER=lc(t,'TER'); W='walk'
    body=(place(t,'Grenoble','18:42',None,(W,True),(TER,False))+
          leg(t,'TER','Bourgoin-Jallieu','TER 96712 · Track 1 · 38 min',stops=7,col=TER)+
          place(t,'Bourgoin-Jallieu','19:20','19:26',(TER,False),(TER,False),pill=('6 min to change · tight','warn'))+
          leg(t,'TER','Lyon Part-Dieu','TER 96888 · Track 2 · 28 min',stops=6,col=TER)+
          place(t,'Lyon Part-Dieu','19:54',None,(TER,False),(W,True))+walk(t,'Walk 6 min')+
          place(t,'Lyon Bellecour','20:00',None,(W,True),None,end=True))
    head=dhdr(t,'18:33 → 20:00','1 h 27 · 1 change',bell=False)
    return f'{head}{jfollow(t,False)}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>'

def screen(plat,mode,key):
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)
    fn=({'results':f_results,'detail':lambda t:f_detail(t,1),'change':lambda t:f_detail(t,2),'tight':f_detail_tight})[key]
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column">{fn(t)}</div></div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
