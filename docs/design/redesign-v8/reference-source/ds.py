import math
from lib import ICONS, tw
from tok import T
def alpha(hexc,a):
    h=hexc.lstrip('#'); r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16); return f'rgba({r},{g},{b},{a})'
def ic(t,name,sz=20,color=None,fill=False,style=''):
    name=name.replace(':r','')
    p=ICONS[name] if fill else ICONS[name+':r']
    return f'<svg width="{sz}" height="{sz}" viewBox="0 0 256 256" fill="{color or t["ink"]}" style="flex:none;display:block;{style}"><path d="{p}"/></svg>'
def mat(t,lvl='reg',floating=False):
    """surface material: lvl thin|reg|thick|solid"""
    p=t['plat']
    if p=='ios':
        bg=t['m_'+{'thin':'thin','reg':'reg','thick':'thick','solid':'thick'}[lvl]]
        return f"background:{bg};-webkit-backdrop-filter:{t['blur']};backdrop-filter:{t['blur']};box-shadow:{t['edge']}{(','+t['shadow']) if floating else ''};"
    if p=='and':
        if lvl=='thin': return f"background:{alpha(t['c_low'],0.80)};-webkit-backdrop-filter:{t['blur']};backdrop-filter:{t['blur']};{('box-shadow:'+t['shadow']+';') if floating else ''}"
        if lvl=='reg': return f"background:{alpha(t['c_low'],0.92)};-webkit-backdrop-filter:{t['blur']};backdrop-filter:{t['blur']};{('box-shadow:'+t['shadow']+';') if floating else ''}"
        return f"background:{t['c']};{('box-shadow:'+t['shadow']+';') if floating else ''}"
    return "background:#fff;border:1.5px solid #000;"
def btn(t,kind='primary',label='Label',icon=None,h=40,w=None,fs=None,sel=False):
    p=t['plat']; r=t['r_btn'] if p!='eink' else 10
    fs=fs or (15 if p=='ios' else 14)
    wt=600 if p=='ios' else 500
    ls='letter-spacing:.1px;' if p=='and' else ''
    if p=='eink':
        bg={'primary':'#000','tonal':'#fff','outline':'#fff','text':'transparent','danger':'#fff'}[kind]; col={'primary':'#fff'}.get(kind,'#000')
        bd='1.5px solid #000' if kind in('tonal','danger') else ('1px solid #000' if kind=='outline' else '0'); 
        extra='text-decoration:underline;' if kind=='text' else ''
        wt=700
    elif p=='ios':
        bg={'primary':t['tint'],'tonal':t['tintbg'],'outline':t['fill'],'text':'transparent','danger':alpha('#D70015',0.12) if t['mode']=='light' else alpha('#FF6B6B',0.18)}[kind]
        col={'primary':t['ontint'],'tonal':t['tint'],'outline':t['ink'],'text':t['tint'],'danger':t['danger']}[kind]; bd='0'; extra=''
    else:
        bg={'primary':t['tint'],'tonal':t['tintbg'],'outline':'transparent','text':'transparent','danger':t['danger']}[kind]
        col={'primary':t['ontint'],'tonal':t['ontintbg'],'outline':t['tint'],'text':t['tint'],'danger':t['surface']}[kind]
        bd=f"1px solid {t['hair']}" if kind=='outline' else '0'; extra=''
    pad=20 if (p=='ios' and kind!='text') else (24 if p=='and' and kind not in('text',) else (16 if p=='and' else 16))
    if icon and p=='and': pad=16
    ww=f'width:{w}px;' if w else ''
    g=f'<span style="display:flex">{ic(t,icon,18,col,fill=(kind=="primary"))}</span>' if icon else ''
    return f'<button style="display:inline-flex;align-items:center;justify-content:center;gap:8px;height:{h}px;{ww}padding:0 {pad if not w else 0}px;border-radius:{r}px;background:{bg};color:{col};border:{bd};font:{wt} {fs}px/1 {t["font"]};{ls}{extra}white-space:nowrap;flex:none">{g}{label}</button>'
def iconbtn(t,icon,kind='glass',size=44,active=False,isz=22,op=1):
    p=t['plat']; col=t['ink']
    if p=='eink':
        bg='#000' if active else '#fff'; col='#fff' if active else '#000'; st=f"background:{bg};border:1.5px solid #000;border-radius:10px;"
    elif p=='ios':
        if kind=='glass': st=mat(t,'thin')+f"border-radius:{size/2}px;"
        elif kind=='tonal': st=f"background:{t['fill']};border-radius:{size/2}px;"
        else: st="background:transparent;border-radius:999px;"
        if active: st=f"background:{t['tintbg']};border-radius:{size/2}px;"; col=t['tint']
    else:
        if kind=='glass' or kind=='map': st=mat(t,'reg',True)+f"border-radius:{size/3.3:.0f}px;"
        elif kind=='tonal': st=f"background:{t['tintbg']};border-radius:{size/2}px;"; col=t['ontintbg']
        elif kind=='outline': st=f"border:1px solid {t['hair']};border-radius:{size/2}px;"
        else: st="background:transparent;border-radius:999px;"
        if active: st=f"background:{t['tintbg']};border-radius:{size/2}px;"; col=t['ontintbg']
    return f'<button style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none;{st}opacity:{op}">{ic(t,icon,isz,col,fill=active and not icon.startswith('dotsthree'))}</button>'
# ---------- segmented ----------
def seg(t,items,sel=0,w=300,h=None,icons=False):
    p=t['plat']; n=len(items)
    if p=='ios':
        h=h or 32; cells=''
        for i,it in enumerate(items):
            on=i==sel
            cells+=f'<div style="flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:{h/2-2:.0f}px;{("background:"+t["thumb"]+";box-shadow:0 1px 3px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.06);") if on else ""}font:{600 if on else 500} 13px/1 {t["font"]};color:{t["ink"]};white-space:nowrap">{(ic(t,it["icon"],16,t["ink"],fill=on) if icons and it.get("icon") else "")}{it["label"]}</div>'
        return f'<div style="display:flex;width:{w}px;height:{h}px;padding:2px;box-sizing:border-box;border-radius:{h/2:.0f}px;background:{t["fill"]};gap:0">{cells}</div>'
    if p=='and':
        h=h or 40; cells=''
        for i,it in enumerate(items):
            on=i==sel; rad=f'{h/2:.0f}px 0 0 {h/2:.0f}px' if i==0 else (f'0 {h/2:.0f}px {h/2:.0f}px 0' if i==n-1 else '0')
            chk=ic(t,'check',16,t['ontintbg']) if on else (ic(t,it['icon'],16,t['ink2']) if icons and it.get('icon') else '')
            cells+=f'<div style="flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid {t["hair"]};{"border-left:0;" if i else ""}border-radius:{rad};background:{t["tintbg"] if on else "transparent"};font:500 13px/1 {t["font"]};color:{t["ontintbg"] if on else t["ink"]};white-space:nowrap">{chk}{it["label"]}</div>'
        return f'<div style="display:flex;width:{w}px;height:{h}px;box-sizing:border-box">{cells}</div>'
    h=h or 36; cells=''
    for i,it in enumerate(items):
        on=i==sel
        cells+=f'<div style="flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;{"border-left:1.5px solid #000;" if i else ""}background:{"#000" if on else "#fff"};color:{"#fff" if on else "#000"};font:700 13px/1 {t["font"]};white-space:nowrap">{it["label"]}</div>'
    return f'<div style="display:flex;width:{w}px;height:{h}px;box-sizing:border-box;border:1.5px solid #000;border-radius:10px;overflow:hidden">{cells}</div>'
def lens_seg(t,lenses,sel,w,off=0,h=None,all_btn=True):
    """scrolling segmented control: lenses=[(label,icon,badge,state)], off = px scrolled. Trailing 'all' button opens the popover."""
    p=t['plat']; h=h or (32 if p=='ios' else (40 if p=='and' else 36))
    gap=0 if p!='eink' else 0
    cells=''
    for i,(lab,icn,badge,state) in enumerate(lenses):
        on=i==sel
        if p=='ios':
            st=f"border-radius:{h/2-3:.0f}px;"+(lg(t,'reg',True).replace(t['blur'],'blur(4px)') if on else '')
            col=t['tint'] if on else t['ink']; wt=700 if on else 500; pad=14
        elif p=='and':
            st=f"align-self:center;height:calc(100% - 8px);margin:0 2px;border-radius:{h/2-4:.0f}px;background:{t['tint'] if on else 'transparent'};"; col=t['ontint'] if on else t['ink']; wt=700 if on else 600; pad=16
        else:
            st=f"border-right:1.5px solid #000;background:{'#000' if on else '#fff'};"; col='#fff' if on else '#000'; wt=700; pad=14
        bcol=col if on else (t['ink3'] if p!='eink' else '#000')
        b=''
        if badge:
            b=f'<span style="font:{wt} 12px/1 {t["data"]};color:{bcol};margin-left:1px">{badge}</span>'
        dot=''
        if state=='old': dot=f'<span style="width:6px;height:6px;border-radius:3px;background:{t["amber"]};margin-left:1px;{"outline:1px solid #fff;" if on and p=="eink" else ""}"></span>'
        chk=ic(t,'check',16,t['ontint']) if (p=='and' and on) else ''
        cells+=f'<div style="flex:none;height:100%;padding:0 {pad}px;display:flex;align-items:center;gap:6px;{st}font:{wt} 13px/1 {t["font"]};color:{col};white-space:nowrap">{chk}{lab}{b}{dot}</div>'
    r=h/2 if p!='eink' else 10
    trk={'ios':f"background:{t['fill']};padding:2px;",'and':f"border:1px solid {t['hair']};border-right:0;",'eink':"border:1.5px solid #000;border-right:0;"}[p]
    sc=f'<div style="display:flex;height:100%;transform:translateX({-off}px);width:max-content;{"padding:0;" }">{cells}</div>'
    fadec=t['fill'] if p=='ios' else 'transparent'
    fade=''
    inner=f'<div style="position:relative;flex:1;min-width:0;height:{h}px;box-sizing:border-box;border-radius:{r:.0f}px 0 0 {r:.0f}px;overflow:hidden;{trk}"><div style="position:absolute;inset:{2 if p=="ios" else 0}px;overflow:hidden;border-radius:{r-2 if p=="ios" else 0}px">{sc}</div></div>'
    if p=='ios': inner=f'<div style="position:relative;flex:1;min-width:0;height:{h}px;box-sizing:border-box;border-radius:{r:.0f}px;overflow:hidden;{lg(t,"thin",False)}"><div style="position:absolute;inset:3px;overflow:hidden;border-radius:{h/2-3:.0f}px;-webkit-mask-image:linear-gradient(90deg,#000 0,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 0,#000 calc(100% - 28px),transparent)">{sc}</div></div>'
    elif p=='and': inner=f'<div style="position:relative;flex:1;min-width:0;height:{h}px;box-sizing:border-box;background:{t["c_high"]};border-radius:{r:.0f}px;overflow:hidden"><div style="position:absolute;inset:0;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,#000 0,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 0,#000 calc(100% - 28px),transparent)">{sc}</div></div>'
    else: inner=f'<div style="position:relative;flex:1;min-width:0;height:{h}px;box-sizing:border-box;border:1.5px solid #000;border-right:0;border-radius:10px 0 0 10px;overflow:hidden"><div style="position:absolute;inset:0;overflow:hidden">{sc}</div></div>'
    if not all_btn: return f'<div style="display:flex;width:{w}px">{inner}</div>'
    if p=='ios': ab=f'<button style="width:{h}px;height:{h}px;flex:none;margin-left:8px;border-radius:{h/2}px;{lg(t,"thin",True)}display:flex;align-items:center;justify-content:center">{ic(t,"squaresfour",18,t["ink"])}</button>'
    elif p=='and': ab=f'<button style="width:{h}px;height:{h}px;flex:none;margin-left:8px;border-radius:{h/2}px;background:{t["tintbg"]};display:flex;align-items:center;justify-content:center">{ic(t,"squaresfour",20,t["ontintbg"])}</button>'
    else: ab=f'<button style="width:{h}px;height:{h}px;flex:none;margin-left:8px;border:1.5px solid #000;border-radius:10px;background:#fff;display:flex;align-items:center;justify-content:center">{ic(t,"squaresfour",20,"#000")}</button>'
    return f'<div style="display:flex;width:{w}px;align-items:center">{inner}{ab}</div>'
# ---------- chips / tags ----------
def chip(t,label,icon=None,kind='stat',on=False,h=28):
    """stat = read-only data chip; filter = toggle; input = removable"""
    p=t['plat']; r=t['r_chip'] if p!='eink' else 8
    if p=='eink':
        bg='#000' if on else '#fff'; col='#fff' if on else '#000'; bd='1.5px solid #000' if kind!='stat' else '1px solid #000'
    elif p=='ios':
        bg=t['tintbg'] if on else t['fill']; col=t['tint'] if on else t['ink']; bd='0'
    else:
        if kind=='stat': bg=t['c_high']; col=t['ink']; bd='0'
        else: bg=t['tintbg'] if on else 'transparent'; col=t['ontintbg'] if on else t['ink']; bd=f"1px solid {t['hair'] if not on else 'transparent'}"
    g=ic(t,icon,16,col if p!='ios' or on else t['ink2']) if icon else ''
    chk=ic(t,'check',16,col) if (p=='and' and on and kind=='filter') else ''
    x=ic(t,'x',14,col) if kind=='input' else ''
    wt=500
    return f'<span style="display:inline-flex;align-items:center;gap:6px;height:{h}px;padding:0 {10 if icon or chk else 12}px;border-radius:{r}px;background:{bg};color:{col};border:{bd};box-sizing:border-box;font:{wt} 13px/1 {t["font"]};white-space:nowrap;flex:none">{chk}{g}{label}{x}</span>'
def tag(t,text,kind='dark',icon=None):
    """map tag: dark (black), glass, outline"""
    p=t['plat']
    if kind=='dark': st=f"background:{t['tag']};color:{t['ontag']};"+('border:1px solid #fff;' if p=='eink' else '')
    elif kind=='glass': st=mat(t,'thin')+f"color:{t['ink']};"
    else: st=f"background:{t['solid']};color:{t['ink']};border:1px solid {t['hair'] if p!='eink' else '#000'};"
    r={'ios':8,'and':6,'eink':6}[p]
    g=ic(t,icon,14,'currentColor') if icon else ''
    return f'<span style="display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:{r}px;box-sizing:border-box;{st}font:600 12px/1 {t["font"]};white-space:nowrap;flex:none">{g}{text}</span>'
def waypoint(t,n,size=22):
    return f'<span style="width:{size}px;height:{size}px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex:none;background:{t["solid"] if t["plat"]=="eink" else t["ink"]};color:{"#000" if t["plat"]=="eink" else t["solid"]};border:{"1.5px solid #000" if t["plat"]=="eink" else "1.5px solid "+t["solid"]};font:700 11px/1 {t["font"]}">{n}</span>'
# ---------- cards / sheets ----------
def card(t,inner,w=None,pad=12,lvl='reg',floating=True,h=None):
    p=t['plat']; r=t['r_card']
    wd=f'width:{w}px;' if w else ''; hh=f'height:{h}px;' if h else ''
    if p=='eink': st="background:#fff;border:1.5px solid #000;"
    else: st=mat(t,lvl,floating)
    return f'<div style="{wd}{hh}box-sizing:border-box;padding:{pad}px;border-radius:{r}px;{st}color:{t["ink"]};font-family:{t["font"]}">{inner}</div>'
def handle(t,w=32):
    return f'<div style="width:{w}px;height:4px;border-radius:2px;background:{t["ink"] if t["plat"]=="eink" else t["ink3"]};opacity:{1 if t["plat"]=="eink" else .6};margin:0 auto"></div>'
def sheet(t,inner,w=390,h=None,floating=None,pad=12,pb=12):
    """persistent bottom sheet, docked edge to edge (it scrolls): top radius only, no side or bottom margin. iOS glass, Android tonal, eink bordered."""
    p=t['plat']; hh=f'height:{h}px;' if h else ''
    if p=='ios': st=f"border-radius:{t['r_sheet']}px {t['r_sheet']}px 0 0;"+mat(t,'thick',True); ww=w
    elif p=='and': st=f"border-radius:{t['r_sheet']}px {t['r_sheet']}px 0 0;background:{t['c_low']};box-shadow:{t['shadow']};"; ww=w
    else: st="border-radius:16px 16px 0 0;background:#fff;border:1.5px solid #000;border-bottom:0;"; ww=w
    return f'<div style="width:{ww}px;{hh}box-sizing:border-box;padding:8px {pad}px {pb}px;{st}color:{t["ink"]};font-family:{t["font"]}">{handle(t)}{inner}</div>'
def divider(t,inset=0):
    return f'<div style="height:{1.5 if t["plat"]=="eink" else 1}px;background:{t["hair"] if t["plat"]!="ios" else t["hair"]};margin:0 {inset}px;flex:none"></div>'
# ---------- list rows / inputs ----------
def switch(t,on=True):
    p=t['plat']
    if p=='ios':
        return f'<span style="position:relative;width:51px;height:31px;border-radius:16px;background:{t["tint"] if on else t["fill2"]};display:inline-block;flex:none"><span style="position:absolute;top:2px;left:{22 if on else 2}px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 4px rgba(0,0,0,.22)"></span></span>'
    if p=='and':
        return f'<span style="position:relative;width:52px;height:32px;border-radius:16px;box-sizing:border-box;background:{t["tint"] if on else t["c_hh"]};border:{"0" if on else "2px solid "+t["hair"]};display:inline-block;flex:none"><span style="position:absolute;top:{4 if on else 6}px;left:{24 if on else 6}px;width:{24 if on else 16}px;height:{24 if on else 16}px;border-radius:50%;background:{t["ontint"] if on else t["ink3"]};display:flex;align-items:center;justify-content:center">{ic(t,"check",14,t["tint"]) if on else ""}</span></span>'
    return f'<span style="position:relative;width:52px;height:30px;border-radius:8px;box-sizing:border-box;border:1.5px solid #000;background:{"#000" if on else "#fff"};display:inline-block;flex:none"><span style="position:absolute;top:3px;left:{25 if on else 3}px;width:21px;height:21px;border-radius:5px;background:{"#fff" if on else "#000"}"></span></span>'
def checkbox(t,on=True):
    p=t['plat']
    if p=='ios': return f'<span style="width:22px;height:22px;border-radius:50%;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;background:{t["tint"] if on else "transparent"};border:{"0" if on else "1.5px solid "+t["ink3"]}">{ic(t,"check",14,t["ontint"],fill=True) if on else ""}</span>'
    if p=='and': return f'<span style="width:18px;height:18px;border-radius:2px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;background:{t["tint"] if on else "transparent"};border:{"0" if on else "2px solid "+t["ink2"]}">{ic(t,"check",14,t["ontint"]) if on else ""}</span>'
    return f'<span style="width:22px;height:22px;border-radius:5px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;background:{"#000" if on else "#fff"};border:1.5px solid #000">{ic(t,"check",14,"#fff") if on else ""}</span>'
def radio(t,on=True):
    p=t['plat']
    if p=='ios': return f'<span style="width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;flex:none">{ic(t,"check",20,t["tint"]) if on else ""}</span>'
    c=t['tint'] if p=='and' else '#000'; cc=c if on else (t['ink2'] if p=='and' else '#000')
    return f'<span style="width:20px;height:20px;border-radius:50%;box-sizing:border-box;border:2px solid {cc};display:inline-flex;align-items:center;justify-content:center;flex:none">{("<span style=width:10px;height:10px;border-radius:50%;background:"+c+";display:block></span>") if on else ""}</span>'
def lrow(t,title,sub=None,trail=None,icon=None,w=None,h=None):
    """settings list row. trail: html"""
    p=t['plat']; h=h or (44 if p=='ios' else 56 if p=='and' else 48)
    lead=''
    if icon:
        if p=='ios': lead=f'<span style="width:30px;height:30px;border-radius:7px;background:{t["tint"]};display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,18,t["ontint"],fill=True)}</span>'
        elif p=='and': lead=ic(t,icon,24,t['ink2'])
        else: lead=ic(t,icon,22,'#000')
    s=f'<div style="font:400 {13 if p!="and" else 14}px/1.2 {t["font"]};color:{t["ink2"]};margin-top:2px">{sub}</div>' if sub else ''
    tf=f'font:{400 if p!="eink" else 600} {17 if p=="ios" else 16 if p=="and" else 15}px/1.2 {t["font"]}'
    ww=f'width:{w}px;' if w else ''
    vp=11 if p=='ios' else 12
    return f'<div style="{ww}min-height:{h if not sub else max(h,56)}px;box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:{vp}px 16px;color:{t["ink"]}">{lead}<div style="flex:1;min-width:0"><div style="{tf}">{title}</div>{s}</div>{trail or ""}</div>'
def group(t,rows,w):
    p=t['plat']; r=t['r_card'] if p!='and' else 0
    st={'ios':f"background:{t['fill']};border-radius:12px;",'and':f"background:transparent;",'eink':"border:1.5px solid #000;border-radius:12px;"}[p]
    body=''.join((divider(t,16) if i else '')+x for i,x in enumerate(rows))
    return f'<div style="width:{w}px;overflow:hidden;box-sizing:border-box;{st}">{body}</div>'
def group_ctl(t,inner,w):
    """a group holding one control (segmented, slider): same card as a list group, 16 padding all round"""
    return group(t,[f'<div style="padding:12px 16px;box-sizing:border-box">{inner}</div>'],w)
def textfield(t,label,value='',w=260,focused=False):
    p=t['plat']
    if p=='ios': return f'<div style="width:{w}px;height:44px;box-sizing:border-box;border-radius:12px;background:{t["fill"]};display:flex;align-items:center;padding:0 14px;gap:8px;font:400 17px/1 {t["font"]};color:{t["ink"]};{("box-shadow:0 0 0 2px "+t["tint"]+";") if focused else ""}"><span style="color:{t["ink3"] if not value else t["ink"]}">{value or label}</span></div>'
    if p=='and': return f'<div style="position:relative;width:{w}px;height:56px;box-sizing:border-box;border-radius:4px;border:{2 if focused else 1}px solid {t["tint"] if focused else t["hair"]};display:flex;align-items:center;padding:0 16px;font:400 16px/1 {t["font"]};color:{t["ink"]}"><span style="position:absolute;top:-8px;left:12px;padding:0 4px;background:{t["c_low"]};font:400 12px/1 {t["font"]};color:{t["tint"] if focused else t["ink2"]}">{label}</span>{value}</div>'
    return f'<div style="position:relative;width:{w}px;height:48px;box-sizing:border-box;border:{2 if focused else 1.5}px solid #000;border-radius:10px;display:flex;align-items:center;padding:0 12px;font:600 15px/1 {t["font"]};color:#000"><span style="position:absolute;top:-8px;left:10px;padding:0 4px;background:#fff;font:700 11px/1 {t["font"]}">{label}</span>{value}</div>'
def searchbar(t,placeholder='Search places',w=300,trail=None):
    p=t['plat']; tr=(f'<span style="margin-left:auto;display:flex">{ic(t,trail,22,t["ink2"] if p!="eink" else "#000")}</span>') if trail else ''
    if p=='ios': return f'<div style="width:{w}px;height:44px;box-sizing:border-box;border-radius:22px;display:flex;align-items:center;gap:8px;padding:0 14px;{mat(t,"reg",True)}font:400 17px/1 {t["font"]};color:{t["ink3"]}">{ic(t,"magnifyingglass",20,t["ink2"])}{placeholder}{tr}</div>'
    if p=='and': return f'<div style="width:{w}px;height:56px;box-sizing:border-box;border-radius:28px;display:flex;align-items:center;gap:12px;padding:0 16px;{mat(t,"reg",True)}font:400 16px/1 {t["font"]};color:{t["ink2"]}">{ic(t,"magnifyingglass",24,t["ink2"])}{placeholder}{tr}</div>'
    return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border:1.5px solid #000;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 12px;background:#fff;font:600 15px/1 {t["font"]};color:#000">{ic(t,"magnifyingglass",22,"#000")}{placeholder}{tr}</div>'
# ---------- sliders / progress ----------
def slider(t,v=0.4,w=260,label=None,ticks=False,vlabel=None):
    p=t['plat']; x=v*w
    if p=='ios':
        body=f'<div style="position:absolute;left:0;right:0;top:12px;height:4px;border-radius:2px;background:{t["fill2"]}"></div><div style="position:absolute;left:0;width:{x}px;top:12px;height:4px;border-radius:2px;background:{t["tint"]}"></div><div style="position:absolute;left:{x-14}px;top:0;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.28),0 0 0 .5px rgba(0,0,0,.08)"></div>'; hh=28
    elif p=='and':
        body=f'<div style="position:absolute;left:0;width:{max(0,x-8)}px;top:6px;height:16px;border-radius:8px 2px 2px 8px;background:{t["tint"]}"></div><div style="position:absolute;left:{x+8}px;right:0;top:6px;height:16px;border-radius:2px 8px 8px 2px;background:{t["tintbg"]}"></div><div style="position:absolute;left:{x-2}px;top:-8px;width:4px;height:44px;border-radius:2px;background:{t["tint"]}"></div><div style="position:absolute;right:6px;top:12px;width:4px;height:4px;border-radius:2px;background:{t["tint"]}"></div>'; hh=28
    else:
        body=f'<div style="position:absolute;left:0;right:0;top:12px;height:4px;background:#000"></div>'+''.join(f'<div style="position:absolute;left:{i*w/4-1}px;top:6px;width:2px;height:16px;background:#000"></div>' for i in range(5))+f'<div style="position:absolute;left:{x-13}px;top:1px;width:26px;height:26px;border-radius:50%;background:#000;border:3px solid #fff;box-shadow:0 0 0 1.5px #000"></div>'; hh=28
    tk=''
    if ticks and p!='eink': tk=''.join(f'<div style="position:absolute;left:{i*w/4-0.5}px;top:{36}px;width:1px;height:5px;background:{t["ink3"]}"></div>' for i in range(5))
    top=''
    if label: top=f'<div style="display:flex;justify-content:space-between;width:{w}px;margin-bottom:10px;font:500 13px/1 {t["font"]};color:{t["ink2"]}"><span>{label}</span><span style="font:600 13px/1 {t["data"]};color:{t["ink"]}">{vlabel or ""}</span></div>'
    return f'<div style="width:{w}px">{top}<div style="position:relative;width:{w}px;height:{hh}px">{body}{tk}</div></div>'
def range_slider(t,a=0.25,b=0.7,w=260,label=None,vlabel=None):
    p=t['plat']; xa,xb=a*w,b*w
    if p=='ios':
        body=f'<div style="position:absolute;left:0;right:0;top:12px;height:4px;border-radius:2px;background:{t["fill2"]}"></div><div style="position:absolute;left:{xa}px;width:{xb-xa}px;top:12px;height:4px;background:{t["tint"]}"></div>'+''.join(f'<div style="position:absolute;left:{x-14}px;top:0;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.28),0 0 0 .5px rgba(0,0,0,.08)"></div>' for x in (xa,xb))
    elif p=='and':
        body=f'<div style="position:absolute;left:0;width:{xa-8}px;top:6px;height:16px;border-radius:8px 2px 2px 8px;background:{t["tintbg"]}"></div><div style="position:absolute;left:{xa+8}px;width:{xb-xa-16}px;top:6px;height:16px;border-radius:2px;background:{t["tint"]}"></div><div style="position:absolute;left:{xb+8}px;right:0;top:6px;height:16px;border-radius:2px 8px 8px 2px;background:{t["tintbg"]}"></div>'+''.join(f'<div style="position:absolute;left:{x-2}px;top:-8px;width:4px;height:44px;border-radius:2px;background:{t["tint"]}"></div>' for x in (xa,xb))
    else:
        body=f'<div style="position:absolute;left:0;right:0;top:13px;height:2px;background:#000"></div><div style="position:absolute;left:{xa}px;width:{xb-xa}px;top:10px;height:8px;background:#000"></div>'+''.join(f'<div style="position:absolute;left:{x-13}px;top:1px;width:26px;height:26px;border-radius:50%;background:#000;border:3px solid #fff;box-shadow:0 0 0 1.5px #000"></div>' for x in (xa,xb))
    top=f'<div style="display:flex;justify-content:space-between;width:{w}px;margin-bottom:10px;font:500 13px/1 {t["font"]};color:{t["ink2"]}"><span>{label or ""}</span><span style="font:600 13px/1 {t["data"]};color:{t["ink"]}">{vlabel or ""}</span></div>'
    return f'<div style="width:{w}px">{top}<div style="position:relative;width:{w}px;height:28px">{body}</div></div>'
def progress(t,v=0.6,w=260):
    p=t['plat']
    if p=='ios': return f'<div style="width:{w}px;height:4px;border-radius:2px;background:{t["fill2"]};overflow:hidden"><div style="width:{v*100}%;height:100%;background:{t["tint"]};border-radius:2px"></div></div>'
    if p=='and': return f'<div style="position:relative;width:{w}px;height:4px;border-radius:2px;background:{t["tintbg"]}"><div style="width:calc({v*100}% - 4px);height:100%;background:{t["tint"]};border-radius:2px"></div><div style="position:absolute;right:0;top:0;width:4px;height:4px;border-radius:2px;background:{t["tint"]}"></div></div>'
    return f'<div style="width:{w}px;height:10px;box-sizing:border-box;border:1.5px solid #000;border-radius:5px;overflow:hidden"><div style="width:{v*100}%;height:100%;background:repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 6px)"></div></div>'
# ---------- menus / popover / dialog / toast ----------
def menu(t,items,w=220):
    """items: (label, icon, kind) kind None|'danger'|'sep'|'on'"""
    p=t['plat']; rows=''
    for i,it in enumerate(items):
        if it=='sep':
            rows+=f'<div style="height:{6 if p=="ios" else 1}px;{("background:"+t["fill"]+";") if p=="ios" else ("background:"+t["hair"]+";margin:8px 0;" if p=="and" else "background:#000;height:1.5px;")}"></div>'; continue
        lab,icn,kd=it; col=t['danger'] if kd=='danger' and p!='eink' else t['ink']
        if p=='ios': rows+=f'<div style="height:44px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 16px;font:400 17px/1 {t["font"]};color:{col}{";border-top:.5px solid "+t["hair"] if i and items[i-1]!="sep" else ""}"><span>{lab}</span>{ic(t,icn,20,col) if icn else ""}</div>'
        elif p=='and': rows+=f'<div style="height:48px;display:flex;align-items:center;gap:12px;padding:0 12px;font:500 14px/1 {t["font"]};color:{col}">{ic(t,icn,24,t["ink2"] if kd!="danger" else t["danger"]) if icn else ""}<span style="flex:1">{lab}</span>{ic(t,"check",20,t["tint"]) if kd=="on" else ""}</div>'
        else: rows+=f'<div style="height:44px;display:flex;align-items:center;gap:12px;padding:0 12px;font:700 14px/1 {t["font"]};color:#000;{"border-top:1px solid #000;" if i and items[i-1]!="sep" else ""}">{ic(t,icn,22,"#000") if icn else ""}<span style="flex:1">{lab}</span>{"<span style=font-size:16px>●</span>" if kd=="on" else ""}</div>'
    if p=='ios': st=f"border-radius:14px;overflow:hidden;"+mat(t,'thick',True)
    elif p=='and': st=f"border-radius:12px;padding:8px 0;background:{t['c']};box-shadow:{t['shadow']};"
    else: st="border:1.5px solid #000;border-radius:10px;background:#fff;overflow:hidden;"
    return f'<div style="width:{w}px;box-sizing:border-box;{st}color:{t["ink"]};font-family:{t["font"]}">{rows}</div>'
def popover(t,inner,w=300,arrow='top',ax=40):
    """anchored popover with optional arrow (iOS/eink) or plain tonal card (Android)"""
    p=t['plat']
    if p=='ios': st=f"border-radius:16px;"+mat(t,'thick',True); col=t['m_thick']
    elif p=='and': st=f"border-radius:16px;background:{t['c']};box-shadow:{t['shadow']};"; col=t['c']
    else: st="border-radius:12px;background:#fff;border:1.5px solid #000;"; col='#fff'
    ar=''
    if arrow and p!='and':
        bd='1.5px solid #000' if p=='eink' else '0'
        side={'top':f'top:-7px;left:{ax-8}px;','bottom':f'bottom:-7px;left:{ax-8}px;'}[arrow]
        ar=f'<div style="position:absolute;{side}width:14px;height:14px;transform:rotate(45deg);background:{col};{"border-left:1.5px solid #000;border-top:1.5px solid #000;" if p=="eink" and arrow=="top" else ""}{"border-right:1.5px solid #000;border-bottom:1.5px solid #000;" if p=="eink" and arrow=="bottom" else ""}{"-webkit-backdrop-filter:"+t["blur"]+";backdrop-filter:"+t["blur"]+";" if p=="ios" else ""}"></div>'
    return f'<div style="position:relative;width:{w}px;box-sizing:border-box;{st}color:{t["ink"]};font-family:{t["font"]}">{ar}<div style="position:relative;border-radius:inherit;overflow:hidden">{inner}</div></div>'
def dialog(t,title,body,actions,w=300):
    p=t['plat']
    if p=='ios':
        bt=''.join(f'<div style="flex:1;height:44px;display:flex;align-items:center;justify-content:center;font:{600 if i==len(actions)-1 else 400} 17px/1 {t["font"]};color:{t["tint"] if a[1]!="danger" else t["danger"]};{"border-left:.5px solid "+t["hair"] if i else ""}">{a[0]}</div>' for i,a in enumerate(actions))
        return f'<div style="width:{w}px;border-radius:14px;overflow:hidden;box-sizing:border-box;{mat(t,"thick",True)}font-family:{t["font"]};color:{t["ink"]}"><div style="padding:20px 16px 16px;text-align:center"><div style="font:600 17px/1.25 {t["font"]}">{title}</div><div style="font:400 13px/1.35 {t["font"]};margin-top:4px;color:{t["ink"]}">{body}</div></div><div style="display:flex;border-top:.5px solid {t["hair"]}">{bt}</div></div>'
    if p=='and':
        bt=''.join(f'<span style="height:40px;padding:0 12px;display:flex;align-items:center;font:500 14px/1 {t["font"]};color:{t["tint"] if a[1]!="danger" else t["danger"]}">{a[0]}</span>' for a in actions)
        return f'<div style="width:{w}px;border-radius:28px;box-sizing:border-box;padding:24px;background:{t["c_high"]};box-shadow:{t["shadow"]};font-family:{t["font"]};color:{t["ink"]}"><div style="font:400 24px/1.3 {t["font"]}">{title}</div><div style="font:400 14px/1.45 {t["font"]};color:{t["ink2"]};margin-top:16px">{body}</div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:24px">{bt}</div></div>'
    bt=''.join(f'<div style="flex:1;height:44px;display:flex;align-items:center;justify-content:center;font:700 14px/1 {t["font"]};{"border-left:1.5px solid #000;" if i else ""}background:{"#000" if i==len(actions)-1 else "#fff"};color:{"#fff" if i==len(actions)-1 else "#000"}">{a[0]}</div>' for i,a in enumerate(actions))
    return f'<div style="width:{w}px;border:2px solid #000;border-radius:12px;overflow:hidden;box-sizing:border-box;background:#fff;font-family:{t["font"]};color:#000"><div style="padding:16px"><div style="font:700 17px/1.25 {t["font"]}">{title}</div><div style="font:500 13px/1.4 {t["font"]};margin-top:6px">{body}</div></div><div style="display:flex;border-top:1.5px solid #000">{bt}</div></div>'
def toast(t,text,action=None,w=300):
    p=t['plat']; ac=''
    if p=='ios': return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border-radius:24px;display:flex;align-items:center;gap:10px;padding:0 8px 0 16px;{mat(t,"thick",True)}font:500 15px/1 {t["font"]};color:{t["ink"]}"><span style="flex:1">{text}</span>{("<span style=padding:0_12px;font-weight:600;color:"+t["tint"]+">"+action+"</span>").replace("_"," ") if action else ""}</div>'
    if p=='and': return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border-radius:4px;display:flex;align-items:center;gap:8px;padding:0 8px 0 16px;background:{t["inv"]};font:400 14px/1 {t["font"]};color:{t["oninv"]}"><span style="flex:1">{text}</span>{("<span style=padding:0_8px;font-weight:500;color:"+t["tint"]+">"+action+"</span>").replace("_"," ") if action else ""}</div>'
    return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border:1.5px solid #000;border-radius:10px;display:flex;align-items:center;gap:8px;padding:0 8px 0 14px;background:#000;font:600 14px/1 {t["font"]};color:#fff"><span style="flex:1">{text}</span>{("<span style=padding:0_8px;font-weight:700;text-decoration:underline>"+action+"</span>").replace("_"," ") if action else ""}</div>'

def stat_tile(t,icon,value,sub=None,subicon=None,w=110):
    p=t['plat']
    if p=='ios': st=f"background:{t['fill']};border-radius:12px;"
    elif p=='and': st=f"background:{t['c_high']};border-radius:12px;"
    else: st="background:#fff;border:1px solid #000;border-radius:10px;"
    s2=f'<div style="display:flex;align-items:center;gap:4px;font:400 11px/13px {t["font"]};color:{t["ink2"] if p!="eink" else "#000"}">{ic(t,subicon,12,t["ink2"] if p!="eink" else "#000")}<span style="font-feature-settings:\'tnum\' 1">{sub}</span></div>' if sub else ''
    return f'<div style="width:{w}px;height:44px;box-sizing:border-box;{st}display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;font-family:{t["font"]}"><div style="display:flex;align-items:center;gap:5px;font:700 14px/16px {t["datac"]};color:{t["ink"]}">{ic(t,icon,14,t["ink2"] if p!="eink" else "#000")}<span>{value}</span></div>{s2}</div>'
SURF=[('Path',.46,'3.3 km','#A6AF8F',185),('Track',.28,'2.0 km','#AD9067',150),('Gravel',.14,'1.0 km','#A89070',165),('Paved',.12,'0.9 km','#D7D7D7',45)]
def stats_card(t,w=358):
    """the route stats widget: way types / surfaces switch, one stacked bar, one row per surface"""
    p=t['plat']; e=p=='eink'
    col=lambda c,g:(f'rgb({g},{g},{g})' if e else c)
    bar=''.join(f'<div style="width:{v*100:.1f}%;background:{col(c,g)};{"border-right:1px solid #000;" if e else ""}"></div>' for _,v,_,c,g in SURF)
    rows=''.join(f'<div style="display:flex;align-items:center;gap:10px;height:28px"><span style="width:10px;height:10px;border-radius:5px;background:{col(c,g)};{"border:1px solid #000;" if e else ""}flex:none"></span><span style="flex:1;font:500 14px/1 {t["font"]};color:{t["ink"]}">{n}</span><span style="font:500 13px/1 {t["datac"]};color:{t["ink2"] if not e else "#000"}">{dist}</span><span style="width:44px;text-align:right;font:700 14px/1 {t["datac"]};color:{t["ink"]}">{round(v*100)} %</span></div>' for n,v,dist,c,g in SURF)
    return f'<div style="width:{w}px;display:flex;flex-direction:column;gap:12px;font-family:{t["font"]}">{seg(t,[{"label":"Way types"},{"label":"Surfaces"}],1,w)}<div style="display:flex;height:12px;border-radius:{6 if not e else 3}px;overflow:hidden;{"border:1px solid #000;" if e else ""}">{bar}</div><div>{rows}</div></div>'

def info_view(t,title,sub,icon,w=358):
    """title, then a subtitle line led by a small symbol: the activity of a route (hiking, cycling...) or the kind of a place"""
    p=t['plat']; c=t['ink2'] if p!='eink' else '#000'
    return f'<div style="width:{w}px;font-family:{t["font"]};padding:2px 2px 0"><div style="font:600 21px/26px {t["font"]};color:{t["ink"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div><div style="display:flex;align-items:center;gap:6px;margin-top:2px;font:400 13px/18px {t["font"]};color:{c}">{ic(t,icon,15,c)}<span>{sub}</span></div></div>'

WM={'gr':'#D7263D','yellow':'#F2C200','blue':'#1F5FBF','red':'#D7263D'}
def waymark(t,kind='gr',w=20):
    """trail waymark symbol of a hiking route (the blaze painted on the trail), drawn small; e-ink keeps the shape in black, grey and white"""
    h=round(w*0.72); e=t['plat']=='eink'; rd=lambda c:('#000' if e else c)
    if kind=='gr': body=f'<rect width="{w}" height="{h/2}" fill="#fff"/><rect y="{h/2}" width="{w}" height="{h/2}" fill="{rd(WM["gr"])}"/>'
    elif kind=='alpine': body=f'<rect width="{w}" height="{h}" fill="#fff"/><rect width="{w}" height="{h/3:.1f}" fill="{rd(WM["red"])}"/><rect y="{h*2/3:.1f}" width="{w}" height="{h/3:.1f}" fill="{rd(WM["red"])}"/>'
    elif kind=='yellow': body=f'<rect width="{w}" height="{h}" fill="#fff"/><rect y="{h*0.3:.1f}" width="{w}" height="{h*0.4:.1f}" fill="{"#777" if e else WM["yellow"]}"/>'
    elif kind=='blue': body=f'<rect width="{w}" height="{h}" fill="#fff"/><circle cx="{w/2}" cy="{h/2}" r="{h*0.3:.1f}" fill="{"#333" if e else WM["blue"]}"/>'
    else: body=f'<rect width="{w}" height="{h}" fill="#fff"/><path d="M{w/2},{h*0.14:.1f} L{w*0.72:.1f},{h*0.86:.1f} L{w*0.28:.1f},{h*0.86:.1f} Z" fill="{rd(WM["red"])}"/>'
    bd='#000' if e else 'rgba(20,24,27,.45)'; bw=1.5 if e else 1
    return f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" style="display:block;flex:none;overflow:hidden;border-radius:3px"><defs><clipPath id="wm{kind}{w}"><rect width="{w}" height="{h}" rx="3"/></clipPath></defs><g clip-path="url(#wm{kind}{w})">{body}</g><rect x="{bw/2}" y="{bw/2}" width="{w-bw}" height="{h-bw}" rx="2.5" fill="none" stroke="{bd}" stroke-width="{bw}"/></svg>'
def info_view_sym(t,title,sub,kind,w=358):
    c=t['ink2'] if t['plat']!='eink' else '#000'
    return f'<div style="width:{w}px;font-family:{t["font"]};padding:2px 2px 0"><div style="font:600 21px/26px {t["font"]};color:{t["ink"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div><div style="display:flex;align-items:center;gap:7px;margin-top:3px;font:400 13px/18px {t["font"]};color:{c}">{waymark(t,kind,22)}<span>{sub}</span></div></div>'

# ---------- app parts: map controls, pages, rows ----------
def fab(t,icon,primary=False,size=44,isz=22):
    p=t['plat']
    if p=='eink': st=f"background:{'#000' if primary else '#fff'};border:1.5px solid #000;border-radius:12px;"; col='#fff' if primary else '#000'
    elif p=='ios':
        st=(f"background:{t['tint']};box-shadow:{t['shadow']};" if primary else mat(t,'reg',True))+f"border-radius:{size/2}px;"; col=t['ontint'] if primary else t['ink']
    else:
        st=(f"background:{t['tint']};" if primary else f"background:{t['tintbg']};")+f"border-radius:{size*0.3:.0f}px;box-shadow:{t['shadow']};"; col=t['ontint'] if primary else t['ontintbg']
    return f'<span style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none;{st}">{ic(t,icon,isz,col,fill=primary)}</span>'
def vbar(t,icons,w=None,op=None):
    """vertical glass bar of map tools"""
    p=t['plat']; op=op or {}
    if p=='ios': st=f"width:44px;border-radius:22px;padding:4px 0;{mat(t,'thin',True)}"; hh=44; sz=22; col=t['ink']
    elif p=='and': st=f"width:56px;border-radius:16px;padding:8px 0;{mat(t,'reg',True)}"; hh=48; sz=24; col=t['ink2']
    else: st="width:48px;border:1.5px solid #000;border-radius:12px;background:#fff;"; hh=46; sz=22; col='#000'
    b=''.join(f'<div style="height:{hh}px;display:flex;align-items:center;justify-content:center;opacity:{op.get(i,1)};{"border-top:1px solid #000;" if (p=="eink" and k) else ""}">{ic(t,i,sz,col)}</div>' for k,i in enumerate(icons))
    return f'<div style="{st}box-sizing:border-box">{b}</div>'
def travel_card(t,mode_icon='bicycle'):
    """travel mode over the locate button, one card"""
    p=t['plat']
    if p=='ios': st=f"width:52px;border-radius:26px;padding:4px;{mat(t,'reg',True)}"
    elif p=='and': st=f"width:56px;border-radius:18px;padding:6px 8px;{mat(t,'reg',True)}"
    else: st="width:54px;border:1.5px solid #000;border-radius:14px;padding:4px;background:#fff;"
    col=t['ink'] if p!='eink' else '#000'
    return f'<div style="{st}box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:2px"><div style="height:44px;display:flex;align-items:center;justify-content:center">{ic(t,mode_icon,26,col)}</div>{fab(t,"crosshairsimple",True,40 if p!="and" else 40,22)}</div>'
def readout(t,w=190):
    """speed and altitude panel at the bottom of the map"""
    p=t['plat']; r={'ios':16,'and':16,'eink':12}[p]; col=t['ink2'] if p!='eink' else '#000'
    st=(mat(t,'reg',True) if p!='eink' else 'background:#fff;border:1.5px solid #000;')+f'border-radius:{r}px;'
    cell=lambda i,v,u:f'<div style="display:flex;align-items:center;gap:6px">{ic(t,i,18,col)}<span style="font:700 16px/1 {t["datac"]};color:{t["ink"]};white-space:nowrap">{v}</span><span style="font:500 11px/1 {t["font"]};color:{col}">{u}</span></div>'
    return f'<div style="{st}box-sizing:border-box;height:44px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;gap:16px;width:{w}px">{cell("speedometer","4.2","km/h")}{cell("mountains","1 532","m")}</div>'
def appbar(t,title,right=('dotsthreevertical',),w=390,left='arrowleft'):
    """page header: back, title, overflow. Full width, no card."""
    p=t['plat']; col=t['ink'] if p!='eink' else '#000'
    rt=''.join(f'<span style="width:44px;height:44px;display:flex;align-items:center;justify-content:center">{ic(t,i,24,col)}</span>' for i in right)
    lf=f'<span style="width:44px;height:44px;display:flex;align-items:center;justify-content:center">{ic(t,left if p!="ios" else "caretleft",24,t["tint"] if p=="ios" else col)}</span>'
    if p=='ios': return f'<div style="width:{w}px;height:48px;box-sizing:border-box;padding:0 4px;display:flex;align-items:center;font-family:{t["font"]}">{lf}<div style="flex:1;text-align:center;font:600 17px/1 {t["font"]};color:{t["ink"]}">{title}</div><span style="display:flex;width:44px;justify-content:flex-end">{rt}</span></div>'
    if p=='and': return f'<div style="width:{w}px;height:64px;box-sizing:border-box;padding:0 4px;display:flex;align-items:center;font-family:{t["font"]}">{lf}<div style="flex:1;font:400 22px/1 {t["font"]};color:{t["ink"]};padding-left:4px">{title}</div>{rt}</div>'
    return f'<div style="width:{w}px;height:52px;box-sizing:border-box;padding:0 4px;display:flex;align-items:center;border-bottom:1.5px solid #000;font-family:{t["font"]}">{lf}<div style="flex:1;font:700 18px/1 {t["font"]};color:#000;padding-left:4px">{title}</div>{rt}</div>'
def layer_row(t,name,v,vlabel,w=358):
    """a map layer: drag handle, name with value, slider, settings button"""
    p=t['plat']; e=p=='eink'
    st=soft(t,14)
    dots=''.join(f'<span style="width:3px;height:3px;border-radius:2px;background:{"#000" if e else t["ink3"]};display:block"></span>' for _ in range(6))
    grip=f'<div style="display:grid;grid-template-columns:3px 3px;gap:3px;flex:none">{dots}</div>'
    return f'<div style="width:{w}px;box-sizing:border-box;{st}padding:12px 8px 12px 14px;display:flex;align-items:center;gap:14px;font-family:{t["font"]}">{grip}<div style="flex:1;min-width:0">{slider(t,v,w-130,name,vlabel=vlabel)}</div><span style="width:40px;height:40px;display:flex;align-items:center;justify-content:center">{ic(t,"sliders",22,"#000" if e else t["ink2"])}</span></div>'
def action_pills(t,items,w=358,primary=2):
    """place actions: one tonal pill per action, the main one filled"""
    p=t['plat']; n=len(items); g=6; pw=(w-g*(n-1))/n
    out=''
    for k,i in enumerate(items):
        pr=k==primary
        if p=='eink': st=f"background:{'#000' if pr else '#fff'};border:1.5px solid #000;border-radius:10px;"; col='#fff' if pr else '#000'
        elif p=='ios': st=f"background:{t['tint'] if pr else t['fill']};border-radius:14px;"; col=t['ontint'] if pr else t['ink']
        else: st=f"background:{t['tint'] if pr else t['c_high']};border-radius:16px;"; col=t['ontint'] if pr else t['ink2']
        out+=f'<div style="width:{pw:.1f}px;height:44px;display:flex;align-items:center;justify-content:center;{st}">{ic(t,i,22,col,fill=pr)}</div>'
    return f'<div style="display:flex;gap:{g}px;width:{w}px">{out}</div>'
def tabs_bar(t,labels,sel=0,w=374):
    return seg(t,[{'label':l} for l in labels],sel,w)
def section_label(t,text):
    return f'<div style="font:600 13px/1 {t["font"]};letter-spacing:.3px;color:{t["ink2"] if t["plat"]!="eink" else "#000"};text-transform:{"uppercase" if t["plat"]=="eink" else "none"};padding:0 4px">{text}</div>'

def soft(t,r=14):
    """a tonal container for cards inside a sheet or page: fill (iOS), container high (Android), outlined (e-ink)"""
    p=t['plat']
    if p=='ios': return f"background:{t['fill']};border-radius:{r}px;"
    if p=='and': return f"background:{t['c_high']};border-radius:{r+2}px;"
    return "background:#fff;border:1.5px solid #000;border-radius:12px;"
def top_panel(t,inner,w=390):
    """persistent top panel (directions): docked to the top edge, bottom radius only, status bar included"""
    p=t['plat']; rad={'ios':28,'and':28,'eink':16}[p]
    if p=='ios': bgs=mat(t,'thick',True)
    elif p=='and': bgs=f"background:{t['c_low']};box-shadow:{t['shadow']};"
    else: bgs="background:#fff;border:1.5px solid #000;border-top:0;"
    return f'<div style="width:{w}px;border-radius:0 0 {rad}px {rad}px;{bgs}">{inner}</div>'

def mode_btn(t,icon,on=False,size=40):
    """transport mode: the selected one is filled, the others plain"""
    p=t['plat']
    if p=='eink': st=f"background:{'#000' if on else '#fff'};border:1.5px solid #000;border-radius:10px;"; col='#fff' if on else '#000'
    elif p=='ios': st=f"background:{t['tint'] if on else t['fill']};border-radius:{size/2}px;"; col=t['ontint'] if on else t['ink']
    else: st=f"background:{t['tint'] if on else 'transparent'};border-radius:{size/2}px;{'' if on else 'border:1px solid '+t['hair']+';'}"; col=t['ontint'] if on else t['ink2']
    return f'<span style="width:{size+8}px;height:{size}px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:none;{st}">{ic(t,icon,22,col,fill=on)}</span>'

# ---------- directions panel parts (v7.1) ----------
def _ring(t,on=True):
    """press / hold feedback around a control"""
    p=t['plat']
    if not on: return ''
    if p=='eink': return 'outline:3px solid #000;outline-offset:2px;'
    return f"box-shadow:0 0 0 3px {alpha(t['tint'],.38)};"
def profile_seg(t,items,sel=0,w=310,custom=(),press=False,tune=True,beacon=False,h=None):
    """transport profile selector (segmented). items: (icon,label). The selected segment names itself and carries a small
    'tune' glyph: this one has settings behind a long press. A dot marks a profile whose settings differ from the default."""
    p=t['plat']; n=len(items); h=h or (36 if p=='ios' else 40)
    selw=112; pad=2 if p=='ios' else 0; iw=(w-2*pad-selw)/(n-1); cells=''
    for i,(icn,lab) in enumerate(items):
        on=i==sel; cw=selw if on else iw
        if p=='ios':
            bg=(lg(t,'reg',True).replace(t['blur'],'blur(4px)') if on else ''); col=t['tint'] if on else t['ink2']; rad=f'border-radius:{h/2-3:.0f}px;'; bd=''
        elif p=='and':
            col=t['ontint'] if on else t['ontintbg']; bg=f"background:{t['tint'] if on else t['tintbg']};"; bd=''
            rad=f'border-radius:{h/2:.0f}px;' if on else (f'border-radius:{h/2:.0f}px 6px 6px {h/2:.0f}px;' if i==0 else (f'border-radius:6px {h/2:.0f}px {h/2:.0f}px 6px;' if i==n-1 else 'border-radius:6px;'))
        else:
            col='#fff' if on else '#000'; bg=f"background:{'#000' if on else '#fff'};"; bd=f"border:1.5px solid #000;{'border-left:0;' if i else ''}"
            rad=f'border-radius:9px 0 0 9px;' if i==0 else (f'border-radius:0 9px 9px 0;' if i==n-1 else '')
        inner=ic(t,icn,18 if on else 20,col,fill=on)
        if on:
            inner+=f'<span style="font:{600 if p!="and" else 500} 13px/1 {t["font"]};white-space:nowrap">{lab}</span>'
            if tune:
                halo=f'<span style="position:absolute;left:-5px;top:-5px;width:22px;height:22px;border-radius:50%;background:{alpha(t["tint"],.28) if p!="eink" else "transparent"};{"border:2px dashed #000;" if p=="eink" else ""}"></span>' if beacon else ''
                inner+=f'<span style="position:relative;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;opacity:{.85 if p=="eink" else .7}">{halo}{ic(t,"slidershorizontal",13,col)}</span>'
        dot=f'<span style="position:absolute;right:{7 if on else 9}px;top:{6 if p=="ios" else 7}px;width:7px;height:7px;border-radius:50%;background:{t["tint"] if p!="eink" else "#000"};{"box-shadow:0 0 0 1.5px #fff;" if p=="eink" else ""}"></span>' if i in custom else ''
        z=_ring(t,press and on)+('transform:scale(1.04);z-index:1;' if (press and on and p!='eink') else '')
        cells+=f'<div style="position:relative;flex:none;width:{cw:.1f}px;height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:6px;{bg}{bd}{rad}{z}color:{col}">{inner}{dot}</div>'
    if p=='ios': st=lg(t,'thin',False)+f"border-radius:{h/2:.0f}px;padding:2px;"
    else: st=''
    return f'<div style="display:flex;width:{w}px;height:{h}px;box-sizing:border-box;{st}">{cells}</div>'
def opt_pill(t,icon,label,level=None,on=False,press=False,h=36):
    """route option: tap toggles it, long press sets the exact value. A thin meter under the label shows the current value, which also says it is adjustable."""
    p=t['plat']
    if p=='eink': bg='#000' if on else '#fff'; col='#fff' if on else '#000'; bd='1.5px solid #000'
    elif p=='ios': bg=t['tintbg'] if on else t['fill']; col=t['tint'] if on else t['ink']; bd='0'
    else: bg=t['tintbg'] if on else 'transparent'; col=t['ontintbg'] if on else t['ink']; bd=f"1px solid {t['hair'] if not on else 'transparent'}"
    r=t['r_chip'] if p!='eink' else 9
    meter=''
    if level is not None:
        if p=='eink': tr=f'background:{"#000" if on else "#fff"};border:1px solid {"#fff" if on else "#000"};'; fl='#fff' if on else '#000'
        else: tr=f'background:{alpha(col if col.startswith("#") else "#808080",.22)};' if col.startswith('#') else 'background:rgba(128,128,128,.25);'; fl=col
        meter=f'<span style="position:absolute;left:12px;right:12px;bottom:4px;height:{4 if p=="eink" else 2}px;border-radius:2px;box-sizing:border-box;{tr}overflow:hidden"><span style="display:block;width:{level*100:.0f}%;height:100%;background:{fl}"></span></span>'
    z=_ring(t,press)+('transform:scale(1.05);z-index:1;' if (press and p!='eink') else '')
    return f'<span style="position:relative;display:inline-flex;align-items:center;gap:6px;height:{h}px;padding:0 12px 3px;border-radius:{r}px;background:{bg};color:{col};border:{bd};box-sizing:border-box;font:500 13px/1 {t["font"]};white-space:nowrap;flex:none;{z}">{ic(t,icon,16,col)}{label}{meter}</span>'
def grip(t,size=16):
    c=t['ink3'] if t['plat']!='eink' else '#000'
    dots=''.join(f'<span style="width:3px;height:3px;border-radius:50%;background:{c}"></span>' for _ in range(6))
    return f'<span style="display:grid;grid-template-columns:3px 3px;gap:3px;width:9px;flex:none">{dots}</span>'
def wp_list(t,rows,w=358,swap=True,swap_on=True,press_row=None):
    """waypoint list of the directions panel. rows: (kind,title) kind start|via|end|empty. Each field: grip (hold to reorder), name (tap to search),
    show-on-map, delete. A connector joins the markers. Swap on the right."""
    p=t['plat']; n=len(rows); RH=48; rail=30; sw=44 if swap else 0; fw=w-rail-sw
    ink3=t['ink3'] if p!='eink' else '#000'; tint=t['tint'] if p!='eink' else '#000'; dang=t['danger'] if p!='eink' else '#000'
    out=''
    for i,(kind,title) in enumerate(rows):
        cy=RH/2
        conn=''
        if i>0: conn+=f'<span style="position:absolute;left:{rail/2-1}px;top:0;height:{cy-13}px;border-left:2px dotted {ink3}"></span>'
        if i<n-1: conn+=f'<span style="position:absolute;left:{rail/2-1}px;top:{cy+13}px;height:{RH-cy-13}px;border-left:2px dotted {ink3}"></span>'
        if kind=='start': mk=f'<span style="width:16px;height:16px;border-radius:50%;box-sizing:border-box;border:2.5px solid {tint};display:flex;align-items:center;justify-content:center"><span style="width:5px;height:5px;border-radius:50%;background:{tint}"></span></span>'
        elif kind=='via': mk=f'<span style="width:10px;height:10px;border-radius:50%;background:{t["ink2"] if p!="eink" else "#000"}"></span>'
        else: mk=ic(t,'mappin',24,dang,fill=True)
        marker=f'<span style="position:absolute;left:0;top:0;width:{rail}px;height:{RH}px;display:flex;align-items:center;justify-content:center">{mk}</span>'
        if p=='ios': fst=f"background:{t['fill']};border-radius:21px;"
        elif p=='and': fst=f"background:{t['c_high']};border-radius:21px;"
        else: fst="background:#fff;border:1.5px solid #000;border-radius:12px;"
        if kind=='empty':
            body=f'<span style="padding-left:14px">{ic(t,"magnifyingglass",18,t["ink2"])}</span><span style="flex:1;min-width:0;font:400 15px/1 {t["font"]};color:{t["ink2"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</span>'
        else:
            ib=lambda i_,c_=None:f'<span style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;flex:none">{ic(t,i_,19,c_ or t["ink2"] if p!="eink" else "#000")}</span>'
            body=f'<span style="padding-left:10px;display:flex">{grip(t)}</span><span style="flex:1;min-width:0;font:{400 if p!="eink" else 600} 15px/1 {t["font"]};color:{t["ink"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</span>{ib("eye")}{ib("trash")}'
        ring=_ring(t,press_row==i)
        field=f'<span style="position:absolute;left:{rail}px;top:3px;width:{fw}px;height:42px;box-sizing:border-box;display:flex;align-items:center;gap:8px;{fst}{ring}">{body}</span>'
        out+=f'<div style="position:relative;width:{w}px;height:{RH}px">{conn}{marker}{field}</div>'
    sb=''
    if swap:
        sb=f'<span style="position:absolute;right:0;top:{(n*RH-40)/2:.0f}px;width:40px;height:40px;display:flex;align-items:center;justify-content:center;opacity:{1 if swap_on else .38}">{ic(t,"arrowsdownup",22,t["ink"])}</span>'
    return f'<div style="position:relative;width:{w}px;height:{n*RH}px">{out}{sb}</div>'
def hint_bubble(t,title,body,w=300,ax=60,action='Got it'):
    """one-time coach mark: points at the control it explains, dismissed by tap or by doing the gesture"""
    p=t['plat']
    ib=f'<span style="width:34px;height:34px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:{t["tintbg"] if p!="eink" else "#fff"};{"border:1.5px solid #000;" if p=="eink" else ""}">{ic(t,"handtap",20,t["tint"] if p!="eink" else "#000",fill=(p!="eink"))}</span>'
    ac=f'<span style="font:{600 if p!="and" else 500} 14px/1 {t["font"]};color:{t["tint"] if p!="eink" else "#000"};{"text-decoration:underline;" if p=="eink" else ""}padding:8px 4px;align-self:flex-end">{action}</span>'
    inner=f'<div style="display:flex;gap:12px;padding:14px 14px 8px;align-items:flex-start">{ib}<div style="flex:1;min-width:0"><div style="font:{700 if p!="and" else 500} 15px/1.2 {t["font"]};color:{t["ink"]}">{title}</div><div style="font:400 13px/1.35 {t["font"]};color:{t["ink2"] if p!="eink" else "#000"};margin-top:4px">{body}</div></div></div><div style="display:flex;justify-content:flex-end;padding:0 10px 6px">{ac}</div>'
    return popover(t,inner,w,'top',ax)
def touch(t,r=24):
    """the finger, for press states in the design"""
    if t['plat']=='eink': return f'<span style="display:block;width:{2*r}px;height:{2*r}px;border-radius:50%;border:2px dashed #000;background:rgba(255,255,255,.35);box-sizing:border-box"></span>'
    return f'<span style="display:block;width:{2*r}px;height:{2*r}px;border-radius:50%;background:rgba(120,120,128,.35);border:1.5px solid rgba(255,255,255,.7);box-sizing:border-box"></span>'
def dir_panel(t,inner,w=390):
    return top_panel(t,inner,w)
def hint_bar(t,text,w=358,ax=156,close=True):
    """inline one-time tip: sits under the control it explains (a notch points at it), takes no room from the map and never covers content"""
    p=t['plat']
    if p=='eink': bg='background:#fff;border:1.5px dashed #000;'; col='#000'; nb='#fff'
    else: bg=f"background:{t['tintbg'] if p=='and' or t['mode']=='dark' else t['tintbg']};"; col=t['ontintbg'] if p=='and' else t['tint']; nb=None
    notch=f'<span style="position:absolute;top:-5px;left:{ax-5}px;width:10px;height:10px;transform:rotate(45deg);{"background:#fff;border-left:1.5px dashed #000;border-top:1.5px dashed #000;" if p=="eink" else "background:"+t["tintbg"]+";"}"></span>'
    inner=f'{ic(t,"handtap",18,col,fill=(p!="eink"))}<span style="flex:1;min-width:0;font:{600 if p!="and" else 500} 13px/1.2 {t["font"]};color:{t["ink"] if p!="eink" else "#000"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{text}</span>{ic(t,"x",16,t["ink2"] if p!="eink" else "#000") if close else ""}'
    return f'<div style="position:relative;width:{w}px;height:34px;box-sizing:border-box;border-radius:{12 if p!="eink" else 10}px;{bg}display:flex;align-items:center;gap:8px;padding:0 10px 0 12px">{notch}{inner}</div>'

# ---------- sheet parts (v7.2) ----------
def tile_toggle(t,icon,label,on=False,w=110,hold=False,h=40):
    """compact on/off tile of the map options: icon and one line. On = filled + bold label, never hue alone. hold: has a long press (tiny tune glyph)."""
    p=t['plat']; r=12 if p!='eink' else 10
    if p=='eink': bg='#000' if on else '#fff'; col='#fff' if on else '#000'; bd='1.5px solid #000'
    elif p=='ios': bg=t['tintbg'] if on else t['fill']; col=t['tint'] if on else t['ink']; bd='0'
    else: bg=t['tint'] if on else t['c_high']; col=t['ontint'] if on else t['ink']; bd='0'; r=14 if on else 20
    g=ic(t,'slidershorizontal',11,col,style='opacity:.6') if hold else ''
    return f'<span style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:{r}px;background:{bg};border:{bd};color:{col};display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 6px;flex:none;font:{700 if on else 500} 12px/1 {t["font"]};white-space:nowrap">{ic(t,icon,16,col,fill=on)}<span style="overflow:hidden;text-overflow:ellipsis">{label}</span>{g}</span>'
def icon_tabs(t,items,sel=0,w=358):
    """tab bar with icon over label (map options: layers, labels, features, 3D, display)"""
    p=t['plat']; n=len(items); cw=w/n; out=''
    for i,(icn,lab) in enumerate(items):
        on=i==sel
        if p=='eink':
            st=f"background:{'#000' if on else '#fff'};border:1.5px solid #000;border-radius:10px;"; col='#fff' if on else '#000'; ib=''
        elif p=='ios':
            st=f"background:{t['tintbg'] if on else 'transparent'};border-radius:12px;"; col=t['tint'] if on else t['ink2']
        else:
            st=''; col=t['ontintbg'] if on else t['ink2']
        ind=f'<span style="display:flex;align-items:center;justify-content:center;width:52px;height:28px;border-radius:14px;{("background:"+t["tintbg"]+";") if (p=="and" and on) else ""}">{ic(t,icn,22,col,fill=on)}</span>' if p=='and' else ic(t,icn,22,col,fill=on)
        out+=f'<div style="width:{cw-(4 if p!="and" else 0):.1f}px;height:54px;box-sizing:border-box;{st}display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{2 if p=="and" else 3}px;margin:0 {2 if p!="and" else 0}px;color:{col};font:{600 if on else 500} 11px/1 {t["font"]}">{ind}<span>{lab}</span></div>'
    return f'<div style="display:flex;width:{w}px">{out}</div>'
def panel_header(t,icon,title,subtitle=None,trail='',w=358):
    """header of a sheet: icon, title, optional subtitle, trailing control"""
    p=t['plat']; sub=f'<div style="font:400 13px/1.2 {t["font"]};color:{t["ink2"] if p!="eink" else "#000"};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px">{subtitle}</div>' if subtitle else ''
    return f'<div style="display:flex;align-items:center;gap:12px;width:{w}px;min-height:52px">{ic(t,icon,26,t["tint"] if p!="eink" else "#000")}<div style="flex:1;min-width:0"><div style="font:{700 if p!="and" else 500} 18px/1.2 {t["font"]};color:{t["ink"]}">{title}</div>{sub}</div>{trail}</div>'
def seg_row(t,title,items,sel=0,w=358):
    return f'<div style="display:flex;flex-direction:column;gap:8px;width:{w}px"><div style="font:500 15px/1.2 {t["font"]};color:{t["ink"]}">{title}</div>{seg(t,[{"label":x} for x in items],sel,w)}</div>'

# ---------- value chip (settings): the current value sits on the right as a chip ----------
def vchip(t,text,menu=False):
    p=t['plat']; e=p=='eink'
    ink=t['ink'] if not e else '#000'; i2=t['ink2'] if not e else '#000'
    if p=='ios': st=f"background:{t['fill2']};border-radius:8px;height:30px;font:500 15px/1 {t['font']};"
    elif p=='and': st=f"background:{t['c_hh']};border-radius:8px;height:32px;font:500 14px/1 {t['font']};"
    else: st=f"border:1.5px solid #000;border-radius:8px;height:32px;font:700 14px/1 {t['font']};"
    car=ic(t,'caretdown',14,i2) if menu else ''
    return f'<span style="display:inline-flex;align-items:center;gap:4px;flex:none;box-sizing:border-box;padding:0 {10 if not menu else 8}px 0 10px;{st}color:{ink};white-space:nowrap">{text}{car}</span>'
def vrow(t,title,desc=None,value='',menu=True,icon=None):
    return lrow(t,title,desc,vchip(t,value,menu),icon=icon)
def _tf(t):
    p=t['plat']; return f'font:{400 if p!="eink" else 600} {17 if p=="ios" else 16 if p=="and" else 15}px/1.2 {t["font"]}'
def srow(t,title,desc,value,v,w,icon=None,info=False,action=None):
    """slider row: title and line, the value as a chip on the right, the slider under them.
    Everything extra lives on the title line, never in a column of its own, so the slider keeps the full card width:
    icon = leading tile, info = a small glyph right after the title, action = ghost icon button after the chip (gear, sliders)."""
    p=t['plat']; e=p=='eink'; vp=11 if p=='ios' else 12
    s=f'<div style="font:400 {13 if p!="and" else 14}px/1.2 {t["font"]};color:{t["ink2"]};margin-top:2px">{desc}</div>' if desc else ''
    ink2='#000' if e else t['ink2']
    inf=f'<span style="display:inline-block;vertical-align:-3px;margin-left:6px;line-height:0">{ic(t,"info",17,ink2 if e else t["ink3"])}</span>' if info else ''
    lead=''
    if icon:
        if p=='ios': lead=f'<span style="width:32px;height:32px;border-radius:9px;background:{t["tint"]};display:flex;align-items:center;justify-content:center;flex:none;margin-top:1px">{ic(t,icon,18,t["ontint"],fill=True)}</span>'
        elif p=='and': lead=f'<span style="width:40px;height:40px;border-radius:14px;background:{t["tintbg"]};display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,22,t["ontintbg"])}</span>'
        else: lead=f'<span style="width:34px;height:34px;border:1.5px solid #000;border-radius:9px;display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,20,"#000")}</span>'
    act=f'<span style="width:30px;height:{30 if p=="ios" else 32}px;display:flex;align-items:center;justify-content:center;flex:none;margin-left:-4px">{ic(t,action,21,ink2)}</span>' if action else ''
    head,_,last=title.rpartition(' '); head=head+' ' if head else ''
    top=f'<div style="display:flex;align-items:{"center" if icon else "flex-start"};gap:12px">{lead}<div style="flex:1;min-width:0;padding-top:{0 if icon else 4 if p=="ios" else 5}px"><div style="{_tf(t)}">{head}<span style="white-space:nowrap">{last}{inf}</span></div>{s}</div>{vchip(t,value)}{act}</div>'
    return f'<div style="box-sizing:border-box;padding:{vp}px 16px {vp+2}px;color:{t["ink"]}">{top}<div style="margin:12px 14px 0">{slider(t,v,w-32-28)}</div></div>'
def segrow(t,title,desc,items,sel,w):
    p=t['plat']; vp=11 if p=='ios' else 12
    s=f'<div style="font:400 {13 if p!="and" else 14}px/1.2 {t["font"]};color:{t["ink2"]};margin-top:2px">{desc}</div>' if desc else ''
    return f'<div style="box-sizing:border-box;padding:{vp}px 16px {vp+2}px;color:{t["ink"]}"><div style="{_tf(t)}">{title}</div>{s}<div style="margin-top:10px">{seg(t,[{"label":x} for x in items],sel,w-32)}</div></div>'

# =====================================================================================
# v8 · iOS Liquid Glass  +  Android Material 3 Expressive  (overrides of the v7 parts)
# =====================================================================================
def _hx(c):
    c=c.lstrip('#'); return int(c[0:2],16),int(c[2:4],16),int(c[4:6],16)
def lighten(c,a):
    r,g,b=_hx(c); f=lambda v:int(v+(255-v)*a); return '#%02x%02x%02x'%(f(r),f(g),f(b))
def darken(c,a):
    r,g,b=_hx(c); f=lambda v:int(v*(1-a)); return '#%02x%02x%02x'%(f(r),f(g),f(b))
def lg(t,lvl='reg',floating=True):
    """Liquid Glass: refractive blur, a specular rim lit from the top left, an inner glow, a faint dispersion fringe, a soft drop shadow"""
    L=t['mode']=='light'
    if L:
        base={'thin':.16,'reg':.34,'thick':.66,'solid':.82}[lvl]
        bg=f"linear-gradient(135deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,.05) 40%,rgba(255,255,255,0) 62%,rgba(255,255,255,.16) 100%),rgba(250,250,252,{base})"
        rim="inset 1px 1px .5px -.5px rgba(255,255,255,.9),inset -1px -1px .5px -.5px rgba(255,255,255,.5),inset 0 0 12px rgba(255,255,255,.14)"
        edge="0 0 0 .5px rgba(60,70,110,.12)"
        sh=",0 6px 20px rgba(24,40,96,.12),0 1px 3px rgba(24,40,96,.08)"
    else:
        base={'thin':.20,'reg':.34,'thick':.62,'solid':.80}[lvl]
        bg=f"linear-gradient(135deg,rgba(255,255,255,.26) 0%,rgba(255,255,255,.05) 36%,rgba(255,255,255,.0) 60%,rgba(255,255,255,.12) 100%),rgba(28,28,30,{base})"
        rim="inset 1.5px 1.5px .5px -1px rgba(255,255,255,.62),inset -1.5px -1.5px .5px -1px rgba(255,255,255,.22),inset 0 0 14px rgba(255,255,255,.06)"
        edge="0 0 0 .5px rgba(255,255,255,.16),0 0 0 1px rgba(0,0,0,.35)"
        sh=",0 16px 36px rgba(0,0,0,.50),0 2px 6px rgba(0,0,0,.30)"
    return f"background:{bg};-webkit-backdrop-filter:{t['blur']};backdrop-filter:{t['blur']};box-shadow:{rim},{edge}{sh if floating else ''};"
def tglass(t,color=None,floating=True,soft=False):
    """tinted Liquid Glass (prominent buttons, selected thumbs)"""
    c=color or t['tint']; L=t['mode']=='light'
    if soft:
        a=.30 if L else .38
        bg=f"linear-gradient(160deg,rgba(255,255,255,.55),rgba(255,255,255,0) 55%),{alpha(c,a)}"
        sh=f"inset 1.5px 1.5px .5px -1px rgba(255,255,255,.9),inset -1px -1px .5px -1px rgba(255,255,255,.4),inset 0 0 14px {alpha(c,.18)}"
        return f"background:{bg};-webkit-backdrop-filter:{t['blur']};backdrop-filter:{t['blur']};box-shadow:{sh}{(',0 8px 20px '+alpha(c,.28)) if floating else ''};"
    top=lighten(c,.30); bot=darken(c,.10)
    bg=f"linear-gradient(180deg,rgba(255,255,255,.22) 0%,rgba(255,255,255,0) 55%),{c}"
    sh=f"inset 1px 1px .5px -.5px rgba(255,255,255,.7),inset -1px -1px .5px -.5px rgba(255,255,255,.25)"
    return f"background:{bg};box-shadow:{sh}{(',0 4px 12px '+alpha(c,.28)) if floating else ''};"
_mat7=mat
def mat(t,lvl='reg',floating=False):
    if t['plat']=='ios': return lg(t,lvl,floating)
    return _mat7(t,lvl,floating)
_btn7=btn
def btn(t,kind='primary',label='Label',icon=None,h=40,w=None,fs=None,sel=False):
    p=t['plat']
    if p=='eink': return _btn7(t,kind,label,icon,h,w,fs,sel)
    ww=f'width:{w}px;' if w else ''
    if p=='ios':
        fs=fs or 16; r=h/2
        if kind=='primary': st=tglass(t); col=t['ontint']
        elif kind=='tonal': st=tglass(t,soft=True,floating=False); col=t['tint']
        elif kind=='outline': st=lg(t,'thin',False); col=t['ink']
        elif kind=='danger': st=tglass(t,t['danger'],soft=True,floating=False); col=t['danger']
        else: st=''; col=t['tint']
        g=f'<span style="display:flex">{ic(t,icon,18,col,fill=(kind=="primary"))}</span>' if icon else ''
        pad=22 if kind!='text' else 12
        return f'<button style="display:inline-flex;align-items:center;justify-content:center;gap:8px;height:{h}px;{ww}padding:0 {pad if not w else 0}px;border-radius:{r}px;{st}color:{col};font:600 {fs}px/1 {t["font"]};white-space:nowrap;flex:none">{g}{label}</button>'
    # Material 3 Expressive: taller, bolder, selected / pressed morphs from a pill to a rounded square
    fs=fs or 15; r=h/2 if not sel else 16
    bg={'primary':t['tint'],'tonal':t['tintbg'],'outline':'transparent','text':'transparent','danger':t['danger']}[kind]
    col={'primary':t['ontint'],'tonal':t['ontintbg'],'outline':t['tint'],'text':t['tint'],'danger':t['surface']}[kind]
    bd=f"2px solid {t['tint']}" if kind=='outline' else '0'
    g=f'<span style="display:flex">{ic(t,icon,20,col,fill=(kind=="primary"))}</span>' if icon else ''
    pad=24 if kind!='text' else 16
    if icon: pad=20
    return f'<button style="display:inline-flex;align-items:center;justify-content:center;gap:8px;height:{h}px;{ww}padding:0 {pad if not w else 0}px;border-radius:{r}px;background:{bg};color:{col};border:{bd};box-sizing:border-box;font:700 {fs}px/1 {t["font"]};letter-spacing:.1px;white-space:nowrap;flex:none">{g}{label}</button>'
_iconbtn7=iconbtn
def iconbtn(t,icon,kind='glass',size=44,active=False,isz=22,op=1):
    p=t['plat']
    if p=='eink': return _iconbtn7(t,icon,kind,size,active,isz,op)
    col=t['ink']
    if p=='ios':
        if kind=='glass': st=lg(t,'thin')+f"border-radius:{size/2}px;"
        elif kind=='tonal': st=lg(t,'thin',False)+f"border-radius:{size/2}px;"
        else: st="background:transparent;border-radius:999px;"
        if active: st=tglass(t)+f"border-radius:{size/2}px;"; col=t['ontint']
    else:
        if kind in('glass','map'): st=f"background:{t['c_high']};box-shadow:{t['shadow']};border-radius:{size*.36:.0f}px;"
        elif kind=='mapround': st=f"background:{t['c_high']};box-shadow:{t['shadow']};border-radius:{size/2}px;"
        elif kind=='tonal': st=f"background:{t['tintbg']};border-radius:{size/2}px;"; col=t['ontintbg']
        elif kind=='outline': st=f"border:2px solid {t['tint']};border-radius:{size/2}px;"
        else: st="background:transparent;border-radius:999px;"
        if active: st=f"background:{t['tint']};border-radius:{size/2 if kind=='mapround' else size*.34:.0f}px;"; col=t['ontint']
    return f'<button style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none;{st}opacity:{op}">{ic(t,icon,isz,col,fill=active and not icon.startswith('dotsthree'))}</button>'
_seg7=seg
def seg(t,items,sel=0,w=300,h=None,icons=False):
    p=t['plat']; n=len(items)
    if p=='eink': return _seg7(t,items,sel,w,h,icons)
    if p=='ios':
        h=h or 36; cells=''
        for i,it in enumerate(items):
            on=i==sel
            th=(("background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.05);" if t['mode']=='light' else "background:rgba(255,255,255,.22);box-shadow:0 2px 6px rgba(0,0,0,.35);") if on else '')
            cells+=f'<div style="flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:{h/2-3:.0f}px;{th}font:{700 if on else 500} 13px/1 {t["font"]};color:{t["ink"]};white-space:nowrap">{it["label"]}</div>'
        return f'<div style="display:flex;width:{w}px;height:{h}px;padding:3px;box-sizing:border-box;border-radius:{h/2:.0f}px;background:{t["fill"]};gap:0">{cells}</div>'
    h=h or 44; cells=''; ro=h/2
    for i,it in enumerate(items):
        on=i==sel
        rad=f'{ro:.0f}px' if on else (f'{ro:.0f}px 6px 6px {ro:.0f}px' if i==0 else (f'6px {ro:.0f}px {ro:.0f}px 6px' if i==n-1 else '6px'))
        chk=ic(t,'check',18,t['ontint']) if on else (ic(t,it['icon'],18,t['ontintbg']) if icons and it.get('icon') else '')
        cells+=f'<div style="flex:{1.18 if on else 1};min-width:0;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:{rad};background:{t["tint"] if on else t["tintbg"]};font:{700 if on else 600} 13px/1 {t["font"]};color:{t["ontint"] if on else t["ontintbg"]};white-space:nowrap">{chk}{it["label"]}</div>'
    return f'<div style="display:flex;gap:2px;width:{w}px;height:{h}px;box-sizing:border-box">{cells}</div>'
_chip7=chip
def chip(t,label,icon=None,kind='stat',on=False,h=28):
    p=t['plat']
    if p=='eink': return _chip7(t,label,icon,kind,on,h)
    if p=='ios':
        st=f"background:{t['tintbg'] if on else t['fill']};"; col=t['tint'] if on else t['ink']
        g=ic(t,icon,16,col if on else t['ink2']) if icon else ''
        return f'<span style="display:inline-flex;align-items:center;gap:6px;height:{h}px;padding:0 {11 if icon else 13}px;border-radius:{h/2}px;{st}color:{col};box-sizing:border-box;font:{600 if on else 500} 13px/1 {t["font"]};white-space:nowrap;flex:none">{g}{label}</span>'
    if kind=='stat': bg=t['c_high']; col=t['ink']; bd='0'
    else: bg=t['tint'] if on else t['c_high']; col=t['ontint'] if on else t['ink']; bd='0'
    g=ic(t,icon,18,col) if icon else ''
    chk=ic(t,'check',18,col) if (on and kind=='filter') else ''
    x=ic(t,'x',16,col) if kind=='input' else ''
    r=h/2 if on else 12
    return f'<span style="display:inline-flex;align-items:center;gap:6px;height:{max(h,32)}px;padding:0 {12 if icon or chk else 14}px;border-radius:{r}px;background:{bg};color:{col};border:{bd};box-sizing:border-box;font:600 13px/1 {t["font"]};white-space:nowrap;flex:none">{chk}{g}{label}{x}</span>'
_card7=card
def card(t,inner,w=None,pad=12,lvl='reg',floating=True,h=None):
    p=t['plat']
    if p=='eink': return _card7(t,inner,w,pad,lvl,floating,h)
    wd=f'width:{w}px;' if w else ''; hh=f'height:{h}px;' if h else ''
    st=(mat(t,lvl,floating) if floating else f"background:{'#fff' if t['mode']=='light' else '#1C1C1E'};") if p=='ios' else f"background:{t['c_low']};box-shadow:{t['shadow'] if floating else 'none'};"
    return f'<div style="{wd}{hh}box-sizing:border-box;padding:{pad}px;border-radius:{t["r_card"]}px;{st}color:{t["ink"]};font-family:{t["font"]}">{inner}</div>'
_sheet7=sheet
def sheet(t,inner,w=390,h=None,floating=None,pad=12,pb=12):
    p=t['plat']
    if p=='eink': return _sheet7(t,inner,w,h,floating,pad,pb)
    hh=f'height:{h}px;' if h else ''
    if p=='ios': st=f"border-radius:{t['r_sheet']}px {t['r_sheet']}px 0 0;"+lg(t,'thick',True)
    else: st=f"border-radius:{t['r_sheet']}px {t['r_sheet']}px 0 0;background:{t['c_low']};box-shadow:{t['shadow']};"
    return f'<div style="width:{w}px;{hh}box-sizing:border-box;padding:10px {pad}px {pb}px;{st}color:{t["ink"]};font-family:{t["font"]}">{handle(t,40 if p=="ios" else 32)}{inner}</div>'
_switch7=switch
def switch(t,on=True):
    p=t['plat']
    if p=='ios':
        trk='#34C759' if on else ('rgba(120,120,128,.32)' if t['mode']=='light' else 'rgba(120,120,128,.40)')
        return f'<span style="position:relative;width:51px;height:31px;border-radius:16px;background:{trk};display:inline-block;flex:none"><span style="position:absolute;top:2px;left:{22 if on else 2}px;width:27px;height:27px;border-radius:14px;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.25),0 0 0 .5px rgba(0,0,0,.04)"></span></span>'
    if p=='and':
        sz=28 if on else 16; left=(52-4-sz) if on else 8
        ch=f'<span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">{ic(t,"check",16,t["tint"])}</span>' if on else ''
        return f'<span style="position:relative;width:56px;height:36px;border-radius:18px;box-sizing:border-box;background:{t["tint"] if on else t["c_hh"]};border:{"0" if on else "2px solid "+t["ink3"]};display:inline-block;flex:none"><span style="position:absolute;top:{(36-sz)/2-(0 if on else 2):.0f}px;left:{left-(0 if on else 2)}px;width:{sz}px;height:{sz}px;border-radius:50%;background:{t["ontint"] if on else t["ink3"]}">{ch}</span></span>'
    return _switch7(t,on)
_group7=group
def group(t,rows,w):
    p=t['plat']
    if p=='eink': return _group7(t,rows,w)
    if p=='ios':
        body=''.join((divider(t,16) if i else '')+x for i,x in enumerate(rows))
        bgc='#FFFFFF' if t['mode']=='light' else '#1C1C1E'
        return f'<div style="width:{w}px;overflow:hidden;box-sizing:border-box;border-radius:24px;background:{bgc}">{body}</div>'
    n=len(rows); out=''
    for i,x in enumerate(rows):
        a='28px' if i==0 else '6px'; b='28px' if i==n-1 else '6px'
        out+=f'<div style="background:{t["c_low"]};border-radius:{a} {a} {b} {b};overflow:hidden">{x}</div>'
    return f'<div style="width:{w}px;display:flex;flex-direction:column;gap:2px;box-sizing:border-box">{out}</div>'
_lrow7=lrow
def lrow(t,title,sub=None,trail=None,icon=None,w=None,h=None):
    p=t['plat']
    if p=='eink': return _lrow7(t,title,sub,trail,icon,w,h)
    h=h or (48 if p=='ios' else 60)
    lead=''
    if icon:
        if p=='ios':
            c=t['tint']; lead=f'<span style="width:32px;height:32px;border-radius:9px;background:{t["tint"]};display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,18,t["ontint"],fill=True)}</span>'
        else: lead=f'<span style="width:40px;height:40px;border-radius:14px;background:{t["tintbg"]};display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,22,t["ontintbg"])}</span>'
    s=f'<div style="font:400 13px/1.25 {t["font"]};color:{t["ink2"]};margin-top:2px">{sub}</div>' if sub else ''
    tf=f'font:{500 if p=="ios" else 600} {17 if p=="ios" else 16}px/1.2 {t["font"]}'
    ww=f'width:{w}px;' if w else ''
    return f'<div style="{ww}min-height:{h if not sub else max(h,58)}px;box-sizing:border-box;display:flex;align-items:center;gap:14px;padding:11px 16px;color:{t["ink"]}">{lead}<div style="flex:1;min-width:0"><div style="{tf}">{title}</div>{s}</div>{trail or ""}</div>'
_searchbar7=searchbar
def searchbar(t,placeholder='Search places',w=300,trail=None):
    p=t['plat']
    if p=='eink': return _searchbar7(t,placeholder,w,trail)
    tr=(f'<span style="margin-left:auto;display:flex">{ic(t,trail,22,t["ink2"])}</span>') if trail else ''
    if p=='ios': return f'<div style="width:{w}px;height:48px;box-sizing:border-box;border-radius:24px;display:flex;align-items:center;gap:8px;padding:0 16px;{lg(t,"reg",True)}font:400 17px/1 {t["font"]};color:{t["ink2"]}">{ic(t,"magnifyingglass",20,t["ink2"])}{placeholder}{tr}</div>'
    return f'<div style="width:{w}px;height:56px;box-sizing:border-box;border-radius:28px;display:flex;align-items:center;gap:12px;padding:0 18px;background:{t["c_high"]};box-shadow:{t["shadow"]};font:500 16px/1 {t["font"]};color:{t["ink2"]}">{ic(t,"magnifyingglass",24,t["ink2"])}{placeholder}{tr}</div>'
_slider7=slider
def slider(t,v=0.4,w=260,label=None,ticks=False,vlabel=None):
    p=t['plat']
    if p=='eink': return _slider7(t,v,w,label,ticks,vlabel)
    x=v*w
    top=''
    if label: top=f'<div style="display:flex;justify-content:space-between;width:{w}px;margin-bottom:10px;font:500 13px/1 {t["font"]};color:{t["ink2"]}"><span>{label}</span><span style="font:600 13px/1 {t["data"]};color:{t["ink"]}">{vlabel or ""}</span></div>'
    if p=='ios':
        # the system slider: thin track, tinted minimum side, white round thumb
        trk=f'<div style="position:absolute;left:0;right:0;top:13px;height:4px;border-radius:2px;background:{t["fill2"]}"></div><div style="position:absolute;left:0;width:{x}px;top:13px;height:4px;border-radius:2px;background:{t["tint"]}"></div>'
        th=f"position:absolute;left:{x-14}px;top:1px;width:28px;height:28px;border-radius:14px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.28),0 0 0 .5px rgba(0,0,0,.05);"
        tk=''
        if ticks: tk=''.join(f'<div style="position:absolute;left:{i*w/4-0.5}px;top:34px;width:1px;height:5px;background:{t["ink3"]}"></div>' for i in range(5))
        return f'<div style="width:{w}px">{top}<div style="position:relative;width:{w}px;height:30px">{trk}<div style="{th}"></div>{tk}</div></div>'
    # M3 Expressive slider, extra small (the default): 16 px track, a gap, a 4 px bar handle, a stop dot
    body=f'<div style="position:absolute;left:0;width:{max(0,x-6)}px;top:14px;height:16px;border-radius:8px 2px 2px 8px;background:{t["tint"]}"></div><div style="position:absolute;left:{x+6}px;right:0;top:14px;height:16px;border-radius:2px 8px 8px 2px;background:{t["tintbg"]}"></div><div style="position:absolute;left:{x-2}px;top:0;width:4px;height:44px;border-radius:2px;background:{t["tint"]}"></div><div style="position:absolute;right:6px;top:20px;width:4px;height:4px;border-radius:2px;background:{t["tint"]}"></div>'
    tk=''
    if ticks: tk=''.join(f'<div style="position:absolute;left:{i*w/4-0.5}px;top:48px;width:1px;height:5px;background:{t["ink3"]}"></div>' for i in range(5))
    return f'<div style="width:{w}px">{top}<div style="position:relative;width:{w}px;height:44px">{body}{tk}</div></div>'
_progress7=progress
def progress(t,v=0.6,w=260):
    p=t['plat']
    if p=='eink': return _progress7(t,v,w)
    if p=='ios': return f'<div style="width:{w}px;height:4px;border-radius:2px;background:{t["fill2"]};overflow:hidden"><div style="width:{v*100}%;height:100%;border-radius:2px;background:{t["tint"]}"></div></div>'
    n=int(w*v); amp=4; per=22
    pts=' '.join(f'{x},{8+amp*math.sin(x/per*2*math.pi):.1f}' for x in range(0,max(n-6,1),2))
    return f'<div style="position:relative;width:{w}px;height:16px"><svg width="{w}" height="16" viewBox="0 0 {w} 16" style="position:absolute;left:0;top:0"><line x1="{n+6}" y1="8" x2="{w}" y2="8" stroke="{t["tintbg"]}" stroke-width="4" stroke-linecap="round"/><polyline points="{pts}" fill="none" stroke="{t["tint"]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
_fab7=fab
def fab(t,icon,primary=False,size=44,isz=22):
    p=t['plat']
    if p=='eink': return _fab7(t,icon,primary,size,isz)
    if p=='ios':
        st=(tglass(t) if primary else lg(t,'reg',True))+f"border-radius:{size/2}px;"; col=t['ontint'] if primary else t['ink']
    else:
        st=(f"background:{t['tint']};" if primary else f"background:{t['tintbg']};")+f"border-radius:{size*.34:.0f}px;box-shadow:{t['shadow']};"; col=t['ontint'] if primary else t['ontintbg']
    return f'<span style="width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;flex:none;{st}">{ic(t,icon,isz,col,fill=primary)}</span>'
_vbar7=vbar
def vbar(t,icons,w=None,op=None):
    p=t['plat']
    if p=='eink': return _vbar7(t,icons,w,op)
    op=op or {}
    if p=='ios': st=f"width:48px;border-radius:24px;padding:4px 0;{lg(t,'thin',True)}"; hh=44; sz=22; col=t['ink']
    else: st=f"width:56px;border-radius:28px;padding:6px 0;background:{t['c_high']};box-shadow:{t['shadow']};"; hh=48; sz=24; col=t['ink2']
    b=''.join(f'<div style="height:{hh}px;display:flex;align-items:center;justify-content:center;opacity:{op.get(i,1)}">{ic(t,i,sz,col)}</div>' for i in icons)
    return f'<div style="{st}box-sizing:border-box">{b}</div>'
_soft7=soft
def soft(t,r=14):
    p=t['plat']
    if p=='ios': return f"background:{t['fill']};border-radius:{r+4}px;"
    if p=='and': return f"background:{t['c_high']};border-radius:{r+8}px;"
    return _soft7(t,r)
_stat7=stat_tile
def stat_tile(t,icon,value,sub=None,subicon=None,w=110):
    p=t['plat']
    if p=='eink': return _stat7(t,icon,value,sub,subicon,w)
    out=_stat7(t,icon,value,sub,subicon,w)
    st=(f"background:{t['fill']};border-radius:16px;") if p=='ios' else f"background:{t['c_high']};border-radius:18px;"
    import re as _re
    return _re.sub(r'(background:[^;]+;border-radius:1\dpx;|background:[^;]+;border-radius:12px;)',st.replace('\\','\\\\'),out,1)
_ap7=action_pills
def action_pills(t,items,w=358,primary=2):
    p=t['plat']
    if p=='eink': return _ap7(t,items,w,primary)
    n=len(items); g=8; pw=(w-g*(n-1))/n; out=''
    for k,i in enumerate(items):
        pr=k==primary
        if p=='ios': st=(tglass(t) if pr else lg(t,'thin',True))+"border-radius:24px;"; col=t['ontint'] if pr else t['ink']
        else: st=f"background:{t['tint'] if pr else t['c_high']};border-radius:{'16px' if pr else '24px'};"; col=t['ontint'] if pr else t['ink2']
        out+=f'<div style="width:{pw:.1f}px;height:48px;display:flex;align-items:center;justify-content:center;{st}">{ic(t,i,22,col,fill=pr)}</div>'
    return f'<div style="display:flex;gap:{g}px;width:{w}px">{out}</div>'
_mb7=mode_btn
def mode_btn(t,icon,on=False,size=40):
    p=t['plat']
    if p=='eink': return _mb7(t,icon,on,size)
    if p=='ios': st=(tglass(t) if on else lg(t,'thin',False))+f"border-radius:{size/2}px;"; col=t['ontint'] if on else t['ink']
    else: st=f"background:{t['tint'] if on else t['c_high']};border-radius:{(size*.34) if on else size/2:.0f}px;"; col=t['ontint'] if on else t['ink2']
    return f'<span style="width:{size+8}px;height:{size}px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex:none;{st}">{ic(t,icon,22,col,fill=on)}</span>'

_toast7=toast
def toast(t,text,action=None,w=300):
    if t['plat']=='and':
        ac=f'<span style="padding:0 12px;font:700 14px/1 {t["font"]};color:{t["tint"] if False else t["ontint"]}">{action}</span>' if action else ''
        return f'<div style="width:{w}px;height:56px;box-sizing:border-box;border-radius:18px;display:flex;align-items:center;gap:8px;padding:0 8px 0 20px;background:{t["inv"]};box-shadow:{t["shadow"]};font:500 14px/1 {t["font"]};color:{t["oninv"]}"><span style="flex:1">{text}</span>{ac}</div>'
    return _toast7(t,text,action,w)
