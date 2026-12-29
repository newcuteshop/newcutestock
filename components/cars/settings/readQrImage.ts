// อ่านข้อความใน QR จากรูปในเครื่อง (ไม่ส่งรูปออกไปไหน) ; '' = ไม่พบ QR ในรูป
const SIDES = [1000, 1600, 600] // รูปจากมือถือใหญ่มาก ย่อก่อนอ่าน ; ไม่พบ = ลองขนาดอื่น

export async function readQrImage(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const x = new Image()
      x.onload = () => ok(x)
      x.onerror = () => no(new Error('เปิดรูปนี้ไม่ได้ ลองใช้รูป JPG หรือ PNG'))
      x.src = url
    })
    const { default: jsQR } = await import('jsqr')
    for (const side of SIDES) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k))
      c.height = Math.max(1, Math.round(img.naturalHeight * k))
      const g = c.getContext('2d', { willReadFrequently: true })
      if (!g) return ''
      g.fillStyle = '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.drawImage(img, 0, 0, c.width, c.height)
      const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
      if (hit?.data) return hit.data
    }
    return ''
  } finally {
    URL.revokeObjectURL(url)
  }
}
