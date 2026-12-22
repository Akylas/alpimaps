# transit: how you reach the followed trains. Android only for the badge and the list. Samples are mine.
import tok
from ds import *
from screens import A, statusbar, homebar, mapbg
import screens12, screens15, screens22, screens27
from screens12 import left_y, vbar_c
from screens21 import _e, ink, ink2, FADE
from screens22 import lchip, fnt, num, phdr, train_row, follow_ok, foot, frame, SHH, BH, pin, DEPS
from screens2 import pb

def fol_row(t,w,h=52,sub='Next: Track B · 18:38 +7 min'):
    e=_e(t)
    st='border:1.5px solid #000;background:#fff;' if e else f'background:{t["tintbg"]};'
    fg='#000' if e else t['ontintbg']
    return (f'<div style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:{12 if e else 16}px;{st}display:flex;align-items:center;gap:10px;padding:0 12px;color:{fg}">'
            f'{ic(t,"bellringing",22,fg,fill=True)}<div style="flex:1;min-width:0"><div style="font:{fnt(t,700)} 14px/18px {t["font"]}">Following · 2 of 3 trains</div>'
            f'<div style="font:400 12px/16px {t["font"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.9">{sub}</div></div>{ic(t,"caretright",18,fg)}</div>')

def badge(t,n):
    e=_e(t)
    st='background:#000;color:#fff;border:2px solid #fff;' if e else f'background:{t["danger"] if False else t["tint"]};color:{t["ontint"]};border:2px solid {t["solid"]};'
    return f'<div style="width:20px;height:20px;border-radius:10px;{st}box-sizing:border-box;display:flex;align-items:center;justify-content:center;font:{fnt(t,700)} 11px/1 {t["font"]}">{n}</div>'

def map_(plat,mode,key):
    t,o=screens12.map_screen2(plat,mode,'idle')
    p=t['plat']; e=p=='eink'
    icons=['arrowsoutsimple','cube','chartlineup','path','train']
    ly=left_y(t); o+=A(8,ly,vbar_c(t,icons)); cy=ly+4+4*40+20
    if e: cy=ly+2+4*46+23
    lit=key=='popover'
    if lit:
        if e: o+=A(9.5,ly+1.5+4*46,f'<div style="width:45px;height:46px;background:#000;border-radius:0 0 10px 10px;display:flex;align-items:center;justify-content:center">{ic(t,"train",22,"#fff")}</div>')
        else: o+=A(12,cy-20,f'<div style="width:40px;height:40px;border-radius:20px;background:{t["tint"]};display:flex;align-items:center;justify-content:center">{ic(t,"train",22,t["ontint"])}</div>')
    o+=A(40 if e else 38,cy-24,badge(t,2))
    if lit:
        body=screens15.transit_body(t,False)
        pad=12;iw=screens15.PW-2*pad
        body=body.replace('<div style="padding:12px;display:flex;flex-direction:column;gap:10px;width:292px;box-sizing:border-box">','<div style="padding:12px;display:flex;flex-direction:column;gap:10px;width:292px;box-sizing:border-box">'+fol_row(t,iw,sub='Next: Track B · 18:38 +7 min'),1) if 'padding:12px' in body else body
        st=f"background:{t['c']};box-shadow:{t['shadow']};border-radius:24px;" if p=='and' else 'background:#fff;border:1.5px solid #000;border-radius:14px;'
        ar='' if p=='and' else f'<div style="position:absolute;left:-6px;top:{cy-(cy-100)-7}px;width:14px;height:14px;transform:rotate(45deg);background:#fff;border-left:1.5px solid #000;border-bottom:1.5px solid #000"></div>'
        o+=f'<div style="position:absolute;left:66px;top:{cy-100}px;{st}">{ar}<div style="position:relative;border-radius:inherit;overflow:hidden">{body}</div></div>'
    return t,o

def f_station2(t):
    tabs=f'<div style="padding:0 16px 8px;flex:none">{seg(t,[{"label":"Departures","icon":"arrowupright"},{"label":"Arrivals","icon":"arrowdownleft"}],0,358,icons=True)}</div>'
    rows=''.join(train_row(t,tm,ch,d,n,ag,tr,bell=(i in (0,1)),**kw) for i,(tm,ch,d,n,ag,tr,kw) in enumerate(DEPS))
    ft=(f'<div style="flex:none;padding:8px 16px 0">{fol_row(t,358,sub="Track B at 18:38 +7 min · Track 3 at 18:42")}</div>'
        +foot(t,'Live dot: real time. No dot: timetable only',True))
    return f'{phdr(t,"train","Grenoble","Station · updated just now")}{tabs}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{rows}</div>{ft}'

ANN=lambda t:'#000' if _e(t) else '#E0457B'
def mark(t,html,label,w=358):
    c=ANN(t)
    return (f'<div style="position:relative;width:{w}px">{html}<div style="position:absolute;inset:-3px;border:2px dashed {c};border-radius:{14 if _e(t) else 28}px;pointer-events:none"></div>'
            f'<div style="position:absolute;right:10px;top:-11px;background:{c};color:#fff;font:{fnt(t,700)} 11px/1 {t["font"]};padding:4px 8px;border-radius:9px;white-space:nowrap">{label}</div></div>')
def taps(t):
    e=_e(t)
    r1=mark(t,screens27.wrow(t,'late','wait'),'this train',w=334)
    r2=mark(t,screens27.wrow(t,'ok','board'),'this train',w=334)
    hd=mark(t,screens27.whead(t),'Following list',w=334)
    wd=(f'<div style="width:358px;box-sizing:border-box;border-radius:{14 if e else 26}px;{screens27.wbg(t)}padding:8px 12px 12px"><div style="margin-bottom:14px">{hd}</div>'
        f'<div style="display:flex;flex-direction:column;gap:18px">{r1}{r2}</div></div>')
    return [('Widget',wd),('Notification',mark(t,screens27.n_collapsed(t),'this train'))]

def screen(plat,mode,key):
    if key in ('map','popover'):
        t,o=map_(plat,mode,key); return t,o+homebar(t)
    t=tok.T(plat,mode)
    if key=='taps':
        o=screens27.wall(t)+statusbar(t)
        stack=''.join(f'<div style="width:358px"><div style="font:{fnt(t,600)} 11px/14px {t["font"]};letter-spacing:.6px;text-transform:uppercase;color:{"#000" if _e(t) else t["ink2"]};margin:0 0 6px 4px">{c}</div>{h}</div>' for c,h in taps(t))
        o+=f'<div style="position:absolute;left:16px;top:60px;width:358px;display:flex;flex-direction:column;gap:22px">{stack}</div>'
        return t,o+homebar(t)
    o=mapbg(t,'ex')+statusbar(t)+pin(t,'train',195,118)
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column">{f_station2(t)}</div></div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
