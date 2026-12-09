// ===== ร้านผังงานแต่ง: CSS ของผัง 3 มิติ (ใส่เป็น <style> ตอนเปิดผัง — อยู่ในก้อน JS ที่โหลดทีหลังเท่านั้น) =====
// ย้ายมาจากตัวอย่าง persp3d ที่บอสอนุมัติ ; ทุกกฎขึ้นต้นด้วย .m3d-* (ไม่ชนกับ CSS ของหน้า)
// หน้าแขกใช้ Prompt แค่ 400/800 → ที่นี่ก็ใช้แค่ 2 น้ำหนัก ; ไม่มีเงา/เรืองแสง/แอนิเมชันค้าง ; ปุ่มทุกตัว ≥ 44px
// ลำดับกฎสำคัญ: .g (แสดง) ต้องมาก่อน .roofg/.pc/.off (ซ่อน) เพราะความเฉพาะเท่ากัน
// touch-action: แผนที่/แถบล่าง = none, แผงคำอธิบายสี = pan-y (เลื่อนได้แต่บีบซูมทั้งหน้าไม่ได้ — Android ไม่มี gesturestart)
// คำอธิบายสีติดข้างแผนที่เฉพาะจอ ≥ 1180px (iPad แนวตั้ง 1024 = แผงเปิดปิด ไม่กินที่แผนที่) — ต้องตรงกับ NARROW_Q ใน Map3dViewer.tsx
// 08/12/2569 ผังในหน้าแขก (.m3d-v.inl): คำอธิบายสีเป็นแผงเปิดปิดทุกความกว้าง · แถบล่างปัดขึ้นลง = เลื่อนหน้าเว็บ (pan-y — ถ่างซูมหน้าไม่ได้)
//   ขอบล่างไม่ต้องเผื่อขอบปลอดภัยของจอ (กล่องอยู่กลางหน้า) ; หมุด/วงของปุ่ม "อยู่ตรงไหน" สีน้ำเงิน (แดง = โต๊ะของแขก, เขียว = ทางเข้า)
export const M3D_CSS = `
.m3d-v{--ink:#241D17;--canvas:#FAF7F3;--brass:#CC9A5C;--brass-ink:#26170C;--focus:#6E4520;--red:#DC2626;--line:#E6DED4;
  position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;background:var(--canvas);color:var(--ink);
  font-family:var(--font-sans),Prompt,'Leelawadee UI','Noto Sans Thai',Tahoma,sans-serif;font-weight:400;-webkit-tap-highlight-color:transparent}
.m3d-v *{box-sizing:border-box}
.m3d-wrap{flex:1 1 auto;min-height:0;display:flex;position:relative}
.m3d-stage{position:relative;flex:1 1 auto;min-width:0;min-height:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
  background:linear-gradient(180deg,#E2EDF2 0%,#EDF1EA 60%,#F2EEE6 100%);outline:none;cursor:grab}
.m3d-stage.drag{cursor:grabbing}
.m3d-stage:focus-visible{outline:3px solid var(--focus);outline-offset:-3px}
.m3d-world{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;transform-origin:0 0;--m:12px}
.m3d-ground{position:absolute;left:0;top:0;display:block}
.m3d-world .g{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d;display:block}
.m3d-world .f{position:absolute;left:0;top:0;display:block;transform-origin:0 0;backface-visibility:hidden;-webkit-backface-visibility:hidden;background-repeat:no-repeat}
.m3d-world .f2{backface-visibility:visible;-webkit-backface-visibility:visible}
.m3d-world .rd{border-radius:50%}
.m3d-world .roofg{display:none}
.m3d-world .pc{display:none}
.m3d-world.cut .pc{display:block}
.m3d-world.cut .pf,.m3d-world.cut .rim{display:none}
.m3d-world.lod0 .ch,.m3d-world.lod0 .te,.m3d-world.lod0 .ud,.m3d-world.lod0 .tcode{display:none}
.m3d-world.hN .dN,.m3d-world.hS .dS,.m3d-world.hE .dE,.m3d-world.hW .dW{display:none}
.m3d-world .off{display:none}
.m3d-world .tcode{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:calc(var(--m)*0.5);font-weight:800;line-height:1;color:#FFFFFF;background:#DC2626;padding:calc(var(--m)*0.06) calc(var(--m)*0.14);border-radius:calc(var(--m)*0.12);white-space:nowrap}
.m3d-world .tcode.fl{transform:translate(-50%,-50%) rotate(180deg)}
.m3d-labels{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden;--cs:12px}
.m3d-lb{position:absolute;left:0;top:0;white-space:nowrap;font-weight:800;font-size:12px;line-height:1.15;padding:3px 8px;border-radius:999px;background:#FFFFFF;color:var(--ink);border:1px solid rgba(36,29,23,.24);visibility:hidden;will-change:transform}
.m3d-lb.on,.m3d-pin.on{visibility:visible}
.m3d-lb.code{font-size:var(--cs);padding:.14em .42em;border-radius:6px;border:1.5px solid #6B5232;color:#1F1812;letter-spacing:.2px}
.m3d-lb.obj,.m3d-lb.bld{display:flex;align-items:center;gap:5px;padding:3px 9px 3px 7px}
.m3d-lb.obj{font-weight:400;color:#1F1812;border-color:rgba(36,29,23,.32)}
.m3d-lb.bld{border:1.5px solid #B5532F;color:#5E2A12}
.m3d-lb.seat{font-size:11px;padding:2px 6px;background:#FFFFFF;color:#B91C1C;border:1.5px solid #DC2626}
.m3d-lb.mate{font-size:12px;padding:2px 7px;background:#FFFFFF;color:#27272A;border:1.5px solid #52525B}
.m3d-lb .stm{position:absolute;left:50%;width:2px;margin-left:-1px;background:#52525B;pointer-events:none;display:none}
.m3d-mk{flex:none;width:10px;height:10px;display:inline-block;background:var(--mc)}
.m3d-mk.c-circle{border-radius:50%}
.m3d-mk.c-diamond{transform:rotate(45deg) scale(.85)}
.m3d-mk.c-square{border-radius:2px}
.m3d-mk.c-tri{clip-path:polygon(50% 0,100% 100%,0 100%)}
.m3d-mk.c-house{clip-path:polygon(50% 0,100% 45%,100% 100%,0 100%,0 45%)}
.m3d-mk.c-wave{border-radius:50% 50% 0 0}
.m3d-pin{position:absolute;left:0;top:0;pointer-events:none;visibility:hidden}
.m3d-pin.gate{display:flex;flex-direction:column;align-items:center;will-change:transform;z-index:3}
.m3d-pin.gate .pill{background:#216641;color:#FFFFFF;font-weight:800;font-size:13px;line-height:1.2;padding:4px 10px;border-radius:999px;border:2px solid #FFFFFF;white-space:nowrap}
.m3d-pin.gate .stem{width:3px;height:14px;background:#216641}
.m3d-pin.gate .dot{width:12px;height:12px;margin-top:-3px;border-radius:50%;background:#216641;border:2px solid #FFFFFF}
.m3d-pin.lm{display:flex;flex-direction:column;align-items:center;will-change:transform;z-index:3}
.m3d-pin.lm .pill{background:#1D4ED8;color:#FFFFFF;font-weight:800;font-size:13px;line-height:1.2;padding:4px 10px;border-radius:999px;border:2px solid #FFFFFF;white-space:nowrap}
.m3d-pin.lm .stem{width:3px;height:14px;background:#1D4ED8}
.m3d-pin.lm .dot{width:12px;height:12px;margin-top:-3px;border-radius:50%;background:#1D4ED8;border:2px solid #FFFFFF}
.m3d-pin.mine{width:0;height:0;z-index:4}
.m3d-pin.mine>*{position:absolute;left:0;top:0;will-change:transform}
.m3d-pin.mine .pill{background:var(--red);color:#FFFFFF;font-weight:800;font-size:14px;line-height:1.2;padding:6px 12px;border-radius:999px;border:2px solid #FFFFFF;white-space:nowrap}
.m3d-pin.mine .pill b{font-weight:800;margin-left:5px;padding-left:7px;border-left:1px solid rgba(255,255,255,.65)}
.m3d-pin.mine .lead{height:5px;transform-origin:0 50%;background:linear-gradient(180deg,#FFFFFF 0 1px,var(--red) 1px 4px,#FFFFFF 4px)}
.m3d-pin.mine .dot{width:14px;height:14px;border-radius:50%;background:var(--red);border:2px solid #FFFFFF}
.m3d-pin.mine.edge .lead,.m3d-pin.mine.edge .dot{display:none}
.m3d-btn{font:inherit;min-width:44px;min-height:44px;border-radius:12px;border:1px solid #D3C8BB;background:#FFFFFF;color:var(--ink);font-weight:800;font-size:13px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;cursor:pointer;touch-action:manipulation;line-height:1.2}
.m3d-btn:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.m3d-btn[aria-pressed=true]{background:var(--brass);border-color:#B9823F;color:var(--brass-ink)}
.m3d-btn.red{background:var(--red);border-color:#B91C1C;color:#FFFFFF}
.m3d-btn svg{width:20px;height:20px;flex:none}
.m3d-side{position:absolute;right:max(8px,env(safe-area-inset-right));top:8px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;z-index:5}
.m3d-side .ic{width:44px;height:44px;padding:0}
.m3d-home{padding:0 10px;font-size:12.5px;gap:4px}
.m3d-home svg{width:18px;height:18px}
.m3d-v [hidden]{display:none}
.m3d-bar{flex:none;touch-action:none;display:flex;gap:6px;justify-content:center;padding:8px;padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right));padding-bottom:max(8px,env(safe-area-inset-bottom));background:var(--canvas);border-top:1px solid var(--line);z-index:5;zoom:var(--m3d-z,1)}
.m3d-bar .m3d-btn{flex:0 1 auto}
.m3d-legbtn{position:absolute;left:max(8px,env(safe-area-inset-left));top:8px;z-index:5}
.m3d-legend{flex:none;width:236px;overflow:auto;touch-action:pan-y;background:#FFFFFF;border-right:1px solid var(--line);padding:10px 12px 12px;z-index:6;overscroll-behavior:contain}
.m3d-legend h2{margin:0;font-size:14px;font-weight:800;flex:1}
.m3d-legend h3{margin:10px 0 4px;font-size:12.5px;font-weight:800}
.m3d-legend .hd{display:flex;align-items:center;gap:6px;margin-bottom:6px;min-height:28px}
.m3d-legend ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.m3d-legend li{display:flex;align-items:center;gap:8px;font-size:12.5px;line-height:1.25;min-height:30px}
.m3d-legend li svg{flex:none;width:40px;height:30px}
.m3d-legend .ico{flex:none;display:flex}
.m3d-legend .floor .ico{display:block;width:100%}
.m3d-legend li .m3d-mk{margin-left:2px}
.m3d-legend .floor{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 6px}
.m3d-legend .floor div{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11.5px;line-height:1.2;text-align:center}
.m3d-legend .floor svg{width:100%;height:20px;border-radius:4px;border:1px solid rgba(36,29,23,.25)}
.m3d-legend .note{font-size:11.5px;color:#5E5245;margin:10px 0 0;line-height:1.45}
.m3d-hint{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:4;background:rgba(43,29,20,.9);color:#F7ECDF;font-size:12.5px;line-height:1.35;padding:7px 12px;border-radius:10px;text-align:center;width:max-content;max-width:calc(100% - 24px);pointer-events:none}
.m3d-info{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:4;display:flex;align-items:center;gap:6px;background:#FFFFFF;border:1px solid #D3C8BB;border-radius:12px;padding:4px 4px 4px 12px;font-size:13.5px;max-width:calc(100% - 24px)}
.m3d-info span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.m3d-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;margin:0}
.m3d-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;color:#5E5245}
@media (min-width:1180px){ .m3d-legbtn,.m3d-legend .close{display:none} .m3d-v .m3d-legend[hidden]{display:block} }
.m3d-v.inl .m3d-bar{touch-action:pan-y;padding-bottom:8px}
@media (min-width:1180px){
  .m3d-v.inl .m3d-legbtn,.m3d-v.inl .m3d-legend .close{display:inline-flex}
  .m3d-v.inl .m3d-legend[hidden]{display:none}
  .m3d-v.inl .m3d-legend{position:absolute;left:8px;top:8px;width:252px;max-height:calc(100% - 16px);border:1px solid #D3C8BB;border-radius:14px}
}
@media (max-width:1179px){
  .m3d-legend{position:absolute;left:max(8px,env(safe-area-inset-left));top:8px;width:252px;max-height:calc(100% - 16px);border:1px solid #D3C8BB;border-radius:14px}
}
@media (max-width:480px){
  .m3d-legend{left:8px;right:8px;width:auto;top:auto;bottom:8px;max-height:78%}
  .m3d-legend ul{grid-template-columns:1fr 1fr;gap:4px 8px}
  .m3d-legend li{font-size:12px;gap:6px}
  .m3d-legend li svg{width:34px;height:26px}
  .m3d-legend .floor{grid-template-columns:repeat(6,1fr);gap:4px}
  .m3d-legend .floor div{font-size:11px}
  .m3d-bar{gap:5px;padding-left:6px;padding-right:6px}
  .m3d-bar .m3d-btn{flex:1 1 0;padding:0 4px;font-size:12.5px;min-width:0}
  .m3d-bar .m3d-btn svg{display:none}
}
`

// 09/12/2569 หน้าต่างเลือกโต๊ะของหลังร้าน (PickViewer) — ต่อท้าย M3D_CSS เฉพาะในหน้าต่างนั้น (หน้าแขก/กรอบเต็มจอไม่มีกฎเหล่านี้)
// .pkl = เก้าอี้ที่มีคนแบบแบนบนพื้น (เห็นเฉพาะตอนเก้าอี้ 3 มิติซ่อน: ไกล/มุมบน) ; ป้าย pk = "เลข ชื่อ" (เทาเข้ม) · pkf = เลขเก้าอี้ว่างของโต๊ะที่เลือก (น้ำเงิน)
// pk.hit = ชื่อตรงคำค้นของหน้าต่างเลือกโต๊ะ (พื้นเหลืองแบบ "ค้นหา" ของ Google Sheets — 09/12/2569)
// การ์ด (.m3d-card) ลอยทับล่างผัง ไม่ทับคอลัมน์ปุ่มขวา สูงไม่เกิน 58% ของผัง ; ปัดขึ้นลงในการ์ด = เลื่อนการ์ด (pan-y)
export const M3D_PICK_CSS = `
.m3d-v.pk{border-radius:12px}
.m3d-world:not(.lod0) .pkl{display:none}
.m3d-lb.pk{font-size:12px;padding:2px 7px;background:#FFFFFF;color:#27272A;border:1.5px solid #52525B}
.m3d-lb.pk.hit{background:#FEF08A;color:#422006;border-color:#A16207}
.m3d-lb.pkf{font-size:12px;padding:1px 6px;min-width:22px;text-align:center;background:#EFF6FF;color:#1D4ED8;border:1.5px solid #1D4ED8}
.m3d-v.pk .m3d-tl{position:absolute;left:8px;top:8px;display:flex;gap:6px;z-index:5}
.m3d-v.pk .m3d-tl .m3d-btn{padding:0 10px}
.m3d-v.pk .m3d-card{position:absolute;left:8px;right:60px;bottom:8px;z-index:6;max-height:58%;overflow:auto;touch-action:pan-y;overscroll-behavior:contain;
  background:#FFFFFF;border:1px solid #D3C8BB;border-radius:14px;padding:10px 12px;cursor:auto;user-select:text;-webkit-user-select:text}
.m3d-v.pk .m3d-hint{bottom:10px}
`
