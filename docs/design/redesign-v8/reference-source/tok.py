# Design tokens: platform x mode
SLOPE_L=dict(stroke=['#2A9788','#B87E00','#D4511E','#9E1B3A','#6B7C8C'],fill=['#c2ddd6','#e7d7b2','#efcbba','#e1bdc1','#dde3e8'])
SLOPE_D=dict(stroke=['#59C7B8','#F2C14E','#F2763A','#F0506E','#8D9CAA'],fill=['rgba(89,199,184,0.30)','rgba(242,193,78,0.28)','rgba(242,118,58,0.32)','rgba(240,80,110,0.36)','rgba(141,156,170,0.28)'])
UI={'ios':"Inter,-apple-system,'SF Pro Text',system-ui,sans-serif",'and':"'Roboto Flex',Roboto,'Google Sans',system-ui,sans-serif",'eink':"'Fira Sans',system-ui,sans-serif"}
DATA="'Fira Alpi','Fira Sans',system-ui,sans-serif"
DATAC="'Fira Sans Condensed','Fira Sans',system-ui,sans-serif"
def T(plat,mode):
    d=dict(plat=plat,mode=mode,font=UI[plat],data=DATA,datac=DATAC)
    if plat=='eink':
        d.update(ink='#000',ink2='#1E1E1E',ink3='#3C3C3C',hair='#000',tint='#000',ontint='#fff',tintbg='#fff',fill='#fff',fill2='#E6E6E6',surface='#fff',solid='#fff',
          on='#fff',inv='#000',oninv='#fff',danger='#000',slope=dict(stroke=['#000']*5,fill=['#fff','url(#h1)','url(#h2)','#000','url(#h3)']),
          r_btn=10,r_ctrl=10,r_card=12,r_sheet=16,r_chip=8,shadow='none',tag='#000',ontag='#fff',route='#000',amber='#000',bd='1.5px solid #000',scrim='#fff')
    elif plat=='ios':
        if mode=='light': d.update(ink='#14181B',ink2='rgba(20,24,27,0.66)',ink3='rgba(20,24,27,0.42)',hair='rgba(20,24,27,0.14)',tint='#2457F5',ontint='#fff',tintbg='rgba(36,87,245,0.14)',
            fill='rgba(118,118,128,0.12)',fill2='rgba(118,118,128,0.22)',surface='#F2F2F7',solid='#F2F2F7',thumb='#FFFFFF',inv='#14181B',oninv='#fff',danger='#D70015',slope=SLOPE_L,tag='#14181B',ontag='#fff',route='#2457F5',amber='#B87E00',
            m_thin='rgba(250,248,243,0.55)',m_reg='rgba(250,248,243,0.74)',m_thick='rgba(250,248,243,0.88)',edge='inset 0 0.5px 0 rgba(255,255,255,0.7),0 0 0 0.5px rgba(20,24,27,0.10)',shadow='0 8px 28px rgba(20,24,27,0.14)')
        else: d.update(ink='#F2F0EA',ink2='rgba(242,240,234,0.66)',ink3='rgba(242,240,234,0.40)',hair='rgba(242,240,234,0.16)',tint='#86A9FF',ontint='#07112E',tintbg='rgba(134,169,255,0.24)',
            fill='rgba(118,118,128,0.30)',fill2='rgba(118,118,128,0.42)',surface='#08090D',solid='#141826',thumb='#6B6F74',inv='#F2F0EA',oninv='#0D1013',danger='#FF6B6B',slope=SLOPE_D,tag='#F2F0EA',ontag='#0D1013',route='#8DB0FF',amber='#F2C14E',
            m_thin='rgba(30,34,38,0.50)',m_reg='rgba(26,30,34,0.68)',m_thick='rgba(24,27,31,0.84)',edge='inset 0 0.5px 0 rgba(255,255,255,0.18),0 0 0 0.5px rgba(255,255,255,0.10)',shadow='0 8px 28px rgba(0,0,0,0.45)')
        d.update(r_btn=999,r_ctrl=16,r_card=26,r_sheet=38,r_chip=999,blur='blur(22px) saturate(210%) brightness('+('1.14' if mode=='light' else '1.04')+')',scrim='')
    else:
        if mode=='light': d.update(ink='#14181B',ink2='#434A4F',ink3='#737A80',hair='#C3C8CC',tint='#2145F0',ontint='#fff',tintbg='#D5DDFF',ontintbg='#00104A',tert='#FFD6B0',ontert='#3B1C00',sec='#B9F0DC',onsec='#00382A',
            fill='#E1E6F7',fill2='#D3DAF0',surface='#F7F8FF',solid='#F7F8FF',c_low='#EEF1FC',c='#E8ECFA',c_high='#E0E5F6',c_hh='#D7DDF1',inv='#2F3336',oninv='#F1F0EB',danger='#BA1A1A',slope=SLOPE_L,tag='#14181B',ontag='#fff',route='#1D4ED8',amber='#B87E00',shadow='0 1px 3px rgba(20,24,27,0.18),0 4px 8px 3px rgba(20,24,27,0.08)')
        else: d.update(ink='#E3E1DC',ink2='#C3C8CC',ink3='#8D9399',hair='#43484C',tint='#9DB6FF',ontint='#07185E',tintbg='#2B3F9E',ontintbg='#DCE3FF',tert='#6A3B0F',ontert='#FFDCC0',sec='#0F5A45',onsec='#B9F0DC',
            fill='#232A45',fill2='#2E3656',surface='#0C1020',solid='#0C1020',c_low='#141A30',c='#19203A',c_high='#232B4A',c_hh='#2D3659',inv='#E3E1DC',oninv='#2F3336',danger='#FFB4AB',slope=SLOPE_D,tag='#F2F0EA',ontag='#0D1013',route='#8DB0FF',amber='#F2C14E',shadow='0 1px 3px rgba(0,0,0,0.5),0 4px 8px 3px rgba(0,0,0,0.3)')
        d.update(r_btn=999,r_ctrl=16,r_card=28,r_sheet=36,r_chip=12,blur='blur(16px)',scrim='')
    return d
