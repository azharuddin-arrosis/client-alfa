import { MenuCategoriesPanel } from './MenuCategoriesPanel'

export function MenuCategoriesPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kategori menu</h1>
          <p>Kelompokkan menu untuk tab di POS. Urutan memengaruhi susunan kategori.</p>
        </div>
      </div>

      <MenuCategoriesPanel />
    </>
  )
}
