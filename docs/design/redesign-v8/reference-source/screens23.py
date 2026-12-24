# transit: line page and timetable, as pages of ONE sheet over the live map. Stops, lines, times are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
from screens2 import pb
from screens21 import _e, ink, ink2, ink3, acc, label, FADE
from screens22 import lchip, fnt, num, late, livegl, hairline, pin, BH as _BH
SHH=604
def BH(t): return _BH(t,SHH)
LINE='A'
def lcol(t): return '#000' if _e(t) else '#1F6FB8'

def fchip(t,icon,text,tone=None,primary=False):
    e=_e(t)
    col=ink2(t) if not tone else (ink(t) if e else t['danger'])
    st=(f'border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};')
    return (f'<span style="display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px 0 9px;border-radius:15px;{st}flex:none;font:{fnt(t,500)} 13px/1 {t["font"]};color:{col if not e else "#000"};white-space:nowrap">'
            f'{ic(t,icon,16,col if not e else "#000")}{text}</span>')

def thdr(t,title,sub,right='',chipname=LINE):
    back=f'<span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>'
    return (f'<div style="display:flex;align-items:center;gap:8px;height:56px;box-sizing:border-box;padding:0 8px;flex:none">{back}'
            f'<span style="flex:none">{lchip(t,chipname,30,15)}</span>'
            f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 18px/22px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>{right}</div>')

STOPS=[('Fontaine La Poya',0,[]),('Fontaine Louise Michel',3,[]),('Esplanade',8,['C5']),('Victor Hugo',14,['E','C1','16']),('Gares',17,['E','C1']),
       ('Chavant',20,['C1','12']),('Grand’Place',23,['E']),('Les Fontaines',26,[]),('Échirolles Denis Papin',29,['C5']),('Pont de Claix L’Étoile',36,[])]
def hm(base_min,off):
    m=18*60+base_min+off; return f'{m//60}:{m%60:02d}'

def tl_row(t,i,sel=False,tapped=False,expanded=False):
    name,off,others=STOPS[i]; first=i==0; last=i==len(STOPS)-1; e=_e(t); L=lcol(t)
    rowh=56
    bar=lambda top,h: f'<div style="position:absolute;left:30px;top:{top}px;width:5px;height:{h}px;background:{L}"></div>'
    dot_r=11 if (sel or tapped) else 8
    dotfill=L if (first or last or sel or tapped) else ('#fff' if e or t['mode']=='light' else t['solid'])
    dot=f'<div style="position:absolute;left:{32.5-dot_r}px;top:{rowh/2-dot_r}px;width:{dot_r*2}px;height:{dot_r*2}px;border-radius:50%;background:{dotfill};border:4px solid {L};box-sizing:border-box"></div>'
    ch=''.join(lchip(t,n,18,11,glyph=False) for n in others[:4])
    chips=f'<div style="display:flex;gap:4px;margin-top:3px">{ch}</div>' if others else ''
    note=f'<div style="font:400 12px/16px {t["font"]};color:{acc(t)}">Your stop</div>' if sel and not tapped else ''
    delay=late(t,2) if i==3 else ''
    tm=hm(10,off)
    bg=''
    if tapped or sel: bg=f'background:{"#fff" if e else t["tintbg"]};' + ('' if not e else 'outline:1.5px solid #000;outline-offset:-1.5px;')
    row=(f'<div style="position:relative;height:{rowh}px;{bg}">{bar(0,rowh/2) if not first else ""}{bar(rowh/2,rowh/2) if not last else ""}{dot}'
         f'<div style="position:absolute;left:64px;right:16px;top:0;height:{rowh}px;display:flex;align-items:center;gap:8px">'
         f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,700 if (sel or tapped) else 400)} 16px/20px {t["font"]};color:{acc(t) if (sel or tapped) and not e else ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{name}</div>{note}{chips}</div>'
         f'<div style="text-align:right"><div style="{num(t,14,500,ink2(t) if not delay else ink(t))}">{tm}</div><div style="margin-top:2px;min-height:12px">{delay}</div></div></div></div>')
    if expanded:
        nxt=''.join(f'<span style="display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:{8 if e else 16}px;{"border:1.5px solid #000;" if e else "background:"+t["fill"]+";"}{num(t,14,600)}">{x}</span>' for x in ('18:27','18:34','18:41'))
        row+=(f'<div style="position:relative;background:{"#fff" if e else t["tintbg"]};padding:0 16px 12px 64px;{"outline:1.5px solid #000;outline-offset:-1.5px;" if e else ""}">'
              f'<div style="position:absolute;left:30px;top:0;width:5px;height:100%;background:{L}"></div>'
              f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};margin-bottom:6px">Next at this stop</div><div style="display:flex;gap:8px;margin-bottom:10px">{nxt}</div>'
              f'{btn(t,"tonal","All departures here","bus",h=36)}</div>')
    return row

def route_facts(t):
    f=(f'<span style="flex:none">{btn(t,"tonal","Timetable","table",h=34)}</span>'+fchip(t,'broadcast','Live')+fchip(t,'timer','38 min · 10 stops')+fchip(t,'wheelchair','Accessible')+
       fchip(t,'bicycle','Bikes allowed')+fchip(t,'ticket','Tickets'))
    return f'<div style="display:flex;gap:8px;align-items:center;padding:0 16px 8px;flex:none;overflow:hidden;{"" if _e(t) else "-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);"}">{f}</div>'

def f_line(t,tapped=None):
    swap=iconbtn(t,'arrowsdownup','standard',40,isz=22)
    head=thdr(t,'Pont de Claix','from Fontaine La Poya',swap)
    if tapped is None: rows=''.join(tl_row(t,i,sel=(i==3)) for i in range(len(STOPS)))
    else: rows=''.join(tl_row(t,i,sel=(i==3),tapped=(i==tapped),expanded=(i==tapped)) for i in range(len(STOPS)))
    return f'{head}{route_facts(t)}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{rows}</div>'

# ---- timetable -----------------------------------------------------------------
def opt_row(t,view):
    cs=chip(t,'Today','calendar','filter',True,34)+chip(t,'From 18:23','clock','filter',False,34)
    return f'<div style="display:flex;gap:8px;padding:2px 16px 8px;flex:none">{cs}</div><div style="padding:0 16px 8px;flex:none">{seg(t,[{"label":"At Victor Hugo"},{"label":"Whole line"}],view,358)}</div>'

HOURS=[('18',['04','12','17','24','31','38','46','53']),('19',['01','08','16','24','31','39','46','54']),('20',['03','11','21','33','45','57']),('21',['09','21','33','45','57']),('22',['09','25','45'])]
def mcell(t,m,state):
    e=_e(t)
    base=f'display:inline-flex;align-items:center;justify-content:center;width:44px;height:36px;border-radius:{8 if e else 12}px;box-sizing:border-box;{num(t,15,600)}'
    if state=='past': return f'<span style="{base}color:{ink3(t) if not e else "#000"};{"opacity:.45;" if e else ""}">{m}</span>'
    if state=='next': return f'<span style="{base}background:{"#000" if e else t["tint"]};color:{"#fff" if e else t["ontint"]};">{m}</span>'
    if state=='off': return f'<span style="{base}color:{ink2(t)};text-decoration:line-through;{"border:1.5px dashed #000;" if e else ""}">{m}</span>'
    return f'<span style="{base}{"border:1.5px solid #000;" if e else "background:"+t["fill"]+";"}">{m}</span>'
def f_tt_stop(t):
    head=thdr(t,'Timetable','to Pont de Claix',iconbtn(t,'arrowsdownup','standard',40,isz=22))
    out=''
    for h,ms in HOURS:
        cells=''
        for m in ms:
            st='norm'
            if h=='18' and m in ('04','12','17'): st='past'
            if h=='18' and m=='24': st='next'
            if h=='19' and m=='16': st='off'
            cells+=mcell(t,m,st)
        out+=(f'<div style="display:flex;align-items:flex-start;gap:8px;padding:6px 16px 6px 16px"><div style="width:36px;flex:none;{num(t,20,700)};padding-top:6px;text-align:right">{h}</div>'
              f'<div style="flex:1;display:flex;flex-wrap:wrap;gap:6px">{cells}</div></div>')
    note=f'<div style="padding:8px 16px 0;font:400 12px/16px {t["font"]};color:{ink2(t)}">Friday 18 December · weekday service. Crossed out: cancelled. Delays show on the line page.</div>'
    return f'{head}{opt_row(t,0)}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{out}{note}</div>'

def f_tt_line(t):
    head=thdr(t,'Timetable','to Pont de Claix',iconbtn(t,'arrowsdownup','standard',40,isz=22))
    LW=138; CW=64; e=_e(t)
    trips=[0,7,14,22]
    hdrcells=''
    for i,o in enumerate(trips):
        nxt=i==0
        hdrcells+=(f'<div style="width:{CW}px;flex:none;height:52px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;{"background:"+("#fff" if e else t["tintbg"])+";" if nxt else ""}{"outline:1.5px solid #000;outline-offset:-1.5px;" if (nxt and e) else ""}">'
                   f'<span style="font:{fnt(t,700)} 10px/1 {t["font"]};letter-spacing:.4px;color:{acc(t) if not e else "#000"};min-height:10px">{"NEXT" if nxt else ""}</span>'
                   f'<span style="{num(t,15,700)}">{hm(10,o)}</span></div>')
    rows_l=''; rows_r=''
    for i,(name,off,_) in enumerate(STOPS):
        sel=i==3; rh=40
        bgl=f'background:{"#fff" if e else t["tintbg"]};' if sel else ''
        ol='outline:1.5px solid #000;outline-offset:-1.5px;' if (sel and e) else ''
        rows_l+=(f'<div style="height:{rh}px;box-sizing:border-box;padding:0 8px 0 16px;display:flex;align-items:center;border-bottom:{hairline(t)};{bgl}{ol}font:{fnt(t,700 if sel else 400)} 14px/18px {t["font"]};color:{acc(t) if sel and not e else ink(t)};white-space:nowrap;overflow:hidden"><span style="overflow:hidden;text-overflow:ellipsis;display:block">{name}</span></div>')
        cells=''
        for j,o in enumerate(trips):
            nxt=j==0
            bgc=f'background:{"#fff" if e else t["tintbg"]};' if (sel or nxt) else ''
            late_=''
            txt=hm(10,o+off)
            col=ink(t)
            if j==1 and i in (5,6): txt='|'; col=ink3(t) if not e else '#000'
            if j==0 and i==3: late_=late(t,2,11)
            cells+=(f'<div style="width:{CW}px;flex:none;height:{rh}px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;border-bottom:{hairline(t)};{bgc}{num(t,14,700 if sel else 400,col)}">{txt}{("<div style=margin-top:1px>"+late_+"</div>") if late_ else ""}</div>')
        rows_r+=f'<div style="display:flex">{cells}</div>'
    grid=(f'<div style="position:relative;display:flex;flex:1;overflow:hidden;{"" if e else "-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 34px),transparent);"}">'
          f'<div style="width:{LW}px;flex:none;z-index:2;{"background:#fff;border-right:1.5px solid #000;" if e else "background:"+(t["solid"] if t["plat"]!="ios" else "rgba(250,248,243,0.9)")+";box-shadow:6px 0 10px -6px rgba(0,0,0,.25);"}"><div style="height:52px;display:flex;align-items:flex-end;padding:0 16px 8px;font:{fnt(t,600)} 12px/1 {t["font"]};color:{ink2(t)}">Stops</div>{rows_l}</div>'
          f'<div style="flex:1;overflow:hidden"><div style="display:flex;width:{CW*4}px">{hdrcells}</div>{rows_r}</div></div>')
    pager=(f'<div style="flex:none;display:flex;align-items:center;gap:8px;padding:8px 16px 0">{btn(t,"tonal","Earlier","caretleft",h=36)}<span style="flex:1;text-align:center;font:400 12px/16px {t["font"]};color:{ink2(t)}">Swipe sideways</span>{btn(t,"tonal","Later","caretright",h=36)}</div>')
    return f'{head}{opt_row(t,1)}{grid}{pager}'

# ---- frame ---------------------------------------------------------------------
def line_on_map(t):
    L=lcol(t); e=_e(t)
    path='M-20 214 C 60 170, 100 196, 170 150 S 300 96, 410 70'
    pts=[(40,196),(104,185),(170,150),(236,116),(300,94),(366,76)]
    dots=''.join(f'<circle cx="{x}" cy="{y}" r="6" fill="#fff" stroke="{L}" stroke-width="3.5"/>' for x,y in pts)
    return (f'<svg width="390" height="260" viewBox="0 0 390 260" style="position:absolute;left:0;top:0">'
            f'<path d="{path}" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/><path d="{path}" stroke="{L}" stroke-width="6" fill="none" stroke-linecap="round"/>{dots}</svg>')
def screen(plat,mode,key):
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)+line_on_map(t)
    fn,kw={'line':(f_line,{}),'tap':(f_line,{'tapped':4}),'ttstop':(f_tt_stop,{}),'ttline':(f_tt_line,{})}[key]
    if key in('line','tap','ttstop','ttline'):
        px,py=(170,150) if key!='tap' else (236,116)
        o+=pin(t,'bus' if False else 'tram',px,py-6,lcol(t) if not _e(t) else None)
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column">{fn(t,**kw)}</div></div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
