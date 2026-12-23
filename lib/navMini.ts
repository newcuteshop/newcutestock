// เมนูข้างแบบย่อ (เหลือแต่ไอคอน) — จำไว้ในเครื่องนี้ ใช้ร่วมกันทุกร้าน
// สถานะอยู่ที่ <html data-nav="mini"> → CSS จัดความกว้างเอง (ตัวแปร --nav-w ใน app/globals.css)
//   ตั้งจากสคริปต์ใน <head> ก่อนวาดเฟรมแรก: โหลดหน้าใหม่แล้วเมนูไม่กระพริบกว้าง→แคบ
export const NAV_MINI_KEY = 'nc-nav'

export const NAV_BOOT_SCRIPT =
  `try{if(localStorage.getItem('${NAV_MINI_KEY}')==='mini')document.documentElement.setAttribute('data-nav','mini')}catch(e){}`

export function isNavMini(): boolean {
  return document.documentElement.getAttribute('data-nav') === 'mini'
}

export function setNavMini(mini: boolean): void {
  if (mini) document.documentElement.setAttribute('data-nav', 'mini')
  else document.documentElement.removeAttribute('data-nav')
  try {
    window.localStorage.setItem(NAV_MINI_KEY, mini ? 'mini' : 'full')
  } catch {
    // เบราว์เซอร์ไม่ให้เก็บ → ใช้ได้เฉพาะหน้านี้ โหลดใหม่กลับเป็นแบบเต็ม
  }
}
