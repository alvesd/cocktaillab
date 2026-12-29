import { useBar } from '../context/BarContext';

export function CatalogStatusNotice({ noun }: { noun: 'recipes' | 'ingredients' }) {
  const { catalogStatus } = useBar();
  if (catalogStatus === 'complete') return null;
  return (
    <p role="status" className="text-xs text-[#b5aba0]">
      {catalogStatus === 'loading'
        ? `Loading the rest of your ${noun}…`
        : `Some ${noun} could not be loaded. Reload the page to try again.`}
    </p>
  );
}
