import { shade } from '../core/geometry'

/* ======================= 家具图例 ======================= */
const ST = 'stroke="#3d3a34" stroke-width="1" vector-effect="non-scaling-stroke"';
const rc = (x: number, y: number, w: number, h: number, f: string, ex = '') => `<rect x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" fill="${f}" ${ST} ${ex}/>`;
const ec = (cx: number, cy: number, rx: number, ry: number, f: string, ex = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(0,rx)}" ry="${Math.max(0,ry)}" fill="${f}" ${ST} ${ex}/>`;
const ln = (x1: number, y1: number, x2: number, y2: number, ex = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${ST} ${ex}/>`;
const pa = (d: string, f = 'none', ex = '') => `<path d="${d}" fill="${f}" ${ST} ${ex}/>`;
const DASH = 'stroke-dasharray="4 3"';

export function furnSVG(t: string, w: number, d: number, c: string): string {
  const x = -w/2, y = -d/2, m = Math.min(w,d);
  switch (t){
    case 'bed': {
      let s = rc(x,y,w,d,'#fbf8f2','rx="30"') + rc(x,y,w,Math.min(90,d*.05),shade(c,.62),'rx="20"');
      const ph = Math.min(360,d*.18), py = y+150;
      if (w >= 1300){ const pw = (w-240)/2; s += rc(x+80,py,pw,ph,'#fff','rx="70"') + rc(x+160+pw,py,pw,ph,'#fff','rx="70"'); }
      else s += rc(x+80,py,w-160,ph,'#fff','rx="70"');
      const by = py+ph+110, bh = y+d-15-by;
      s += rc(x+15,by,w-30,bh,c,'rx="40"') + pa(`M${x+15} ${by+300}H${x+w-15}`,'none',DASH);
      s += pa(`M${x+w-15-Math.min(420,w*.3)} ${by}L${x+w-15} ${by}L${x+w-15} ${by+Math.min(420,w*.3)}Z`, shade(c,1.12));
      return s;
    }
    case 'sofa': case 'armchair': {
      const b = d*.24, a = Math.min(200,w*.13), n = t==='armchair' ? 1 : (w>2200 ? 3 : 2), cw = (w-2*a)/n, dk = shade(c,.85);
      let s = rc(x,y,w,d,dk,'rx="60"');
      for (let i=0;i<n;i++) s += rc(x+a+i*cw,y+b,cw,d-b-40,c,'rx="40"');
      return s + rc(x,y,w,b,dk,'rx="50"') + rc(x,y,a,d,dk,'rx="50"') + rc(x+w-a,y,a,d,dk,'rx="50"');
    }
    case 'cornersofa': {
      const k = Math.min(950,d*.56,w*.4), b = 220, dk = shade(c,.85);
      let s = pa(`M${x} ${y}H${x+w}V${y+k}H${x+k}V${y+d}H${x}Z`, dk);
      const cw = (w-b-200)/2;
      s += rc(x+b,y+b,cw,k-b-30,c,'rx="40"') + rc(x+b+cw,y+b,cw,k-b-30,c,'rx="40"') + rc(x+b,y+k,k-b-30,d-k-200,c,'rx="40"');
      return s + rc(x,y,w,b,dk,'rx="50"') + rc(x,y,b,d,dk,'rx="50"') + rc(x+w-200,y,200,k,dk,'rx="50"') + rc(x,y+d-200,k,200,dk,'rx="50"');
    }
    case 'nightstand': return rc(x,y,w,d,c,'rx="30"') + `<circle r="${m*.24}" fill="#fff6dd" ${ST}/>` + `<circle r="${m*.08}" fill="${shade(c,.8)}" ${ST}/>`;
    case 'wardrobe': {
      let s = rc(x,y,w,d,c) + ln(x+50,0,x+w-50,0);
      for (let hx = x+160; hx < x+w-100; hx += 180) s += ln(hx-45,-d*.28,hx+45,d*.28,'opacity=".6"');
      return s;
    }
    case 'cabinet': case 'shoecab': return rc(x,y,w,d,c) + ln(x,y+d,x+w,y);
    case 'dresser': return rc(x,y,w,d,c,'rx="20"') + rc(x+w*.2,y,w*.6,55,'#dfe9ee') + ec(0,d/2+180,160,140,shade(c,.9));
    case 'desk': return rc(x,y,w,d,c,'rx="20"') + rc(-w*.18,y+50,w*.36,45,'#555') + rc(-w*.14,y+d*.45,w*.28,d*.28,'#f4f4f4','rx="10"');
    case 'chair': return rc(x+25,y+d*.16,w-50,d*.84-10,c,'rx="60"') + rc(x,y,w,d*.2,shade(c,.78),'rx="40"');
    case 'bookshelf': { let s = rc(x,y,w,d,c); for (let bx = x+400; bx < x+w-50; bx += 400) s += ln(bx,y,bx,y+d); return s; }
    case 'baycushion': return rc(x,y,w,d,c,'rx="60"') + rc(x+60,y+80,w-120,Math.min(300,d*.2),'#fff','rx="60"') + rc(x+60,y+d-80-Math.min(300,d*.2),w-120,Math.min(300,d*.2),'#fff','rx="60"');
    case 'coffeetable': return rc(x,y,w,d,c,'rx="80"') + rc(x+60,y+60,w-120,d-120,shade(c,1.06),'rx="50"');
    case 'tvstand': return rc(x,y,w,d,c) + rc(x+w*.15,y+30,w*.7,55,'#3a3a3a');
    case 'rug': return rc(x,y,w,d,c,'rx="40" fill-opacity=".6"') + rc(x+90,y+90,w-180,d-180,'none','rx="30" stroke-dasharray="3 3" opacity=".6"');
    case 'plant': {
      let s = `<circle r="${m/2}" fill="${c}" fill-opacity=".85" ${ST}/>`;
      for (let k=0;k<8;k++) s += `<ellipse cx="0" cy="${-m*.27}" rx="${m*.1}" ry="${m*.21}" transform="rotate(${k*45})" fill="${shade(c,.8)}" ${ST}/>`;
      return s + `<circle r="${m*.1}" fill="#8a6a4a" ${ST}/>`;
    }
    case 'table': return rc(x,y,w,d,c,'rx="30"') + rc(x+50,y+50,w-100,d-100,'none','rx="20" opacity=".4"');
    case 'roundtable': return ec(0,0,w/2,d/2,c) + ec(0,0,w/2-50,d/2-50,'none','opacity=".4"');
    case 'counter': return rc(x,y,w,d,c) + ln(x,y+d-40,x+w,y+d-40,DASH);
    case 'stove': {
      let s = rc(x,y,w,d,'#2f2f2f','rx="20"'); const r = m*.26;
      const pts = w/d > 1.4 ? [[-w/4,0],[w/4,0]] : [[-w/4,-d/4],[w/4,-d/4],[-w/4,d/4],[w/4,d/4]];
      pts.forEach(([px,py]) => s += `<circle cx="${px}" cy="${py}" r="${r}" fill="none" stroke="#bbb" stroke-width="1" vector-effect="non-scaling-stroke"/><circle cx="${px}" cy="${py}" r="${r*.45}" fill="#666"/>`);
      return s;
    }
    case 'ksink': return rc(x,y,w,d,c,'rx="20"') + rc(x+w*.06,y+d*.18,w*.42,d*.66,'#fff','rx="50"') + rc(x+w*.52,y+d*.18,w*.42,d*.66,'#fff','rx="50"') + `<circle cx="0" cy="${y+d*.09}" r="22" fill="#999"/>`;
    case 'fridge': return rc(x,y,w,d,c,'rx="30"') + ln(x,y+d*.14,x+w,y+d*.14) + ln(0,y+d*.14,0,y+d) + rc(-70,y+d*.5,40,d*.25,'#aab') + rc(30,y+d*.5,40,d*.25,'#aab');
    case 'toilet': return rc(x+w*.04,y,w*.92,d*.27,c,'rx="30"') + ec(0,y+d*.27+d*.36,w*.47,d*.36,c) + ec(0,y+d*.27+d*.4,w*.3,d*.24,'#eef4f7');
    case 'vanity': return rc(x,y,w,d,c,'rx="20"') + ec(0,y+d*.57,Math.min(w*.32,260),d*.28,'#fff') + `<circle cx="0" cy="${y+d*.17}" r="26" fill="#999"/>`;
    case 'shower': return rc(x,y,w,d,c) + ln(x,y,x+w,y+d,DASH) + ln(x+w,y,x,y+d,DASH) + `<circle r="45" fill="#fff" ${ST}/>`;
    case 'bathtub': return rc(x,y,w,d,c,'rx="40"') + rc(x+80,y+80,w-160,d-160,'#fff',`rx="${m*.33}"`) + `<circle cx="${x+w-260}" cy="0" r="35" fill="#ccc" ${ST}/>`;
    case 'washer': case 'dryer': return rc(x,y,w,d,c,'rx="30"') + rc(x,y,w,d*.14,shade(c,.9)) + `<circle cy="${d*.06}" r="${m*.34}" fill="#fff" ${ST}/><circle cy="${d*.06}" r="${m*.24}" fill="${t==='dryer'?'#e9dccb':'#cfdde4'}" ${ST}/>`;
    case 'crib': {
      let s = rc(x,y,w,d,c,'rx="20"') + rc(x+45,y+45,w-90,d-90,'#fff','rx="20"');
      for (let sx = x+90; sx < x+w-60; sx += 90) s += ln(sx,y,sx,y+45,'opacity=".5"') + ln(sx,y+d-45,sx,y+d,'opacity=".5"');
      return s;
    }
    case 'beanbag': return ec(0,0,w/2,d/2,c) + ec(-w*.04,-d*.06,w*.3,d*.28,shade(c,1.12),'opacity=".9"');
    case 'sidetable': return ec(0,0,w/2,d/2,c) + ec(0,0,w*.12,d*.12,'none','opacity=".5"');
    case 'floorlamp': return `<circle r="${m*.5}" fill="#fff6dd" fill-opacity=".85" ${ST}/>` + `<circle r="${m*.32}" fill="none" ${ST} ${DASH}/>` + `<circle r="${m*.07}" fill="${c}" ${ST}/>`;
    case 'island': return rc(x,y,w,d,c) + ln(x,y+d-250,x+w,y+d-250,DASH);
    case 'barstool': return `<circle r="${m/2}" fill="${c}" ${ST}/><circle r="${m*.3}" fill="${shade(c,1.15)}" ${ST}/>`;
    case 'waterheater': return rc(x,y,w,d,c,`rx="${d/2}" ${DASH}`) + ln(x+w*.2,0,x+w*.8,0,DASH);
    case 'tv': return rc(x,y,w,d,c,'rx="10"') + rc(x+w*.3,y+d,w*.4,Math.min(40,d),'#666');
    case 'aircon': return rc(x,y,w,d,c,'rx="30"') + ln(x+40,y+d*.72,x+w-40,y+d*.72) + ln(x+40,y+d*.86,x+w-40,y+d*.86);
    case 'acwall': {
      let s = rc(x,y,w,d,c,`rx="30" ${DASH}`);
      [.25,.5,.75].forEach(k => s += ln(x+w*k,y+d,x+w*k,y+d+200,`${DASH} opacity=".6"`));
      return s;
    }
    case 'dishwasher': return rc(x,y,w,d,c,'rx="15"') + ln(x,y+d-70,x+w,y+d-70) + rc(x+w*.3,y+d-45,w*.4,25,'#888');
    case 'ovencol': return rc(x,y,w,d,c) + ln(x,y,x+w,y+d) + ln(x+w,y,x,y+d);
    case 'purifier': return rc(x,y,w,d,c,'rx="60"') + rc(x+45,y+45,w-90,d-90,'none',`rx="40" ${DASH}`);
    case 'officechair': {
      let s = '';
      for (let k = 0; k < 5; k++) s += `<line x1="0" y1="0" x2="0" y2="${m*.48}" transform="rotate(${k*72+36})" stroke="#555" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
      return s + rc(x+w*.12,y+d*.22,w*.76,d*.66,c,'rx="80"') + rc(x+w*.15,y+d*.04,w*.7,d*.16,shade(c,.78),'rx="40"')
        + rc(x+w*.02,y+d*.3,w*.1,d*.45,shade(c,.7),'rx="30"') + rc(x+w*.88,y+d*.3,w*.1,d*.45,shade(c,.7),'rx="30"');
    }
    case 'piano': {
      let s = rc(x,y,w,d*.55,c,'rx="10"') + rc(x+40,y+d*.55,w-80,d*.4,shade(c,1.4),'rx="10"');
      const kx = x+90, kw = w-180, kd = d*.2;
      s += rc(kx,y+d*.55,kw,kd,'#faf8f3');
      for (let i = 1; i < 26; i++) s += ln(kx+kw*i/26,y+d*.55,kx+kw*i/26,y+d*.55+kd,'opacity=".5"');
      return s;
    }
    case 'treadmill': return rc(x,y,w,d,c,'rx="50"') + rc(x+90,y+320,w-180,d-400,'#1c1c1e','rx="25"') + rc(x,y,w,230,shade(c,1.4),'rx="40"');
    /* ---- desktop additions ---- */
    case 'bunkbed': {
      let s = rc(x,y,w,d,'#fbf8f2','rx="20"') + rc(x,y,w,d*.08,shade(c,.7),'rx="12"');
      const h = (d - d*.16) / 2;
      s += rc(x+40,y+d*.12,w-80,h-30,c,'rx="25"') + rc(x+40,y+d*.12+h+20,w-80,h-30,c,'rx="25"');
      s += ln(x+50,y+d*.18,x+w-50,y+d*.18,DASH);
      for (let i = 0; i < 4; i++) s += ln(x+w-70,y+d*.12+i*60,x+w-70,y+d*.42+i*60);
      return s;
    }
    case 'sofabed': {
      const b = d*.22, dk = shade(c,.85);
      let s = rc(x,y,w,d,dk,'rx="50"') + rc(x,y,w,b,dk,'rx="40"') + rc(x,y+w*.0,b*1.2,d*0.9,dk,'rx="30"');
      s += rc(x+b,y+b,w-b*2,d-b-60,c,'rx="40"') + rc(x+w*.52,y+b,w*.44,d-b-60,shade(c,1.08),'rx="40"');
      return s + rc(x+w*.06,y+d-b*.55,w*.88,b*.4,'#fff','rx="18"');
    }
    case 'tatami': {
      let s = rc(x,y,w,d,shade(c,1.02),'rx="10"');
      for (let gx = x+Math.round(w/3); gx < x+w-10; gx += Math.round(w/3)) s += ln(gx,y+20,gx,y+d-20);
      for (let gy = y+Math.round(d/2); gy < y+d-10; gy += Math.round(d/2)) s += ln(x+20,gy,x+w-20,gy);
      return s;
    }
    case 'bedbench': return rc(x,y,w,d,c,'rx="30"') + rc(x+30,y+30,w-60,Math.min(d*.34,120),shade(c,1.1),'rx="25"') + ln(x+40,y+d-25,x+40,y+d-60) + ln(x+w-40,y+d-25,x+w-40,y+d-60);
    case 'chest': {
      let s = rc(x,y,w,d,c);
      for (let i = 1; i < 5; i++) s += ln(x,y+d*i/5,x+w,y+d*i/5);
      for (let i = 0; i < 5; i++) s += rc(0,y+d*(i+.5)/5-4,Math.min(60,w*.12),8,'#b9b3a8','rx="3"');
      return s;
    }
    case 'mirror': return rc(x+w*.2,y,w*.6,d,shade(c,1.08),'rx="8"') + pa(`M${x+w*.3} ${y+40}L${x+w*.7} ${y+d-40}M${x+w*.7} ${y+40}L${x+w*.3} ${y+d-40}`,'none','opacity=".35"') + ec(0,y+d/2+40,w*.5,Math.min(60,d*.12),shade(c,.9));
    case 'clothesrack': {
      let s = rc(x,y,w,d,'none') + ln(x+20,y+30,x+w-20,y+30) + ln(x+20,y+d-20,x+w-20,y+d-20);
      s += ln(x+20,y+30,x+20,y+d-20) + ln(x+w-20,y+30,x+w-20,y+d-20);
      for (let i = 1; i < 6; i++) s += pa(`M${x+w*i/6} ${y+30}l0 70`, 'none');
      return s + rc(x+40,y+40,w-80,d*.4,shade(c,1.1),'rx="8"');
    }
    case 'changingtable': return rc(x,y,w,d,c,'rx="18"') + rc(x+30,y+25,w-60,d-50,'#fff','rx="15"') + ec(0,y+d*.42,Math.min(w*.24,180),d*.2,shade(c,.94)) + ln(x+30,y+d-25,x+w-30,y+d-25,DASH);
    case 'chaise': {
      const dk = shade(c,.86);
      let s = rc(x,y,w,d,dk,'rx="50"') + rc(x,y,w*.26,d,dk,'rx="40"');
      s += rc(x+w*.26,y+d*.1,w*.72,d*.8,c,'rx="40"');
      for (let i = 1; i < 4; i++) s += ln(x+w*.26+w*.72*i/4,y+d*.15,x+w*.26+w*.72*i/4,y+d*.85,DASH);
      return s;
    }
    case 'screen': {
      let s = '';
      const n = 4, pw = w / n;
      for (let i = 0; i < n; i++) s += pa(`M${x+i*pw} ${y+(i%2?d*.1:0)}l${pw} ${i%2?d*.1:-d*.1}l0 ${d*.78}l${-pw} ${i%2?-d*.1:d*.1}Z`, shade(c, i%2?1.08:.92));
      return s;
    }
    case 'fireplace': return rc(x,y,w,d,c) + rc(x+w*.16,y+d*.2,w*.68,d*.62,'#2a2622','rx="8"') + pa(`M${x+w*.3} ${y+d*.7}q${w*.1} ${-d*.35} ${w*.2} 0q${w*.1} ${-d*.25} ${w*.2} 0`,'#d9894f') + rc(x+30,y+d-25,w-60,15,shade(c,.85));
    case 'pouf': return ec(0,0,w/2,d/2,c) + ec(0,0,w*.28,d*.28,shade(c,1.1)) + `<circle r="${m*.03}" fill="${shade(c,.8)}"/>`;
    case 'laddershelf': {
      let s = ln(x+w*.18,y,x+w*.05,y+d) + ln(x+w*.82,y,x+w*.95,y+d);
      for (let i = 1; i <= 3; i++) s += ln(x+w*(.18-.13*i/4),y+d*i/4,x+w*(.82+.13*i/4),y+d*i/4);
      return s;
    }
    case 'aquarium': {
      let s = rc(x,y,w,d,shade(c,.94),'rx="8"') + rc(x+20,y+20,w-40,d-40,shade(c,1.1),'rx="5"');
      s += ln(x+20,y+d*.32,x+w-20,y+d*.32,'opacity=".5"');
      for (let i = 0; i < 3; i++) s += ec(x+w*(.25+i*.22),y+d*(.55+i%2*.15),w*.05,d*.04,'#f4f4f4');
      return s;
    }
    case 'grandfatherclock': {
      let s = rc(x+w*.18,y,w*.64,d,c,'rx="12"') + `<circle cx="0" cy="${y+d*.18}" r="${Math.min(w*.24,d*.08)}" fill="#f7f4ee" ${ST}/>`;
      s += ln(0,y+d*.18,0,y+d*.18-Math.min(w*.2,d*.06)) + ln(0,y+d*.18,w*.12,y+d*.18+Math.min(w*.1,d*.04));
      s += rc(x+w*.28,y+d*.55,w*.44,d*.3,shade(c,.82),'rx="6"');
      return s;
    }
    case 'magazinerack': {
      let s = rc(x,y,w,d,shade(c,.95),'rx="8"');
      for (let i = 0; i < 4; i++) s += pa(`M${x+w*.16+i*w*.16} ${y+d*.8}l0 ${-d*.55}l${w*.1} 0l0 ${d*.55}`, '#f7f4ee');
      return s;
    }
    case 'winecab': {
      let s = rc(x,y,w,d,c);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 4; k++) s += `<circle cx="${x+w*(.2+k*.2)}" cy="${y+d*(.15+r*.16)}" r="${Math.min(w*.035,d*.045)}" fill="#6b3d3d" ${ST}/>`;
      return s;
    }
    case 'wallcab': return rc(x,y,w,d,c,`rx="10" ${DASH}`) + ln(x+w/3,y,x+w/3,y+d,DASH) + ln(x+w*2/3,y,x+w*2/3,y+d,DASH) + ln(x,y+d/2,x+w,y+d/2,DASH);
    case 'coffeemachine': {
      let s = rc(x,y,w,d,c,'rx="30"') + rc(x+w*.12,y+d*.12,w*.6,d*.34,'#2f2f2f','rx="10"');
      s += `<circle cx="${x+w*.42}" cy="${y+d*.3}" r="${m*.08}" fill="#8a8a8e"/>` + rc(x+w*.78,y+d*.5,w*.14,d*.24,'#fff','rx="8"');
      return s + pa(`M${x+w*.5} ${y+d*.05}q10 -16 0 -30`, 'none', 'opacity=".5"');
    }
    case 'banquette': {
      const b = d*.26, dk = shade(c,.86);
      let s = rc(x,y,w,d,dk,'rx="30"') + rc(x,y,w,b,dk,'rx="22"');
      for (let i = 0; i < 4; i++) s += rc(x+30+i*(w-60)/4,y+b,w*.2,d-b-20,c,'rx="15"');
      return s;
    }
    case 'cart': {
      let s = rc(x,y,w,d,c,'rx="12"') + ln(x,y+d*.5,x+w,y+d*.5);
      s += rc(x+40,y+d-30,60,25,'#4a4f55','rx="10"') + rc(x+w-100,y+d-30,60,25,'#4a4f55','rx="10"');
      return s + ln(x+w*.5,y,x+w*.5,y+d*.5);
    }
    case 'highchair': return rc(x,y,w,d,shade(c,.95),'rx="14"') + rc(x+30,y+d*.3,w-60,d*.34,c,'rx="18"') + rc(x+w*.1,y+d*.16,w*.8,d*.14,'#fff','rx="10"') + ln(x+50,y+d,x+80,y+d-20) + ln(x+w-50,y+d,x+w-80,y+d-20);
    case 'kitchenshelf': {
      let s = rc(x,y,w,d,c,'rx="6"');
      for (let i = 1; i < 4; i++) s += ln(x,y+d*i/4,x+w,y+d*i/4);
      return s;
    }
    case 'potrack': {
      let s = ln(x+20,y+d*.3,x+w-20,y+d*.3) + ln(x+20,y,x+20,y+d) + ln(x+w-20,y,x+w-20,y+d);
      for (let i = 0; i < 4; i++) s += `<circle cx="${x+w*(.22+i*.19)}" cy="${y+d*.62}" r="${Math.min(w*.06,d*.16)}" fill="${shade(c,1.5)}" ${ST}/>`;
      return s;
    }
    case 'mirrorcab': return rc(x,y,w,d,c,`rx="8" ${DASH}`) + ec(0,y+d/2,w*.36,d*.2,'#dfeaee') + ln(x+w*.08,y+d*.2,x+w*.92,y+d*.2,DASH);
    case 'towelrack': return ln(x+10,0,x+w-10,0) + rc(x+40,y+20,w*.28,d-20,'#f7f4ee','rx="8"') + rc(x+w*.56,y+20,w*.28,d-20,'#e9e5de','rx="8"') + `<circle cx="${x+20}" cy="0" r="10" fill="#b9b3a8"/>`;
    case 'showerbench': {
      let s = rc(x,y,w,d,c,'rx="16"');
      for (let i = 1; i < 4; i++) s += ln(x+15,y+d*i/4,x+w-15,y+d*i/4,'opacity=".5"');
      return s;
    }
    case 'squattoilet': return rc(x,y,w,d,shade(c,.96),'rx="24"') + pa(`M${x+w*.2} ${y+d*.28}q${w*.3} ${-d*.16} ${w*.6} 0q${w*.2} ${d*.12} 0 ${d*.4}q${-w*.3} ${d*.16} ${-w*.6} 0q${-w*.2} ${-d*.12} 0 ${-d*.4}`, '#f4f8fa') + ln(x+w*.35,y+d*.86,x+w*.35,y+d*.98) + ln(x+w*.65,y+d*.86,x+w*.65,y+d*.98);
    case 'urinal': return rc(x,y+d*.1,w,d*.8,c,`rx="${w*.45}" ${DASH}`) + pa(`M${x+w*.2} ${y+d*.3}q${w*.3} ${-d*.12} ${w*.6} 0q0 ${d*.4} ${-w*.3} ${d*.5}q${-w*.3} ${-d*.1} ${-w*.3} ${-d*.5}Z`, '#fbfbf9') + `<circle cx="0" cy="${y+d*.18}" r="14" fill="#bbb"/>`;
    case 'mopsink': return rc(x,y,w,d,c,'rx="14"') + rc(x+30,y+30,w-60,d-60,'#fff','rx="10"') + `<circle cx="0" cy="${y+25}" r="18" fill="#999"/>` + ln(x+w*.5,y+d-30,x+w*.5,y+d);
    case 'bathheater': {
      let s = rc(x,y,w,d,c,'rx="20"');
      for (const [a,b] of [[.3,.3],[.7,.3],[.3,.7],[.7,.7]]) s += `<circle cx="${x+w*a}" cy="${y+d*b}" r="${m*.1}" fill="#ffe9b0" ${ST}/>`;
      return s;
    }
    case 'bathshelf': {
      let s = rc(x,y,w,d,c,`rx="6" ${DASH}`);
      for (let i = 0; i < 3; i++) s += rc(x+w*.14+i*w*.26,y+d*.2,w*.12,d*.5,'#dfeaee','rx="4"');
      return s + ln(x,y+d*.85,x+w,y+d*.85);
    }
    case 'microwave': return rc(x,y,w,d,c,'rx="18"') + rc(x+w*.08,y+d*.14,w*.6,d*.72,'#2c3033','rx="8"') + ln(x+w*.72,y+d*.2,x+w*.92,y+d*.2) + `<circle cx="${x+w*.82}" cy="${y+d*.55}" r="${m*.06}" fill="#8a8a8e"/>`;
    case 'oven': return rc(x,y,w,d,'#2f2f2f','rx="10"') + rc(x+w*.1,y+d*.18,w*.8,d*.66,'#0b0c0d','rx="6"') + ln(x+w*.1,y+d*.42,x+w*.9,y+d*.42) + `<circle cx="${x+w*.2}" cy="${y+d*.09}" r="${m*.05}" fill="#888"/><circle cx="${x+w*.35}" cy="${y+d*.09}" r="${m*.05}" fill="#888"/>`;
    case 'hood': {
      let s = rc(x,y,w,d*.5,shade(c,1.04),'rx="8"') + rc(x+w*.22,y+d*.5,w*.56,d*.5,shade(c,.85),'rx="6"');
      for (let i = 0; i < 3; i++) s += `<circle cx="${x+w*(.3+i*.2)}" cy="${y+d*.25}" r="${Math.min(w*.06,d*.09)}" fill="#9aa0a5" ${ST}/>`;
      return s;
    }
    case 'ricecooker': return rc(x,y,w,d,c,'rx="30"') + ec(0,y*d*0+0,Math.min(w*.32,d*.32),Math.min(w*.32,d*.32),shade(c,1.08)) + rc(x+w*.7,y+d*.22,Math.min(50,w*.16),Math.min(30,d*.14),'#2f2f2f','rx="6"') + ln(x+w*.2,y+d*.82,x+w*.8,y+d*.82,'opacity=".5"');
    case 'waterdispenser': {
      let s = rc(x+w*.08,y+d*.3,w*.84,d*.7,c,'rx="10"');
      s += `<circle cx="${x+w*.34}" cy="${y+d*.16}" r="${Math.min(w*.16,d*.16)}" fill="#bfe0ee" ${ST}/><circle cx="${x+w*.66}" cy="${y+d*.16}" r="${Math.min(w*.16,d*.16)}" fill="#bfe0ee" ${ST}/>`;
      s += rc(x+w*.22,y+d*.62,w*.22,d*.08,'#8a8a8e','rx="4"') + rc(x+w*.56,y+d*.62,w*.22,d*.08,'#8a8a8e','rx="4"');
      return s;
    }
    case 'dehumidifier': return rc(x,y,w,d,c,'rx="18"') + rc(x+w*.12,y+d*.18,w*.76,d*.4,'none',`rx="8" ${DASH}`) + ln(x+w*.18,y+d*.72,x+w*.82,y+d*.72) + `<circle cx="${x+w*.2}" cy="${y+d*.94}" r="${m*.05}" fill="#777"/><circle cx="${x+w*.8}" cy="${y+d*.94}" r="${m*.05}" fill="#777"/>`;
    case 'fan': {
      let s = `<circle r="${m*.48}" fill="none" ${ST} ${DASH}/>`;
      for (let k = 0; k < 3; k++) s += `<ellipse cx="0" cy="${-m*.2}" rx="${m*.09}" ry="${m*.24}" transform="rotate(${k*120})" fill="${c}" ${ST}/>`;
      return s + `<circle r="${m*.1}" fill="#8a8a8e" ${ST}/>`;
    }
    case 'robotvacuum': return `<circle r="${m*.45}" fill="${c}" ${ST}/><path d="M${-m*.32} ${-m*.12}a${m*.34} ${m*.34} 0 0 1 ${m*.64} 0" fill="none" ${ST}/><circle cx="${m*.18}" cy="${-m*.05}" r="${m*.06}" fill="#7fe08a"/>`;
    case 'filecab': {
      let s = rc(x,y,w,d,c);
      for (let i = 1; i < 4; i++) s += ln(x,y+d*i/4,x+w,y+d*i/4);
      for (let i = 0; i < 4; i++) s += rc(-60,y+d*(i+.5)/4-5,120,10,'#8a8a8e','rx="4"');
      return s;
    }
    case 'printer': return rc(x,y,w,d,c,'rx="14"') + rc(x+w*.18,y+d*.08,w*.64,d*.3,'#fff','rx="5"') + rc(x+w*.15,y+d*.48,w*.7,d*.34,'#f4f4f4','rx="6"') + `<circle cx="${x+w*.2}" cy="${y+d*.7}" r="${m*.04}" fill="#7fe08a"/>`;
    case 'gamingchair': {
      let s = '';
      for (let k = 0; k < 5; k++) s += `<line x1="0" y1="0" x2="0" y2="${m*.46}" transform="rotate(${k*72+36})" stroke="#555" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
      s += rc(x+w*.16,y+d*.26,w*.68,d*.58,c,'rx="55"') + rc(x+w*.08,y+d*.06,w*.84,d*.22,shade(c,.72),'rx="30"');
      s += rc(x+w*.08,y+d*.4,w*.16,d*.34,shade(c,1.15),'rx="20"') + rc(x+w*.76,y+d*.4,w*.16,d*.34,shade(c,1.15),'rx="20"');
      return s;
    }
    case 'easel': return ln(x+w*.5,y+d*.08,x+w*.12,y+d) + ln(x+w*.5,y+d*.08,x+w*.88,y+d) + ln(x+w*.22,y+d*.72,x+w*.78,y+d*.72) + rc(x+w*.26,y+d*.18,w*.48,d*.46,'#fbf8f2','rx="4"') + rc(x+w*.32,y+d*.28,w*.36,d*.26,'none',`rx="2" ${DASH}`);
    case 'yogamat': return rc(x,y,w,d,c,'rx="40"') + ec(x+w-d/2,0,d*.28,d*.46,shade(c,.86)) + rc(x+y*0+w*.06,y+d*.18,w*.7,d*.64,'none',`rx="30" ${DASH}`);
    case 'dumbbellrack': {
      let s = rc(x,y,w,d,shade(c,1.2),'rx="10"') + ln(x,y+d*.5,x+w,y+d*.5);
      for (let i = 0; i < 4; i++) s += ln(x+w*(.16+i*.22),y+30,x+w*(.16+i*.22),y+d-30);
      for (let i = 0; i < 4; i++) s += rc(x+w*(.1+i*.22),y+d*.18,w*.12,d*.14,'#777','rx="6"');
      return s;
    }
    case 'pooltable': {
      let s = rc(x,y,w,d,'#5a3b2a','rx="16"') + rc(x+90,y+90,w-180,d-180,'#2f7a5a','rx="10"');
      for (const [px,py] of [[.1,.1],[.5,.08],[.9,.1],[.1,.9],[.5,.92],[.9,.9]]) s += `<circle cx="${x+w*px}" cy="${y+d*py}" r="${m*.05}" fill="#171717" ${ST}/>`;
      s += `<circle cx="${x+w*.68}" cy="${y+d*.5}" r="${m*.035}" fill="#fff" ${ST}/>` + ln(x+w*.28,y+d*.5,x+w*.62,y+d*.5,'stroke-dasharray="18 10" opacity=".6"');
      return s;
    }
    case 'digitalpiano': {
      let s = rc(x,y,w,d,c,'rx="10"') + rc(x+w*.06,y+d*.58,w*.88,d*.3,'#faf8f3','rx="3"');
      for (let i = 1; i < 24; i++) s += ln(x+w*.06+w*.88*i/24,y+d*.58,x+w*.06+w*.88*i/24,y+d*.88,'opacity=".55"');
      return s + rc(x+w*.2,y+d*.9,w*.08,d*.1,'#333') + rc(x+w*.72,y+d*.9,w*.08,d*.1,'#333');
    }
    case 'column': return rc(x+w*.22,y+d*.22,w*.56,d*.56,shade(c,1.02)) + ln(x+w*.22,y+d*.22,x+w*.78,y+d*.78,'opacity=".5"') + ln(x+w*.78,y+d*.22,x+w*.22,y+d*.78,'opacity=".5"') + rc(x+w*.12,y+d*.12,w*.76,d*.76,'none','stroke-dasharray="4 3" opacity=".5"');
    case 'stairs': {
      let s = rc(x,y,w,d,c,'rx="6"');
      const n = 10;
      for (let i = 1; i < n; i++) s += ln(x,y+d*i/n,x+w,y+d*i/n);
      s += pa(`M${x+w*.5} ${y+d*.12}L${x+w*.5} ${y+d*.88}M${x+w*.38} ${y+d*.78}L${x+w*.5} ${y+d*.9}L${x+w*.62} ${y+d*.78}`, 'none', 'stroke="#b5653a" stroke-width="2" vector-effect="non-scaling-stroke"');
      return s;
    }
    default: return rc(x,y,w,d,c);
  }
}
