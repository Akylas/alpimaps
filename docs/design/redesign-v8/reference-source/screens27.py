# transit: followed-train widget (home screen) and notification. Android only. Sample trains, tracks, times are mine.
# Drawn with the app tokens; today the widget uses its own purple tf_* palette (proposal: align with the app).
import tok
from ds import *
from screens import statusbar, homebar
from screens21 import _e, ink, ink2, ink3
from screens22 import lchip, fnt, num, livegl
from screens26 import spill, tbig, tone, pbar, ctile, CH

def wall(t):
    e=_e(t)
    bg='#EDEDED' if e else ('linear-gradient(160deg,#2B3A5C,#10131C 60%,#1B2433)' if t['mode']=='dark' else 'linear-gradient(160deg,#C9D6F2,#E9EEF8 55%,#D8E2F4)')
    return f'<div style="position:absolute;inset:0;background:{bg}"></div>'
def wbg(t):
    e=_e(t)
    return 'background:#fff;border:2px solid #000;' if e else f'background:{t["solid"]};box-shadow:0 2px 10px rgba(0,0,0,.25);'
def wrow_bg(t):
    e=_e(t)
    return 'border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};'
def strip(t,kind):
    return f'<div style="width:5px;align-self:stretch;border-radius:3px;background:{"#000" if _e(t) else tone(t,kind)};flex:none"></div>'
def whead(t,n=2):
    return (f'<div style="display:flex;align-items:center;gap:6px;height:30px;padding:0 2px">{ic(t,"trainregional",18,ink(t))}'
            f'<span style="font:{fnt(t,700)} 14px/1 {t["font"]};color:{ink(t)}">Following</span><span style="font:400 12px/1 {t["font"]};color:{ink2(t)}">{n} of 3 · 18:31</span><span style="flex:1"></span>'
            f'<span style="width:30px;height:30px;display:flex;align-items:center;justify-content:center">{ic(t,"arrowsclockwise",18,ink2(t))}</span></div>')
def mini_change(t,kind='ok',w=300):
    """widget version of the change card: the two tracks, big"""
    v=CH[kind]; e=_e(t); k,txt=v['pill']
    def tile(cap,val,hl=False,old=None,dim=False):
        st=f'background:{"#000" if e else t["tint"]};color:{"#fff" if e else t["ontint"]};' if hl else (f'border:1.5px solid #000;background:#fff;color:#000;' if e else f'background:{t["tintbg"]};color:{t["ontintbg"]};')
        o=f'<span style="font:{fnt(t,500)} 11px/1 {t["font"]};text-decoration:line-through;margin-left:3px">{old}</span>' if old else ''
        return (f'<div style="flex:1;height:42px;border-radius:{9 if e else 12}px;{st}display:flex;align-items:center;justify-content:center;gap:6px;{"opacity:.5;" if dim else ""}">'
                f'<span style="font:{fnt(t,600)} 10px/1 {t["font"]};letter-spacing:.6px">{cap}</span><span style="font:{fnt(t,700)} 28px/1 {t["font"]}">{"–" if val is None else val}</span>{o}</div>')
    return (f'<div style="display:flex;align-items:center;gap:6px;margin-top:6px">{ic(t,"arrowsleftright",15,ink2(t))}'
            f'<span style="font:{fnt(t,600)} 12px/1 {t["font"]};color:{ink(t)}">Change · Bourgoin</span><span style="flex:1"></span>{spill(t,k,txt)}</div>'
            f'<div style="display:flex;align-items:center;gap:5px;margin-top:6px">{tile("ARRIVE",v["arr"][0])}<span style="display:flex">{ic(t,"arrowright",16,ink2(t))}</span>{tile("LEAVE",v["dep"][0],hl=kind=="changed",old=v.get("old"),dim=v.get("missed",False))}</div>'
            +(f'<div style="margin-top:6px">{btn(t,"tonal","Re-plan","path",h=32,w=300)}</div>' if v.get('missed') else ''))

def wrow(t,kind,state,w=334):
    """one followed train in the widget. state: wait | board | change_*"""
    e=_e(t); c=tone(t,kind)
    if state=='wait':
        left=(f'<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:5px">{lchip(t,"TER",20,12,glyph=False)}<span style="{num(t,12,500,ink2(t))}">96601</span><span style="flex:1"></span>{spill(t,kind,"+7 min" if kind=="late" else "on time")}</div>'
              f'<div style="font:{fnt(t,700)} 15px/20px {t["font"]};color:{ink(t)};margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Lyon Part-Dieu</div>'
              f'<div style="display:flex;align-items:baseline;gap:6px;margin-top:2px"><span style="{num(t,26,700,c if kind=="late" else ink(t))}">18:38</span>'
              +(f'<span style="{num(t,12,400,ink2(t))};text-decoration:line-through">18:31</span>' if kind=="late" else '')+
              f'<span style="font:{fnt(t,500)} 12px/1 {t["font"]};color:{ink2(t)};margin-left:4px">in 12 min</span></div></div>')
        right=tbig(t,"B",w=70,h=78,vs=40)
    else:
        left=(f'<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:5px">{lchip(t,"TER",20,12,glyph=False)}<span style="{num(t,12,500,ink2(t))}">96601</span><span style="flex:1"></span>{spill(t,kind,"on time")}</div>'
              f'<div style="font:{fnt(t,700)} 15px/20px {t["font"]};color:{ink(t)};margin-top:4px">On board · to Lyon Part-Dieu</div>'
              f'<div style="display:flex;align-items:baseline;gap:6px;margin-top:2px"><span style="font:400 12px/1 {t["font"]};color:{ink2(t)}">Arrives</span><span style="{num(t,26,700)}">19:46</span><span style="font:{fnt(t,500)} 12px/1 {t["font"]};color:{ink2(t)};margin-left:4px">in 58 min</span></div></div>')
        right=tbig(t,"3",cap="ARRIVE",w=70,h=78,vs=40)
    return f'<div style="display:flex;gap:8px;border-radius:{12 if e else 18}px;{wrow_bg(t)}padding:8px 10px 8px 6px;align-items:center">{strip(t,kind)}{left}{right}</div>'
def wchange(t,kind,w=334):
    e=_e(t); c=tone(t,{'ok':'ok','pending':'ok','changed':'ok','risk':'late','missed':'bad'}[kind])
    top=(f'<div style="display:flex;align-items:center;gap:5px">{lchip(t,"TER",20,12,glyph=False)}<span style="color:{ink2(t)};display:flex">{ic(t,"arrowright",13,ink2(t))}</span>{lchip(t,"TER",20,12,glyph=False)}<span style="flex:1"></span></div>'
         f'<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><div style="flex:1;min-width:0"><div style="font:{fnt(t,700)} 15px/20px {t["font"]};color:{ink(t)}">Grenoble → Lyon Bellecour</div>'
         f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">TER 96712 leaves {"18:42" if kind in ("ok","changed","pending") else "18:48 (+6)"} · <b style="{num(t,12,700,ink(t))}">in 9 min</b></div></div>{tbig(t,"1",w=58,h=62,vs=32,cap="TRACK")}</div>')
    return f'<div style="border-radius:{12 if e else 18}px;{wrow_bg(t)}padding:8px 10px 8px 14px;position:relative"><div style="position:absolute;left:5px;top:8px;bottom:8px;width:5px;border-radius:3px;background:{"#000" if e else c}"></div>{top}{mini_change(t,kind)}</div>'

def widget(t,rows,w=358,h=None,n=2):
    e=_e(t)
    return f'<div style="width:{w}px;box-sizing:border-box;border-radius:{14 if e else 26}px;{wbg(t)}padding:8px 10px 10px">{whead(t,n)}<div style="display:flex;flex-direction:column;gap:8px;margin-top:4px">{"".join(rows)}</div></div>'

# ---- notifications --------------------------------------------------------------
def nhead(t,when='now'):
    return (f'<div style="display:flex;align-items:center;gap:6px;font:400 12px/16px {t["font"]};color:{ink2(t)}">'
            f'<span style="width:16px;height:16px;border-radius:8px;background:{"#000" if _e(t) else t["tint"]};display:flex;align-items:center;justify-content:center">{ic(t,"trainregional",11,"#fff" if _e(t) else t["ontint"])}</span>'
            f'<span>Alpi Maps · Following</span><span>· {when}</span><span style="flex:1"></span>{ic(t,"caretdown",16,ink2(t))}</div>')
def ncard(t,inner,w=358):
    e=_e(t)
    st='background:#fff;border:2px solid #000;' if e else f'background:{t["solid"]};box-shadow:0 1px 6px rgba(0,0,0,.25);'
    return f'<div style="width:{w}px;box-sizing:border-box;border-radius:{12 if e else 24}px;{st}padding:12px 14px 14px">{inner}</div>'
def n_collapsed(t,kind='late'):
    c=tone(t,kind)
    return ncard(t,(nhead(t)+f'<div style="display:flex;align-items:center;gap:10px;margin-top:8px"><div style="flex:1;min-width:0">'
        f'<div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)}">Track B · 18:38 <span style="color:{c}">+7 min</span></div>'
        f'<div style="font:400 13px/18px {t["font"]};color:{ink2(t)}">TER 96601 to Lyon Part-Dieu · in 12 min</div></div>{tbig(t,"B",w=52,h=52,vs=30,cap="TRK")}</div>'))
def n_expanded(t,kind='late'):
    c=tone(t,kind)
    body=(nhead(t)+f'<div style="display:flex;align-items:center;gap:12px;margin-top:8px"><div style="flex:1;min-width:0">'
        f'<div style="display:flex;align-items:center;gap:5px">{lchip(t,"TER",20,12,glyph=False)}<span style="{num(t,12,500,ink2(t))}">96601</span>{spill(t,kind,"+7 min")}</div>'
        f'<div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)};margin-top:6px">Lyon Part-Dieu</div>'
        f'<div style="display:flex;align-items:baseline;gap:6px;margin-top:2px"><span style="{num(t,30,700,c)}">18:38</span><span style="{num(t,12,400,ink2(t))};text-decoration:line-through">18:31</span></div>'
        f'<div style="font:{fnt(t,500)} 13px/18px {t["font"]};color:{ink2(t)}">Leaves in 12 min</div></div>{tbig(t,"B",w=92,h=100,vs=56)}</div>'
        f'<div style="margin-top:10px">{pbar(t,0.0,"Grenoble 18:38","Lyon Part-Dieu 19:46")}</div>'
        f'<div style="display:flex;gap:8px;margin-top:10px">{btn(t,"tonal","Open","caretright",h=36,w=150)}<span style="flex:1"></span>{btn(t,"tonal","Stop following","bellslash",h=36,w=160)}</div>')
    return ncard(t,body)
def n_change(t,kind):
    c=tone(t,{'risk':'late','missed':'bad','ok':'ok','changed':'ok'}[kind])
    ttl={'risk':'Change at risk · Bourgoin-Jallieu','missed':'Change missed · Bourgoin-Jallieu','ok':'Next: change at Bourgoin-Jallieu','changed':'Leaving track changed to 5'}[kind]
    from screens26 import change_card
    body=(nhead(t)+f'<div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)};margin:8px 0 8px">{ttl}</div>{change_card(t,kind,w=328,replan=True)}')
    return ncard(t,body)
def n_end(t,kind):
    e=_e(t)
    ttl,txt,k={'arrived':('Arrived · Lyon Part-Dieu','TER 96601 · 19:46 · on track 3','ok'),'cancel':('TER 96601 cancelled','Grenoble → Lyon Part-Dieu · 18:38','bad')}[kind]
    return ncard(t,nhead(t)+f'<div style="display:flex;align-items:center;gap:10px;margin-top:8px"><div style="flex:1"><div style="font:{fnt(t,700)} 16px/20px {t["font"]};color:{ink(t)}">{ttl}</div><div style="font:400 13px/18px {t["font"]};color:{ink2(t)}">{txt}</div></div>{spill(t,k,"Arrived" if k=="ok" else "Cancelled")}</div>')

def screen(plat,mode,key):
    t=tok.T(plat,mode); o=wall(t)+statusbar(t)
    W=lambda *rs,n=2: widget(t,list(rs),n=n)
    pos='position:absolute;left:16px;top:{}px'
    if key=='w_wait':
        items=[('Waiting at the station',W(wrow(t,'late','wait'),wrow(t,'ok','board')))]
    elif key=='w_change':
        items=[('Change, tracks known',W(wchange(t,'ok'),n=1)),('Change at risk',W(wchange(t,'risk'),n=1))]
    elif key=='w_change2':
        items=[('Leaving track changed',W(wchange(t,'changed'),n=1)),('Change missed: re-plan',W(wchange(t,'missed'),n=1))]
    elif key=='n_a':
        items=[('Collapsed',n_collapsed(t)),('Expanded',n_expanded(t))]
    elif key=='n_b':
        items=[('Change at risk',n_change(t,'risk')),('Change missed',n_change(t,'missed'))]
    elif key=='n_c':
        items=[('Change, tracks known',n_change(t,'ok')),('Leaving track changed',n_change(t,'changed'))]
    else:
        items=[('Arrived',n_end(t,'arrived')),('Cancelled',n_end(t,'cancel')),('Collapsed, delayed train',n_collapsed(t,'late'))]
    y=64; out=''
    for cap,h in items:
        out+=f'<div style="position:absolute;left:16px;top:{y}px;width:358px"><div style="font:{fnt(t,600)} 11px/14px {t["font"]};letter-spacing:.6px;text-transform:uppercase;color:{"#000" if _e(t) else (t["ink2"])};margin:0 0 4px 4px">{cap}</div>{h}</div>'
        y+=0  # stacked below via flow instead
    stack=''.join(f'<div style="width:358px"><div style="font:{fnt(t,600)} 11px/14px {t["font"]};letter-spacing:.6px;text-transform:uppercase;color:{"#000" if _e(t) else t["ink2"]};margin:0 0 4px 4px">{c}</div>{h}</div>' for c,h in items)
    o+=f'<div style="position:absolute;left:16px;top:64px;width:358px;display:flex;flex-direction:column;gap:14px">{stack}</div>'
    return t,o+homebar(t)
