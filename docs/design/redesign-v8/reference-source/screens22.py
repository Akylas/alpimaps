# transit: shared parts + stop sheet and station sheet. Stops, lines, times and numbers are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
from screens2 import pb
from screens21 import _e, ink, ink2, ink3, acc, hdr, label, FADE

# a line as the feed colours it; no colour (trains, unknown): a tint of the app colour
LN={'A':('#1F6FB8','#fff','tram'),'E':('#C2432F','#fff','tram'),'C1':('#7A3E9D','#fff','bus'),'16':('#E0832F','#1b1b1b','bus'),
    '12':('#2E8B57','#fff','bus'),'C5':('#0E8A9B','#fff','bus'),'TER':(None,None,'trainregional'),'TGV':(None,None,'train'),'K21':('#3B6FB0','#fff','bus')}
def lchip(t,name,h=24,fs=13,mode=None,glyph=True):
    c,f,m=LN.get(name,(None,None,'bus')); mode=mode or m; e=_e(t)
    if e: bg='#fff'; fg='#000'; bd='border:1.5px solid #000;'
    elif c: bg=c; fg=f; bd=''
    else: bg=t['tintbg']; fg=t['ink'] if t['plat']!='and' else t['ontintbg']; bd=''
    g=ic(t,mode,fs+3,fg,fill=True) if glyph else ''
    return (f'<span style="display:inline-flex;align-items:center;gap:3px;height:{h}px;padding:0 6px;border-radius:{6 if e else 4}px;background:{bg};{bd}box-sizing:border-box;'
            f'color:{fg};font:700 {fs}px/1 {t["font"]};flex:none;white-space:nowrap">{g}{name}</span>')
def fnt(t,w=400): return 700 if (_e(t) and w>=500) else w
def num(t,size,w=700,col=None,extra=''):
    return f'font:{fnt(t,w)} {size}px/1.1 {t["font"]};font-variant-numeric:tabular-nums;color:{col or ink(t)};{extra}'
def late(t,m,size=12):
    # delay: red on colour screens, bold and boxed on e-ink (red does not exist there)
    if _e(t): return f'<span style="font:700 {size}px/1 {t["font"]};border:1.5px solid #000;border-radius:6px;padding:2px 4px">+{m}</span>'
    return f'<span style="font:700 {size}px/1 {t["font"]};color:{t["danger"]}">+{m}</span>'
def follow_ok(t): return t['plat']!='ios'   # trainFollowSupported = __ANDROID__ (widget + notifications)
def livegl(t,sz=14): return ic(t,'broadcast',sz,acc(t),fill=True)
def hairline(t): return f'1px solid {"#000" if _e(t) else t["hair"]}'

def eta(t,mins,live=True,delay=0,clock=None,day=None):
    """the countdown is what you wait for at a stop: minutes first, the clock under it"""
    if mins<=0: big,unit='Now',''
    elif mins<60: big,unit=str(mins),'<span style="font-size:13px;font-weight:500;margin-left:2px"> min</span>'
    else: big,unit=clock,''
    col=ink(t) if live else ink2(t)
    gl=f'<span style="margin-right:4px;display:inline-flex">{livegl(t)}</span>' if live else ''
    sub=''
    if mins<60 and clock: sub+=f'<span style="{num(t,12,400,ink2(t))}">{clock}</span>'
    if day and mins>=60: sub+=f'<span style="font:{fnt(t,500)} 12px/1 {t["font"]};color:{ink2(t)}">{day}</span>'
    if delay: sub=(late(t,delay)+(' ' if sub else ''))+sub
    return (f'<div style="flex:none;min-width:64px;text-align:right"><div style="display:flex;align-items:center;justify-content:flex-end;{num(t,22,700,col)}">{gl}{big}{unit}</div>'
            f'<div style="display:flex;gap:6px;justify-content:flex-end;align-items:center;margin-top:3px;min-height:14px">{sub}</div></div>')

def stop_row(t,line,head,mins,clock,later,live=True,delay=0,off=False,day=None):
    sub=f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{later}</div>' if later else ''
    return (f'<div style="padding:0 16px;{"opacity:.62;" if off else ""}"><div style="display:flex;align-items:center;gap:12px;height:72px;box-sizing:border-box;border-bottom:{hairline(t)}">'
            f'<div style="width:52px;flex:none">{lchip(t,line,26,14)}</div>'
            f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 16px/20px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{head}</div>{sub}</div>'
            f'{eta(t,mins,live,delay,clock,day)}</div></div>')

def lines_strip(t,items,sel=0):
    """filter, not navigation: the line page is one tap on the row"""
    cs=''.join(chip(t,('All' if i==0 else None) or '', None,'filter',i==sel,34) if i==0 else
               f'<span style="display:inline-flex;align-items:center;height:34px;padding:0 8px;border-radius:{10 if _e(t) else 17}px;{"border:1.5px solid #000;background:"+("#000" if i==sel else "#fff")+";" if _e(t) else "background:"+(t["tintbg"] if i==sel else t["fill"])+";"}flex:none">{lchip(t,n,22,13)}</span>' for i,n in enumerate(items))
    return f'<div style="display:flex;gap:8px;padding:0 16px 8px;flex:none;overflow:hidden">{cs}</div>'

def phdr(t,icon,title,sub,live_txt=None):
    r=iconbtn(t,'arrowsclockwise','standard',40,isz=22)
    tile=(f'<span style="width:40px;height:40px;border-radius:{10 if _e(t) else 12}px;display:flex;align-items:center;justify-content:center;flex:none;'
          f'{"border:1.5px solid #000;background:#fff;" if _e(t) else "background:"+t["tintbg"]+";"}">{ic(t,icon,24,acc(t) if not _e(t) else "#000",fill=True)}</span>')
    s=f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};display:flex;align-items:center;gap:4px">{sub}</div>'
    return (f'<div style="display:flex;align-items:center;gap:12px;height:60px;box-sizing:border-box;padding:0 8px 0 16px;flex:none">{tile}'
            f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 20px/24px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>{s}</div>{r}</div>')

def foot(t,txt,live=False):
    g=livegl(t,13) if live else ic(t,'clock',13,ink2(t))
    return (f'<div style="flex:none;display:flex;align-items:center;gap:6px;padding:8px 16px 0;font:400 12px/16px {t["font"]};color:{ink2(t)}">{g}<span style="flex:1">{txt}</span>'
            f'<span style="color:{ink3(t) if not _e(t) else "#000"}">Data: Transitous</span></div>')

# ---- bus / tram stop -----------------------------------------------------------
def f_stop(t,mode='normal'):
    if mode=='night':
        rows=(stop_row(t,'E','Grenoble Gares',999,'05:42','Then 06:02 · 06:22',live=False,day='Tomorrow')+stop_row(t,'A','Fontaine La Poya',999,'05:08','Then 05:23 · 05:38',live=False,day='Tomorrow')+
              stop_row(t,'C1','Meylan Maupertuis',999,'05:31','Then 05:51 · 06:11',live=False,day='Tomorrow')+stop_row(t,'16','Saint-Égrève Gare',999,'06:10','Then 06:40 · 07:10',live=False,day='Tomorrow'))
        body=(label(t,'Nothing more tonight','8px 16px 0')+rows)
        strip=lines_strip(t,['All','A','E','C1','16'],0)
        return (f'{phdr(t,"bus","Victor Hugo","Stop · 4 lines · closed until 05:08")}{strip}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>'
                f'{foot(t,"Timetable only · services resume tomorrow")}')
    rows=(stop_row(t,'A','Pont de Claix',1,'18:24','Then 18:31 · 18:38 · 18:46')+
          stop_row(t,'C1','Meylan Maupertuis',4,'18:27','Then 18:42 · 18:57',delay=2)+
          stop_row(t,'E','Grenoble Gares',7,'18:30','Then 18:37 · 18:45')+
          stop_row(t,'16','Saint-Égrève Gare',12,'18:35','Then 19:05 · 19:35',live=False)+
          stop_row(t,'12','Seyssinet Pariset',999,'19:12','Then 19:42',live=False))
    body=rows+label(t,'Not running now','14px 16px 0')+stop_row(t,'C5','Corenc Clos des Capucins',999,'06:10','',live=False,off=True,day='Tomorrow')
    strip=lines_strip(t,['All','A','E','C1','16','12','C5'],0)
    return (f'{phdr(t,"bus","Victor Hugo","Stop · 6 lines · updated just now")}{strip}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>'
            f'{foot(t,"Live dot: real time. No dot: timetable only",True)}')

# ---- station -------------------------------------------------------------------
def track_tile(t,v,off=False):
    e=_e(t)
    st=(f'border:1.5px solid #000;background:#fff;' if e else f'background:{t["fill"]};')
    return (f'<div style="width:46px;height:50px;border-radius:{8 if e else 12}px;{st}display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;{"opacity:.5;" if off else ""}">'
            f'<span style="font:{fnt(t,500)} 10px/1 {t["font"]};color:{ink2(t)};letter-spacing:.3px">TRACK</span><span style="font:{fnt(t,700)} 22px/1.15 {t["font"]};color:{ink(t)}">{v}</span></div>')

def train_row(t,time,chips,dest,num_,agency,track,delay=0,cancelled=False,live=True,bell=None,soon=None):
    if not follow_ok(t): bell=None
    e=_e(t); strike='text-decoration:line-through;'
    tcol=ink2(t) if cancelled else ink(t)
    tm=f'<div style="{num(t,22,700,tcol)}{strike if cancelled else ""}">{time}</div>'
    st=''
    if cancelled: st=f'<div style="font:{fnt(t,700)} 12px/16px {t["font"]};color:{ink(t) if e else t["danger"]};margin-top:3px">Cancelled</div>'
    elif delay: st=f'<div style="margin-top:3px;display:flex;align-items:center;gap:6px">{late(t,delay)}</div>'
    elif soon: st=f'<div style="font:{fnt(t,500)} 12px/16px {t["font"]};color:{ink2(t)};margin-top:3px">in {soon} min</div>'
    ch=''.join(lchip(t,c,22,12,glyph=False) if c!='TGV' or True else '' for c in chips)
    lv=f'<span style="display:inline-flex;margin-left:2px">{livegl(t,13)}</span>' if live and not cancelled else ''
    bl=''
    if bell is not None:
        bl=iconbtn(t,'bellringing' if bell else 'bell','standard',40,isz=22,active=bell,op=0.3 if cancelled else 1)
    fol=bool(bell)
    fbg=(f'background:{"#fff" if e else alpha(t["tint"],0.13)};' if fol else '')
    return (f'<div style="padding:0 8px;{fbg}{"outline:1.5px solid #000;outline-offset:-1.5px;" if (fol and e) else ""}"><div style="display:flex;align-items:center;gap:12px;height:80px;box-sizing:border-box;padding:0 8px;border-bottom:{"0" if fol else hairline(t)}">'
            f'<div style="width:62px;flex:none">{tm}{st}</div>'
            f'<div style="flex:1;min-width:0"><div style="font:{fnt(t,600)} 17px/22px {t["font"]};color:{tcol};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;{strike if cancelled else ""}">{dest}</div>'
            f'<div style="display:flex;align-items:center;gap:6px;margin-top:3px;{"opacity:.6;" if cancelled else ""}">{ch}<span style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{num_}{" · "+agency if agency else ""}</span>{lv}</div></div>'
            f'{track_tile(t,track,cancelled)}{bl}</div></div>')

DEPS=[('18:31',['TER'],'Lyon Part-Dieu','TER 96601','AURA','B',dict(soon=6)),('18:42',['TGV'],'Paris Gare de Lyon','TGV 6612','SNCF','3',dict(delay=7)),
      ('18:55',['TER'],'Chambéry Challes-les-Eaux','TER 96712','AURA','1',{}),('19:03',['TER'],'Valence Ville','TER 96335','AURA','—',dict(cancelled=True,live=False)),
      ('19:17',['TER'],'Gap','TER 96850','AURA','4',dict(live=False)),('19:32',['TER'],'Genève-Eaux-Vives','TER 96904','AURA','2',dict(live=False))]
ARRS=[('18:36',['TER'],'from Lyon Part-Dieu','TER 96584','AURA','B',dict(soon=11)),('18:49',['TGV'],'from Paris Gare de Lyon','TGV 6609','SNCF','3',dict(delay=4)),
      ('19:00',['TER'],'from Chambéry','TER 96719','AURA','1',{}),('19:12',['TER'],'from Gap','TER 96847','AURA','4',dict(live=False)),('19:26',['TER'],'from Genève-Eaux-Vives','TER 96901','AURA','2',dict(live=False))]
def f_station(t,arrivals=False,followed=(),toast_=None):
    tabs=f'<div style="padding:0 16px 8px;flex:none">{seg(t,[{"label":"Departures","icon":"arrowupright"},{"label":"Arrivals","icon":"arrowdownleft"}],1 if arrivals else 0,358,icons=True)}</div>'
    data=ARRS if arrivals else DEPS
    rows=''.join(train_row(t,tm,ch,d,n,ag,tr,bell=(i in followed),**kw) for i,(tm,ch,d,n,ag,tr,kw) in enumerate(data))
    if follow_ok(t):
        txt=f'Following {len(followed)} of 3 trains · {"to this station" if arrivals else "to the terminus"}'
        ft=foot(t,txt,True)
    else: ft=foot(t,"Live dot: real time. No dot: timetable only",True)
    tz=''
    if toast_ and follow_ok(t):
        tz=f'<div style="position:absolute;left:16px;bottom:34px;z-index:5">{toast(t,toast_[0],toast_[1],w=358)}</div>'
    return (f'{phdr(t,"train","Grenoble","Station · updated just now")}{tabs}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{rows}</div>{ft}{tz}')

# ---- frame ---------------------------------------------------------------------
SHH=660
def BH(t,shh=None): return (shh or SHH)-10-26-pb(t)
def frame(t,fn,shh=None,**kw):
    return f'<div style="position:absolute;left:0;top:0;width:390px;height:{BH(t,shh)}px;display:flex;flex-direction:column">{fn(t,**kw)}</div>'
def pin(t,icon,x,y,col=None):
    e=_e(t)
    st=('background:#000;border:2px solid #fff;' if e else f'background:{col or t["tint"]};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);')
    return A(x-20,y-20,f'<div style="width:40px;height:40px;border-radius:20px;{st}box-sizing:border-box;display:flex;align-items:center;justify-content:center">{ic(t,icon,22,"#fff",fill=True)}</div>')
def screen(plat,mode,key):
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)
    fn,kw,icon={'stop':(f_stop,{},'bus'),'night':(f_stop,{'mode':'night'},'bus'),'dep':(f_station,{'followed':(1,)},'train'),'arr':(f_station,{'arrivals':True,'followed':(0,)},'train'),'depfollow':(f_station,{'followed':(0,1,4),'toast_':('You can follow 3 trains. Stop following one first.',None)},'train'),'depdone':(f_station,{'followed':(0,1),'toast_':('Following TER 96601 to Lyon Part-Dieu','Undo')},'train')}[key]
    o+=pin(t,icon,195,118)
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden">{frame(t,fn,**kw)}</div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
