// The course schema has no image column, so each category has its own drawing.
const art = {
  Apparel: ['#e7f0ee', 'M34 26l-16 9 6 14 8-4v31h36V45l8 4 6-14-16-9c-2 6-7 9-16 9s-14-3-16-9z'],
  Footwear: ['#f6ecdd', 'M16 60V36l14 2 8 10 34 8c9 2 12 7 12 14H16zM16 74h68'],
  Electronics: ['#e6ebf4', 'M34 16h32a5 5 0 015 5v58a5 5 0 01-5 5H34a5 5 0 01-5-5V21a5 5 0 015-5zM29 68h42M47 76h6'],
  Home: ['#f3e9e4', 'M38 18h24l14 32H24zM50 50v28M34 80h32'],
  Beauty: ['#f7e8ec', 'M40 42h20v40H40zM43 42V28l14-10v24'],
  Grocery: ['#eaf1de', 'M50 34c-18-10-32 4-28 24 3 15 14 28 28 22 14 6 25-7 28-22 4-20-10-34-28-24zM50 34c0-9 4-15 12-18'],
  Sports: ['#e4eff6', 'M50 18a32 32 0 100 64 32 32 0 000-64zM18 50h64M50 18c-16 18-16 46 0 64M50 18c16 18 16 46 0 64'],
  Toys: ['#fbf0d3', 'M22 52h26v28H22zM52 52h26v28H52zM37 22h26v26H37z'],
  Books: ['#ece8f3', 'M50 28c-9-7-20-8-32-6v50c12-2 23-1 32 6 9-7 20-8 32-6V22c-12-2-23-1-32 6zM50 28v50'],
  Jewelry: ['#f4efdc', 'M36 20h28l12 16-26 44-26-44zM24 36h52M42 36l8 44 8-44'],
  Baby: ['#e9f3f5', 'M50 22a28 28 0 100 56 28 28 0 000-56zM40 46h.1M60 46h.1M40 58c5 7 15 7 20 0M50 22c-3-6 4-9 7-5'],
  Garden: ['#e3f0e3', 'M32 60h36l-5 22H37zM50 60V34M50 44c-14 0-20-8-20-18 12 0 20 6 20 18zM50 38c0-12 7-18 20-18 0 11-7 18-20 18z'],
}
const fallback = ['#eceff0', 'M24 36h52v44H24zM36 36c0-20 28-20 28 0']

export default function ProductArt({ category }) {
  const [tint, path] = art[category] || fallback
  return (
    <div className="shop-art" style={{ background: tint }} aria-hidden="true">
      <svg viewBox="0 0 100 100"><path d={path} /></svg>
    </div>
  )
}
